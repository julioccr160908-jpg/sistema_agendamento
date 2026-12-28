/**
 * Repositórios Supabase do Core.
 *
 * O client chega pronto por injeção — o Core não lê process.env nem tem credenciais.
 * O app decide qual client usar: `anon` para leitura pública, `service_role` apenas
 * em rotas server (criação de agendamento), client autenticado para o painel.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type Booking,
  type BookingRepository,
  type BookingSettings,
  type BookingWithDetails,
  type BusinessHour,
  type CreateBookingInput,
  type Holiday,
  type Professional,
  type Service,
  type SlotContext,
  type SiteSettings,
  type TimeOff,
  type UpdateSiteSettingsInput,
  BookingError,
  businessDayUtcBounds,
  utcToZonedDate,
} from '../index';
import { hexColorSchema, updateSiteSettingsSchema } from '../validation';

const THEME_COLOR_FIELDS = [
  'primaryColor', 'secondaryColor', 'accentColor', 'backgroundColor', 'foregroundColor', 'surfaceColor',
] as const;

// Preserve the legacy handling of other site settings when updating a theme.
const themeUpdateSchema = updateSiteSettingsSchema.pick({
  primaryColor: true,
  secondaryColor: true,
  accentColor: true,
  backgroundColor: true,
  foregroundColor: true,
  surfaceColor: true,
  themeMode: true,
});

const SETTINGS_SELECT_FULL =
  'timezone, slot_granularity_min, min_lead_time_hours, max_advance_days, buffer_min, show_prices, company_name, contact_phone, contact_email, address, maps_url, primary_color, secondary_color, accent_color, background_color, foreground_color, surface_color, logo_url, theme_mode';
const SETTINGS_SELECT_LEGACY_APPEARANCE =
  'timezone, slot_granularity_min, min_lead_time_hours, max_advance_days, buffer_min, show_prices, company_name, contact_phone, contact_email, address, maps_url, primary_color, secondary_color, logo_url, theme_mode';
const SETTINGS_SELECT_LEGACY_CORE =
  'timezone, slot_granularity_min, min_lead_time_hours, max_advance_days, buffer_min, show_prices, company_name, contact_phone, contact_email, address';
const SITE_SELECT_FULL =
  'company_name, contact_phone, contact_email, address, maps_url, primary_color, secondary_color, accent_color, background_color, foreground_color, surface_color, logo_url, theme_mode';
const SITE_SELECT_LEGACY_APPEARANCE =
  'company_name, contact_phone, contact_email, address, maps_url, primary_color, secondary_color, logo_url, theme_mode';
const SITE_SELECT_LEGACY_CORE = 'company_name, contact_phone, contact_email, address';

function isMissingSettingsColumn(error: { message?: string; code?: string } | null): boolean {
  return Boolean(
    error &&
      (/column .* does not exist/i.test(error.message ?? '') ||
        /could not find the .+ column .+ schema cache/i.test(error.message ?? '') ||
        error.code === 'PGRST204'),
  );
}

function mapSiteSettings(data: any): SiteSettings {
  return {
    companyName: data.company_name ?? 'Minha Empresa',
    contactPhone: data.contact_phone ?? null,
    contactEmail: data.contact_email ?? null,
    address: data.address ?? null,
    mapsUrl: data.maps_url ?? null,
    primaryColor: data.primary_color ?? null,
    secondaryColor: data.secondary_color ?? null,
    accentColor: data.accent_color ?? null,
    backgroundColor: data.background_color ?? null,
    foregroundColor: data.foreground_color ?? null,
    surfaceColor: data.surface_color ?? null,
    logoUrl: data.logo_url ?? null,
    themeMode:
      data.theme_mode === 'dark' ? 'dark' : data.theme_mode === 'light' ? 'light' : null,
  };
}

// Tipos de entrada para mutações admin
export interface CreateServiceInput {
  name: string;
  description: string | null;
  durationMin: number;
  priceCents: number | null;
  active: boolean;
  sortOrder: number;
}

export interface UpdateServiceInput {
  name?: string;
  description?: string | null;
  durationMin?: number;
  priceCents?: number | null;
  active?: boolean;
  sortOrder?: number;
}

export interface CreateProfessionalInput {
  name: string;
  slug: string;
  bio: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
  sortOrder: number;
  serviceIds: string[];
}

export interface UpdateProfessionalInput {
  name?: string;
  slug?: string;
  bio?: string | null;
  email?: string | null;
  phone?: string | null;
  active?: boolean;
  sortOrder?: number;
  serviceIds?: string[];
}

export interface CreateBusinessHourInput {
  professionalId: string | null;
  weekday: number;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface UpdateBusinessHourInput {
  professionalId?: string | null;
  weekday?: number;
  startTime?: string;
  endTime?: string;
  breakStart?: string | null;
  breakEnd?: string | null;
}

export interface CreateTimeOffInput {
  professionalId: string | null;
  startsAt: string;
  endsAt: string;
}

export interface UpdateTimeOffInput {
  startsAt?: string;
  endsAt?: string;
}

export interface CreateHolidayInput {
  date: string;
  name: string;
  recurringYearly: boolean;
}

export interface UpdateHolidayInput {
  date?: string;
  name?: string;
  recurringYearly?: boolean;
}

export interface UpdateSettingsInput {
  timezone?: string;
  slotGranularityMin?: number;
  minLeadTimeHours?: number;
  maxAdvanceDays?: number;
  bufferMin?: number;
  showPrices?: boolean;
}

/** Linha crua do Supabase (snake_case) → tipos do Core (camelCase). */
// (mapeamentos inline nos métodos, para manter tudo visível num arquivo só)

