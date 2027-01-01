'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';

import { ConfirmDialog } from '@/components/core/confirm-dialog';
import { PageHeader } from '@/components/core/page-header';
import { useUser } from '@/hooks/use-user';
import apiClient from '@/lib/api-client';
import { getSelectedCashRegisterId, getStoredCashier, setSelectedCashRegisterId, storeCashier } from '@/lib/pos/cash-register-storage';

import { findVariantByBarcode, ProductSearchField, type VariantOption } from './product-search-field';
import { CartTable, type CartLine } from './cart-table';
import { MercadoPagoDialog } from './mercado-pago-dialog';
import { MercadoPagoRefundDialog } from './mercado-pago-refund-dialog';
import { isCash, PaymentMethodsPanel, type PaymentMethodOption, type PaymentLine } from './payment-methods-panel';
import { SaleReceiptDialog, type CompletedSale } from './sale-receipt-dialog';
import { CashOpeningDialog } from './cash-opening-dialog';
import { CashMovementDialog } from './cash-movement-dialog';
import { CashClosingDialog } from './cash-closing-dialog';
import { CashSafeDialog } from './cash-safe-dialog';
import { DevAdjustmentDialog } from './dev-adjustment-dialog';
import { CashierSwitchDialog, type CashierTicket } from './cashier-switch-dialog';
import { CustomerPicker, type CustomerOption } from './customer-picker';
import { PendingSaleDialog, UnsoldCharges } from './cart-notices';
import { discardRegisterCarts } from './cart-storage';
import { useSavedCart, type RestoredCart, type SaleAttempt } from './use-saved-cart';
import { Kbd } from './kbd';

interface CashRegisterOption {
  id: number;
  name: string;
  storeId: number;
  storeName: string;
}

interface CashStatus {
  hasOpenSession: boolean;
  requiresPriorClosing: boolean;
  session: { id: number; openedAt: string; openedBy: string | null; openingAmount: number } | null;
  cashInDrawer: number | null;
  devAdjustEnabled?: boolean;
  // Which drawer this status belongs to (the answer may arrive after switching).
  registerId: number;
}

// Server-side pricing of the cart (POST /Sales/preview): the same numbers the sale will charge.
interface SalePreview {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  priceIncludesTax: boolean;
  couponError: string | null;
  discounts: { amount: number; reason: string }[];
}

// A charge with no answer for this long counts as lost; the server is then asked what happened.
const CHARGE_TIMEOUT_MS = 30_000;

interface SaleResult {
  id: number;
  folio: string | null;
  status: string;
  date: string;
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  total: number;
  saleItems: { description: string | null; sku: string | null; unitPrice: number; quantity: number }[];
  payments: { paymentMethodId: number; amount: number; receivedAmount: number | null; changeGiven: number | null }[];
}

