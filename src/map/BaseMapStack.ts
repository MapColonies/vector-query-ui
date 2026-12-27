import type OlMap from 'ol/Map';
import Collection from 'ol/Collection';
import LayerGroup from 'ol/layer/Group';
import type TileLayer from 'ol/layer/Tile';
import type { BaseMapSpec } from './baseMaps';

interface Entry {
  /** null while loading, and for good once `failed`. */
  layer: TileLayer | null;
  failed: boolean;
}

/**
 * The catalog products under everything else on the map. Layers are kept
 * between changes, so moving, hiding or fading one does not fetch its
 * capabilities and tiles again.
 */
export class BaseMapStack {
  private readonly group = new LayerGroup();
  private readonly entries = new Map<string, Entry>();
  private specs: BaseMapSpec[] = [];

  /** `onStatus` gets an error message, or null when a product starts loading. */
  public constructor(
    map: OlMap,
    private readonly load: (spec: BaseMapSpec) => Promise<TileLayer>,
    private readonly onStatus: (id: string, error: string | null) => void
  ) {
    map.getLayers().insertAt(0, this.group);
  }

  /** Bottom first. */
  public sync(specs: BaseMapSpec[]): void {
    this.specs = specs;
    for (const [id, entry] of this.entries) {
      const spec = specs.find((s) => s.id === id);
      // a failed one is forgotten when hidden, so showing it again retries
      if (!spec || (entry.failed && !spec.visible)) this.entries.delete(id);
    }
    for (const spec of specs) {
      if (spec.visible && !this.entries.has(spec.id)) this.start(spec);
    }
    this.arrange();
  }

  private start(spec: BaseMapSpec): void {
    const entry: Entry = { layer: null, failed: false };
    this.entries.set(spec.id, entry);
    this.onStatus(spec.id, null);
    // Removed (and maybe added again) while loading: this entry is no longer the one in use
    const isCurrent = () => this.entries.get(spec.id) === entry;
    this.load(spec).then(
      (layer) => {
        if (!isCurrent()) return;
        entry.layer = layer;
        this.arrange();
      },
      (error: unknown) => {
        if (!isCurrent()) return;
        entry.failed = true;
        this.onStatus(spec.id, error instanceof Error ? error.message : String(error));
      }
    );
  }

  private arrange(): void {
    const layers = this.specs.flatMap((spec) => {
      const layer = this.entries.get(spec.id)?.layer;
      if (!layer) return [];
      layer.setVisible(spec.visible);
      layer.setOpacity(spec.opacity);
      return [layer];
    });
    const shown = this.group.getLayers().getArray();
    if (layers.length !== shown.length || layers.some((layer, i) => layer !== shown[i])) {
      this.group.setLayers(new Collection(layers));
    }
  }
}
