import { describe, expect, it } from 'vitest';
import { conflictsWithAny, intervalsOverlap, withBuffer } from './overlaps';

const d = (iso: string) => new Date(iso);

describe('intervalsOverlap', () => {
  it('detecta sobreposição parcial', () => {
    expect(
      intervalsOverlap(d('2025-01-10T14:00Z'), d('2025-01-10T15:00Z'), d('2025-01-10T14:30Z'), d('2025-01-10T15:30Z')),
    ).toBe(true);
  });

  it('fim == início NÃO conflita (intervalo meio-aberto)', () => {
    expect(
      intervalsOverlap(d('2025-01-10T14:00Z'), d('2025-01-10T15:00Z'), d('2025-01-10T15:00Z'), d('2025-01-10T16:00Z')),
    ).toBe(false);
  });

  it('intervalos disjuntos não conflitam', () => {
    expect(
      intervalsOverlap(d('2025-01-10T08:00Z'), d('2025-01-10T09:00Z'), d('2025-01-10T14:00Z'), d('2025-01-10T15:00Z')),
    ).toBe(false);
  });

  it('contenção conflita', () => {
    expect(
      intervalsOverlap(d('2025-01-10T14:00Z'), d('2025-01-10T16:00Z'), d('2025-01-10T14:30Z'), d('2025-01-10T15:00Z')),
    ).toBe(true);
  });
});

describe('conflictsWithAny', () => {
  const existing = [
    { start: d('2025-01-10T14:00Z'), end: d('2025-01-10T15:00Z') },
    { start: d('2025-01-10T17:00Z'), end: d('2025-01-10T18:00Z') },
  ];

  it('conflita com o primeiro', () => {
    expect(conflictsWithAny(d('2025-01-10T14:45Z'), d('2025-01-10T15:45Z'), existing)).toBe(true);
  });

  it('conflita com o segundo', () => {
    expect(conflictsWithAny(d('2025-01-10T16:30Z'), d('2025-01-10T17:30Z'), existing)).toBe(true);
  });

  it('encaixa entre os dois', () => {
    expect(conflictsWithAny(d('2025-01-10T15:00Z'), d('2025-01-10T17:00Z'), existing)).toBe(false);
  });
});

describe('withBuffer', () => {
  it('expande o intervalo nos dois lados', () => {
    const r = withBuffer(d('2025-01-10T14:00Z'), d('2025-01-10T15:00Z'), 10);
    expect(r.start.toISOString()).toBe('2025-01-10T13:50:00.000Z');
    expect(r.end.toISOString()).toBe('2025-01-10T15:10:00.000Z');
  });

  it('buffer zero não altera', () => {
    const r = withBuffer(d('2025-01-10T14:00Z'), d('2025-01-10T15:00Z'), 0);
    expect(r.start.toISOString()).toBe('2025-01-10T14:00:00.000Z');
  });
});
