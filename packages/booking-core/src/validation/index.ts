/**
 * Schemas Zod compartilhados entre cliente e servidor.
 * O servidor é sempre a fonte da verdade; o cliente usa os mesmos schemas para UX.
 */
import { z } from 'zod';

/** Hexadecimal normalizado em minúsculas e sempre expandido para #RRGGBB. */
export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Cor deve estar no formato hexadecimal #RGB ou #RRGGBB')
  .transform((color) => {
    const hex = color.toLowerCase();
    return hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : hex;
  });

export const themeModeSchema = z.enum(['light', 'dark']);

/** Contrato completo de tema: todos os campos podem faltar em instalações antigas. */
export const themeSettingsSchema = z.object({
  primaryColor: hexColorSchema.nullable().optional(),
  secondaryColor: hexColorSchema.nullable().optional(),
  accentColor: hexColorSchema.nullable().optional(),
  backgroundColor: hexColorSchema.nullable().optional(),
  foregroundColor: hexColorSchema.nullable().optional(),
  surfaceColor: hexColorSchema.nullable().optional(),
  themeMode: themeModeSchema.nullable().optional(),
});

export type ThemeSettingsInput = z.infer<typeof themeSettingsSchema>;

/** Telefone brasileiro: 10–11 dígitos após limpeza. */
export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{10,11}$/, 'Telefone deve ter 10 ou 11 dígitos'));

export const createBookingInputSchema = z.object({
  serviceId: z.string().uuid('Serviço inválido'),
  professionalId: z.string().uuid('Profissional inválido').nullable(),
  customerName: z.string().trim().min(2, 'Informe seu nome').max(120),
  customerPhone: phoneSchema,
  customerEmail: z
    .string()
    .trim()
    .email('E-mail inválido')
    .max(160)
    .nullish()
    .transform((v) => (v ? v : null)),
  /** ISO datetime UTC do slot escolhido. */
  startsAtUtc: z
    .string()
    .datetime({ offset: true, message: 'Horário inválido' }),
  notes: z.string().trim().max(500).nullish().transform((v) => (v ? v : null)),
});

export type CreateBookingInput = z.infer<typeof createBookingInputSchema>;

/** Campos que o visitante pode filtrar ao pedir slots. */
export const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid(),
  professionalId: z.string().uuid().nullish(),
  /** `YYYY-MM-DD` no fuso do negócio. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida'),
});

export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

/** Configurações de agendamento (validação do painel). */
export const bookingSettingsSchema = z.object({
  timezone: z
    .string()
    .min(1)
    .refine(
      (tz) => {
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Fuso horário inválido' },
    ),
  slotGranularityMin: z.number().int().min(5).max(120),
  minLeadTimeHours: z.number().int().min(0).max(168),
  maxAdvanceDays: z.number().int().min(1).max(365),
  bufferMin: z.number().int().min(0).max(120),
  showPrices: z.boolean(),
});

export type BookingSettingsInput = z.infer<typeof bookingSettingsSchema>;

// ========== Schemas Admin ==========

/** Serviço — criação. */
export const createServiceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullish().transform((v) => (v ? v : null)),
  durationMin: z.number().int().min(5).max(480),
  priceCents: z.number().int().min(0).nullish().transform((v) => (v ?? null)),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});

export type CreateServiceInput = z.infer<typeof createServiceSchema>;

/** Serviço — atualização (todos opcionais). */
export const updateServiceSchema = createServiceSchema.partial();

export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;

/** Profissional — criação. */
export const createProfessionalSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug deve conter apenas letras minúsculas, números e hífens'),
  bio: z.string().trim().max(1000).nullish().transform((v) => (v ? v : null)),
  email: z.string().trim().email().max(160).nullish().transform((v) => (v ? v : null)),
  phone: phoneSchema.nullish().transform((v) => (v ? v : null)),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  serviceIds: z.array(z.string().uuid()).default([]),
});

export type CreateProfessionalInput = z.infer<typeof createProfessionalSchema>;

/** Profissional — atualização. */
export const updateProfessionalSchema = createProfessionalSchema.partial();

export type UpdateProfessionalInput = z.infer<typeof updateProfessionalSchema>;

