/**
 * Server Actions do Painel Administrativo (`/painel`).
 *
 * Contrato de segurança:
 * - Todas as actions usam `service_role` via `getAdminClient()`.
 * - Rotas protegidas por middleware de autenticação (ver `middleware.ts`).
 * - Validação com schemas Zod compartilhados do Core.
 * - Retorno padronizado: `{ ok: true; data }` | `{ ok: false; error; code? }`.
 */
'use server';

import {
  SupabaseBookingRepo,
  createServiceSchema,
  updateServiceSchema,
  createProfessionalSchema,
  updateProfessionalSchema,
  createBusinessHourSchema,
  updateBusinessHourSchema,
  createTimeOffSchema,
  updateTimeOffSchema,
  createHolidaySchema,
  updateHolidaySchema,
  updateSettingsSchema,
  updateSiteSettingsSchema,
  type CreateServiceInput,
  type UpdateServiceInput,
  type CreateProfessionalInput,
  type UpdateProfessionalInput,
  type CreateBusinessHourInput,
  type UpdateBusinessHourInput,
  type CreateTimeOffInput,
  type UpdateTimeOffInput,
  type CreateHolidayInput,
  type UpdateHolidayInput,
  type UpdateSettingsInput,
  type UpdateSiteSettingsInput,
  type Service,
  type Professional,
  type BusinessHour,
  type TimeOff,
  type Holiday,
  type BookingSettings,
  type SiteSettings,
  type BookingWithDetails,
} from '@agendamento/booking-core';
import { z } from 'zod';
import { getAdminClient } from '../../lib/supabase/public';
import { requireAdminUser, UnauthorizedError } from '../../lib/supabase/auth';
import { toActionError, type ActionResult } from '../../lib/action-handler';

/** Helper para instanciar repo com service_role somente após validar usuário autenticado. */
async function getAuthorizedContext() {
  const user = await requireAdminUser();
  return { user, repo: new SupabaseBookingRepo(getAdminClient()) };
}

async function getAuthorizedRepo() {
  const { repo } = await getAuthorizedContext();
  return repo;
}

async function recordAuditSafely(
  repo: SupabaseBookingRepo,
  entry: Parameters<SupabaseBookingRepo['recordAuditLog']>[0],
): Promise<void> {
  try {
    await repo.recordAuditLog(entry);
  } catch (err) {
    console.error('[AUDIT_FAILURE]', {
      actor: entry.actor,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

const uuidSchema = z.string().uuid('ID inválido');

/** Helper para validar input com schema Zod. */
function validateInput<T>(schema: import('zod').ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Dados inválidos';
    throw new Error(first);
  }
  return parsed.data as T;
}

// ========================================================================
// SERVIÇOS
// ========================================================================

export async function listAllServicesAction(): Promise<ActionResult<Service[]>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.listAllServices();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao listar serviços' };
  }
}

/** Carrega tudo que a tela de profissionais precisa com uma validação de sessão. */
export async function getProfessionalsPageDataAction(): Promise<ActionResult<{ professionals: Professional[]; services: Service[] }>> {
  try {
    const repo = await getAuthorizedRepo();
    const [professionals, services] = await Promise.all([
      repo.listAllProfessionals(),
      repo.listAllServices(),
    ]);
    return { ok: true, data: { professionals, services } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao carregar profissionais' };
  }
}

export async function createServiceAction(input: CreateServiceInput): Promise<ActionResult<Service>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(createServiceSchema, input);
    const data = await repo.createService(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'create', entity: 'service', entityId: data.id });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao criar serviço', code: 'VALIDATION' };
  }
}

export async function updateServiceAction(id: string, input: UpdateServiceInput): Promise<ActionResult<Service>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    validateInput(updateServiceSchema, input);
    const data = await repo.updateService(validId, input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'service', entityId: validId });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar serviço', code: 'VALIDATION' };
  }
}

export async function deleteServiceAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.deleteService(validId);
    await recordAuditSafely(repo, { actor: user.id, action: 'delete', entity: 'service', entityId: validId });
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao remover serviço' };
  }
}

// ========================================================================
// PROFISSIONAIS
// ========================================================================

export async function listAllProfessionalsAction(): Promise<ActionResult<Professional[]>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.listAllProfessionals();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao listar profissionais' };
  }
}

export async function createProfessionalAction(input: CreateProfessionalInput): Promise<ActionResult<Professional>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(createProfessionalSchema, input);
    const data = await repo.createProfessional(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'create', entity: 'professional', entityId: data.id });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao criar profissional', code: 'VALIDATION' };
  }
}

