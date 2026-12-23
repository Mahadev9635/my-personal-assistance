// API client supporting separate frontend and backend hosting via VITE_API_BASE_URL.
// All custom session tokens are kept strictly in JS memory (never localStorage or sessionStorage).

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");

let inMemorySessionToken: string | null = null;

export function getApiBaseUrl(): string {
  return RAW_BASE;
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return RAW_BASE ? `${RAW_BASE}${normalized}` : normalized;
}

export function setMemorySessionToken(token: string | null): void {
  inMemorySessionToken = token && token.trim() ? token.trim() : null;
}

export function getMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

export function buildAuthHeaders(extraToken?: string | null): Record<string, string> {
  const token = extraToken || inMemorySessionToken;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  overrideToken?: string | null,
): Promise<Response> {
  const headers = new Headers(init.headers || undefined);
  const authToken = overrideToken || inMemorySessionToken;
  if (authToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  return fetch(apiUrl(path), {
    ...init,
    headers,
  });
}
