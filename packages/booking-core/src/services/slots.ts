/**
 * Cálculo de slots disponíveis — o coração do sistema.
 *
 * Puro (sem I/O): recebe dados já carregados e devolve slots. Assim é trivialmente
 * testável (Vitest) e o repositório fica responsável só por buscar os dados.
 *
 * Pipeline: expediente → pausa → feriado → ausência → agendamentos existentes
 *           → antecedência mín./máx. → granularidade.
 */
import {
  type Booking,
  type BusinessHour,
  type DaySlots,
  type Holiday,
  type Slot,
  type TimeOff,
  conflictsWithAny,
  withBuffer,
} from '../index';

/** Contexto de um dia já resolvido no fuso do negócio. */
export interface SlotContext {
  /** `YYYY-MM-DD` no fuso do negócio. */
  date: string;
  /** Fuso IANA do negócio. */
  timezone: string;
  /** Duração do serviço em minutos. */
  serviceDurationMin: number;
  /** Granularidade dos slots, em minutos (ex.: 30). */
  slotGranularityMin: number;
  /** Buffer entre agendamentos, em minutos. */
  bufferMin: number;
  /** Antecedência mínima, em horas. */
  minLeadTimeHours: number;
  /** Antecedência máxima, em dias. */
  maxAdvanceDays: number;
  /** "Agora" (injetável para testes). */
  now: Date;
  /** Expedientes do dia (empresa e/ou profissional — o mais específico vence). */
  businessHours: BusinessHour[];
  /** Feriados do negócio. */
  holidays: Holiday[];
  /** Ausências relevantes. */
  timeOffs: TimeOff[];
  /** Agendamentos ativos que ocupam o dia (status ≠ cancelled). */
  existingBookings: Booking[];
}

/** Converte "HH:MM" para minutos desde a meia-noite. */
function hhmmToMin(t: string): number {
  const [h, m] = t.split(':');
  return Number(h) * 60 + Number(m);
}

/** Minutos desde a meia-noite → "HH:MM". */
function minToHHMM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Retorna os limites UTC exatos `[startsAtUtcIso, endsAtUtcIso]` que cobrem todo
 * o dia `YYYY-MM-DD` no fuso especificado (com margem de 12h de cada lado para evitar
 * problemas de offset/DST ao consultar o banco).
 */
export function businessDayUtcBounds(date: string, timezone: string): { fromUtcIso: string; toUtcIso: string } {
  const dayStartLocal = zonedToUtc(date, 0, timezone);
  const dayEndLocal = zonedToUtc(date, 24 * 60, timezone);
  // Margem de 12h para abranger variações extremas de fuso ao fazer queries no Supabase
  const from = new Date(dayStartLocal.getTime() - 12 * 3_600_000);
  const to = new Date(dayEndLocal.getTime() + 12 * 3_600_000);
  return { fromUtcIso: from.toISOString(), toUtcIso: to.toISOString() };
}

/**
 * Converte data `YYYY-MM-DD` + minutos-do-dia (no fuso do negócio) para um instante UTC.
 * Usa `Intl` para achar o offset real do fuso naquela data (lida com DST).
 */
export function zonedToUtc(date: string, minutesOfDay: number, timezone: string): Date {
  const h = Math.floor(minutesOfDay / 60);
  const m = minutesOfDay % 60;
  const naive = new Date(
    `${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`,
  );
  const offsetMin = getTimezoneOffsetMinutes(naive, timezone);
  return new Date(naive.getTime() - offsetMin * 60_000);
}

/** Offset (em minutos) do fuso num instante: UTC − local. Ex.: -180 para UTC-3. */
export function getTimezoneOffsetMinutes(instant: Date, timezone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUTC = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
    get('second'),
  );
  return Math.round((asUTC - instant.getTime()) / 60_000);
}