/** Horário de funcionamento — criação. */
export const createBusinessHourSchema = z.object({
  professionalId: z.string().uuid().nullable(),
  weekday: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  breakStart: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').nullable(),
  breakEnd: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').nullable(),
}).refine((d) => d.startTime < d.endTime, { message: 'Horário de início deve ser anterior ao fim', path: ['startTime'] })
  .refine((d) => (d.breakStart === null) === (d.breakEnd === null), { message: 'Informe início e fim da pausa, ou deixe ambos vazios', path: ['breakStart'] })
  .refine((d) => !d.breakStart || (!!d.breakEnd && d.startTime < d.breakStart && d.breakStart < d.breakEnd && d.breakEnd < d.endTime), { message: 'A pausa deve estar dentro do período de atendimento', path: ['breakStart'] });

export type CreateBusinessHourInput = z.infer<typeof createBusinessHourSchema>;

/** Horário de funcionamento — atualização. */
export const updateBusinessHourSchema = z.object({
  professionalId: z.string().uuid().nullable().optional(),
  weekday: z.number().int().min(0).max(6).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').optional(),
  breakStart: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').nullable().optional(),
  breakEnd: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').nullable().optional(),
}).refine((d) => !d.startTime || !d.endTime || d.startTime < d.endTime, { message: 'Horário de início deve ser anterior ao fim', path: ['startTime'] })
  .refine((d) => d.breakStart === undefined || d.breakEnd === undefined || (d.breakStart === null) === (d.breakEnd === null), { message: 'Informe início e fim da pausa, ou deixe ambos vazios', path: ['breakStart'] })
  .refine((d) => !d.breakStart || !d.breakEnd || ((d.startTime === undefined || d.startTime < d.breakStart) && (d.endTime === undefined || d.breakEnd < d.endTime) && d.breakStart < d.breakEnd), { message: 'A pausa deve estar dentro do período de atendimento', path: ['breakStart'] });

export type UpdateBusinessHourInput = z.infer<typeof updateBusinessHourSchema>;

/** Folga/ausência — criação. */
export const createTimeOffSchema = z.object({
  professionalId: z.string().uuid().nullable(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
}).refine((d) => new Date(d.startsAt) < new Date(d.endsAt), { message: 'Início deve ser anterior ao fim', path: ['startsAt'] });

export type CreateTimeOffInput = z.infer<typeof createTimeOffSchema>;

/** Folga/ausência — atualização. */
export const updateTimeOffSchema = z.object({
  professionalId: z.string().uuid().nullable().optional(),
  startsAt: z.string().datetime({ offset: true }).optional(),
  endsAt: z.string().datetime({ offset: true }).optional(),
}).refine((d) => !d.startsAt || !d.endsAt || new Date(d.startsAt) < new Date(d.endsAt), { message: 'Início deve ser anterior ao fim', path: ['startsAt'] });

export type UpdateTimeOffInput = z.infer<typeof updateTimeOffSchema>;

/** Feriado — criação. */
export const createHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (YYYY-MM-DD)'),
  name: z.string().trim().min(2).max(120),
  recurringYearly: z.boolean().default(false),
});

export type CreateHolidayInput = z.infer<typeof createHolidaySchema>;

/** Feriado — atualização. */
export const updateHolidaySchema = createHolidaySchema.partial();

export type UpdateHolidayInput = z.infer<typeof updateHolidaySchema>;

/** Configurações de agendamento — atualização. */
export const updateSettingsSchema = bookingSettingsSchema.partial();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

/** Configurações do site/identidade — atualização. */
export const siteSettingsSchema = z.object({
  companyName: z.string().trim().min(2).max(120).optional(),
  contactPhone: z.string().trim().max(20).nullable().optional(),
  contactEmail: z.string().trim().email().max(160).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  mapsUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal('')),
  primaryColor: themeSettingsSchema.shape.primaryColor,
  secondaryColor: themeSettingsSchema.shape.secondaryColor,
  accentColor: themeSettingsSchema.shape.accentColor,
  backgroundColor: themeSettingsSchema.shape.backgroundColor,
  foregroundColor: themeSettingsSchema.shape.foregroundColor,
  surfaceColor: themeSettingsSchema.shape.surfaceColor,
  logoUrl: z.string().max(1400000).refine((v) => v === '' || /^https:\/\//i.test(v) || /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(v), 'Logo deve ser PNG seguro ou URL HTTPS').nullable().optional(),
  themeMode: themeModeSchema.optional(),
});

export const updateSiteSettingsSchema = siteSettingsSchema.partial();

export type UpdateSiteSettingsInput = z.infer<typeof updateSiteSettingsSchema>;