export async function updateProfessionalAction(id: string, input: UpdateProfessionalInput): Promise<ActionResult<Professional>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    validateInput(updateProfessionalSchema, input);
    const data = await repo.updateProfessional(validId, input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'professional', entityId: validId });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar profissional', code: 'VALIDATION' };
  }
}

export async function deleteProfessionalAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.deleteProfessional(validId);
    await recordAuditSafely(repo, { actor: user.id, action: 'delete', entity: 'professional', entityId: validId });
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao remover profissional' };
  }
}

// ========================================================================
// HORÁRIOS DE FUNCIONAMENTO
// ========================================================================

function timeMinutes(value: string): number {
  const [hours = 0, minutes = 0] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function overlapsBusinessHour(a: { weekday: number; startTime: string; endTime: string; professionalId: string | null }, b: { weekday: number; startTime: string; endTime: string; professionalId: string | null }): boolean {
  if (a.weekday !== b.weekday || a.professionalId !== b.professionalId) return false;
  return timeMinutes(a.startTime) < timeMinutes(b.endTime) && timeMinutes(b.startTime) < timeMinutes(a.endTime);
}

export async function listBusinessHoursAction(professionalId?: string | null): Promise<ActionResult<BusinessHour[]>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.listBusinessHours(professionalId);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao listar horários' };
  }
}

export async function listAllBusinessHoursAction(): Promise<ActionResult<BusinessHour[]>> {
  return listBusinessHoursAction();
}

/** Dados iniciais da tela de disponibilidade com uma única validação da sessão. */
export async function getAvailabilityPageDataAction(): Promise<ActionResult<{ businessHours: BusinessHour[]; professionals: Professional[] }>> {
  try {
    const repo = await getAuthorizedRepo();
    const [businessHours, professionals] = await Promise.all([
      repo.listBusinessHours(),
      repo.listAllProfessionals(),
    ]);
    return { ok: true, data: { businessHours, professionals } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao carregar disponibilidade' };
  }
}

export async function createBusinessHourAction(input: CreateBusinessHourInput): Promise<ActionResult<BusinessHour>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(createBusinessHourSchema, input);
    const existing = await repo.listBusinessHours(input.professionalId);
    if (existing.some((hour) => overlapsBusinessHour(input, hour))) throw new Error('Este período se sobrepõe a outro horário do mesmo dia.');
    const data = await repo.createBusinessHour(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'create', entity: 'business_hour', entityId: data.id });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao criar horário', code: 'VALIDATION' };
  }
}

export async function updateBusinessHourAction(id: string, input: UpdateBusinessHourInput): Promise<ActionResult<BusinessHour>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    validateInput(updateBusinessHourSchema, input);
    const current = (await repo.listBusinessHours()).find((hour) => hour.id === validId);
    if (current) {
      const candidate = { ...current, ...input };
      const existing = await repo.listBusinessHours(candidate.professionalId);
      if (existing.some((hour) => hour.id !== validId && overlapsBusinessHour(candidate, hour))) throw new Error('Este período se sobrepõe a outro horário do mesmo dia.');
    }
    const data = await repo.updateBusinessHour(validId, input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'business_hour', entityId: validId });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar horário', code: 'VALIDATION' };
  }
}

export async function deleteBusinessHourAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.deleteBusinessHour(validId);
    await recordAuditSafely(repo, { actor: user.id, action: 'delete', entity: 'business_hour', entityId: validId });
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao remover horário' };
  }
}

// ========================================================================
// FOLGAS / AUSÊNCIAS
// ========================================================================

export async function listTimeOffsAction(professionalId?: string | null): Promise<ActionResult<TimeOff[]>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.listTimeOffs(professionalId);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao listar folgas' };
  }
}

export async function listAllTimeOffsAction(): Promise<ActionResult<TimeOff[]>> {
  return listTimeOffsAction();
}

export async function createTimeOffAction(input: CreateTimeOffInput): Promise<ActionResult<TimeOff>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(createTimeOffSchema, input);
    const data = await repo.createTimeOff(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'create', entity: 'time_off', entityId: data.id });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao criar folga', code: 'VALIDATION' };
  }
}

export async function updateTimeOffAction(id: string, input: UpdateTimeOffInput): Promise<ActionResult<TimeOff>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    validateInput(updateTimeOffSchema, input);
    const data = await repo.updateTimeOff(validId, input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'time_off', entityId: validId });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar folga', code: 'VALIDATION' };
  }
}

export async function deleteTimeOffAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.deleteTimeOff(validId);
    await recordAuditSafely(repo, { actor: user.id, action: 'delete', entity: 'time_off', entityId: validId });
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao remover folga' };
  }
}

