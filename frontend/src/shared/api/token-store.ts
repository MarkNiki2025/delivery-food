type Listener = () => void;

let accessToken: string | null = null;
let refreshHandler: (() => Promise<string>) | null = null;
const expiredListeners = new Set<Listener>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function setRefreshHandler(handler: () => Promise<string>): void {
  refreshHandler = handler;
}

export function getRefreshHandler(): (() => Promise<string>) | null {
  return refreshHandler;
}

export function onSessionExpired(listener: Listener): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}

export function notifySessionExpired(): void {
  accessToken = null;
  expiredListeners.forEach((listener) => listener());
}
