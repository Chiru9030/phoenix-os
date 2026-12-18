/** Extracts a Bearer JWT from an HTTP Authorization header, if well-formed. */
export function extractBearerToken(authHeader: string | null | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

/**
 * Cookie-authenticated mutating requests require same-host Origin validation.
 * Verified Bearer JWT requests authenticate explicitly via header and bypass cookie CSRF checks.
 */
export function shouldEnforceCsrfOrigin(opts: { method: string; hasValidBearer: boolean }): boolean {
  const method = opts.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false;
  return !opts.hasValidBearer;
}
