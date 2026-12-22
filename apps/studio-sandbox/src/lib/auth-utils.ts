/**
 * Utilitários puros de autenticação/redirecionamento.
 */

/**
 * Garante que `redirectTo` seja um caminho interno relativo seguro (ex.: `/painel`),
 * bloqueando URLs absolutas (`https://...`), protocol-relative (`//...`) ou
 * esquemas perigosos (`javascript:...`).
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = '/painel'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}
