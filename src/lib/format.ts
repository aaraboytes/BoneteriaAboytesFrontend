// Money and dates shown to the user, always the same way (es-MX).
const moneyFormat = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const dateFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** $1,234.00 (negatives as -$1,234.00). */
export function formatMoney(value: number): string {
  return moneyFormat.format(value);
}

function toDate(value: string | Date): Date {
  // A bare YYYY-MM-DD is a local day; `new Date()` would read it as UTC and show the day before.
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
}

/** 31 dic 2026. Empty text when there is no valid date. */
export function formatDate(value: string | Date | null | undefined): string {
  const date = value ? toDate(value) : null;
  return date && !Number.isNaN(date.getTime()) ? dateFormat.format(date) : '';
}

/** 31 dic 2026, 14:30. Empty text when there is no valid date. */
export function formatDateTime(value: string | Date | null | undefined): string {
  const date = value ? toDate(value) : null;
  return date && !Number.isNaN(date.getTime()) ? dateTimeFormat.format(date) : '';
}
