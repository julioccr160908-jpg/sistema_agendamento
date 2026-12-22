/**
 * Regras puras de sobreposição de intervalos — base da prevenção de double-booking.
 * Trabalha com Date (UTC internamente); o fuso do negócio entra apenas na geração de slots.
 */

/** Dois intervalos [start, end) se sobrepõem? (meio-aberto: fim == início não conflita) */
export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Verifica se [start, end) colide com algum intervalo existente. */
export function conflictsWithAny(
  start: Date,
  end: Date,
  existing: ReadonlyArray<{ start: Date; end: Date }>,
): boolean {
  return existing.some((e) => intervalsOverlap(start, end, e.start, e.end));
}

/**
 * Aplica o buffer (intervalo livre mínimo entre agendamentos) ao redor de um agendamento.
 * Ex.: booking 14:00–15:00 com buffer 10 vira [13:50, 15:10] para fins de conflito.
 */
export function withBuffer(
  start: Date,
  end: Date,
  bufferMin: number,
): { start: Date; end: Date } {
  const ms = bufferMin * 60_000;
  return { start: new Date(start.getTime() - ms), end: new Date(end.getTime() + ms) };
}