export function PosSalesWorkspace(): React.JSX.Element {
  // Several cashiers share this device's drawer; each identifies before charging (cashier switch).
  const [registers, setRegisters] = React.useState<CashRegisterOption[]>([]);
  const [registerId, setRegisterId] = React.useState<number | ''>('');
  // The cashier identifies once per shift; null asks again on the next charge.
  const [cashier, setCashier] = React.useState<CashierTicket | null>(null);
  // 'charge' = identify and then charge; 'switch' = only change the active cashier.
  const [cashierDialog, setCashierDialog] = React.useState<'charge' | 'switch' | null>(null);
  const [customer, setCustomer] = React.useState<CustomerOption | null>(null);
  const customerId = customer?.id;
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [couponCode, setCouponCode] = React.useState('');
  // The coupon sent to the preview and the sale (set by "Validar").
  const [appliedCoupon, setAppliedCoupon] = React.useState('');
  const [preview, setPreview] = React.useState<SalePreview | null>(null);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = React.useState<PaymentMethodOption[]>([]);
  const [payments, setPayments] = React.useState<PaymentLine[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [mpRefund, setMpRefund] = React.useState<PaymentLine | null>(null);
  const [mpCharge, setMpCharge] = React.useState<{ methodId: number; amount: number } | null>(null);
  const [completedSale, setCompletedSale] = React.useState<CompletedSale | null>(null);

  const [cashStatus, setCashStatus] = React.useState<CashStatus | null>(null);
  const [cashStatusLoading, setCashStatusLoading] = React.useState(false);
  const [movementDialogOpen, setMovementDialogOpen] = React.useState(false);
  const [closingDialogOpen, setClosingDialogOpen] = React.useState(false);
  const [openingDialogOpen, setOpeningDialogOpen] = React.useState(false);
  const [devAdjustOpen, setDevAdjustOpen] = React.useState(false);
  const [safeOpen, setSafeOpen] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);

  const { user } = useUser();
  const [warning, setWarning] = React.useState<string | null>(null);
  // What the cashier is being asked to confirm.
  const [confirm, setConfirm] = React.useState<{ type: 'clear' } | { type: 'register'; id: number } | { type: 'release'; payment: PaymentLine } | null>(null);
  const [couponOpen, setCouponOpen] = React.useState(false);
  const [customerOpen, setCustomerOpen] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const unloadSavedRef = React.useRef<() => void>(() => {});
  const registerIdRef = React.useRef<number | ''>('');
  registerIdRef.current = registerId;

  const handleSuccessMessage = (message: string): void => {
    setToast(message);
  };

  const register = registers.find((r) => r.id === registerId);
  const storeId = register?.storeId ?? '';
  const registerLabel = register ? `${register.name} · ${register.storeName}` : '';

  React.useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<CashRegisterOption[]>('/CashRegisters');
        if (Array.isArray(res.data)) {
          setRegisters(res.data);
          const remembered = getSelectedCashRegisterId();
          const initial = res.data.find((r) => r.id === remembered) ?? res.data[0];
          if (initial) setRegisterId(initial.id);
        }
      } catch (err) {
        console.error('Failed to fetch cash registers', err);
      }
    })();

    (async () => {
      try {
        const res = await apiClient.get('/Payments');
        if (Array.isArray(res.data)) setPaymentMethods(res.data);
      } catch (err) {
        console.error('Failed to fetch payment methods', err);
      }
    })();
  }, []);

  const fetchCashStatus = React.useCallback(async (): Promise<void> => {
    if (!registerId) return;
    setCashStatusLoading(true);
    try {
      const res = await apiClient.get<CashStatus>('/CashSessions/current', { params: { cashRegisterId: registerId } });
      if (registerIdRef.current !== registerId) return;
      setCashStatus({ ...res.data, registerId });
      // Closing the drawer (here or elsewhere) empties its carts.
      if (!res.data.hasOpenSession || res.data.requiresPriorClosing) {
        discardRegisterCarts(registerId);
        unloadSavedRef.current();
        resetForm();
      }
      // Prompt for an opening automatically the first time this drawer is found to need one
      // (page load, or switching to it); the user can dismiss it and reopen later via the
      // blocking panel's button, but they still can't transact until it's actually done.
      setOpeningDialogOpen(!res.data.hasOpenSession && !res.data.requiresPriorClosing);
    } catch (err) {
      console.error('Failed to fetch cash register status', err);
    } finally {
      setCashStatusLoading(false);
    }
  }, [registerId]);

  React.useEffect(() => {
    fetchCashStatus();
  }, [fetchCashStatus]);

  const subtotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  // Re-price on the server whenever the cart, coupon or customer changes (debounced).
  React.useEffect(() => {
    if (!registerId || cart.length === 0) {
      setPreview(null);
      setPreviewError(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.post<SalePreview>(
          '/Sales/preview',
          {
            customerId,
            couponCode: appliedCoupon || undefined,
            saleItems: cart.map((line) => ({
              productVariantId: line.productVariantId,
              quantity: line.quantity,
            })),
          },
          { params: { cashRegisterId: registerId } }
        );
        setPreview(res.data);
        setPreviewError(null);
      } catch (err: any) {
        setPreview(null);
        setPreviewError(err?.response?.data?.message || 'No se pudo calcular el total.');
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [cart, appliedCoupon, customerId, registerId]);

  // What must be paid: the server's total once known.
  const amountDue = preview?.total ?? subtotal;
  const totalReceived = payments.reduce((sum, p) => sum + (p.paymentMethodId !== '' ? parseFloat(p.receivedAmount) || 0 : 0), 0);

  // Only the status of the drawer on screen counts.
  const status = cashStatus?.registerId === registerId ? cashStatus : null;
  const canTransact = status?.hasOpenSession ?? false;

  const handleRestore = (restored: RestoredCart): void => {
    setCart(restored.lines);
    setCouponCode(restored.coupon);
    setAppliedCoupon(restored.coupon);
    setCustomer(restored.customer);
    setPayments(restored.charges);
  };

  const saved = useSavedCart({
    userId: user?.id,
    registerId,
    storeId,
    sessionId: status?.hasOpenSession && !status.requiresPriorClosing ? status.session?.id : undefined,
    lines: cart,
    coupon: appliedCoupon,
    customer,
    payments,
    onRestore: handleRestore,
    onReset: () => resetForm(),
    onNotice: setWarning,
    onRecorded: ({ sale, cashierName }) => showSale(sale as SaleResult, cashierName ?? ''),
  });
  unloadSavedRef.current = saved.unload;
  const mpCharges = payments.filter((p) => p.mercadoPagoOrderId);

  const handleAddToCart = (option: VariantOption): void => {
    setCart((prev) => {
      const existing = prev.find((line) => line.productVariantId === option.productVariantId);
      if (existing) {
        return prev.map((line) =>
          line.productVariantId === option.productVariantId ? { ...line, quantity: line.quantity + 1 } : line
        );
      }
      return [
        ...prev,
        {
          productVariantId: option.productVariantId,
          description: option.description,
          sku: option.sku,
          unitPrice: option.unitPrice,
          quantity: 1,
          stockQuantity: option.stockQuantity,
        },
      ];
    });
  };

  // A Bluetooth scanner is a keyboard: it "types" the code quickly and ends with Enter. When no field
  // has focus (e.g. after clicking a button or the table) the search box would miss it, so listen on
  // the whole page. Scans that land in a field are left to that field (the search box handles its own).
  const scanContext = React.useRef<{ storeId: number | ''; canTransact: boolean }>({ storeId: '', canTransact: false });
  const handleScan = async (code: string): Promise<void> => {
    const { storeId: currentStore } = scanContext.current;
    if (!currentStore) return;
    try {
      const option = await findVariantByBarcode(currentStore, code);
      if (option) {
        handleAddToCart(option);
        setError(null);
      } else {
        setError(`No se encontró ningún producto con el código "${code}".`);
      }
    } catch (err) {
      console.error('Barcode lookup failed', err);
      setError('No se pudo buscar el código. Revisa la conexión e inténtalo de nuevo.');
    }
  };
  const scanHandlerRef = React.useRef(handleScan);
  scanHandlerRef.current = handleScan;
  scanContext.current = { storeId, canTransact: canTransact && saved.ready && !safeOpen };

  React.useEffect(() => {
    const MAX_GAP_MS = 100; // keys further apart than this are a person typing, not a scanner
    const MIN_LENGTH = 3;
    let buffer = '';
    let lastKeyAt = 0;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (!scanContext.current.canTransact || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) {
        buffer = '';
        return;
      }

      const now = Date.now();
      if (now - lastKeyAt > MAX_GAP_MS) buffer = '';
      lastKeyAt = now;

      if (event.key === 'Enter') {
        if (buffer.length >= MIN_LENGTH) {
          // Don't let the scanner's Enter press whichever button has focus (e.g. "Cobrar").
          event.preventDefault();
          const code = buffer;
          buffer = '';
          void scanHandlerRef.current(code);
        } else {
          buffer = '';
        }
        return;
      }

      if (event.key.length === 1) {
        // Also stops a scanned space from clicking a focused button.
        event.preventDefault();
        buffer += event.key;
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const handleUpdateLine = (productVariantId: string, changes: Partial<Pick<CartLine, 'quantity'>>): void => {
    setCart((prev) => prev.map((line) => (line.productVariantId === productVariantId ? { ...line, ...changes } : line)));
  };

  const handleRemoveLine = (productVariantId: string): void => {
    setCart((prev) => prev.filter((line) => line.productVariantId !== productVariantId));
  };

  // The preview validates the coupon and applies it to the total.
  const handleValidateCoupon = (): void => {
    setAppliedCoupon(couponCode.trim());
  };

  const couponDiscount = preview?.discounts.find((d) => d.reason.startsWith('Cupón'));
  const couponMessage: { severity: 'success' | 'error'; text: string } | null = !appliedCoupon
    ? null
    : preview?.couponError
      ? { severity: 'error', text: preview.couponError }
      : couponDiscount
        ? { severity: 'success', text: `Cupón aplicado: -$${couponDiscount.amount.toFixed(2)}` }
        : null;

  const resetForm = (): void => {
    setCouponOpen(false);
    setCustomerOpen(false);
    setCart([]);
    setCouponCode('');
    setAppliedCoupon('');
    setPreview(null);
    setPayments([]);
    setCustomer(null);
  };

  // Restore this drawer's cashier when the drawer changes or the page reloads.
  React.useEffect(() => {
    setCashier(registerId ? getStoredCashier(registerId) : null);
  }, [registerId]);

  const changeCashier = (next: CashierTicket | null): void => {
    setCashier(next);
    if (registerId) storeCashier(registerId, next);
  };

  const handleClearCart = (): void => {
    if (mpCharges.length > 0) {
      setWarning('Hay un cobro de Mercado Pago sin venta: completa la venta o reembólsalo antes de vaciar el carrito.');
      return;
    }
    setConfirm({ type: 'clear' });
  };

  const changeRegister = (id: number): void => {
    saved.unload();
    resetForm();
    setError(null);
    setRegisterId(id);
    setSelectedCashRegisterId(id);
  };

  const handleRegisterSelected = (id: number): void => {
    if (id === registerId) return;
    if (mpCharges.length > 0) {
      setWarning('Hay un cobro de Mercado Pago sin venta: completa la venta o reembólsalo antes de cambiar de caja.');
    } else if (cart.length > 0) {
      setConfirm({ type: 'register', id });
    } else {
      changeRegister(id);
    }
  };

  const handleConfirm = (): void => {
    if (confirm?.type === 'clear') resetForm();
    if (confirm?.type === 'register') changeRegister(confirm.id);
    if (confirm?.type === 'release') {
      const { payment } = confirm;
      saved.keepAsUnsold(payment.mercadoPagoOrderId ?? '', payment.receivedAmount);
      setPayments((prev) => prev.filter((p) => p.key !== payment.key));
    }
    setConfirm(null);
  };

  const handleCharge = (): void => {
    if (!saved.ready) return;
    if (!registerId) {
      setError('Seleccione una caja.');
      return;
    }
    if (cart.length === 0) {
      setError('Agregue al menos un producto al carrito.');
      return;
    }
    if (!preview || previewError) {
      setError(previewError || 'Calculando el total, intenta de nuevo.');
      return;
    }
    if (preview.couponError) {
      setError(preview.couponError);
      return;
    }
    // Full payment is required.
    if (totalReceived + 0.005 < preview.total) {
      setError(`Pago insuficiente: faltan $${(preview.total - totalReceived).toFixed(2)}.`);
      return;
    }
    setError(null);
    if (cashier) {
      handleSubmit(cashier);
    } else {
      setCashierDialog('charge');
    }
  };

  const handleCashierAuthenticated = (next: CashierTicket): void => {
    const mode = cashierDialog;
    setCashierDialog(null);
    changeCashier(next);
    if (mode === 'charge') handleSubmit(next);
  };

  // A sale the server recorded, just now or found after a charge without an answer.
  const showSale = (sale: SaleResult, cashierName: string): void => {
    resetForm();
    fetchCashStatus();
    const name = sale.folio ?? `#${sale.id}`;
    if (sale.status === 'Voided') {
      setWarning(`La venta ${name} sí se registró y después se canceló. No se creó otra.`);
      return;
    }
    // The receipt shows what the server saved: its lines, totals and payments (with change).
    setCompletedSale({
      id: sale.id,
      folio: sale.folio ?? undefined,
      cashierName,
      date: sale.date,
      storeName: register?.storeName ?? '',
      items: sale.saleItems.map((line) => ({
        description: line.description ?? '',
        sku: line.sku ?? '',
        unitPrice: line.unitPrice,
        quantity: line.quantity,
      })),
      subtotal: sale.subtotal,
      taxTotal: sale.taxTotal,
      discountTotal: sale.discountTotal,
      total: sale.total,
      payments: sale.payments.map((p) => ({
        methodName: paymentMethods.find((m) => m.id === p.paymentMethodId)?.name ?? 'Pago',
        amount: p.amount,
        receivedAmount: p.receivedAmount ?? undefined,
        changeGiven: p.changeGiven ?? undefined,
      })),
      totalReceived: sale.payments.reduce((sum, p) => sum + (p.receivedAmount ?? p.amount), 0),
      totalChange: sale.payments.reduce((sum, p) => sum + (p.changeGiven ?? 0), 0),
    });
    setToast(`Venta ${name} registrada${cashierName ? ` por ${cashierName}` : ''}.`);
  };

  const handleSubmit = async (cashier: CashierTicket): Promise<void> => {
    setError(null);
    // Marked as "being charged" before sending, so a reload can't offer it for charging again.
    const attempt: SaleAttempt | null = saved.beginSale(amountDue);
    if (!attempt) {
      setError('Este carrito ya se cobró o se está cobrando en otra pestaña. Revisa el Historial.');
      return;
    }
    let answered = false;
    setSubmitting(true);
    try {
      // Each line only asks for the amount received via that method. The amount applied toward
      // the sale is whatever is still owed when that line is reached (in the order entered);
      // anything beyond that is change. Split against the server's total from the preview.
      let remainingDue = amountDue;
      const paymentsPayload = payments
        .filter((p) => p.paymentMethodId !== '' && (parseFloat(p.receivedAmount) || 0) > 0)
        .map((p) => {
          const received = parseFloat(p.receivedAmount) || 0;
          const amount = Math.min(received, Math.max(0, remainingDue));
          const changeGiven = received > amount ? received - amount : undefined;
          remainingDue -= amount;
          return {
            paymentMethodId: p.paymentMethodId as number,
            mercadoPagoOrderId: p.mercadoPagoOrderId,
            amount,
            receivedAmount: received,
            changeGiven,
          };
        });

      // Store, drawer session and cashier come from the cashier ticket on the server.
      const payload = {
        customerId,
        couponCode: appliedCoupon || undefined,
        saleItems: cart.map((line) => ({
          productVariantId: line.productVariantId,
          quantity: line.quantity,
        })),
        payments: paymentsPayload,
      };

      const res = await apiClient.post<SaleResult>('/Sales', payload, {
        headers: { 'X-Cashier-Ticket': cashier.ticket, 'Idempotency-Key': attempt.key },
        timeout: CHARGE_TIMEOUT_MS,
      });
      const sale = res.data;
      answered = true;
      attempt.succeeded();

      showSale(sale, cashier.employeeName);
    } catch (err: any) {
      console.error('Failed to create sale', err);
      if (!answered) {
        const httpStatus = err?.response?.status;
        const refusal = err?.response?.data?.code;
        // Only a refusal (4xx) guarantees that nothing was saved, except that this cart was
        // already sold with other content: then show that sale.
        if (httpStatus >= 400 && httpStatus < 500 && refusal !== 'ATTEMPT_MISMATCH') {
          attempt.rejected(refusal === 'ATTEMPT_CANCELLED');
        } else {
          attempt.unknown();
          return;
        }
      }
      setError(err?.response?.data?.message || 'Error al procesar la venta.');
      const code = err?.response?.data?.code;
      if (code === 'NO_CASH_SESSION' || code === 'STALE_CASH_SESSION') {
        fetchCashStatus();
      }
      // The cashier's ticket ended (drawer reopened, user deactivated, or expired): identify again.
      if (code === 'CASHIER_TICKET_EXPIRED' || code === 'CASHIER_TICKET_REQUIRED') {
        changeCashier(null);
        setCashierDialog('charge');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Why "Cobrar" can't be pressed yet, shown next to the button instead of as an error after the click.
  const missingPayment = Math.max(0, (preview?.total ?? 0) - totalReceived);
  const chargeHint: string | null =
    cart.length === 0
      ? 'Agrega productos para cobrar.'
      : !preview
        ? previewError
          ? null
          : 'Calculando el total…'
        : payments.length === 0
          ? 'Elige una forma de pago.'
          : missingPayment > 0.005
            ? `Falta cobrar $${missingPayment.toFixed(2)}.`
            : null;
  const readyToCharge = saved.ready && chargeHint === null && !submitting && !previewError;

  // F2 search, F4 cash, F9 charge. The scanner only types characters and Enter, so they never clash.
  const shortcutsRef = React.useRef<(event: KeyboardEvent) => void>(() => {});
  shortcutsRef.current = (event) => {
    if (!['F2', 'F4', 'F9'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (!canTransact || !saved.ready) return;
    event.preventDefault();
    // Not with a dialog or menu open.
    if (event.repeat || document.querySelector('.MuiModal-root:not(.MuiModal-hidden), [role="dialog"]')) return;
    if (event.key === 'F2') {
      searchRef.current?.focus();
      searchRef.current?.select();
    } else if (event.key === 'F9') {
      if (readyToCharge) handleCharge();
    } else {
      const cash = paymentMethods.find((m) => m.isActive !== false && isCash(m.name));
      if (!cash || amountDue <= 0) return;
      if (!payments.some((p) => p.paymentMethodId === cash.id)) {
        const remaining = Math.max(0, amountDue - totalReceived);
        setPayments([...payments, { key: `cash-${Date.now()}`, paymentMethodId: cash.id, receivedAmount: remaining > 0 ? remaining.toFixed(2) : '' }]);
      }
      setTimeout(() => {
        const input = document.querySelector<HTMLInputElement>('[data-cash-amount] input');
        input?.focus();
        input?.select();
      }, 0);
    }
  };
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => shortcutsRef.current(event);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const chargeLabel = submitting ? 'Procesando…' : preview ? `Cobrar $${preview.total.toFixed(2)}` : 'Cobrar';
  const totalLabel = preview ? `$${preview.total.toFixed(2)}` : cart.length ? `$${subtotal.toFixed(2)}` : '$0.00';

  return (
    <Box sx={{ flexGrow: 1, pb: { xs: canTransact ? 10 : 0, md: 0 } }}>
      <Stack spacing={{ xs: 1.5, md: 2 }}>
        <PageHeader
          title="Punto de Venta"
          actions={
            <>
              <TextField
                select
                size="small"
                label="Caja"
                value={registers.length ? registerId : ''}
                disabled={submitting}
                onChange={(e) => handleRegisterSelected(Number(e.target.value))}
                sx={{ width: { xs: '100%', sm: 240 } }}
              >
                {registers.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.name} · {r.storeName}
                  </MenuItem>
                ))}
              </TextField>
              {/* Actions of the selected drawer. The safe keeps its money between shifts: always available. */}
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ width: { xs: '100%', sm: 'auto' } }}>
                {registerId ? (
                  <Button variant="outlined" size="small" onClick={() => setSafeOpen(true)} sx={{ flex: { xs: '1 0 100%', sm: 'none' }, whiteSpace: 'nowrap' }}>
                    Caja fuerte
                  </Button>
                ) : null}
                {canTransact ? (
                  <>
                    <Button variant="outlined" size="small" onClick={() => setMovementDialogOpen(true)} sx={{ flex: 1, whiteSpace: 'nowrap' }}>
                      Entrada / salida de efectivo
                    </Button>
                    <Button variant="outlined" size="small" color="warning" onClick={() => setClosingDialogOpen(true)} sx={{ whiteSpace: 'nowrap' }}>
                      Cerrar caja
                    </Button>
                  </>
                ) : null}
              </Stack>
            </>
          }
        />
        {canTransact && status?.session ? (
          <Card variant="outlined">
            <CardContent sx={{ py: '8px !important' }}>
              <Stack direction="row" spacing={{ xs: 2, sm: 4 }} alignItems="center" flexWrap="wrap" useFlexGap>
                <Stack>
                  <Typography variant="caption" color="text.secondary">
                    Caja abierta
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    desde las {new Date(status.session.openedAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
                    {status.session.openedBy ? ` · ${status.session.openedBy}` : ''}
                  </Typography>
                </Stack>
                {status.cashInDrawer != null ? (
                  <Stack
                    onDoubleClick={() => {
                      if (status.devAdjustEnabled) setDevAdjustOpen(true);
                    }}
                    sx={{ cursor: 'default', userSelect: 'none' }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Efectivo en caja
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      ${status.cashInDrawer.toFixed(2)}
                    </Typography>
                  </Stack>
                ) : null}
                <Stack direction="row" spacing={1} alignItems="center" sx={{ ml: 'auto' }}>
                  <Stack>
                    <Typography variant="caption" color="text.secondary">
                      Cajero
                    </Typography>
                    <Typography variant="body2" fontWeight={600} color={cashier ? 'text.primary' : 'warning.main'}>
                      {cashier ? cashier.employeeName : 'Sin identificar'}
                    </Typography>
                  </Stack>
                  <Button size="small" variant={cashier ? 'text' : 'contained'} onClick={() => setCashierDialog('switch')}>
                    {cashier ? 'Cambiar' : 'Identificarme'}
                  </Button>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        ) : null}

        <UnsoldCharges charges={saved.unsold} onDismiss={saved.dismissUnsold} />

        {saved.restoreError ? (
          <Alert
            severity="error"
            action={
              <>
                <Button color="inherit" size="small" onClick={saved.retry}>
                  Reintentar
                </Button>
                <Button color="inherit" size="small" onClick={saved.discardSaved}>
                  Descartar
                </Button>
              </>
            }
          >
            No se pudo recuperar el carrito guardado. Revisa la conexión.
          </Alert>
        ) : null}

        {error ? (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}

        {!canTransact && !cashStatusLoading ? (
          <Card>
            <CardContent>
              <Stack spacing={1} alignItems="center" sx={{ py: 6 }}>
                <Typography variant="h6">
                  {status?.requiresPriorClosing ? 'Hay una caja abierta de un día anterior' : 'La caja está cerrada'}
                </Typography>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  {status?.requiresPriorClosing
                    ? 'Cierra la caja pendiente para poder registrar ventas hoy.'
                    : 'Abre la caja con el efectivo inicial para empezar a vender.'}
                </Typography>
                {!status?.requiresPriorClosing && !openingDialogOpen ? (
                  <Button variant="contained" size="large" onClick={() => setOpeningDialogOpen(true)} sx={{ mt: 1 }}>
                    Abrir caja
                  </Button>
                ) : null}
              </Stack>
            </CardContent>
          </Card>
        ) : null}

        {canTransact ? (
          <Grid container spacing={{ xs: 1.5, md: 3 }} alignItems="flex-start">
            <Grid size={{ xs: 12, md: 7, lg: 8 }}>
              <Card>
                <CardContent>
                  <Stack spacing={2}>
                    <ProductSearchField storeId={storeId} onSelect={handleAddToCart} disabled={!saved.ready} inputRef={searchRef} />
                    <Divider />
                    {saved.ready ? (
                      <CartTable lines={cart} onUpdateLine={handleUpdateLine} onRemoveLine={handleRemoveLine} onClear={handleClearCart} />
                    ) : (
                      <Stack alignItems="center" sx={{ py: 6 }}>
                        {saved.restoreError || saved.pending ? null : <CircularProgress aria-label="Recuperando el carrito" />}
                      </Stack>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            </Grid>

            <Grid ref={panelRef} size={{ xs: 12, md: 5, lg: 4 }} sx={{ position: { md: 'sticky' }, top: { md: 72 }, scrollMarginTop: 72 }}>
              {/* Visible overflow lets the footer stick to the bottom of the window. */}
              <Card sx={{ overflow: 'visible' }}>
                <Box sx={{ px: 2, pt: 1.5 }}>
                  <Typography variant="overline" color="text.secondary">
                    Total a cobrar
                  </Typography>
                  <Typography variant="h3" component="p" sx={{ fontWeight: 800, fontSize: '2.25rem' }}>
                    {totalLabel}
                  </Typography>
                  {preview && (preview.discountTotal > 0 || preview.taxTotal > 0) ? (
                    <Typography variant="caption" color="text.secondary">
                      Subtotal ${preview.subtotal.toFixed(2)}
                      {preview.discountTotal > 0 ? ` · Descuentos -$${preview.discountTotal.toFixed(2)}` : ''}
                      {preview.taxTotal > 0 ? ` · ${preview.priceIncludesTax ? 'IVA incluido' : 'IVA'} $${preview.taxTotal.toFixed(2)}` : ''}
                    </Typography>
                  ) : null}
                </Box>

                <Stack spacing={1.5} sx={{ p: 2, pt: 1.5, maxHeight: { md: 'calc(100dvh - 300px)' }, overflowY: { md: 'auto' } }}>
                  {previewError ? <Alert severity="error">{previewError}</Alert> : null}

                  <PaymentMethodsPanel methods={paymentMethods} payments={payments} onChange={setPayments} amountDue={amountDue} onMercadoPago={(methodId, amount) => setMpCharge({ methodId, amount })} onRefundMercadoPago={setMpRefund} onReleaseMercadoPago={(payment) => setConfirm({ type: 'release', payment })} />

                  <Divider />

                  <Stack direction="row" spacing={1}>
                    {couponOpen || couponCode ? null : (
                      <Button size="small" onClick={() => setCouponOpen(true)}>
                        Agregar cupón
                      </Button>
                    )}
                    {customerOpen || customer ? null : (
                      <Button size="small" onClick={() => setCustomerOpen(true)}>
                        Agregar cliente
                      </Button>
                    )}
                  </Stack>
                  {couponOpen || couponCode ? (
                    <Stack direction="row" spacing={1}>
                      <TextField
                        label="Cupón de descuento"
                        size="small"
                        autoFocus={couponOpen}
                        value={couponCode}
                        onChange={(e) => {
                          setCouponCode(e.target.value);
                          // Erasing the code removes the coupon (and keeps the field open).
                          if (!e.target.value) {
                            setAppliedCoupon('');
                            setCouponOpen(true);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleValidateCoupon();
                        }}
                        fullWidth
                      />
                      <Button variant="outlined" onClick={handleValidateCoupon} disabled={!couponCode.trim()}>
                        Aplicar
                      </Button>
                    </Stack>
                  ) : null}
                  {couponMessage ? <Alert severity={couponMessage.severity}>{couponMessage.text}</Alert> : null}
                  {customerOpen || customer ? <CustomerPicker value={customer} onChange={setCustomer} autoFocus={customerOpen} /> : null}
                </Stack>

                <Stack
                  spacing={0.5}
                  sx={{
                    position: { md: 'sticky' },
                    bottom: 0,
                    zIndex: 1,
                    px: 2,
                    py: 1.5,
                    bgcolor: 'background.paper',
                    borderTop: '1px solid var(--mui-palette-divider)',
                    borderRadius: 'inherit',
                  }}
                >
                  <Button variant="contained" size="large" onClick={handleCharge} disabled={!readyToCharge} sx={{ display: { xs: 'none', md: 'inline-flex' }, minHeight: 52, fontSize: '1.0625rem' }}>
                    {chargeLabel}
                    <Kbd>F9</Kbd>
                  </Button>
                  {chargeHint ? (
                    <Typography variant="caption" color="text.secondary" textAlign="center" role="status">
                      {chargeHint}
                    </Typography>
                  ) : null}
                </Stack>
              </Card>
            </Grid>
          </Grid>
        ) : null}
      </Stack>

      {/* Phones: total and charge always at hand. */}
      {canTransact ? (
        <Paper
          elevation={8}
          square
          sx={{
            display: { xs: 'flex', md: 'none' },
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 'appBar',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            px: 2,
            py: 1,
          }}
        >
          <Box>
            <Typography variant="caption" color="text.secondary">
              Total
            </Typography>
            <Typography variant="h6" component="p" sx={{ fontWeight: 800 }}>
              {totalLabel}
            </Typography>
          </Box>
          {readyToCharge || submitting || cart.length === 0 ? (
            <Button variant="contained" size="large" onClick={handleCharge} disabled={!readyToCharge} sx={{ minWidth: 160, minHeight: 48 }}>
              {submitting ? 'Procesando…' : 'Cobrar'}
            </Button>
          ) : (
            <Button variant="outlined" size="large" onClick={() => panelRef.current?.scrollIntoView({ behavior: 'smooth' })} sx={{ minWidth: 160, minHeight: 48 }}>
              Pagar
            </Button>
          )}
        </Paper>
      ) : null}

      <PendingSaleDialog
        pending={saved.pending}
        state={saved.pendingState}
        onRetry={saved.retryPending}
        onDiscard={saved.discardPending}
        onRecover={saved.recoverPending}
      />

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.type === 'clear' ? '¿Vaciar el carrito?' : confirm?.type === 'register' ? '¿Cambiar de caja?' : '¿Quitar el cobro sin reembolsar?'}
        confirmLabel={confirm?.type === 'clear' ? 'Vaciar carrito' : confirm?.type === 'register' ? 'Cambiar de caja' : 'Quitar sin reembolsar'}
        destructive={confirm?.type !== 'register'}
        onClose={() => setConfirm(null)}
        onConfirm={handleConfirm}
      >
        {confirm?.type === 'clear'
          ? 'Se quitarán todos los productos, el cupón, el cliente y los pagos capturados.'
          : confirm?.type === 'register'
            ? `El carrito se queda guardado en ${registerLabel} y se muestra el de la otra caja.`
            : confirm?.type === 'release'
              ? `El dinero NO se devuelve. Anota la orden ${confirm.payment.mercadoPagoOrderId} por $${confirm.payment.receivedAmount} y avisa a un administrador. Quedará un aviso en la pantalla.`
              : null}
      </ConfirmDialog>

      {registerId && cashStatus && !cashStatus.hasOpenSession && !cashStatus.requiresPriorClosing ? (
        <CashOpeningDialog
          open={openingDialogOpen && !safeOpen}
          cashRegisterId={registerId}
          registerLabel={registerLabel}
          onOpened={fetchCashStatus}
          onClose={() => setOpeningDialogOpen(false)}
        />
      ) : null}

      {registerId && cashStatus?.requiresPriorClosing && cashStatus.session ? (
        <CashClosingDialog
          open={!safeOpen}
          forced
          onOpenSafe={() => setSafeOpen(true)}
          sessionId={cashStatus.session.id}
          registerLabel={registerLabel}
          onClose={() => {}}
          onClosed={() => {
            changeCashier(null);
            fetchCashStatus();
          }}
        />
      ) : null}

      {registerId && cashStatus?.session && !cashStatus.requiresPriorClosing ? (
        <CashClosingDialog
          open={closingDialogOpen}
          sessionId={cashStatus.session.id}
          registerLabel={registerLabel}
          onClose={() => setClosingDialogOpen(false)}
          onClosed={() => {
            setClosingDialogOpen(false);
            changeCashier(null);
            fetchCashStatus();
          }}
        />
      ) : null}

      {cashStatus?.session && canTransact ? (
        <CashMovementDialog
          open={movementDialogOpen}
          sessionId={cashStatus.session.id}
          cashInDrawer={cashStatus.cashInDrawer}
          onClose={() => setMovementDialogOpen(false)}
          onSuccess={(message) => {
            setMovementDialogOpen(false);
            handleSuccessMessage(message);
            fetchCashStatus();
          }}
        />
      ) : null}

      {cashStatus?.session && canTransact && cashStatus.devAdjustEnabled ? (
        <DevAdjustmentDialog
          open={devAdjustOpen}
          sessionId={cashStatus.session.id}
          onClose={() => setDevAdjustOpen(false)}
          onDone={() => {
            setDevAdjustOpen(false);
            fetchCashStatus();
          }}
        />
      ) : null}

      {safeOpen && registerId ? (
        <CashSafeDialog
          key={`${registerId}-${user?.id}-${cashier?.employeeId}`}
          cashRegisterId={registerId}
          registerLabel={registerLabel}
          drawer={status?.requiresPriorClosing ? 'pending' : canTransact ? 'open' : 'closed'}
          cashInDrawer={status?.cashInDrawer ?? null}
          onDrawerChanged={fetchCashStatus}
          onClose={() => setSafeOpen(false)}
        />
      ) : null}

      {registerId ? (
        <CashierSwitchDialog
          open={cashierDialog !== null}
          cashRegisterId={registerId}
          amountDue={cashierDialog === 'charge' ? amountDue : undefined}
          onAuthenticated={handleCashierAuthenticated}
          onClose={() => setCashierDialog(null)}
        />
      ) : null}

      <MercadoPagoDialog
        open={mpCharge !== null}
        amount={mpCharge?.amount ?? 0}
        onClose={() => setMpCharge(null)}
        onPaid={(orderId) => {
          if (mpCharge) {
            setPayments((prev) => [
              ...prev,
              { key: `mp-${orderId}`, paymentMethodId: mpCharge.methodId, receivedAmount: mpCharge.amount.toFixed(2), mercadoPagoOrderId: orderId },
            ]);
          }
          setMpCharge(null);
        }}
      />
      <MercadoPagoRefundDialog
        open={mpRefund !== null}
        orderId={mpRefund?.mercadoPagoOrderId ?? ''}
        amount={Number.parseFloat(mpRefund?.receivedAmount ?? '0') || 0}
        onClose={() => setMpRefund(null)}
        onRefunded={() => {
          setPayments((prev) => prev.filter((p) => p.key !== mpRefund?.key));
          setMpRefund(null);
        }}
      />
      <SaleReceiptDialog open={completedSale !== null} sale={completedSale} onClose={() => setCompletedSale(null)} />

      <Snackbar
        open={toast !== null}
        autoHideDuration={5000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        sx={{ bottom: { xs: 80, md: 24 } }}
      >
        <Alert onClose={() => setToast(null)} severity="success" variant="filled" sx={{ width: '100%' }}>
          {toast}
        </Alert>
      </Snackbar>
      <Snackbar open={warning !== null} autoHideDuration={10000} onClose={(_, reason) => reason !== 'clickaway' && setWarning(null)} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
        <Alert onClose={() => setWarning(null)} severity="warning" variant="filled" sx={{ width: '100%' }}>
          {warning}
        </Alert>
      </Snackbar>
    </Box>
  );
}
