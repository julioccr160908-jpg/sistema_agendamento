/**
 * Server Actions da área pública `/agendar`.
 *
 * Contrato de segurança (ver docs/DECISOES.md ADR-005/006):
 * - Disponibilidade e criação rodam NO SERVIDOR. O cliente nunca calcula slots.
 * - Criação usa `service_role`: bookings/time_offs não têm policy anon (PII),
 *   e a criação revalida tudo server-side antes de inserir.
 * - `createBookingAction` aplica rate limiting por IP antes de tocar no banco.
 * - O banco é a última linha de defesa: constraint `EXCLUDE USING gist`.
 */
'use server';

import { headers } from 'next/headers';
import {
  InMemoryRateLimiter,
  SupabaseBookingRepo,
  availabilityQuerySchema,
  createBookingInputSchema,
  createBooking,
  getDaySlots,
  type AvailabilityQuery,
  type CreateBookingInput,
  type DaySlots,
  type Service,
  type Professional,
} from '@agendamento/booking-core';
import { getAdminClient } from '../../lib/supabase/public';

/** Criação: 5 agendamentos por IP a cada 10 minutos. */
const bookingRateLimiter = new InMemoryRateLimiter({ max: 5, windowMs: 10 * 60_000 });
/** Consultas de disponibilidade: 120/min por IP (proteção a abuso). */
const availabilityRateLimiter = new InMemoryRateLimiter({ max: 120, windowMs: 60_000 });

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export async function getBookingCatalog(): Promise<ActionResult<{ services: Service[] }>> {
  try {
    const repo = new SupabaseBookingRepo(getAdminClient());
    return { ok: true, data: { services: await repo.listActiveServices() } };
  } catch {
    return { ok: false, error: 'Não foi possível carregar os serviços.', code: 'CATALOG_ERROR' };
  }
}

export async function getPublicTheme(): Promise<ActionResult<{ companyName: string; primaryColor: string; secondaryColor: string; logoUrl: string | null; themeMode: 'light' | 'dark' }>> {
  try {
    const settings = await new SupabaseBookingRepo(getAdminClient()).findAllSettings();
    const mode = settings?.site.themeMode ?? 'light';
    const primary = settings?.site.primaryColor ?? '#b45309';
    const secondary = settings?.site.secondaryColor ?? '#1e293b';
    const readable = (color: string, fallback: string) => mode === 'dark' && /^#(?:0{6}|[0-3][0-9a-f]{5})$/i.test(color) ? fallback : color;
    return { ok: true, data: {
      companyName: settings?.site.companyName ?? 'Minha Empresa',
      primaryColor: readable(primary, '#f59e0b'),
      secondaryColor: readable(secondary, '#e2e8f0'),
      logoUrl: settings?.site.logoUrl ?? null,
      themeMode: mode,
    }};
  } catch {
    return { ok: true, data: { companyName: 'Minha Empresa', primaryColor: '#b45309', secondaryColor: '#1e293b', logoUrl: null, themeMode: 'light' } };
  }
}

export async function getProfessionalsForService(serviceId: string): Promise<ActionResult<Professional[]>> {
  if (!serviceId) return { ok: false, error: 'Serviço inválido.', code: 'BAD_REQUEST' };
  try {
    const repo = new SupabaseBookingRepo(getAdminClient());
    return { ok: true, data: await repo.listActiveProfessionalsForService(serviceId) };
  } catch {
    return { ok: false, error: 'Não foi possível carregar os profissionais.', code: 'CATALOG_ERROR' };
  }
}

/** Extrai o IP do cliente a partir dos headers de proxy (Vercel/Nginx). */
async function getClientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for');
  if (fwd) {
    // Primeiro IP da lista é o cliente original.
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return h.get('x-real-ip') ?? 'unknown';
}

/**
 * Disponibilidade de um dia: valida a query, aplica rate limit e calcula
 * os slots no servidor. Retorna apenas a grade derivada (labels + status),
 * nunca os dados brutos de agendamentos/ausências.
 */
export async function getAvailability(
  query: AvailabilityQuery,
): Promise<ActionResult<DaySlots>> {
  const parsed = availabilityQuerySchema.safeParse(query);
  if (!parsed.success) {
    return { ok: false, error: 'Parâmetros de disponibilidade inválidos.', code: 'BAD_REQUEST' };
  }
  const { serviceId, date } = parsed.data;
  const professionalId = parsed.data.professionalId ?? null;

  const ip = await getClientIp();
  const rl = availabilityRateLimiter.consume(ip);
  if (!rl.allowed) {
    return { ok: false, error: 'Muitas consultas. Tente novamente em instantes.', code: 'RATE_LIMITED' };
  }

  const repo = new SupabaseBookingRepo(getAdminClient());
  const result = await getDaySlots({ serviceId, professionalId, date }, repo);
  if (!result.ok) {
    return { ok: false, error: result.error.message, code: result.error.code };
  }
  return { ok: true, data: result.daySlots };
}

/**
 * Criação de agendamento: Zod → rate limit → revalidação server-side
 * (`createBooking`) → insert protegido pela constraint SQL.
 * Conflito (409-like) volta como `{ ok: false, code: 'SLOT_TAKEN' }` com
 * mensagem amigável para re-render dos slots.
 */
export async function createBookingAction(
  input: CreateBookingInput,
): Promise<ActionResult<{ bookingId: string }>> {
  const parsed = createBookingInputSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Dados inválidos';
    return { ok: false, error: first, code: 'VALIDATION' };
  }

  const ip = await getClientIp();
  const rl = bookingRateLimiter.consume(ip);
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Muitas tentativas. Aguarde ${rl.retryAfterSec} segundos e tente de novo.`,
      code: 'RATE_LIMITED',
    };
  }

  const repo = new SupabaseBookingRepo(getAdminClient());
  const result = await createBooking(parsed.data, repo);
  if (!result.ok) {
    // Mensagens já amigáveis, definidas no Core (services/booking-service.ts).
    return { ok: false, error: result.error.message, code: result.error.code };
  }
  return { ok: true, data: { bookingId: result.booking.id } };
}
