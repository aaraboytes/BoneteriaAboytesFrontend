'use client';

import * as React from 'react';
import apiClient from '@/lib/api-client';

import type { CartLine } from './cart-table';
import {
  addUnsold,
  cartKey,
  markSold,
  newCartId,
  readCart,
  readUnsold,
  removeCart,
  wasSold,
  writeCart,
  writeUnsold,
  type SavedCart,
  type SavedLine,
  type UnsoldCharge,
} from './cart-storage';
import type { CustomerOption } from './customer-picker';
import type { PaymentLine } from './payment-methods-panel';

export interface RestoredCart {
  lines: CartLine[];
  coupon: string;
  customer: CustomerOption | null;
  charges: PaymentLine[];
}

// The sale the server recorded for a charge that got no answer.
export interface RecordedSale<T> {
  sale: T;
  cashierName: string | null;
}

type SaleRecord = { status: string; payments: { externalId?: string | null }[] };

// checking: asking the server. offline: it can't be asked right now (retried). manual: it can't
// tell (cart from an earlier version, or a server without the check): the cashier decides.
export type PendingState = 'checking' | 'offline' | 'manual';

export interface SaleAttempt {
  // Sent as Idempotency-Key: the server records at most one sale for it.
  key: string;
  succeeded: () => boolean;
  // `cancelled`: the server refused the key itself, so the cart needs a new one.
  rejected: (cancelled?: boolean) => void;
  unknown: () => void;
}

export interface UseSavedCartOptions {
  userId: number | undefined;
  registerId: number | '';
  storeId: number | '';
  // The open cash session of this register; undefined while it is closed or unknown.
  sessionId: number | undefined;
  lines: CartLine[];
  coupon: string;
  customer: CustomerOption | null;
  payments: PaymentLine[];
  onRestore: (cart: RestoredCart) => void;
  onReset: () => void;
  onNotice: (message: string) => void;
  onRecorded: (recorded: RecordedSale<any>) => void;
}

const RESOLVE_TIMEOUT_MS = 15_000;
const RESOLVE_RETRY_MS = 5000;

// Carts whose POST /Sales has not answered yet. Module level: survives leaving the screen.
const inFlight = new Set<string>();

interface SearchRow {
  productVariantId: string;
  sku: string;
  description: string;
  price: number;
  stockQuantity: number;
}

const isRefusal = (err: unknown): boolean => {
  const status = (err as { response?: { status?: number } }).response?.status;
  return status !== undefined && status >= 400 && status < 500 && status !== 401;
};

// Current description, price and stock of a saved line; null when it can no longer be sold.
// Network failures are thrown so nothing is lost.
async function restoreLine(registerId: number, storeId: number, line: SavedLine): Promise<CartLine | null> {
  if (line.sku.trim()) {
    const res = await apiClient.get<SearchRow[]>('/Inventory/search', { params: { storeId, barcode: line.sku } });
    const row = res.data.find((r) => r.productVariantId === line.productVariantId);
    if (row) {
      return {
        productVariantId: row.productVariantId,
        description: row.description,
        sku: row.sku,
        unitPrice: row.price,
        stockQuantity: row.stockQuantity,
        quantity: line.quantity,
      };
    }
  }
  // Not found by SKU (it may have changed): ask the server to price it.
  try {
    const res = await apiClient.post<{ lines: { description: string; sku: string; unitPrice: number }[] }>(
      '/Sales/preview',
      { saleItems: [{ productVariantId: line.productVariantId, quantity: line.quantity }] },
      { params: { cashRegisterId: registerId } }
    );
    const priced = res.data.lines[0];
    return { productVariantId: line.productVariantId, description: priced.description, sku: priced.sku, unitPrice: priced.unitPrice, quantity: line.quantity };
  } catch (err) {
    if (isRefusal(err)) return null;
    throw err;
  }
}

