import type { CswRecord } from '../api/csw';

/** One catalog product on the map. Lists of these run bottom first, as `wmts.productIds` does. */
export interface BaseMapPick {
  id: string;
  visible: boolean;
  opacity: number;
}

/** A pick resolved to what its WMTS layer is built from. */
export interface BaseMapSpec extends BaseMapPick {
  capabilitiesUrl: string;
  layerId: string;
}

export const newPick = (id: string): BaseMapPick => ({ id, visible: true, opacity: 1 });

/** What the deployment puts on the map: the configured products, or the catalog's first when it names none. */
export function defaultPicks(configuredIds: string[], records: CswRecord[]): BaseMapPick[] {
  return (configuredIds.length > 0 ? configuredIds : records.slice(0, 1).map((r) => r.id)).map(newPick);
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function toSpecs(picks: BaseMapPick[], records: CswRecord[]): BaseMapSpec[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  return picks.flatMap((pick) => {
    const record = byId.get(pick.id);
    return record ? [{ ...pick, capabilitiesUrl: record.capabilitiesUrl, layerId: record.layerId }] : [];
  });
}

/** Per path, since several deployments can share one origin. */
const storageKey = () => `geo-query-ui:base-maps:${window.location.pathname}`;

const isPick = (v: unknown): v is BaseMapPick => {
  const pick = v as Partial<BaseMapPick> | null;
  return typeof pick?.id === 'string' && typeof pick.visible === 'boolean' && typeof pick.opacity === 'number';
};

/**
 * The user's own choice from an earlier visit, or null for the defaults. It is
 * dropped when the configured products have changed since, so a deployment that
 * switches base maps reaches everyone.
 */
export function loadPicks(configuredIds: string[]): BaseMapPick[] | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) ?? 'null') as { configuredIds?: unknown; picks?: unknown } | null;
    if (!saved || JSON.stringify(saved.configuredIds) !== JSON.stringify(configuredIds)) return null;
    return Array.isArray(saved.picks) && saved.picks.every(isPick) ? saved.picks : null;
  } catch {
    return null;
  }
}

export function savePicks(configuredIds: string[], picks: BaseMapPick[] | null): void {
  try {
    if (picks) localStorage.setItem(storageKey(), JSON.stringify({ configuredIds, picks }));
    else localStorage.removeItem(storageKey());
  } catch {
    // Storage can be full or blocked; the choice then lasts for this visit only
  }
}
