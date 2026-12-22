/**
 * Testes do InMemoryRateLimiter — janela deslizante por chave.
 * "now" é injetado, então os testes são determinísticos.
 */
import { describe, expect, it } from 'vitest';
import { InMemoryRateLimiter } from './rate-limit';

describe('InMemoryRateLimiter', () => {
  it('valida opções no construtor', () => {
    expect(() => new InMemoryRateLimiter({ max: 0, windowMs: 60_000 })).toThrow();
    expect(() => new InMemoryRateLimiter({ max: 5, windowMs: 500 })).toThrow();
    expect(() => new InMemoryRateLimiter({ max: 5, windowMs: 1_000 })).not.toThrow();
  });

  it('permite até max chamadas e depois bloqueia', () => {
    const rl = new InMemoryRateLimiter({ max: 3, windowMs: 60_000 });
    let t = 1_000_000;

    expect(rl.consume('ip1', t).allowed).toBe(true);
    expect(rl.consume('ip1', t).allowed).toBe(true);
    const third = rl.consume('ip1', t);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);

    const fourth = rl.consume('ip1', t);
    expect(fourth.allowed).toBe(false);
    expect(fourth.remaining).toBe(0);
    expect(fourth.retryAfterSec).toBeGreaterThanOrEqual(1);
  });

  it('contadores são independentes por chave', () => {
    const rl = new InMemoryRateLimiter({ max: 2, windowMs: 60_000 });
    const t = 1_000_000;
    expect(rl.consume('a', t).allowed).toBe(true);
    expect(rl.consume('a', t).allowed).toBe(true);
    expect(rl.consume('a', t).allowed).toBe(false);
    // Outra chave tem sua própria cota.
    expect(rl.consume('b', t).allowed).toBe(true);
  });

  it('janela deslizante libera após o hit mais antigo expirar', () => {
    const rl = new InMemoryRateLimiter({ max: 2, windowMs: 10_000 });
    const t0 = 1_000_000;
    rl.consume('ip', t0);
    rl.consume('ip', t0 + 100);
    expect(rl.consume('ip', t0 + 200).allowed).toBe(false);

    // retryAfterSec aponta para a expiração do hit mais antigo (t0 + 10s).
    const blocked = rl.consume('ip', t0 + 200);
    const expected = Math.ceil((t0 + 10_000 - (t0 + 200)) / 1_000); // ceil(9800/1000) = 10
    expect(blocked.retryAfterSec).toBe(expected);

    // Em t0 + 10.000 + 100 o primeiro hit saiu da janela → cabe 1 nova chamada.
    expect(rl.consume('ip', t0 + 10_000 + 100).allowed).toBe(true);
  });

  it('hits fora da janela não contam (deslizamento real)', () => {
    const rl = new InMemoryRateLimiter({ max: 1, windowMs: 5_000 });
    const t0 = 2_000_000;
    expect(rl.consume('ip', t0).allowed).toBe(true);
    expect(rl.consume('ip', t0 + 1_000).allowed).toBe(false);
    // Após 5s, a janela desliza e libera de novo.
    expect(rl.consume('ip', t0 + 5_001).allowed).toBe(true);
  });
});
