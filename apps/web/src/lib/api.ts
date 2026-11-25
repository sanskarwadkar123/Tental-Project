const tokenKey = "tenant-workspace.access-token";
const sessionExpiredEvent = "tenant-workspace:session-expired";

export function saveAccessToken(token: string): void {
  window.sessionStorage.setItem(tokenKey, token);
}

export function readAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(tokenKey);
}

export function clearAccessToken(): void {
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(tokenKey);
  }
}

export async function apiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = readAccessToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && token) {
    window.dispatchEvent(new Event(sessionExpiredEvent));
  }

  return response;
}

export function onSessionExpired(callback: () => void): () => void {
  window.addEventListener(sessionExpiredEvent, callback);
  return () => window.removeEventListener(sessionExpiredEvent, callback);
}