async function restoreCustomer(id: number | null): Promise<CustomerOption | null> {
  if (id === null) return null;
  try {
    const res = await apiClient.get<CustomerOption>(`/Customers/${id}`);
    return res.data;
  } catch (err) {
    if (isRefusal(err)) return null;
    throw err;
  }
}

export function useSavedCart(options: UseSavedCartOptions) {
  const { userId, registerId, storeId, sessionId, lines, coupon, customer, payments } = options;
  const callbacks = React.useRef(options);
  callbacks.current = options;

  const key = userId !== undefined && registerId ? cartKey(userId, registerId) : null;
  const scope = key && sessionId ? `${key}:${sessionId}` : null;

  // The scope whose saved cart is already on screen; only then is the screen written back.
  const [loadedScope, setLoadedScope] = React.useState<string | null>(null);
  const [restoreError, setRestoreError] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  // A cart whose charge got no answer: the cashier decides what happens to it.
  const [pending, setPending] = React.useState<SavedCart | null>(null);
  const [unsold, setUnsold] = React.useState<UnsoldCharge[]>([]);
  const [pendingState, setPendingState] = React.useState<PendingState>('checking');
  const [check, setCheck] = React.useState(0);
  const cartIdRef = React.useRef(newCartId());
  const sendingRef = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refreshUnsold = React.useCallback((): void => {
    setUnsold(registerId ? readUnsold(registerId) : []);
  }, [registerId]);
  React.useEffect(refreshUnsold, [refreshUnsold, loadedScope]);

  const snapshot = React.useCallback(
    (): SavedCart => ({
      cartId: cartIdRef.current,
      sessionId: sessionId ?? 0,
      lines: lines.map((l) => ({ productVariantId: l.productVariantId, sku: l.sku, quantity: l.quantity })),
      coupon,
      customerId: customer?.id ?? null,
      charges: payments
        .filter((p) => p.mercadoPagoOrderId && p.paymentMethodId !== '')
        .map((p) => ({ methodId: p.paymentMethodId as number, orderId: p.mercadoPagoOrderId as string, amount: p.receivedAmount })),
    }),
    [sessionId, lines, coupon, customer, payments]
  );

  React.useEffect(() => {
    if (!scope || !key || !registerId || !storeId || !sessionId) return;
    let cancelled = false;
    setRestoreError(false);
    setPending(null);

    const saved = readCart(key);
    if (!saved || (saved.sessionId !== sessionId && !saved.sending)) {
      // Nothing to restore (a cart from an earlier session of this drawer is dropped).
      if (saved) {
        addUnsold(registerId, saved.charges);
        removeCart(key);
      }
      cartIdRef.current = newCartId();
      setLoadedScope(scope);
      return;
    }
    cartIdRef.current = saved.cartId;
    if (saved.sending) {
      setLoadedScope(null);
      setPending(saved);
      return;
    }

    (async () => {
      try {
        const [restored, restoredCustomer] = await Promise.all([
          Promise.all(saved.lines.map((line) => restoreLine(registerId, storeId, line))),
          restoreCustomer(saved.customerId),
        ]);
        if (cancelled) return;
        const found = restored.filter((l): l is CartLine => l !== null);
        callbacks.current.onRestore({
          lines: found,
          coupon: saved.coupon,
          customer: restoredCustomer,
          charges: saved.charges.map((c) => ({
            key: `mp-${c.orderId}`,
            paymentMethodId: c.methodId,
            receivedAmount: c.amount,
            mercadoPagoOrderId: c.orderId,
          })),
        });
        setLoadedScope(scope);
        const removed = saved.lines.filter((l) => !found.some((f) => f.productVariantId === l.productVariantId));
        if (removed.length > 0) {
          callbacks.current.onNotice(
            `Se quitó del carrito lo que ya no está en el catálogo: ${removed.map((l) => l.sku || 'sin SKU').join(', ')}.`
          );
        }
      } catch (err) {
        console.error('Failed to restore the saved cart', err);
        if (!cancelled) setRestoreError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // storeId follows registerId, which is part of the scope.
  }, [scope, key, registerId, storeId, sessionId, attempt]);

  const ready = scope !== null && loadedScope === scope;

  React.useEffect(() => {
    if (!ready || !key || sendingRef.current) return;
    writeCart(key, snapshot());
  }, [ready, key, snapshot]);

  // A charge that got no answer: ask the server what happened to it. Until it answers, the cart
  // can't be charged again.
  React.useEffect(() => {
    if (!pending || !key || !registerId) return;
    const sentKey = pending.sending?.key;
    if (!sentKey) {
      setPendingState('manual');
      return;
    }
    setPendingState('checking');
    let cancelled = false;
    let timer: number | undefined;

    // Back to the saved cart, whatever it holds now.
    const reload = (): void => {
      setPending(null);
      setAttempt((n) => n + 1);
    };

    const resolve = async (): Promise<void> => {
      // Still on its way from this tab: wait for its own answer.
      if (inFlight.has(pending.cartId)) {
        timer = window.setTimeout(resolve, 1000);
        return;
      }
      // Already settled here or in another tab.
      const before = readCart(key);
      if (before ? before.cartId !== pending.cartId || !before.sending : wasSold(pending.cartId)) {
        if (wasSold(pending.cartId)) callbacks.current.onNotice('Esa venta sí se registró: búscala en el Historial.');
        reload();
        return;
      }

      let data: { registered?: unknown; sale?: SaleRecord; cashierName?: string | null };
      try {
        const res = await apiClient.post<typeof data>(`/Sales/attempts/${encodeURIComponent(sentKey)}/resolve`, null, {
          params: { cashRegisterId: registerId },
          timeout: RESOLVE_TIMEOUT_MS,
        });
        data = res.data;
      } catch (err) {
        if (cancelled) return;
        // A server without this check (404) or a refusal: never assume it was not recorded.
        if (isRefusal(err)) {
          setPendingState('manual');
        } else {
          setPendingState('offline');
          timer = window.setTimeout(resolve, RESOLVE_RETRY_MS);
        }
        return;
      }
      if (cancelled) return;

      if (data?.registered === true && data.sale) {
        const paid = new Set(data.sale.payments.map((p) => p.externalId));
        addUnsold(
          registerId,
          pending.charges.filter((c) => !paid.has(c.orderId))
        );
        markSold(pending.cartId);
        if (readCart(key)?.cartId === pending.cartId) removeCart(key);
        cartIdRef.current = newCartId();
        setPending(null);
        setLoadedScope(scope);
        refreshUnsold();
        callbacks.current.onRecorded({ sale: data.sale, cashierName: data.cashierName ?? null });
      } else if (data?.registered === false) {
        // The server cancelled the key: the cart goes on with a new one.
        const stored = readCart(key);
        if (stored?.cartId === pending.cartId) {
          writeCart(key, { ...stored, cartId: newCartId(), sessionId: sessionId ?? stored.sessionId, sending: undefined }, true);
        }
        callbacks.current.onNotice('La venta no se registró. Puedes cobrar de nuevo.');
        reload();
      } else {
        setPendingState('manual');
      }
    };

    void resolve();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pending, check, key, scope, registerId, sessionId, refreshUnsold]);

  // The same cart open in another tab was charged there, or got a new key there.
  React.useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== key) return;
      if (event.newValue !== null) {
        try {
          const before = JSON.parse(event.oldValue ?? 'null') as SavedCart | null;
          const after = JSON.parse(event.newValue) as SavedCart;
          if (before?.cartId === cartIdRef.current && after.cartId !== before.cartId) cartIdRef.current = after.cartId;
        } catch {
          // Damaged data: nothing to follow.
        }
        return;
      }
      if (!wasSold(cartIdRef.current)) return;
      cartIdRef.current = newCartId();
      setPending(null);
      setLoadedScope(scope);
      callbacks.current.onReset();
      callbacks.current.onNotice('Este carrito ya se cobró en otra pestaña.');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key, scope]);

  // Before switching drawers: forget what is on screen (the saved copy stays with its drawer).
  const unload = (): void => {
    setLoadedScope(null);
    setRestoreError(false);
    setPending(null);
    cartIdRef.current = newCartId();
  };

  // Marks the cart as being charged. Null when it must not be charged (already sent or sold).
  const beginSale = (total: number): SaleAttempt | null => {
    if (!key || !registerId) return null;
    const cartId = cartIdRef.current;
    if (wasSold(cartId) || readCart(key)?.sending) return null;
    const sent: SavedCart = { ...snapshot(), sending: { at: new Date().toISOString(), total, key: cartId } };
    writeCart(key, sent, true);
    sendingRef.current = true;
    inFlight.add(cartId);

    const finish = (): boolean => {
      inFlight.delete(cartId);
      sendingRef.current = false;
      return mounted.current && cartIdRef.current === cartId;
    };
    return {
      key: cartId,
      // Storage is cleared here, not by an effect: the screen may be gone by now.
      succeeded: () => {
        markSold(cartId);
        if (readCart(key)?.cartId === cartId) removeCart(key);
        const current = finish();
        if (current) cartIdRef.current = newCartId();
        return current;
      },
      rejected: (cancelled = false) => {
        const nextId = cancelled ? newCartId() : cartId;
        const stored = readCart(key);
        if (stored?.cartId === cartId) writeCart(key, { ...stored, cartId: nextId, sending: undefined }, true);
        if (finish()) cartIdRef.current = nextId;
      },
      unknown: () => {
        if (finish()) {
          callbacks.current.onReset();
          setLoadedScope(null);
          setPending(sent);
        }
      },
    };
  };

  // The sale of the pending cart was (or may have been) recorded: forget the cart.
  const discardPending = (): void => {
    if (!key || !registerId || !pending) return;
    addUnsold(registerId, pending.charges);
    markSold(pending.cartId);
    removeCart(key);
    cartIdRef.current = newCartId();
    setPending(null);
    setLoadedScope(scope);
    refreshUnsold();
  };

  const recoverPending = (): void => {
    if (!key || !pending) return;
    if (inFlight.has(pending.cartId)) {
      callbacks.current.onNotice('El cobro todavía se está procesando. Espera unos segundos.');
      return;
    }
    const stored = readCart(key);
    if (wasSold(pending.cartId) || !stored) {
      callbacks.current.onNotice('Esa venta sí se registró: búscala en el Historial.');
      setPending(null);
      cartIdRef.current = newCartId();
      setLoadedScope(scope);
      return;
    }
    writeCart(key, { ...stored, sessionId: sessionId ?? stored.sessionId, sending: undefined }, true);
    setPending(null);
    setAttempt((n) => n + 1);
  };

  // Gives up on a restore that keeps failing.
  const discardSaved = (): void => {
    if (!key || !registerId) return;
    addUnsold(registerId, readCart(key)?.charges ?? []);
    removeCart(key);
    cartIdRef.current = newCartId();
    setRestoreError(false);
    setLoadedScope(scope);
    refreshUnsold();
  };

  // Takes a collected charge out of the cart without refunding it, keeping it in sight.
  const keepAsUnsold = (orderId: string, amount: string): void => {
    if (!registerId) return;
    addUnsold(registerId, [{ orderId, amount }]);
    refreshUnsold();
  };

  const dismissUnsold = (orderId: string): void => {
    if (!registerId) return;
    writeUnsold(registerId, readUnsold(registerId).filter((c) => c.orderId !== orderId));
    refreshUnsold();
  };

  return {
    ready,
    restoreError,
    retry: () => setAttempt((n) => n + 1),
    pending,
    pendingState,
    retryPending: () => setCheck((n) => n + 1),
    discardPending,
    recoverPending,
    discardSaved,
    unsold,
    refreshUnsold,
    keepAsUnsold,
    dismissUnsold,
    unload,
    beginSale,
  };
}