export interface BookingCoreRepo {
  /** Serviços ativos, ordenados (área pública). */
  listActiveServices(): Promise<Service[]>;
  /** Profissionais ativos que atendem um serviço (área pública). */
  listActiveProfessionalsForService(serviceId: string): Promise<Professional[]>;
  /** Dados completos para o cálculo de slots de um dia (fuso incluído, vindo de settings). */
  loadSlotContext(params: {
    date: string;
    professionalId: string | null;
  }): Promise<Omit<
    SlotContext,
    'now' | 'serviceDurationMin' | 'slotGranularityMin' | 'bufferMin' | 'minLeadTimeHours' | 'maxAdvanceDays'
  >>;
  /** Busca settings singleton. */
  findSettings(): Promise<BookingSettings | null>;
  /** Busca todas as configurações (BookingSettings + SiteSettings) para o painel. */
  findAllSettings(): Promise<{ booking: BookingSettings; site: SiteSettings } | null>;
  insertBookingWithConflictCheck(input: {
    serviceId: string;
    professionalId: string | null;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    startsAtUtc: string;
    endsAtUtc: string;
    notes: string | null;
    durationMin: number;
  }): Promise<{ ok: true; booking: Booking } | { ok: false; code: 'SLOT_TAKEN' | 'ERROR'; message: string }>;

  // ========== Métodos Admin (requerem service_role) ==========

  /** Lista todos os serviços (inclui inativos) para o painel. */
  listAllServices(): Promise<Service[]>;
  /** Busca um serviço por ID (inclui inativos). */
  findServiceById(id: string): Promise<Service | null>;
  /** Cria um novo serviço. */
  createService(input: CreateServiceInput): Promise<Service>;
  /** Atualiza um serviço existente. */
  updateService(id: string, input: UpdateServiceInput): Promise<Service>;
  /** Remove um serviço (soft delete via active=false). */
  deleteService(id: string): Promise<void>;

  /** Lista todos os profissionais (inclui inativos) para o painel. */
  listAllProfessionals(): Promise<Professional[]>;
  /** Busca um profissional por ID (inclui inativos). */
  findProfessionalByIdFull(id: string): Promise<Professional | null>;
  /** Cria um novo profissional com seus serviços. */
  createProfessional(input: CreateProfessionalInput): Promise<Professional>;
  /** Atualiza um profissional existente. */
  updateProfessional(id: string, input: UpdateProfessionalInput): Promise<Professional>;
  /** Remove um profissional (soft delete via active=false). */
  deleteProfessional(id: string): Promise<void>;

  /** Lista horários de funcionamento (pode filtrar por professionalId). */
  listBusinessHours(professionalId?: string | null): Promise<BusinessHour[]>;
  /** Cria horário de funcionamento. */
  createBusinessHour(input: CreateBusinessHourInput): Promise<BusinessHour>;
  /** Atualiza horário de funcionamento. */
  updateBusinessHour(id: string, input: UpdateBusinessHourInput): Promise<BusinessHour>;
  /** Remove horário de funcionamento. */
  deleteBusinessHour(id: string): Promise<void>;

  /** Lista folgas/ausências (pode filtrar por professionalId). */
  listTimeOffs(professionalId?: string | null): Promise<TimeOff[]>;
  /** Cria folga/ausência. */
  createTimeOff(input: CreateTimeOffInput): Promise<TimeOff>;
  /** Atualiza folga/ausência. */
  updateTimeOff(id: string, input: UpdateTimeOffInput): Promise<TimeOff>;
  /** Remove folga/ausência. */
  deleteTimeOff(id: string): Promise<void>;

  /** Lista feriados. */
  listHolidays(): Promise<Holiday[]>;
  /** Cria feriado. */
  createHoliday(input: CreateHolidayInput): Promise<Holiday>;
  /** Atualiza feriado. */
  updateHoliday(id: string, input: UpdateHolidayInput): Promise<Holiday>;
  /** Remove feriado. */
  deleteHoliday(id: string): Promise<void>;

  /** Atualiza configurações globais de agendamento (BookingSettings). */
  updateSettings(input: UpdateSettingsInput): Promise<BookingSettings>;
  /** Atualiza configurações de identidade/contato do site (SiteSettings). */
  updateSiteSettings(input: UpdateSiteSettingsInput): Promise<SiteSettings>;

  // ========== Métodos Admin - Agendamentos ==========

  /** Lista todos os agendamentos com detalhes (para o painel). */
  listAllBookings(filters?: { status?: string }): Promise<BookingWithDetails[]>;
  /** Confirma um agendamento (pending -> confirmed). */
  confirmBooking(id: string): Promise<void>;
  /** Cancela um agendamento (qualquer status -> cancelled). */
  cancelBooking(id: string): Promise<void>;
}

export class SupabaseBookingRepo implements BookingCoreRepo, BookingRepository {
  constructor(private readonly client: SupabaseClient) {}

