import { useEffect, useMemo, useState } from 'react';
import { moveItem, newPick, type BaseMapPick } from '../map/baseMaps';
import type { BaseMaps } from '../map/useBaseMaps';

/** Rows rendered at once; past that, searching beats scrolling. */
const MAX_LISTED = 100;
const OPACITY_STEP = 0.05;
const PERCENT = 100;

function PickRow({
  pick,
  title,
  problem,
  onMoveUp,
  onMoveDown,
  onChange,
  onRemove,
}: {
  pick: BaseMapPick;
  title: string;
  problem: string | null;
  /** null at the end of the list. */
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onChange: (patch: Partial<BaseMapPick>) => void;
  onRemove: () => void;
}) {
  return (
    <li className="map-pick">
      <div className="map-pick-head">
        <label className="map-check" title={pick.id}>
          <input type="checkbox" checked={pick.visible} aria-label={`Show ${title}`} onChange={(e) => onChange({ visible: e.target.checked })} />
          <span className="map-title" dir="auto">
            {title}
          </span>
        </label>
        <button type="button" className="btn-ghost btn-icon" aria-label={`Move ${title} up`} disabled={!onMoveUp} onClick={onMoveUp ?? undefined}>
          ↑
        </button>
        <button
          type="button"
          className="btn-ghost btn-icon"
          aria-label={`Move ${title} down`}
          disabled={!onMoveDown}
          onClick={onMoveDown ?? undefined}
        >
          ↓
        </button>
        <button type="button" className="btn-ghost btn-icon" aria-label={`Remove ${title}`} onClick={onRemove}>
          ×
        </button>
      </div>
      <div className="map-opacity">
        <input
          type="range"
          min={0}
          max={1}
          step={OPACITY_STEP}
          value={pick.opacity}
          aria-label={`Opacity of ${title}`}
          onChange={(e) => onChange({ opacity: Number(e.target.value) })}
        />
        <span className="mono">{Math.round(pick.opacity * PERCENT)}%</span>
      </div>
      {problem !== null && <div className="error">{problem}</div>}
    </li>
  );
}

/** The gear on the map: which catalog products are on it, and in what order. */
export default function MapSettings({ baseMaps }: { baseMaps: BaseMaps }) {
  const { records, loading, error, picks, customized, failures, setPicks, reload } = baseMaps;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  // On the window: a button that goes away once pressed (Retry, Reset) takes the focus out of the panel
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const titles = useMemo(() => new Map(records.map((r) => [r.id, r.title])), [records]);
  const matches = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return needle ? records.filter((r) => r.title.toLowerCase().includes(needle) || r.id.toLowerCase().includes(needle)) : records;
  }, [records, search]);

  const problemOf = (id: string): string | null => failures[id] ?? (!loading && error === null && !titles.has(id) ? 'Not in the catalog' : null);
  const hasProblem = error !== null || picks.some((p) => p.visible && problemOf(p.id) !== null);
  const update = (index: number, patch: Partial<BaseMapPick>) => setPicks(picks.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const toggle = (id: string) => setPicks(picks.some((p) => p.id === id) ? picks.filter((p) => p.id !== id) : [...picks, newPick(id)]);

  return (
    <>
      <button
        type="button"
        className="map-settings-toggle"
        aria-label="Map settings"
        aria-expanded={open}
        title="Map settings"
        onClick={() => setOpen((v) => !v)}
      >
        ⚙{hasProblem && <span className="map-settings-alert" title="A base map could not be loaded" />}
      </button>
      {open && (
        <section className="map-settings" aria-label="Map settings">
          <header className="map-settings-header">
            <h2>Base maps</h2>
            {customized && (
              <button type="button" className="btn-ghost btn-inline" onClick={() => setPicks(null)}>
                Reset to defaults
              </button>
            )}
            <button type="button" className="btn-ghost btn-icon" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>

          {error !== null && (
            <div className="notice notice-error">
              Catalog: {error}{' '}
              <button type="button" className="btn-ghost btn-inline" onClick={reload}>
                Retry
              </button>
            </div>
          )}

          {picks.length === 0 ? (
            <p className="map-settings-empty">{loading ? 'Loading the catalog…' : 'No base maps selected'}</p>
          ) : (
            <ol className="map-picks">
              {/* listed the way they stack: the topmost first */}
              {picks
                .map((pick, i) => (
                  <PickRow
                    key={pick.id}
                    pick={pick}
                    title={titles.get(pick.id) ?? pick.id}
                    problem={problemOf(pick.id)}
                    onMoveUp={i < picks.length - 1 ? () => setPicks(moveItem(picks, i, i + 1)) : null}
                    onMoveDown={i > 0 ? () => setPicks(moveItem(picks, i, i - 1)) : null}
                    onChange={(patch) => update(i, patch)}
                    onRemove={() => toggle(pick.id)}
                  />
                ))
                .reverse()}
            </ol>
          )}

          <label className="map-settings-search">
            Add from the catalog ({records.length}
            {loading ? ', loading…' : ''})
            <input type="search" value={search} placeholder="Search by name or id" onChange={(e) => setSearch(e.target.value)} />
          </label>
          <ul className="map-catalog">
            {matches.slice(0, MAX_LISTED).map((r) => (
              <li key={r.id}>
                <label className="map-check" title={r.id}>
                  <input type="checkbox" checked={picks.some((p) => p.id === r.id)} onChange={() => toggle(r.id)} />
                  <span className="map-title" dir="auto">
                    {r.title}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {matches.length > MAX_LISTED && <p className="map-settings-empty">{matches.length - MAX_LISTED} more — search to narrow the list</p>}
          {matches.length === 0 && records.length > 0 && <p className="map-settings-empty">Nothing matches</p>}
        </section>
      )}
    </>
  );
}
