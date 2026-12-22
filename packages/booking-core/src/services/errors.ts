/** Erros de domínio do agendamento — mapeados para respostas HTTP nos apps. */

export class BookingError extends Error {
  constructor(
    public readonly code:
      | 'SLOT_TAKEN'
      | 'SLOT_UNAVAILABLE'
      | 'OUT_OF_HORIZON'
      | 'LEAD_TIME_VIOLATED'
      | 'SERVICE_INACTIVE'
      | 'PROFESSIONAL_INACTIVE'
      | 'NOT_FOUND',
    message: string,
  ) {
    super(message);
    this.name = 'BookingError';
  }
}
