/* eslint-disable @typescript-eslint/naming-convention -- column names */
import { afterEach, describe, expect, it, vi } from 'vitest';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import type { HistoryConfig, WfsConfig } from '../src/config';
import { fetchHistory, findIdentity, historyLayerName, historyUrl, historyWfs, identityCql, toVersions } from '../src/history/history';

const wfs: WfsConfig = {
  url: 'https://main/geoserver/wfs',
  version: '1.1.0',
  srsName: 'EPSG:4326',
  featureNS: 'http://ns',
  featurePrefix: 'core',
  apiKey: 'main-key',
  apiKeyHeader: 'x-main',
};
const history: HistoryConfig = {
  enabled: true,
  url: 'https://hist/wfs?token=t',
  apiKey: 'hist-key',
  apiKeyHeader: 'x-api-key',
  workspace: 'archive',
  versionedSuffix: '_history',
  validFromProperty: 'valid_from',
  validToProperty: 'valid_to',
  identityProperties: ['gfid', 'osm_id'],
};
const gfid = { property: { property: 'gfid', type: 'xsd:string' }, value: 'abc' };

afterEach(() => vi.unstubAllGlobals());

describe('historyWfs', () => {
  it('should use the dedicated endpoint, key and workspace', () => {
    expect(historyWfs(history, wfs)).toMatchObject({ url: history.url, apiKey: 'hist-key', apiKeyHeader: 'x-api-key', featurePrefix: 'archive' });
  });

  it('should fall back to the main wfs and its key when nothing is set', () => {
    const bare = { ...history, url: '', apiKey: '', workspace: '', version: '' };

    expect(historyWfs(bare, wfs)).toEqual(wfs);
  });

  it('should not send the main key to a different endpoint', () => {
    expect(historyWfs({ ...history, apiKey: '' }, wfs).apiKey).toBe('');
  });
});

describe('historyUrl', () => {
  it('should ask the postfixed layer in the configured workspace by gfid', () => {
    const url = new URL(historyUrl(history, wfs, 'buildings_polygon', gfid));

    expect(url.searchParams.get('typeName')).toBe('archive:buildings_polygon_history');
    expect(url.searchParams.get('cql_filter')).toBe("gfid = 'abc'");
    expect(url.searchParams.get('maxFeatures')).toBe('200');
    expect(url.searchParams.get('token')).toBe('t');
  });

  it('should use the 2.0.0 parameter names', () => {
    const url = new URL(historyUrl({ ...history, version: '2.0.0', maxVersions: 5 }, wfs, 'roads', gfid));

    expect(url.searchParams.get('typeNames')).toBe('archive:roads_history');
    expect(url.searchParams.get('count')).toBe('5');
    expect(url.searchParams.has('typeName')).toBe(false);
  });

  it('should not postfix a history layer twice', () => {
    expect(historyLayerName(history, 'roads_history')).toBe('roads_history');
  });
});

describe('identity', () => {
  it('should escape quotes and leave only numeric columns bare', () => {
    expect(identityCql({ ...gfid, value: "o'x" })).toBe("gfid = 'o''x'");
    expect(identityCql({ ...gfid, value: '12' })).toBe("gfid = '12'");
    expect(identityCql({ property: { property: 'osm_id', type: 'xsd:long' }, value: '12' })).toBe('osm_id = 12');
  });

  it('should take the first column the feature carries', () => {
    expect(findIdentity(history, new Feature({ gfid: '', osm_id: 7 }), [])?.value).toBe('7');
    expect(findIdentity(history, new Feature({}), [])).toBeNull();
  });
});

describe('toVersions', () => {
  it('should order by instant, newest first, and list what changed', () => {
    const make = (from: string, to: string | null, height: number, x: number) =>
      new Feature({ geometry: new Point([x, 0]), valid_from: from, valid_to: to, height });
    // as text, "…T01:00+03:00" sorts after "…T00:30Z"; as an instant it is earlier
    const first = make('2024-01-02T01:00:00+03:00', '2024-01-02T00:30:00Z', 1, 0);
    const second = make('2024-01-02T00:30:00Z', '2024-02-01T00:00:00Z', 2, 0);
    const current = make('2024-02-01T00:00:00Z', null, 2, 5);

    const versions = toVersions(history, [second, current, first], [{ property: 'height', type: 'xsd:int' }]);

    expect(versions.map((v) => v.feature)).toEqual([current, second, first]);
    expect(versions.map((v) => v.changed)).toEqual([['geometry'], ['height'], []]);
    expect(versions[0].to).toBeNull();
  });
});

describe('fetchHistory', () => {
  it('should send the history key and surface service exceptions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('<ServiceException>no such layer</ServiceException>'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchHistory(history, wfs, 'roads', gfid)).rejects.toThrow('no such layer');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { 'x-api-key': 'hist-key' } });
  });
});
