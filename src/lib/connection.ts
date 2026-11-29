type Listener = (online: boolean) => void;

const listeners = new Set<Listener>();
let lastRequestOnline: boolean | null = null;

/**
 * What the last request to JobLens said about the connection: false after a request
 * could not reach the server, true after one got an answer. The phone's own network
 * state can say "connected" on a dead signal, so the offline bar listens to both.
 */
export function reportRequestResult(online: boolean): void {
  if (lastRequestOnline === online) return;
  lastRequestOnline = online;
  listeners.forEach((listener) => listener(online));
}

export function lastRequestReachedServer(): boolean | null {
  return lastRequestOnline;
}

export function subscribeToRequestResults(listener: Listener): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}
