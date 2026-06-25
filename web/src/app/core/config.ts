/**
 * Runtime config injected by scripts/write-runtime-config.mjs at build time.
 * Falls back to localhost for local development (when config.js is not yet generated).
 */
export interface RuntimeConfig {
  apiBaseUrl: string;
  env: string;
}

declare global {
  interface Window {
    __APP_CONFIG__?: RuntimeConfig;
  }
}

export function getRuntimeConfig(): RuntimeConfig {
  return (
    window.__APP_CONFIG__ ?? {
      apiBaseUrl: 'http://localhost:8787/api/v1',
      env: 'development',
    }
  );
}
