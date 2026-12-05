/**
 * API configuration for multi-target deployments (Web vs Desktop/Tauri).
 *
 * In web deployments, requests use relative paths (e.g. '/api/send-feedback/').
 * In desktop/static export builds where no local Node server runs, requests
 * proxy to the production web deployment (e.g. 'https://karuvilab.com/api/send-feedback/').
 */

export function getApiBaseUrl(): string {
  if (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, '');
  }
  return '';
}

export function resolveApiUrl(endpoint: string): string {
  const base = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return base ? `${base}${cleanEndpoint}` : cleanEndpoint;
}
