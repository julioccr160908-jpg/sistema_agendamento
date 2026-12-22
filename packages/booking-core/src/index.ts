/**
 * @agendamento/booking-core — barra pública de exportação.
 * Apps importam apenas daqui (e de `@agendamento/booking-core/ui` para componentes).
 */

// Domínio (tipos + regras puras)
export * from './domain/types';
export * from './domain/overlaps';

// Validação (Zod)
export * from './validation';

// Serviços (casos de uso)
export * from './services/slots';
export * from './services/booking-service';
export * from './services/errors';
export * from './services/rate-limit';

// Repositórios (Supabase — recebem client injetado)
export { SupabaseBookingRepo } from './supabase/repositories';
export type { BookingCoreRepo } from './supabase/repositories';

// UI (componentes React) — reexportado também via subpath `./ui`
export * from './ui';
