/**
 * Tipos de domínio do Booking Core.
 * Camada 100% pura: sem I/O, sem React, sem Supabase.
 * Todo o resto do Core depende destes tipos; esta camada não depende de nada.
 */

/** Dia da semana ISO-like: 0 = domingo ... 6 = sábado (compatível com `Date#getDay`). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Horário "HH:MM" dentro do dia. */
export type TimeHHMM = string;

/** Status do ciclo de vida de um agendamento. */
export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'no_show';

/** Serviço oferecido pelo negócio. */
export interface Service {
  id: string;
  name: string;
  description: string | null;
  /** Duração em minutos. */
  durationMin: number;
  /** Preço em centavos (evita arredondamento de float). */
  priceCents: number;
  active: boolean;
  sortOrder: number;
}

/** Profissional que atende serviços. */
export interface Professional {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
  sortOrder: number;
}

/** Vinculação profissional ↔ serviço. */
export interface ProfessionalService {
  professionalId: string;
  serviceId: string;
}

/**
 * Janela de funcionamento.
 * `professionalId === null` → horário da empresa (default para todos).
 * `breakStart/breakEnd` → pausa única opcional (ex.: almoço).
 */
export interface BusinessHour {
  [key: string]: any;
  id: string;
  /** `null` = aplica-se à empresa; senão, horário individual do profissional. */
  professionalId: string | null;
  weekday: Weekday;
  startTime: TimeHHMM;
  endTime: TimeHHMM;
  breakStart: TimeHHMM | null;
  breakEnd: TimeHHMM | null;
}

/** Período de ausência (férias, licença, bloqueio). */
export interface TimeOff {
  [key: string]: any;
  id: string;
  /** `null` = bloqueio da empresa inteira. */
  professionalId: string | null;
  /** ISO datetime (inclusive). */
  startsAt: string;
  /** ISO datetime (exclusive). */
  endsAt: string;
  reason: string | null;
}

/** Feriado, possivelmente recorrente todo ano. */
export interface Holiday {
  [key: string]: any;
  id: string;
  /** `YYYY-MM-DD`. */
  date: string;
  name: string;
  recurringYearly: boolean;
}

/** Status possíveis para um slot calculado. */
export type SlotStatus = 'available' | 'booked' | 'blocked';

/** Um horário oferecível ao visitante, já no fuso do negócio. */
export interface Slot {
  /** ISO datetime UTC do início do slot. */
  startsAtUtc: string;
  /** HH:MM exibido (fuso do negócio). */
  label: string;
  status: SlotStatus;
}

/** Resultado do cálculo de slots de um dia. */
export interface DaySlots {
  /** `YYYY-MM-DD` no fuso do negócio. */
  date: string;
  professionalId: string | null;
  slots: Slot[];
}

/** Agendamento. */
export interface Booking {
  id: string;
  serviceId: string;
  professionalId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  /** ISO datetime UTC. */
  startsAtUtc: string;
  /** ISO datetime UTC. */
  endsAtUtc: string;
  status: BookingStatus;
  notes: string | null;
  createdAtUtc: string;
}

/** Configurações de agendamento da instalação (singleton). */
export interface BookingSettings {
  [key: string]: any;
  /** Fuso IANA do negócio (ex.: `America/Sao_Paulo`). Fonte da verdade para slots. */
  timezone: string;
  /** Granularidade dos slots, em minutos (ex.: 30). */
  slotGranularityMin: number;
  /** Antecedência mínima para agendar, em horas. */
  minLeadTimeHours: number;
  /** Antecedência máxima para agendar, em dias. */
  maxAdvanceDays: number;
  /** Intervalo livre entre agendamentos, em minutos (buffer). */
  bufferMin: number;
  /** Exibir preços na página pública. */
  showPrices: boolean;
}

/** Contrato lógico compartilhado das cores do tema. Campos novos são opcionais para schemas antigos. */
export type ThemeMode = 'light' | 'dark';

export interface ThemeSettings {
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  backgroundColor?: string | null;
  foregroundColor?: string | null;
  surfaceColor?: string | null;
  themeMode?: ThemeMode | null;
}

/** Versão completa e normalizada do contrato de tema para renderização. */
export type ResolvedThemeSettings = {
  [K in keyof ThemeSettings]-?: NonNullable<ThemeSettings[K]>;
};

/** Configurações de identidade/contato da instalação (singleton). */
export interface SiteSettings extends ThemeSettings {
  [key: string]: any;
  companyName: string;
  contactPhone: string | null;
  contactEmail: string | null;
  address: string | null;
  mapsUrl?: string | null;
  logoUrl?: string | null;
}

/** Agendamento com detalhes expandidos (para painel admin). */
export interface BookingWithDetails extends Booking {
  service: Service | null;
  professional: Professional | null;
}
