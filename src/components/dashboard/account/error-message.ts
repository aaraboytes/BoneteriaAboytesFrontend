import { isAxiosError } from 'axios';

/** Readable text for a failed request: the API answers `{ message }`. */
export function errorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  if (!error.response) return 'No se pudo conectar con el servidor.';
  if (error.response.status === 403) return 'No tienes permiso para hacer este cambio.';
  if (error.response.status === 429) return 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.';
  const data = error.response.data as { message?: unknown } | undefined;
  return typeof data?.message === 'string' ? data.message : fallback;
}
