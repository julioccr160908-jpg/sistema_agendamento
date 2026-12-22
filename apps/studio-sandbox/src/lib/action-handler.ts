import { BookingError } from '@agendamento/booking-core';
import { UnauthorizedError } from './supabase/auth';

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

/**
 * Converte exceções conhecidas em `ActionResult` padronizado,
 * preservando códigos de domínio e autenticação.
 */
export function toActionError(
  error: unknown,
  fallbackMessage = 'Erro interno',
  fallbackCode?: string,
): { ok: false; error: string; code?: string } {
  if (error instanceof UnauthorizedError) {
    return { ok: false, error: error.message, code: error.code };
  }
  if (error instanceof BookingError) {
    return { ok: false, error: error.message, code: error.code };
  }
  if (error instanceof Error) {
    return { ok: false, error: error.message, ...(fallbackCode ? { code: fallbackCode } : {}) };
  }
  return { ok: false, error: fallbackMessage, ...(fallbackCode ? { code: fallbackCode } : {}) };
}
