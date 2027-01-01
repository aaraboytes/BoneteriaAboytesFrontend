// Types, money math and error texts of the cash safe (contract: api/CashSafes).
// Never log a failed request of the safe: its body carries the password.
import { formatMoney } from '@/lib/format';

export interface SafeDenomination {
  code: string;
  kind: 'Bill' | 'Coin';
  value: number;
}

export interface SafePiece {
  denomination: string;
  kind: 'Bill' | 'Coin';
  value: number;
  quantity: number;
}

export interface SafeMovement {
  id: number;
  type: 'Deposit' | 'Withdrawal';
  source: 'Drawer' | 'External';
  total: number;
  reason: string;
  employeeName: string | null;
  createdAt: string;
  pieces: SafePiece[];
}

export interface SafeState {
  cashRegisterName: string;
  storeName: string;
  pieces: SafePiece[];
  movements: SafeMovement[];
}

// Same limit as the server. Anything above it is a typo or a scanned barcode.
export const MAX_PIECES = 100_000;

// All sums in whole cents: 0.1 + 0.2 must never show up in a cash count.
export const toCents = (value: number): number => Math.round(value * 100);
export const subtotalCents = (piece: { value: number; quantity: number }): number => toCents(piece.value) * piece.quantity;
export const totalCents = (pieces: { value: number; quantity: number }[]): number =>
  pieces.reduce((sum, piece) => sum + subtotalCents(piece), 0);
export const formatCents = (cents: number): string => formatMoney(cents / 100);

export const valueLabel = (value: number): string => (value < 1 ? '50¢' : `$${value.toLocaleString('es-MX')}`);
/** "Billete de $20" and "Moneda de $20" are counted apart, so the kind is always part of the name. */
export const denominationLabel = (d: { kind: 'Bill' | 'Coin'; value: number }): string =>
  `${d.kind === 'Bill' ? 'Billete' : 'Moneda'} de ${valueLabel(d.value)}`;
export const breakdownText = (pieces: SafePiece[]): string =>
  pieces.map((p) => `${p.quantity} × ${denominationLabel(p).toLowerCase()}`).join(' + ');

export interface SafeFailure {
  /** No answer, or a server error: a movement may have been saved. */
  unknown: boolean;
  code?: string;
  message: string;
  retryAfterSeconds?: number;
  missing?: { denomination: string; requested: number; available: number }[];
}

export function describeFailure(error: unknown): SafeFailure {
  const response = (error as { response?: { status: number; data?: any } }).response;
  if (!response || response.status >= 500) {
    return { unknown: true, message: 'No se recibió respuesta del servidor. Revisa la conexión.' };
  }
  const { status, data } = response;
  let message: string | undefined = data?.message;
  if (!message) {
    // ASP.NET answers without { message } for permissions, the per-IP limit and malformed bodies.
    if (status === 403) message = 'No tienes permiso para hacer esto.';
    else if (status === 429) message = 'Demasiados intentos desde este equipo. Espera un minuto.';
    else message = 'No se pudo completar. Revisa los datos capturados.';
  }
  return {
    unknown: false,
    code: data?.code,
    message,
    retryAfterSeconds: data?.retryAfterSeconds,
    missing: data?.missing,
  };
}