// ========================================================================
// FERIADOS
// ========================================================================

export async function listHolidaysAction(): Promise<ActionResult<Holiday[]>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.listHolidays();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao listar feriados' };
  }
}

export async function listAllHolidaysAction(): Promise<ActionResult<Holiday[]>> {
  return listHolidaysAction();
}

export async function createHolidayAction(input: CreateHolidayInput): Promise<ActionResult<Holiday>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(createHolidaySchema, input);
    const data = await repo.createHoliday(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'create', entity: 'holiday', entityId: data.id });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao criar feriado', code: 'VALIDATION' };
  }
}

export async function updateHolidayAction(id: string, input: UpdateHolidayInput): Promise<ActionResult<Holiday>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    validateInput(updateHolidaySchema, input);
    const data = await repo.updateHoliday(validId, input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'holiday', entityId: validId });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar feriado', code: 'VALIDATION' };
  }
}

export async function deleteHolidayAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.deleteHoliday(validId);
    await recordAuditSafely(repo, { actor: user.id, action: 'delete', entity: 'holiday', entityId: validId });
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao remover feriado' };
  }
}

// ========================================================================
// CONFIGURAÇÕES
// ========================================================================

export async function getSettingsAction(): Promise<ActionResult<{ booking: BookingSettings; site: SiteSettings }>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.findAllSettings();
    if (!data) {
      return { ok: false, error: 'Configurações não encontradas' };
    }
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao carregar configurações' };
  }
}

export async function updateSettingsAction(input: UpdateSettingsInput): Promise<ActionResult<BookingSettings>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(updateSettingsSchema, input);
    const data = await repo.updateSettings(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'settings' });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar configurações', code: 'VALIDATION' };
  }
}

export async function updateSiteSettingsAction(input: UpdateSiteSettingsInput): Promise<ActionResult<SiteSettings>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    validateInput(updateSiteSettingsSchema, input);
    const data = await repo.updateSiteSettings(input);
    await recordAuditSafely(repo, { actor: user.id, action: 'update', entity: 'site_settings' });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao atualizar configurações do site', code: 'VALIDATION' };
  }
}

// ========================================================================
// AGENDAMENTOS (listagem admin)
// ========================================================================

export async function listAllBookingsAction(filters?: { status?: string }): Promise<ActionResult<BookingWithDetails[]>> {
  try {
    const repo = await getAuthorizedRepo();
    const data = await repo.listAllBookings(filters);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erro ao listar agendamentos' };
  }
}

export async function confirmBookingAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.confirmBooking(validId);
    await recordAuditSafely(repo, {
      actor: user.id,
      action: 'confirm',
      entity: 'booking',
      entityId: validId,
    });
    return { ok: true, data: undefined };
  } catch (e) {
    return toActionError(e, 'Erro ao confirmar agendamento');
  }
}

export async function cancelBookingAction(id: string): Promise<ActionResult<void>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validId = validateInput(uuidSchema, id);
    await repo.cancelBooking(validId);
    await recordAuditSafely(repo, {
      actor: user.id,
      action: 'cancel',
      entity: 'booking',
      entityId: validId,
    });
    return { ok: true, data: undefined };
  } catch (e) {
    return toActionError(e, 'Erro ao cancelar agendamento');
  }
}

// ========================================================================
// LGPD — EXPORTAÇÃO E ANONIMIZAÇÃO
// ========================================================================

const lgpdEmailSchema = z.string().trim().email('E-mail inválido').max(200);

export async function exportCustomerDataAction(email: string) {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validEmail = validateInput(lgpdEmailSchema, email);
    const records = await repo.exportCustomerDataByEmail(validEmail);
    await recordAuditSafely(repo, {
      actor: user.id,
      action: 'export_pii',
      entity: 'booking',
      payload: { recordsCount: records.length },
    });
    return { ok: true as const, data: records };
  } catch (e) {
    return toActionError(e, 'Erro ao exportar dados');
  }
}

export async function anonymizeCustomerDataAction(email: string): Promise<ActionResult<{ anonymizedCount: number }>> {
  try {
    const { user, repo } = await getAuthorizedContext();
    const validEmail = validateInput(lgpdEmailSchema, email);
    const result = await repo.anonymizeCustomerDataByEmail(validEmail);
    await recordAuditSafely(repo, {
      actor: user.id,
      action: 'anonymize_pii',
      entity: 'booking',
      payload: { anonymizedCount: result.anonymizedCount },
    });
    return { ok: true, data: result };
  } catch (e) {
    return toActionError(e, 'Erro ao anonimizar dados');
  }
}
