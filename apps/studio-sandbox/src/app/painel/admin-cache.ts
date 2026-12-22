'use client';

// Cache somente em memória da aba do navegador. Dados administrativos não são
// gravados em localStorage/sessionStorage; logout faz navegação completa.
const cache = new Map<string, unknown>();

export function getAdminCache<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

export function setAdminCache<T>(key: string, value: T): T {
  cache.set(key, value);
  return value;
}

export function clearAdminCache(key: string): void {
  cache.delete(key);
}
