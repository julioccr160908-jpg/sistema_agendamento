/**
 * Serviço de agendamento — caso de uso "criar agendamento" com revalidação
 * server-side de disponibilidade. O frontend nunca é fonte de verdade.
 *
 * `repo` é injetado (ver supabase/repositories.ts). Assim o Core não conhece
 * credenciais e o app fornece o client Supabase já configurado.
 */
import {
  type Booking,
  type BookingSettings,
  type CreateBookingInput,
  type Service,
  BookingError,
  conflictsWithAny,
  withBuffer,
} from '../index';
import { isHoliday, utcToZonedDate } from './slots';

/** Dados que o repositório precisa carregar para validar/criar o agendamento. */
export interface BookingValidationData {
  service: Service | null;
  settings: BookingSettings | null;
  /** Agendamentos ativos do profissional (ou da empresa se professionalId=null) no dia. */
  sameDayBookings: Booking[];
  /** Ausências que intersectam o dia. */
  timeOffs: { startsAt: string; endsAt: string; professionalId: string | null }[];
  holidays: { date: string; recurringYearly: boolean }[];
}

export interface BookingRepository {
  findServiceById(id: string): Promise<Service | null>;
  findProfessionalById(id: string): Promise<{ id: string; active: boolean } | null>;
  listActiveProfessionalsForService?(serviceId: string): Promise<{ id: string }[]>;
  findSettings(): Promise<BookingSettings | null>;
  findBookingsForDay(
    startsAtUtc: Date,
    professionalId: string | null,
  ): Promise<Booking[]>;
  findTimeOffsForDay(startsAtUtc: Date, professionalId: string | null): Promise<
    { startsAt: string; endsAt: string; professionalId: string | null }[]
  >;
  findHolidaysForDay(date: string): Promise<{ date: string; recurringYearly: boolean }[]>;
  /** Insert protegido — o repositório usa a constraint SQL como última linha de defesa. */
  insertBooking(input: CreateBookingInput, endsAtUtc: Date): Promise<Booking>;
}

/** Resultado de `createBooking`. */
export type CreateBookingResult =
  | { ok: true; booking: Booking }
  | { ok: false; error: BookingError };

/**
 * Cria um agendamento com todas as validações server-side:
 * Zod já rodou fora; aqui: existência/atividade, antecedência, feriado,
 * ausência e sobreposição (com buffer) — e a constraint SQL por trás.
 */
export async function createBooking(
  input: CreateBookingInput,
  repo: BookingRepository,
  now: Date = new Date(),
): Promise<CreateBookingResult> {
  const service = await repo.findServiceById(input.serviceId);
  if (!service || !service.active) {
    return {
      ok: false,
      error: new BookingError('SERVICE_INACTIVE', 'Serviço indisponível.'),
    };
  }

  if (input.professionalId) {
    const prof = await repo.findProfessionalById(input.professionalId);
    if (!prof || !prof.active) {
      return {
        ok: false,
        error: new BookingError('PROFESSIONAL_INACTIVE', 'Profissional indisponível.'),
      };
    }
    if (typeof repo.listActiveProfessionalsForService === 'function') {
      const linked = await repo.listActiveProfessionalsForService(input.serviceId);
      if (!linked.some((p) => p.id === input.professionalId)) {
        return {
          ok: false,
          error: new BookingError('PROFESSIONAL_INACTIVE', 'Profissional não atende este serviço.'),
        };
      }
    }
  }

  const settings = await repo.findSettings();
  const bufferMin = settings?.bufferMin ?? 0;
  const minLeadTimeHours = settings?.minLeadTimeHours ?? 0;
  const maxAdvanceDays = settings?.maxAdvanceDays ?? 60;
  const timezone = settings?.timezone ?? 'America/Sao_Paulo';

  const startsAt = new Date(input.startsAtUtc);
  if (Number.isNaN(startsAt.getTime())) {
    return { ok: false, error: new BookingError('SLOT_UNAVAILABLE', 'Horário inválido.') };
  }
  const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);

  // Antecedência mínima/máxima.
  const minStart = new Date(now.getTime() + minLeadTimeHours * 3_600_000);
  const maxStart = new Date(now.getTime() + maxAdvanceDays * 86_400_000);
  if (startsAt < minStart) {
    return {
      ok: false,
      error: new BookingError('LEAD_TIME_VIOLATED', 'Antecedência mínima não atendida.'),
    };
  }
  if (startsAt > maxStart) {
    return {
      ok: false,
      error: new BookingError('OUT_OF_HORIZON', 'Data fora do horizonte de agendamento.'),
    };
  }

  // Feriado?
  const businessDate = utcToZonedDate(startsAt, timezone);
  const holidays = await repo.findHolidaysForDay(businessDate);
  if (isHoliday(businessDate, holidays.map((h) => ({ ...h, id: '', name: h.date })))) {
    return { ok: false, error: new BookingError('SLOT_UNAVAILABLE', 'Data não funcionável.') };
  }

  // Ausência (férias/bloqueio)?
  const timeOffs = await repo.findTimeOffsForDay(startsAt, input.professionalId);
  const overlapsTimeOff = timeOffs.some((t) => {
    const s = new Date(t.startsAt);
    const e = new Date(t.endsAt);
    return s < endsAt && startsAt < e;
  });
  if (overlapsTimeOff) {
    return { ok: false, error: new BookingError('SLOT_UNAVAILABLE', 'Horário indisponível.') };
  }

  // Sobreposição com agendamentos existentes (com buffer).
  const sameDay = await repo.findBookingsForDay(startsAt, input.professionalId);
  const busy = sameDay.map((b) =>
    withBuffer(new Date(b.startsAtUtc), new Date(b.endsAtUtc), bufferMin),
  );
  if (conflictsWithAny(startsAt, endsAt, busy)) {
    return {
      ok: false,
      error: new BookingError('SLOT_TAKEN', 'Este horário acabou de ser reservado. Escolha outro.'),
    };
  }

  // Tudo validado — insert. A constraint SQL no banco é a última linha de defesa
  // contra corrida entre dois processos simultâneos; se ela disparar (23P01),
  // o repo lança BookingError('SLOT_TAKEN') e convertemos para resultado amigável.
  try {
    const booking = await repo.insertBooking(input, endsAt);
    return { ok: true, booking };
  } catch (e) {
    if (e instanceof BookingError) {
      return { ok: false, error: e };
    }
    throw e;
  }
}