  async listActiveServices(): Promise<Service[]> {
    const { data, error } = await this.client
      .from('services')
      .select('id, name, description, duration_min, price_cents, active, sort_order')
      .eq('active', true)
      .order('sort_order');
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      durationMin: r.duration_min,
      priceCents: r.price_cents,
      active: r.active,
      sortOrder: r.sort_order,
    }));
  }

  async listActiveProfessionalsForService(serviceId: string): Promise<Professional[]> {
    const { data, error } = await this.client
      .from('professional_services')
      .select('professional:professionals!inner(id, name, slug, bio, email, phone, active, sort_order)')
      .eq('service_id', serviceId)
      .eq('professionals.active', true)
      .order('sort_order', { referencedTable: 'professionals', ascending: true });
    if (error) throw error;
    return (data ?? []).map((r) => {
      const p = r.professional as unknown as Professional;
      return p;
    });
  }

  async loadSlotContext(params: {
    date: string;
    professionalId: string | null;
  }): Promise<Omit<
    SlotContext,
    'now' | 'serviceDurationMin' | 'slotGranularityMin' | 'bufferMin' | 'minLeadTimeHours' | 'maxAdvanceDays'
  >> {
    const settings = await this.findSettings();
    const tz = settings?.timezone ?? 'America/Sao_Paulo';
    const bounds = businessDayUtcBounds(params.date, tz);

    const [bhRes, holidayRes, timeOffRes, bookingRes] = await Promise.all([
      this.client
        .from('business_hours')
        .select('id, professional_id, weekday, start_time, end_time, break_start, break_end')
        .or(
          params.professionalId
            ? `professional_id.is.null,professional_id.eq.${params.professionalId}`
            : 'professional_id.is.null',
        ),
      this.client.from('holidays').select('id, date, name, recurring_yearly'),
      this.client
        .from('time_offs')
        .select('id, professional_id, starts_at, ends_at')
        .or(
          params.professionalId
            ? `professional_id.is.null,professional_id.eq.${params.professionalId}`
            : 'professional_id.is.null',
        )
        .gte('ends_at', bounds.fromUtcIso)
        .lte('starts_at', bounds.toUtcIso),
      this.client
        .from('bookings')
        .select('id, service_id, professional_id, starts_at, ends_at, status')
        .neq('status', 'cancelled')
        .or(
          params.professionalId
            ? `professional_id.is.null,professional_id.eq.${params.professionalId}`
            : 'professional_id.is.null',
        )
        .gte('starts_at', bounds.fromUtcIso)
        .lte('starts_at', bounds.toUtcIso),
    ]);
    if (bhRes.error) throw bhRes.error;
    if (holidayRes.error) throw holidayRes.error;
    if (timeOffRes.error) throw timeOffRes.error;
    if (bookingRes.error) throw bookingRes.error;

    return {
      date: params.date,
      timezone: settings?.timezone ?? 'America/Sao_Paulo',
      businessHours: (bhRes.data ?? []).map((r) => ({
        id: r.id,
        professionalId: r.professional_id,
        weekday: r.weekday,
        startTime: r.start_time,
        endTime: r.end_time,
        breakStart: r.break_start,
        breakEnd: r.break_end,
      })) as BusinessHour[],
      holidays: (holidayRes.data ?? []).map((r) => ({
        id: r.id,
        date: r.date,
        name: r.name,
        recurringYearly: r.recurring_yearly,
      })) as Holiday[],
      timeOffs: (timeOffRes.data ?? []).map((r) => ({
        id: r.id,
        professionalId: r.professional_id,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        reason: null,
      })) as TimeOff[],
      existingBookings: (bookingRes.data ?? []).map((r) => ({
        id: r.id,
        serviceId: r.service_id,
        professionalId: r.professional_id,
        customerName: '',
        customerPhone: '',
        customerEmail: null,
        startsAtUtc: r.starts_at,
        endsAtUtc: r.ends_at,
        status: r.status,
        notes: null,
        createdAtUtc: '',
      })) as Booking[],
    };
  }

  async findSettings(): Promise<BookingSettings | null> {
    const { data, error } = await this.client
      .from('settings')
      .select('timezone, slot_granularity_min, min_lead_time_hours, max_advance_days, buffer_min, show_prices, company_name, contact_phone, contact_email, address, maps_url, primary_color, secondary_color, logo_url, theme_mode')
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      timezone: data.timezone,
      slotGranularityMin: data.slot_granularity_min,
      minLeadTimeHours: data.min_lead_time_hours,
      maxAdvanceDays: data.max_advance_days,
      bufferMin: data.buffer_min,
      showPrices: data.show_prices,
    };
  }

  /** Busca todas as configurações (BookingSettings + SiteSettings) para o painel. */
  async findAllSettings(): Promise<{ booking: BookingSettings; site: SiteSettings } | null> {
    const read = (columns: string) =>
      this.client.from('settings').select(columns).limit(1).maybeSingle();

    let data: any;
    let error: any;
    ({ data, error } = await read(SETTINGS_SELECT_FULL));
    if (isMissingSettingsColumn(error)) {
      ({ data, error } = await read(SETTINGS_SELECT_LEGACY_APPEARANCE));
      if (isMissingSettingsColumn(error)) {
        ({ data, error } = await read(SETTINGS_SELECT_LEGACY_CORE));
      }
    }
    if (error) throw error;
    if (!data) return null;
    return {
      booking: {
        timezone: data.timezone,
        slotGranularityMin: data.slot_granularity_min,
        minLeadTimeHours: data.min_lead_time_hours,
        maxAdvanceDays: data.max_advance_days,
        bufferMin: data.buffer_min,
        showPrices: data.show_prices,
      },
      site: mapSiteSettings(data),
    };
  }

  async findServiceById(id: string): Promise<Service | null> {
    const { data, error } = await this.client
      .from('services')
      .select('id, name, description, duration_min, price_cents, active, sort_order')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      id: data.id,
      name: data.name,
      description: data.description,
      durationMin: data.duration_min,
      priceCents: data.price_cents,
      active: data.active,
      sortOrder: data.sort_order,
    };
  }

  async findProfessionalById(id: string): Promise<{ id: string; active: boolean } | null> {
    const { data, error } = await this.client
      .from('professionals')
      .select('id, active')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { id: data.id, active: data.active };
  }

  async findBookingsForDay(
    startsAtUtc: Date,
    professionalId: string | null,
  ): Promise<Booking[]> {
    const settings = await this.findSettings();
    const tz = settings?.timezone ?? 'America/Sao_Paulo';
    const dateStr = utcToZonedDate(startsAtUtc, tz);
    const bounds = businessDayUtcBounds(dateStr, tz);

    const { data, error } = await this.client
      .from('bookings')
      .select('id, service_id, professional_id, customer_name, customer_phone, customer_email, starts_at, ends_at, status, notes, created_at')
      .neq('status', 'cancelled')
      .or(
        professionalId
          ? `professional_id.is.null,professional_id.eq.${professionalId}`
          : 'professional_id.is.null',
      )
      .gte('starts_at', bounds.fromUtcIso)
      .lte('starts_at', bounds.toUtcIso);

    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      serviceId: r.service_id,
      professionalId: r.professional_id,
      customerName: r.customer_name ?? '',
      customerPhone: r.customer_phone ?? '',
      customerEmail: r.customer_email ?? null,
      startsAtUtc: r.starts_at,
      endsAtUtc: r.ends_at,
      status: r.status as Booking['status'],
      notes: r.notes ?? null,
      createdAtUtc: r.created_at ?? '',
    }));
  }

  async findTimeOffsForDay(
    startsAtUtc: Date,
    professionalId: string | null,
  ): Promise<{ startsAt: string; endsAt: string; professionalId: string | null }[]> {
    const settings = await this.findSettings();
    const tz = settings?.timezone ?? 'America/Sao_Paulo';
    const dateStr = utcToZonedDate(startsAtUtc, tz);
    const bounds = businessDayUtcBounds(dateStr, tz);

    const { data, error } = await this.client
      .from('time_offs')
      .select('starts_at, ends_at, professional_id')
      .or(
        professionalId
          ? `professional_id.is.null,professional_id.eq.${professionalId}`
          : 'professional_id.is.null',
      )
      .gte('ends_at', bounds.fromUtcIso)
      .lte('starts_at', bounds.toUtcIso);

    if (error) throw error;
    return (data ?? []).map((r) => ({
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      professionalId: r.professional_id,
    }));
  }

  async findHolidaysForDay(date: string): Promise<{ date: string; recurringYearly: boolean }[]> {
    const { data, error } = await this.client
      .from('holidays')
      .select('date, recurring_yearly');
    if (error) throw error;
    const mmdd = date.slice(5);
    return (data ?? [])
      .filter((h) => h.date === date || (h.recurring_yearly && h.date.slice(5) === mmdd))
      .map((h) => ({ date: h.date, recurringYearly: h.recurring_yearly }));
  }

  async insertBooking(input: CreateBookingInput, endsAtUtc: Date): Promise<Booking> {
    const service = await this.findServiceById(input.serviceId);
    const durationMin = service?.durationMin ?? 30;
    const res = await this.insertBookingWithConflictCheck({
      ...input,
      endsAtUtc: endsAtUtc.toISOString(),
      durationMin,
    });
    if (!res.ok) {
      if (res.code === 'SLOT_TAKEN') {
        throw new BookingError('SLOT_TAKEN', res.message);
      }
      throw new Error(res.message);
    }
    return res.booking;
  }

  /**
   * Insert com verificação final. Em produção com Supabase, a defesa primária contra
   * corrida é a constraint EXCLUDE no banco (migration 0001); o `insertBookingWithConflictCheck`
   * aqui verifica de novo e interpreta o erro de constraint (23P01) como SLOT_TAKEN.
   */
  async insertBookingWithConflictCheck(input: {
    serviceId: string;
    professionalId: string | null;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    startsAtUtc: string;
    endsAtUtc: string;
    notes: string | null;
    durationMin: number;
  }): Promise<{ ok: true; booking: Booking } | { ok: false; code: 'SLOT_TAKEN' | 'ERROR'; message: string }> {
    // Verificação pré-insert (barata) — reduz tentativas inúteis de insert.
    const startsAt = new Date(input.startsAtUtc);
    const sameDay = await this.findBookingsForRange(
      startsAt,
      input.professionalId,
      input.durationMin,
    );
    const conflicts = sameDay.some(
      (b) =>
        new Date(b.startsAtUtc) < new Date(input.endsAtUtc) &&
        new Date(input.startsAtUtc) < new Date(b.endsAtUtc),
    );
    if (conflicts) {
      return { ok: false, code: 'SLOT_TAKEN', message: 'Horário acabou de ser reservado.' };
    }

    const { data, error } = await this.client
      .from('bookings')
      .insert({
        service_id: input.serviceId,
        professional_id: input.professionalId,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        customer_email: input.customerEmail,
        starts_at: input.startsAtUtc,
        ends_at: input.endsAtUtc,
        status: 'pending',
        notes: input.notes,
      })
      .select('id, service_id, professional_id, customer_name, customer_phone, customer_email, starts_at, ends_at, status, notes, created_at')
      .single();

    if (error) {
      // 23P01 = exclusion_constraint_violation → conflito real pego pelo banco.
      if (error.code === '23P01') {
        return { ok: false, code: 'SLOT_TAKEN', message: 'Horário acabou de ser reservado.' };
      }
      return { ok: false, code: 'ERROR', message: error.message };
    }

    const r = data as Record<string, string | null>;
    const req = (k: string): string => {
      const v = r[k];
      if (typeof v !== 'string') throw new Error(`Resposta do Supabase sem campo obrigatório "${k}".`);
      return v;
    };
    const opt = (k: string): string | null => {
      const v = r[k];
      return typeof v === 'string' ? v : null;
    };
    return {
      ok: true,
      booking: {
        id: req('id'),
        serviceId: req('service_id'),
        professionalId: opt('professional_id'),
        customerName: req('customer_name'),
        customerPhone: req('customer_phone'),
        customerEmail: opt('customer_email'),
        startsAtUtc: req('starts_at'),
        endsAtUtc: req('ends_at'),
        status: req('status') as Booking['status'],
        notes: opt('notes'),
        createdAtUtc: opt('created_at') ?? '',
      },
    };
  }

  private async findBookingsForRange(
    startsAt: Date,
    professionalId: string | null,
    durationMin: number,
  ): Promise<Booking[]> {
    const from = new Date(startsAt.getTime() - 24 * 3_600_000).toISOString();
    const to = new Date(startsAt.getTime() + 24 * 3_600_000).toISOString();
    const { data, error } = await this.client
      .from('bookings')
      .select('id, starts_at, ends_at, professional_id, service_id, status')
      .neq('status', 'cancelled')
      .or(
        professionalId
          ? `professional_id.is.null,professional_id.eq.${professionalId}`
          : 'professional_id.is.null',
      )
      .gte('starts_at', from)
      .lte('starts_at', to);
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      serviceId: r.service_id,
      professionalId: r.professional_id,
      customerName: '',
      customerPhone: '',
      customerEmail: null,
      startsAtUtc: r.starts_at,
      endsAtUtc: r.ends_at,
      status: r.status,
      notes: null,
      createdAtUtc: '',
    }));
  }

  // ========== Implementações Admin ==========

  async listAllServices(): Promise<Service[]> {
    const { data, error } = await this.client
      .from('services')
      .select('id, name, description, duration_min, price_cents, active, sort_order')
      .order('sort_order');
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      durationMin: r.duration_min,
      priceCents: r.price_cents,
      active: r.active,
      sortOrder: r.sort_order,
    }));
  }

  async createService(input: CreateServiceInput): Promise<Service> {
    const { data, error } = await this.client
      .from('services')
      .insert({
        name: input.name,
        description: input.description,
        duration_min: input.durationMin,
        price_cents: input.priceCents,
        active: input.active,
        sort_order: input.sortOrder,
      })
      .select('id, name, description, duration_min, price_cents, active, sort_order')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      name: data.name,
      description: data.description,
      durationMin: data.duration_min,
      priceCents: data.price_cents,
      active: data.active,
      sortOrder: data.sort_order,
    };
  }

  async updateService(id: string, input: UpdateServiceInput): Promise<Service> {
    const updates: Record<string, unknown> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.description !== undefined) updates.description = input.description;
    if (input.durationMin !== undefined) updates.duration_min = input.durationMin;
    if (input.priceCents !== undefined) updates.price_cents = input.priceCents;
    if (input.active !== undefined) updates.active = input.active;
    if (input.sortOrder !== undefined) updates.sort_order = input.sortOrder;

    const { data, error } = await this.client
      .from('services')
      .update(updates)
      .eq('id', id)
      .select('id, name, description, duration_min, price_cents, active, sort_order')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      name: data.name,
      description: data.description,
      durationMin: data.duration_min,
      priceCents: data.price_cents,
      active: data.active,
      sortOrder: data.sort_order,
    };
  }

  async deleteService(id: string): Promise<void> {
    const { error } = await this.client.from('services').update({ active: false }).eq('id', id);
    if (error) throw error;
  }

  async listAllProfessionals(): Promise<Professional[]> {
    const { data, error } = await this.client
      .from('professionals')
      .select('id, name, slug, bio, email, phone, active, sort_order')
      .order('sort_order');
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      bio: r.bio,
      email: r.email,
      phone: r.phone,
      active: r.active,
      sortOrder: r.sort_order,
    }));
  }

  async findProfessionalByIdFull(id: string): Promise<Professional | null> {
    const { data, error } = await this.client
      .from('professionals')
      .select('id, name, slug, bio, email, phone, active, sort_order')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      id: data.id,
      name: data.name,
      slug: data.slug,
      bio: data.bio,
      email: data.email,
      phone: data.phone,
      active: data.active,
      sortOrder: data.sort_order,
    };
  }

  async createProfessional(input: CreateProfessionalInput): Promise<Professional> {
    const { serviceIds, ...profData } = input;
    const { data: prof, error: profError } = await this.client
      .from('professionals')
      .insert({
        name: profData.name,
        slug: profData.slug,
        bio: profData.bio,
        email: profData.email,
        phone: profData.phone,
        active: profData.active,
        sort_order: profData.sortOrder,
      })
      .select('id, name, slug, bio, email, phone, active, sort_order')
      .single();
    if (profError) throw profError;

    if (serviceIds.length > 0) {
      const { error: linkError } = await this.client.from('professional_services').insert(
        serviceIds.map((serviceId) => ({
          professional_id: prof.id,
          service_id: serviceId,
        }))
      );
      if (linkError) throw linkError;
    }

    return {
      id: prof.id,
      name: prof.name,
      slug: prof.slug,
      bio: prof.bio,
      email: prof.email,
      phone: prof.phone,
      active: prof.active,
      sortOrder: prof.sort_order,
    };
  }

  async updateProfessional(id: string, input: UpdateProfessionalInput): Promise<Professional> {
    const { serviceIds, ...profData } = input;
    const updates: Record<string, unknown> = {};
    if (profData.name !== undefined) updates.name = profData.name;
    if (profData.slug !== undefined) updates.slug = profData.slug;
    if (profData.bio !== undefined) updates.bio = profData.bio;
    if (profData.email !== undefined) updates.email = profData.email;
    if (profData.phone !== undefined) updates.phone = profData.phone;
    if (profData.active !== undefined) updates.active = profData.active;
    if (profData.sortOrder !== undefined) updates.sort_order = profData.sortOrder;

    if (Object.keys(updates).length > 0) {
      const { error } = await this.client.from('professionals').update(updates).eq('id', id);
      if (error) throw error;
    }

    if (serviceIds !== undefined) {
      const { error: delError } = await this.client.from('professional_services').delete().eq('professional_id', id);
      if (delError) throw delError;
      if (serviceIds.length > 0) {
        const { error: insError } = await this.client.from('professional_services').insert(
          serviceIds.map((serviceId) => ({ professional_id: id, service_id: serviceId }))
        );
        if (insError) throw insError;
      }
    }

    const { data, error } = await this.client
      .from('professionals')
      .select('id, name, slug, bio, email, phone, active, sort_order')
      .eq('id', id)
      .single();
    if (error) throw error;
    return {
      id: data.id,
      name: data.name,
      slug: data.slug,
      bio: data.bio,
      email: data.email,
      phone: data.phone,
      active: data.active,
      sortOrder: data.sort_order,
    };
  }

  async deleteProfessional(id: string): Promise<void> {
    const { error } = await this.client.from('professionals').update({ active: false }).eq('id', id);
    if (error) throw error;
  }

  async listBusinessHours(professionalId?: string | null): Promise<BusinessHour[]> {
    let query = this.client
      .from('business_hours')
      .select('id, professional_id, weekday, start_time, end_time, break_start, break_end')
      .order('weekday')
      .order('start_time');

    if (professionalId !== undefined) {
      query = query.or(
        professionalId
          ? `professional_id.is.null,professional_id.eq.${professionalId}`
          : 'professional_id.is.null',
      );
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      professionalId: r.professional_id,
      weekday: r.weekday,
      startTime: r.start_time,
      endTime: r.end_time,
      breakStart: r.break_start,
      breakEnd: r.break_end,
    }));
  }

  async createBusinessHour(input: CreateBusinessHourInput): Promise<BusinessHour> {
    const { data, error } = await this.client
      .from('business_hours')
      .insert({
        professional_id: input.professionalId,
        weekday: input.weekday,
        start_time: input.startTime,
        end_time: input.endTime,
        break_start: input.breakStart,
        break_end: input.breakEnd,
      })
      .select('id, professional_id, weekday, start_time, end_time, break_start, break_end')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      professionalId: data.professional_id,
      weekday: data.weekday,
      startTime: data.start_time,
      endTime: data.end_time,
      breakStart: data.break_start,
      breakEnd: data.break_end,
    };
  }

  async updateBusinessHour(id: string, input: UpdateBusinessHourInput): Promise<BusinessHour> {
    const updates: Record<string, unknown> = {};
    if (input.professionalId !== undefined) updates.professional_id = input.professionalId;
    if (input.weekday !== undefined) updates.weekday = input.weekday;
    if (input.startTime !== undefined) updates.start_time = input.startTime;
    if (input.endTime !== undefined) updates.end_time = input.endTime;
    if (input.breakStart !== undefined) updates.break_start = input.breakStart;
    if (input.breakEnd !== undefined) updates.break_end = input.breakEnd;

    const { data, error } = await this.client
      .from('business_hours')
      .update(updates)
      .eq('id', id)
      .select('id, professional_id, weekday, start_time, end_time, break_start, break_end')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      professionalId: data.professional_id,
      weekday: data.weekday,
      startTime: data.start_time,
      endTime: data.end_time,
      breakStart: data.break_start,
      breakEnd: data.break_end,
    };
  }

  async deleteBusinessHour(id: string): Promise<void> {
    const { error } = await this.client.from('business_hours').delete().eq('id', id);
    if (error) throw error;
  }

  async listTimeOffs(professionalId?: string | null): Promise<TimeOff[]> {
    let query = this.client
      .from('time_offs')
      .select('id, professional_id, starts_at, ends_at')
      .order('starts_at');

    if (professionalId !== undefined) {
      query = query.or(
        professionalId
          ? `professional_id.is.null,professional_id.eq.${professionalId}`
          : 'professional_id.is.null',
      );
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      professionalId: r.professional_id,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      reason: null,
    }));
  }

  async createTimeOff(input: CreateTimeOffInput): Promise<TimeOff> {
    const { data, error } = await this.client
      .from('time_offs')
      .insert({
        professional_id: input.professionalId,
        starts_at: input.startsAt,
        ends_at: input.endsAt,
      })
      .select('id, professional_id, starts_at, ends_at')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      professionalId: data.professional_id,
      startsAt: data.starts_at,
      endsAt: data.ends_at,
      reason: null,
    };
  }

  async updateTimeOff(id: string, input: UpdateTimeOffInput): Promise<TimeOff> {
    const updates: Record<string, unknown> = {};
    if (input.startsAt !== undefined) updates.starts_at = input.startsAt;
    if (input.endsAt !== undefined) updates.ends_at = input.endsAt;

    const { data, error } = await this.client
      .from('time_offs')
      .update(updates)
      .eq('id', id)
      .select('id, professional_id, starts_at, ends_at')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      professionalId: data.professional_id,
      startsAt: data.starts_at,
      endsAt: data.ends_at,
      reason: null,
    };
  }

  async deleteTimeOff(id: string): Promise<void> {
    const { error } = await this.client.from('time_offs').delete().eq('id', id);
    if (error) throw error;
  }

  async listHolidays(): Promise<Holiday[]> {
    const { data, error } = await this.client
      .from('holidays')
      .select('id, date, name, recurring_yearly')
      .order('date');
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      date: r.date,
      name: r.name,
      recurringYearly: r.recurring_yearly,
    }));
  }

  async createHoliday(input: CreateHolidayInput): Promise<Holiday> {
    const { data, error } = await this.client
      .from('holidays')
      .insert({
        date: input.date,
        name: input.name,
        recurring_yearly: input.recurringYearly,
      })
      .select('id, date, name, recurring_yearly')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      date: data.date,
      name: data.name,
      recurringYearly: data.recurring_yearly,
    };
  }

  async updateHoliday(id: string, input: UpdateHolidayInput): Promise<Holiday> {
    const updates: Record<string, unknown> = {};
    if (input.date !== undefined) updates.date = input.date;
    if (input.name !== undefined) updates.name = input.name;
    if (input.recurringYearly !== undefined) updates.recurring_yearly = input.recurringYearly;

    const { data, error } = await this.client
      .from('holidays')
      .update(updates)
      .eq('id', id)
      .select('id, date, name, recurring_yearly')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      date: data.date,
      name: data.name,
      recurringYearly: data.recurring_yearly,
    };
  }

  async deleteHoliday(id: string): Promise<void> {
    const { error } = await this.client.from('holidays').delete().eq('id', id);
    if (error) throw error;
  }

  async updateSettings(input: UpdateSettingsInput): Promise<BookingSettings> {
    const updates: Record<string, unknown> = {};
    if (input.timezone !== undefined) updates.timezone = input.timezone;
    if (input.slotGranularityMin !== undefined) updates.slot_granularity_min = input.slotGranularityMin;
    if (input.minLeadTimeHours !== undefined) updates.min_lead_time_hours = input.minLeadTimeHours;
    if (input.maxAdvanceDays !== undefined) updates.max_advance_days = input.maxAdvanceDays;
    if (input.bufferMin !== undefined) updates.buffer_min = input.bufferMin;
    if (input.showPrices !== undefined) updates.show_prices = input.showPrices;

    const { data, error } = await this.client
      .from('settings')
      .update(updates)
      .eq('id', 1)
      .select('timezone, slot_granularity_min, min_lead_time_hours, max_advance_days, buffer_min, show_prices')
      .single();
    if (error) throw error;
    return {
      timezone: data.timezone,
      slotGranularityMin: data.slot_granularity_min,
      minLeadTimeHours: data.min_lead_time_hours,
      maxAdvanceDays: data.max_advance_days,
      bufferMin: data.buffer_min,
      showPrices: data.show_prices,
    };
  }

  async updateSiteSettings(input: UpdateSiteSettingsInput): Promise<SiteSettings> {
    const theme = themeUpdateSchema.parse(input);
    const updates: Record<string, unknown> = {};
    if (input.companyName !== undefined) updates.company_name = input.companyName;
    if (input.contactPhone !== undefined) updates.contact_phone = input.contactPhone;
    if (input.contactEmail !== undefined) updates.contact_email = input.contactEmail;
    if (input.address !== undefined) updates.address = input.address;
    if (input.mapsUrl !== undefined) updates.maps_url = input.mapsUrl || null;
    if (theme.primaryColor !== undefined) updates.primary_color = theme.primaryColor;
    if (theme.secondaryColor !== undefined) updates.secondary_color = theme.secondaryColor;
    if (theme.accentColor !== undefined) updates.accent_color = theme.accentColor;
    if (theme.backgroundColor !== undefined) updates.background_color = theme.backgroundColor;
    if (theme.foregroundColor !== undefined) updates.foreground_color = theme.foregroundColor;
    if (theme.surfaceColor !== undefined) updates.surface_color = theme.surfaceColor;
    if (input.logoUrl !== undefined) updates.logo_url = input.logoUrl || null;
    if (theme.themeMode !== undefined) updates.theme_mode = theme.themeMode;

    if (Object.keys(updates).length === 0) {
      const current = await this.findAllSettings();
      if (!current) throw new Error('Configurações do site não encontradas');
      return current.site;
    }

    const readBack = async (columns: string) =>
      this.client.from('settings').update(updates).eq('id', 1).select(columns).maybeSingle();
    let { data, error } = await readBack(SITE_SELECT_FULL);
    const requestsNewThemeField =
      theme.accentColor !== undefined ||
      theme.backgroundColor !== undefined ||
      theme.foregroundColor !== undefined ||
      theme.surfaceColor !== undefined;

    // PostgREST rejeita a representação antes de confirmar a transação quando
    // a instalação ainda não tem 0008. Repetir o mesmo PATCH idempotente com
    // projeção legada mantém a leitura e gravação atômicas, sem corrida entre
    // uma atualização concorrente e uma consulta posterior.
    if (isMissingSettingsColumn(error) && !requestsNewThemeField) {
      ({ data, error } = await readBack(SITE_SELECT_LEGACY_APPEARANCE));
      if (isMissingSettingsColumn(error)) {
        ({ data, error } = await readBack(SITE_SELECT_LEGACY_CORE));
      }
    }
    if (error) throw error;
    if (!data) throw new Error('Linha de configurações id=1 não encontrada');

    const actual = mapSiteSettings(data);
    for (const key of THEME_COLOR_FIELDS) {
      const requested = theme[key];
      if (requested === undefined) continue;
      const stored = actual[key];
      const normalized = hexColorSchema.safeParse(stored);
      const matches = requested === null
        ? stored === null
        : normalized.success && normalized.data === requested;
      if (!matches) {
        throw new Error(`A configuração "${key}" não foi persistida. Verifique se as migrations necessárias foram aplicadas.`);
      }
    }
    if (theme.themeMode !== undefined && actual.themeMode !== theme.themeMode) {
      throw new Error('A configuração "themeMode" não foi persistida. Verifique se as migrations necessárias foram aplicadas.');
    }
    return actual;
  }

  // ========== Implementações Admin - Agendamentos ==========

  async listAllBookings(filters?: { status?: string }): Promise<BookingWithDetails[]> {
    let query = this.client
      .from('bookings')
      .select(`
        id, service_id, professional_id, customer_name, customer_phone, customer_email,
        starts_at, ends_at, status, notes, created_at,
        service:services!service_id(id, name, description, duration_min, price_cents, active, sort_order),
        professional:professionals!professional_id(id, name, slug, bio, email, phone, active, sort_order)
      `)
      .order('starts_at', { ascending: false });

    if (filters?.status) {
      query = query.eq('status', filters.status);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((r: any) => {
      const svc = Array.isArray(r.service) ? r.service[0] : r.service;
      const prof = Array.isArray(r.professional) ? r.professional[0] : r.professional;
      return {
        id: r.id,
        serviceId: r.service_id,
        professionalId: r.professional_id,
        customerName: r.customer_name ?? '',
        customerPhone: r.customer_phone ?? '',
        customerEmail: r.customer_email ?? null,
        startsAtUtc: r.starts_at,
        endsAtUtc: r.ends_at,
        status: r.status as Booking['status'],
        notes: r.notes ?? null,
        createdAtUtc: r.created_at ?? '',
        service: svc ? {
          id: svc.id,
          name: svc.name,
          description: svc.description,
          durationMin: svc.duration_min,
          priceCents: svc.price_cents,
          active: svc.active,
          sortOrder: svc.sort_order,
        } : null,
        professional: prof ? {
          id: prof.id,
          name: prof.name,
          slug: prof.slug,
          bio: prof.bio,
          email: prof.email,
          phone: prof.phone,
          active: prof.active,
          sortOrder: prof.sort_order,
        } : null,
      };
    });
  }

  async confirmBooking(id: string): Promise<void> {
    const { error } = await this.client
      .from('bookings')
      .update({ status: 'confirmed' })
      .eq('id', id);
    if (error) throw error;
  }

  async cancelBooking(id: string): Promise<void> {
    const { error } = await this.client
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', id);
    if (error) throw error;
  }

  async recordAuditLog(entry: {
    actor: string;
    action: string;
    entity: string;
    entityId?: string | null;
    payload?: Record<string, unknown> | null;
  }): Promise<void> {
    const sanitizedPayload = entry.payload
      ? Object.fromEntries(
          Object.entries(entry.payload).filter(
            ([k]) =>
              !/password|token|secret|key|customer_?email|customer_?phone|customer_?name/i.test(k),
          ),
        )
      : null;

    const { error } = await this.client.from('audit_log').insert({
      actor: entry.actor,
      action: entry.action,
      entity: entry.entity,
      entity_id: entry.entityId ?? null,
      payload: sanitizedPayload,
    });
    if (error) throw error;
  }

  async exportCustomerDataByEmail(email: string): Promise<
    {
      id: string;
      startsAtUtc: string;
      endsAtUtc: string;
      status: string;
      customerName: string;
      customerEmail: string;
      customerPhone: string | null;
      notes: string | null;
      createdAt: string;
    }[]
  > {
    const normalized = email.trim().toLowerCase();
    const { data, error } = await this.client
      .from('bookings')
      .select(
        'id, starts_at, ends_at, status, customer_name, customer_email, customer_phone, notes, created_at',
      )
      .ilike('customer_email', normalized)
      .is('anonymized_at', null)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []).map((b) => ({
      id: b.id,
      startsAtUtc: b.starts_at,
      endsAtUtc: b.ends_at,
      status: b.status,
      customerName: b.customer_name,
      customerEmail: b.customer_email,
      customerPhone: b.customer_phone,
      notes: b.notes,
      createdAt: b.created_at,
    }));
  }

  async anonymizeCustomerDataByEmail(email: string): Promise<{ anonymizedCount: number }> {
    const normalized = email.trim().toLowerCase();
    const { data, error } = await this.client
      .from('bookings')
      .update({
        customer_name: 'Titular Anonimizado',
        customer_email: 'anonimizado@lgpd.local',
        customer_phone: null,
        notes: null,
        anonymized_at: new Date().toISOString(),
      })
      .ilike('customer_email', normalized)
      .is('anonymized_at', null)
      .select('id');

    if (error) throw error;
    return { anonymizedCount: data?.length ?? 0 };
  }
}
