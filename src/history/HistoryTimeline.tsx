import { useEffect, useMemo, useState } from 'react';
import type Feature from 'ol/Feature';
import type { HistoryConfig, WfsConfig } from '../config';
import { propertyLabel, type LayerProperty } from '../api/types';
import { GEOMETRY_CHANGE, fetchHistory, findIdentity, historyLayerName, maxVersions, toVersions, type Version } from './history';

interface Props {
  wfs: WfsConfig;
  history: HistoryConfig;
  layerName: string;
  feature: Feature | null;
  properties: LayerProperty[];
  onShowVersion: (feature: Feature | null) => void;
}

function formatInstant(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSpan(from: string, to: string | null): string {
  const start = new Date(from).getTime();
  const end = to ? new Date(to).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return '';
  const minutes = Math.max(0, Math.round((end - start) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export default function HistoryTimeline({ wfs, history, layerName, feature, properties, onShowVersion }: Props) {
  /** The feature history was asked for — picking another one closes it again. */
  const [openFor, setOpenFor] = useState<Feature | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  const open = feature !== null && openFor === feature;
  const identity = useMemo(() => (feature ? findIdentity(history, feature, properties) : null), [history, feature, properties]);

  useEffect(() => {
    setVersions([]);
    setActiveIndex(null);
    setError(null);
    setLoading(false);
    onShowVersion(null);
    if (!open || !identity) return;

    const controller = new AbortController();
    setLoading(true);
    fetchHistory(history, wfs, layerName, identity, controller.signal)
      .then((features) => {
        if (!controller.signal.aborted) setVersions(toVersions(history, features, properties));
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [open, attempt, wfs, history, layerName, identity, properties, onShowVersion]);

  if (!feature) return null;

  return (
    <section className="history">
      <div className="history-header">
        <span>History</span>
        {identity && (
          <span className="history-key mono" dir="ltr">
            {identity.property.property}={identity.value}
          </span>
        )}
        <button
          type="button"
          className="btn-ghost btn-tiny history-toggle"
          disabled={!identity}
          aria-expanded={open}
          title={`Read every version of this feature from ${historyLayerName(history, layerName)}`}
          onClick={() => setOpenFor(open ? null : feature)}
        >
          {open ? 'Hide history' : 'Show history'}
        </button>
      </div>

      {!identity && (
        <div className="history-empty">
          No identity column on this feature — looked for <span className="mono">{history.identityProperties.join(', ')}</span>
        </div>
      )}
      {loading && <div className="history-empty">Loading versions…</div>}
      {error && (
        <div className="history-empty history-error">
          {error}{' '}
          <button type="button" className="btn-ghost btn-tiny" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}
      {open && !loading && !error && identity && versions.length === 0 && <div className="history-empty">No versions found</div>}

      {open && versions.length >= maxVersions(history) && (
        <div className="history-empty">Showing {versions.length} versions, the configured limit — there may be more</div>
      )}

      <ol className="timeline">
        {(open ? versions : []).map((v, i) => {
          const isCurrent = v.to === null;
          const isActive = activeIndex === i;
          return (
            <li
              key={`${v.from}-${i}`}
              className={['timeline-item', isCurrent ? 'is-current' : '', isActive ? 'is-active' : ''].filter(Boolean).join(' ')}
              onClick={() => {
                const next = isActive ? null : i;
                setActiveIndex(next);
                onShowVersion(next === null ? null : v.feature);
              }}
            >
              <span className="timeline-dot" aria-hidden="true" />
              <div className="timeline-body">
                <div className="timeline-range mono" dir="ltr">
                  {formatInstant(v.from)} <span className="timeline-arrow">→</span> {v.to ? formatInstant(v.to) : 'now'}
                </div>
                <div className="timeline-meta">
                  <span className={`badge${isCurrent ? ' badge-current' : ''}`}>{isCurrent ? 'current' : `v${versions.length - i}`}</span>
                  <span className="timeline-span">{formatSpan(v.from, v.to)}</span>
                </div>
                {v.changed.length > 0 && (
                  <div className="timeline-changes">
                    {v.changed.slice(0, 6).map((p) => {
                      const known = properties.find((x) => x.property === p);
                      return (
                        <span key={p} className="chip" title={p}>
                          {p === GEOMETRY_CHANGE ? 'geometry' : known ? propertyLabel(known) : p}
                        </span>
                      );
                    })}
                    {v.changed.length > 6 && <span className="chip chip-more">+{v.changed.length - 6}</span>}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
