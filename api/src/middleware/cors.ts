export const DEFAULT_CORS_ORIGIN = 'http://localhost:4200';

/**
 * Returns true if the request origin is in the configured allow-list.
 * Supports comma-separated origins: "https://app.example.com,http://localhost:4200"
 */
export function isCorsOriginAllowed(origin: string | null, configured: string): boolean {
  if (!origin) return false;
  const allowed = configured.split(',').map((o) => o.trim());
  return allowed.includes(origin);
}
