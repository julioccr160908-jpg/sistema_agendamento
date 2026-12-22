/**
 * Rate limiting em memória — janela deslizante por chave (tipicamente IP).
 *
 * Escopo honesto: protege bem instalações single-instance (o modelo de negócio
 * deste produto — cada cliente tem seu próprio deploy). Se um dia houver múltiplas
 * instâncias por trás de um LB, trocar por Redis/Upstash mantendo esta interface.
 *
 * O Core não toca em `process.env` nem em headers: a chave chega pronta do app.
 */

export interface RateLimiter {
  /** Consome 1 unidade da cota da chave. `allowed === false` → bloquear. */
  consume(key: string, now?: number): { allowed: boolean; remaining: number; retryAfterSec: number };
}

interface Window {
  /** Timestamps (ms) das chamadas dentro da janela corrente. */
  hits: number[];
}

export interface RateLimiterOptions {
  /** Máximo de chamadas permitidas dentro da janela. */
  max: number;
  /** Tamanho da janela, em milissegundos. */
  windowMs: number;
}

export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, Window>();
  private readonly max: number;
  private readonly windowMs: number;

  /** Limpeza periódica para não vazar memória em deploys de longa duração. */
  private lastSweep = 0;

  constructor(options: RateLimiterOptions) {
    if (!Number.isFinite(options.max) || options.max < 1) {
      throw new Error('RateLimiter: max deve ser >= 1');
    }
    if (!Number.isFinite(options.windowMs) || options.windowMs < 1_000) {
      throw new Error('RateLimiter: windowMs deve ser >= 1000');
    }
    this.max = options.max;
    this.windowMs = options.windowMs;
  }

  consume(key: string, now: number = Date.now()): { allowed: boolean; remaining: number; retryAfterSec: number } {
    this.sweepIfNeeded(now);

    let win = this.windows.get(key);
    if (!win) {
      win = { hits: [] };
      this.windows.set(key, win);
    }

    // Remove hits fora da janela deslizante.
    const cutoff = now - this.windowMs;
    win.hits = win.hits.filter((t) => t > cutoff);

    if (win.hits.length >= this.max) {
      // retryAfter = tempo até o hit mais antigo sair da janela.
      const oldest = win.hits[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1_000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    win.hits.push(now);
    return { allowed: true, remaining: this.max - win.hits.length, retryAfterSec: 0 };
  }

  private sweepIfNeeded(now: number): void {
    // No máximo a cada 5 minutos, descarta chaves cujos hits estão todos fora da janela.
    if (now - this.lastSweep < 5 * 60_000) return;
    this.lastSweep = now;
    const cutoff = now - this.windowMs;
    for (const [key, win] of this.windows) {
      if (win.hits.length === 0 || win.hits.every((t) => t <= cutoff)) {
        this.windows.delete(key);
      }
    }
  }
}
