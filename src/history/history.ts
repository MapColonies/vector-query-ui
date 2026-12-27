import type Feature from 'ol/Feature';
import { fetchWithTimeout } from '../api/http';
import type { HistoryConfig, WfsConfig } from '../config';
import { credentialHeaders } from '../config';
import type { LayerProperty } from '../api/types';
import { isNumericType } from '../query/operators';
import { readFeatureResponse, requestSrsName } from '../query/wfs';

const DEFAULT_MAX_VERSIONS = 200;

/** Stands in for a property name in `Version.changed` when the shape moved. */
export const GEOMETRY_CHANGE = 'geometry';

/** What picks one entity out of the history layer. */
export interface Identity {
  property: LayerProperty;
  value: string;
}

export interface Version {
  feature: Feature;
  from: string;
  /** null while the version is still in force. */
  to: string | null;
  /** Properties that differ from the version before it. */
  changed: string[];
}

/**
 * The endpoint history is read from. With no `history.url` that is the WFS the
 * feature came from, credentials included. A dedicated one only ever gets its
 * own key — the main WFS key is not sent to a service it was not issued for.
 */
export function historyWfs(history: HistoryConfig, wfs: WfsConfig): WfsConfig {
  const inheritKey = !history.url && !history.apiKey;
  return {
    ...wfs,
    url: history.url || wfs.url,
    version: history.version || wfs.version,
    featurePrefix: history.workspace || wfs.featurePrefix,
    apiKey: inheritKey ? wfs.apiKey : history.apiKey,
    apiKeyHeader: inheritKey ? wfs.apiKeyHeader : history.apiKeyHeader,
  };
}

export function historyLayerName(history: HistoryConfig, layerName: string): string {
  return layerName.endsWith(history.versionedSuffix) ? layerName : `${layerName}${history.versionedSuffix}`;
}

export function maxVersions(history: HistoryConfig): number {
  return history.maxVersions ?? DEFAULT_MAX_VERSIONS;
}

/** The first configured identity column this feature actually carries. */
export function findIdentity(history: HistoryConfig, feature: Feature, properties: LayerProperty[]): Identity | null {
  for (const name of history.identityProperties) {
    const value: unknown = feature.get(name);
    if (value === undefined || value === null || value === '') continue;
    const property = properties.find((p) => p.property === name) ?? { property: name, type: 'xsd:string' };
    return { property, value: String(value) };
  }
  return null;
}

/** `gfid = 'abc'` — a number is only left bare when the column is numeric. */
export function identityCql({ property, value }: Identity): string {
  const name = /^[A-Za-z_]\w*$/.test(property.property) ? property.property : `"${property.property}"`;
  const bare = isNumericType(property.type) && /^-?\d+(\.\d+)?$/.test(value);
  return `${name} = ${bare ? value : `'${value.replace(/'/g, "''")}'`}`;
}

/**
 * GetFeature as a GET with a CQL filter. Unlike the XML POST, this names the
 * type as `workspace:layer` and needs no namespace URI, so the workspace name
 * is all there is to configure.
 */
export function historyUrl(history: HistoryConfig, wfs: WfsConfig, layerName: string, identity: Identity): string {
  const cfg = historyWfs(history, wfs);
  const version = cfg.version ?? '1.1.0';
  const isV2 = version.startsWith('2.');
  const url = new URL(cfg.url, window.location.origin);
  const params = {
    service: 'WFS',
    version,
    request: 'GetFeature',
    [isV2 ? 'typeNames' : 'typeName']: `${cfg.featurePrefix}:${historyLayerName(history, layerName)}`,
    srsName: requestSrsName(cfg),
    [isV2 ? 'count' : 'maxFeatures']: String(maxVersions(history)),
    // eslint-disable-next-line @typescript-eslint/naming-convention
    cql_filter: identityCql(identity),
  };
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

/** Serialized coordinates, for telling whether two features have the same shape. */
export function shape(feature: Feature | null): string | null {
  const geom = feature?.getGeometry() as { getCoordinates?: () => unknown } | undefined;
  return typeof geom?.getCoordinates === 'function' ? JSON.stringify(geom.getCoordinates()) : null;
}

const text = (feature: Feature, property: string): string => String((feature.get(property) as unknown) ?? '');

/** By instant where both parse — offsets may differ — and as text otherwise. */
function compareInstants(a: string, b: string): number {
  const difference = Date.parse(a) - Date.parse(b);
  return Number.isNaN(difference) ? a.localeCompare(b) : difference;
}

/** Orders the instances newest first and works out what each one changed. */
export function toVersions(history: HistoryConfig, features: Feature[], properties: LayerProperty[]): Version[] {
  const { validFromProperty, validToProperty } = history;
  const comparable = properties
    .filter((p) => !p.type.startsWith('gml:'))
    .map((p) => p.property)
    .filter((p) => p !== validFromProperty && p !== validToProperty);

  const ordered = [...features].sort((a, b) => compareInstants(text(a, validFromProperty), text(b, validFromProperty)));
  return ordered
    .map((feature, i) => {
      const previous = i > 0 ? ordered[i - 1] : null;
      const changed = previous ? comparable.filter((p) => text(feature, p) !== text(previous, p)) : [];
      if (previous && shape(feature) !== shape(previous)) changed.unshift(GEOMETRY_CHANGE);
      return { feature, from: text(feature, validFromProperty), to: text(feature, validToProperty) || null, changed };
    })
    .reverse();
}

export async function fetchHistory(
  history: HistoryConfig,
  wfs: WfsConfig,
  layerName: string,
  identity: Identity,
  signal?: AbortSignal
): Promise<Feature[]> {
  const cfg = historyWfs(history, wfs);
  const url = historyUrl(history, wfs, layerName, identity);
  const res = await fetchWithTimeout(url, { headers: credentialHeaders(cfg), signal });
  return (await readFeatureResponse(cfg, res, url)).features;
}
