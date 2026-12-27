import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '../src/api/http';
import { fetchCswRecords } from '../src/api/csw';
import type { WmtsConfig } from '../src/config';

const SECONDS = 5;
const MS = 1000;

/** Answers nothing until its signal aborts, as a hung service would. */
const hang = async (_url: string, init?: RequestInit): Promise<Response> =>
  new Promise((_resolve, reject) => {
    const fail = () => reject(init?.signal?.reason as Error);
    if (init?.signal?.aborted) fail();
    init?.signal?.addEventListener('abort', fail);
  });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete window.__APP_CONFIG__;
});

describe('fetchWithTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(hang));
    window.__APP_CONFIG__ = { requestTimeoutSeconds: SECONDS };
  });

  it('should name the service that did not answer, without its query string', async () => {
    const request = fetchWithTimeout('https://wfs/ows?key=secret');
    vi.advanceTimersByTime(SECONDS * MS);

    await expect(request).rejects.toThrow('No answer from https://wfs/ows within 5 seconds');
  });

  it('should pass on a cancellation by the caller, before or after the request starts', async () => {
    const ctrl = new AbortController();
    const running = fetchWithTimeout('https://wfs', { signal: ctrl.signal });
    ctrl.abort(new Error('cancelled'));

    await expect(running).rejects.toThrow('cancelled');
    await expect(fetchWithTimeout('https://wfs', { signal: ctrl.signal })).rejects.toThrow('cancelled');
  });
});

describe('fetchCswRecords', () => {
  const wmts = { capabilitiesUrl: '', layer: '', apiKey: 'k', apiKeyHeader: 'x-api-key' } satisfies WmtsConfig;

  it('should send the wmts key the way tiles do', async () => {
    const fetchMock = vi.fn(async () => Promise.resolve(new Response('<empty/>')));
    vi.stubGlobal('fetch', fetchMock);

    await fetchCswRecords('https://csw', wmts);
    await fetchCswRecords('https://csw', { ...wmts, apiKeyParam: 'token' });

    const [header, param] = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(header[0]).toBe('https://csw');
    expect(header[1].headers).toMatchObject({ 'x-api-key': 'k' });
    expect(param[0]).toBe('https://csw?token=k');
    expect(param[1].headers).not.toHaveProperty('x-api-key');
  });
});