/** `Date` UTC → "YYYY-MM-DD" no fuso do negócio. */
export function utcToZonedDate(instant: Date, timezone: string): string {
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return dtf.format(instant); // en-CA já produz YYYY-MM-DD
}

/** Dia da semana (0–6) de uma data de negócio, sem criar Date local. */
export function weekdayOf(date: string): number {
  const d = new Date(`${date}T12:00:00Z`); // meio-dia UTC evita viração de fuso
  return d.getUTCDay();
}

/** Feriado ativo numa data de negócio? */
export function isHoliday(date: string, holidays: Holiday[]): boolean {
  return holidays.some(
    (h) => h.date === date || (h.recurringYearly && h.date.slice(5) === date.slice(5)),
  );
}

/** Gera os slots de um dia. */
export function computeDaySlots(ctx: SlotContext): DaySlots {
  const { date, timezone, serviceDurationMin, bufferMin, now } = ctx;

  // 1. Expediente do dia — horário específico do profissional vence o da empresa.
  const weekday = weekdayOf(date) as BusinessHour['weekday'];
  const professionalHours = ctx.businessHours.filter((b) => b.weekday === weekday && b.professionalId !== null);
  const businessHours = ctx.businessHours.filter((b) => b.weekday === weekday && b.professionalId === null);
  const dayHours = professionalHours.length ? professionalHours : businessHours;
  if (!dayHours.length) {
    return { date, professionalId: null, slots: [] }; // fechado neste dia
  }

  // 2. Feriado bloqueia o dia inteiro.
  if (isHoliday(date, ctx.holidays)) {
    return { date, professionalId: null, slots: [] };
  }

  // 3. Janelas livres do expediente (expediente menos pausa).
  const windows: Array<{ from: number; to: number }> = [];
  for (const bh of dayHours) {
    const startMin = hhmmToMin(bh.startTime);
    const endMin = hhmmToMin(bh.endTime);
    if (endMin <= startMin) continue;
    if (bh.breakStart && bh.breakEnd) {
      const bs = hhmmToMin(bh.breakStart);
      const be = hhmmToMin(bh.breakEnd);
      if (startMin < bs) windows.push({ from: startMin, to: Math.min(bs, endMin) });
      if (be < endMin) windows.push({ from: Math.max(be, startMin), to: endMin });
    } else windows.push({ from: startMin, to: endMin });
  }

  // 4. Ausências (TimeOff) → intervalos UTC que intersectem o dia.
  const dayStartUtc = zonedToUtc(date, 0, timezone);
  const dayEndUtc = zonedToUtc(date, 24 * 60, timezone);
  const timeOffRanges = ctx.timeOffs
    .filter((t) => {
      const s = new Date(t.startsAt);
      const e = new Date(t.endsAt);
      return s < dayEndUtc && e > dayStartUtc;
    })
    .map((t) => ({ start: new Date(t.startsAt), end: new Date(t.endsAt) }));

  // 5. Agendamentos existentes com buffer (bloqueiam o entorno).
  const busyRanges = ctx.existingBookings.map((b) =>
    withBuffer(new Date(b.startsAtUtc), new Date(b.endsAtUtc), bufferMin),
  );

  // 6. Horizonte de antecedência.
  const minStart = new Date(now.getTime() + ctx.minLeadTimeHours * 3_600_000);
  const maxStart = new Date(now.getTime() + ctx.maxAdvanceDays * 86_400_000);

  // 7. Varre as janelas na granularidade.
  const slots: Slot[] = [];
  for (const win of windows) {
    for (let t = win.from; t + serviceDurationMin <= win.to; t += ctx.slotGranularityMin) {
      const startsAtUtc = zonedToUtc(date, t, timezone);
      const endsAtUtc = new Date(startsAtUtc.getTime() + serviceDurationMin * 60_000);

      let status: Slot['status'] = 'available';
      if (startsAtUtc < minStart || startsAtUtc > maxStart) status = 'blocked';
      else if (conflictsWithAny(startsAtUtc, endsAtUtc, busyRanges)) status = 'booked';
      else if (timeOffRanges.some((r) => conflictsWithAny(startsAtUtc, endsAtUtc, [r])))
        status = 'blocked';

      slots.push({
        startsAtUtc: startsAtUtc.toISOString(),
        label: minToHHMM(t),
        status,
      });
    }
  }

  return { date, professionalId: null, slots };
}

