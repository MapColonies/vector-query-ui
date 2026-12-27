import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WmtsConfig } from '../config';
import { fetchCswRecords, type CswRecord } from '../api/csw';
import { defaultPicks, loadPicks, savePicks, toSpecs, type BaseMapPick } from './baseMaps';

export interface BaseMaps {
  records: CswRecord[];
  loading: boolean;
  /** Why the catalog could not be read (to the end). */
  error: string | null;
  /** On the map, bottom first. */
  picks: BaseMapPick[];
  /** Whether the picks are the user's own rather than the configured ones. */
  customized: boolean;
  /** Load errors by product id. */
  failures: Record<string, string | null>;
  /** null goes back to the configured ones. */
  setPicks: (picks: BaseMapPick[] | null) => void;
  reload: () => void;
}

/** The catalog's products and which of them are on the map. */
export function useBaseMaps(wmts: WmtsConfig) {
  const configuredIds = useMemo(() => [...new Set((wmts.productIds ?? []).filter(Boolean))], [wmts]);
  const [records, setRecords] = useState<CswRecord[]>([]);
  const [loading, setLoading] = useState(!!wmts.cswUrl);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [own, setOwn] = useState(() => loadPicks(configuredIds));
  const [failures, setFailures] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const { cswUrl } = wmts;
    if (!cswUrl) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    // Page by page, so a long catalog does not hold up the maps it has already named
    fetchCswRecords(cswUrl, wmts, ctrl.signal, setRecords)
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [wmts, attempt]);

  const picks = useMemo(() => own ?? defaultPicks(configuredIds, records), [own, configuredIds, records]);
  const specs = useMemo(() => toSpecs(picks, records), [picks, records]);
  const missingIds = useMemo(
    () => (loading || error !== null ? [] : configuredIds.filter((id) => !records.some((r) => r.id === id))),
    [loading, error, configuredIds, records]
  );

  const setPicks = useCallback(
    (next: BaseMapPick[] | null) => {
      setOwn(next);
      savePicks(configuredIds, next);
    },
    [configuredIds]
  );
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const reportStatus = useCallback((id: string, message: string | null) => setFailures((cur) => ({ ...cur, [id]: message })), []);

  const baseMaps: BaseMaps = { records, loading, error, picks, customized: own !== null, failures, setPicks, reload };
  return { baseMaps, specs, missingIds, reportStatus };
}
