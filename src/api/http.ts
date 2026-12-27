import { loadConfig } from '../config';

const MS_PER_SECOND = 1000;

/**
 * `fetch` that gives up after `requestTimeoutSeconds`, reading the body
 * included — a service that accepts the connection and then says nothing would
 * otherwise leave the UI waiting forever. 0 waits as long as the browser does.
 */
export async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const seconds = loadConfig().requestTimeoutSeconds ?? 0;
  if (seconds <= 0) return fetch(url, init);

  const { signal } = init;
  const ctrl = new AbortController();
  const cancel = () => ctrl.abort(signal?.reason);
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  // Left running once the headers are in: the same signal guards the body, and
  // aborting a finished request does nothing.
  setTimeout(() => ctrl.abort(new Error(`No answer from ${url.split('?')[0]} within ${seconds} seconds`)), seconds * MS_PER_SECOND);
  return fetch(url, { ...init, signal: ctrl.signal });
}
