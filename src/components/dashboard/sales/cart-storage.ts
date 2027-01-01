// The Punto de Venta cart kept in the browser, per drawer and signed-in user, so it survives a reload
// or leaving the screen. Only identifiers and quantities: the server prices everything again.
// Never store passwords, PINs or cashier tickets here.
// Every access is guarded: without localStorage (or with damaged data) the cart just lives in memory.

export interface SavedLine {
  productVariantId: string;
  sku: string;
  quantity: number;
}

// A Mercado Pago charge already collected on the terminal.
export interface SavedCharge {
  methodId: number;
  orderId: string;
  amount: string;
}

export interface SavedCart {
  cartId: string;
  sessionId: number;
  lines: SavedLine[];
  coupon: string;
  customerId: number | null;
  charges: SavedCharge[];
  // Set just before POST /Sales: until the server answers, the sale may or may not exist.
  // `key` is the Idempotency-Key it was sent with; carts saved by earlier versions have none.
  sending?: { at: string; total: number; key?: string };
}

// A collected charge that no longer belongs to a cart; stays on screen until someone dismisses it.
export interface UnsoldCharge {
  orderId: string;
  amount: string;
  at: string;
}

const CART_PREFIX = 'pos-cart:';
const UNSOLD_PREFIX = 'pos-mp-unsold:';
const SOLD_KEY = 'pos-cart-sold';

export const cartKey = (userId: number, registerId: number): string => `${CART_PREFIX}${userId}:${registerId}`;
export const newCartId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full: the cart stays in memory only.
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function readCart(key: string): SavedCart | null {
  const data = readJson(key);
  if (!isObject(data) || typeof data.cartId !== 'string' || typeof data.sessionId !== 'number') return null;
  if (!Array.isArray(data.lines) || !Array.isArray(data.charges)) return null;
  const sending = data.sending;
  return {
    cartId: data.cartId,
    sessionId: data.sessionId,
    lines: (data.lines as unknown[]).filter(
      (l): l is SavedLine =>
        isObject(l) && typeof l.productVariantId === 'string' && typeof l.sku === 'string' && typeof l.quantity === 'number' && l.quantity > 0
    ),
    coupon: typeof data.coupon === 'string' ? data.coupon : '',
    customerId: typeof data.customerId === 'number' ? data.customerId : null,
    charges: (data.charges as unknown[]).filter(
      (c): c is SavedCharge => isObject(c) && typeof c.methodId === 'number' && typeof c.orderId === 'string' && typeof c.amount === 'string'
    ),
    sending:
      isObject(sending) && typeof sending.at === 'string' && typeof sending.total === 'number'
        ? { at: sending.at, total: sending.total, key: typeof sending.key === 'string' ? sending.key : undefined }
        : undefined,
  };
}

export function removeCart(key: string): void {
  writeJson(key, null);
}

// A cart that is being charged is only changed by whoever is charging it (`force`).
export function writeCart(key: string, cart: SavedCart, force = false): void {
  if (!force && (readCart(key)?.sending || wasSold(cart.cartId))) return;
  const empty = cart.lines.length === 0 && cart.charges.length === 0 && !cart.sending;
  writeJson(key, empty ? null : cart);
}

function soldIds(): string[] {
  const data = readJson(SOLD_KEY);
  return Array.isArray(data) ? data.filter((id): id is string => typeof id === 'string') : [];
}

export const wasSold = (cartId: string): boolean => soldIds().includes(cartId);

export function markSold(cartId: string): void {
  writeJson(SOLD_KEY, [...soldIds(), cartId].slice(-30));
}

export function readUnsold(registerId: number): UnsoldCharge[] {
  const data = readJson(`${UNSOLD_PREFIX}${registerId}`);
  if (!Array.isArray(data)) return [];
  return data.filter(
    (c): c is UnsoldCharge => isObject(c) && typeof c.orderId === 'string' && typeof c.amount === 'string' && typeof c.at === 'string'
  );
}

export function writeUnsold(registerId: number, charges: UnsoldCharge[]): void {
  writeJson(`${UNSOLD_PREFIX}${registerId}`, charges.length > 0 ? charges : null);
}

export function addUnsold(registerId: number, charges: { orderId: string; amount: string }[]): void {
  if (charges.length === 0) return;
  const known = readUnsold(registerId);
  const at = new Date().toISOString();
  writeUnsold(registerId, [
    ...known,
    ...charges.filter((c) => !known.some((k) => k.orderId === c.orderId)).map((c) => ({ orderId: c.orderId, amount: c.amount, at })),
  ]);
}

// The drawer was closed: its carts are gone, but collected charges stay visible.
export function discardRegisterCarts(registerId: number): void {
  let keys: string[] = [];
  try {
    keys = Object.keys(window.localStorage).filter((k) => k.startsWith(CART_PREFIX) && k.endsWith(`:${registerId}`));
  } catch {
    return;
  }
  for (const key of keys) {
    const cart = readCart(key);
    // One being charged right now is left for whoever is charging it (or for the warning on return).
    if (cart?.sending) continue;
    addUnsold(registerId, cart?.charges ?? []);
    removeCart(key);
  }
}
