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
      apiBaseUrl: 'https://boilerplate.otconnect.ir/api/v1',
      env: 'production',
    }
  );
}