/** Interface simplificada para dependência do repositório em `getDaySlots`. */
export interface SlotRepository {
  findServiceById(id: string): Promise<{ id: string; durationMin: number; active: boolean } | null>;
  findProfessionalById(id: string): Promise<{ id: string; active: boolean } | null>;
  /** Profissionais ativos vinculados ao serviço — valida a combinação pedida. */
  listActiveProfessionalsForService(serviceId: string): Promise<{ id: string }[]>;
  findSettings(): Promise<{
    timezone: string;
    slotGranularityMin: number;
    bufferMin: number;
    minLeadTimeHours: number;
    maxAdvanceDays: number;
  } | null>;
  loadSlotContext(params: {
    date: string;
    professionalId: string | null;
  }): Promise<Omit<SlotContext, 'now' | 'serviceDurationMin' | 'slotGranularityMin' | 'bufferMin' | 'minLeadTimeHours' | 'maxAdvanceDays'>>;
}

export type GetDaySlotsResult =
  | { ok: true; daySlots: DaySlots }
  | { ok: false; error: { code: 'SERVICE_INACTIVE' | 'PROFESSIONAL_INACTIVE' | 'NOT_FOUND'; message: string } };

/**
 * Orquestrador que busca os dados no repositório e calcula a grade de slots do dia.
 */
export async function getDaySlots(
  params: {
    serviceId: string;
    professionalId: string | null;
    date: string;
    now?: Date;
  },
  repo: SlotRepository,
): Promise<GetDaySlotsResult> {
  const service = await repo.findServiceById(params.serviceId);
  if (!service || !service.active) {
    return {
      ok: false,
      error: { code: 'SERVICE_INACTIVE', message: 'Serviço indisponível ou inexistente.' },
    };
  }

  if (params.professionalId) {
    const prof = await repo.findProfessionalById(params.professionalId);
    if (!prof || !prof.active) {
      return {
        ok: false,
        error: { code: 'PROFESSIONAL_INACTIVE', message: 'Profissional indisponível ou inexistente.' },
      };
    }
    // O profissional precisa atender este serviço (vinculação professional_services).
    const linked = await repo.listActiveProfessionalsForService(params.serviceId);
    if (!linked.some((p) => p.id === params.professionalId)) {
      return {
        ok: false,
        error: {
          code: 'PROFESSIONAL_INACTIVE',
          message: 'Profissional não atende este serviço.',
        },
      };
    }
  }

  const settings = await repo.findSettings();
  const timezone = settings?.timezone ?? 'America/Sao_Paulo';
  const slotGranularityMin = settings?.slotGranularityMin ?? 30;
  const bufferMin = settings?.bufferMin ?? 0;
  const minLeadTimeHours = settings?.minLeadTimeHours ?? 1;
  const maxAdvanceDays = settings?.maxAdvanceDays ?? 60;

  const partialCtx = await repo.loadSlotContext({
    date: params.date,
    professionalId: params.professionalId,
  });

  const fullCtx: SlotContext = {
    ...partialCtx,
    date: params.date,
    timezone,
    serviceDurationMin: service.durationMin,
    slotGranularityMin,
    bufferMin,
    minLeadTimeHours,
    maxAdvanceDays,
    now: params.now ?? new Date(),
  };

  const computed = computeDaySlots(fullCtx);
  return {
    ok: true,
    daySlots: {
      ...computed,
      professionalId: params.professionalId,
    },
  };
}
