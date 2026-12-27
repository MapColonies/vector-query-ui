import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type OlMap from 'ol/Map';
import Collection from 'ol/Collection';
import type LayerGroup from 'ol/layer/Group';
import TileLayer from 'ol/layer/Tile';
import { fetchCswRecords } from '../src/api/csw';
import { BaseMapStack } from '../src/map/BaseMapStack';
import { defaultPicks, loadPicks, moveItem, newPick, savePicks, toSpecs } from '../src/map/baseMaps';

const wmts = { capabilitiesUrl: '', layer: '' };
const record = (id: string) => ({ id, title: id.toUpperCase(), capabilitiesUrl: `https://wmts/${id}`, layerId: `${id}-layer` });
const records = ['a', 'b', 'c'].map(record);

describe('fetchCswRecords', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const page = (ids: string[], next: number) =>
    `<csw:R xmlns:csw="c" xmlns:mc="m"><csw:SearchResults numberOfRecordsMatched="3" numberOfRecordsReturned="${ids.length}" nextRecord="${next}">${ids
      .map(
        (id) =>
          `<mc:MCRasterRecord><mc:productId>${id}</mc:productId><mc:productName>${id.toUpperCase()}</mc:productName><mc:links scheme="WMTS" name="${id}-layer">https://wmts/${id}</mc:links></mc:MCRasterRecord>`
      )
      .join('')}</csw:SearchResults></csw:R>`;

  const serve = (...pages: string[]) => {
    const mock = vi.fn(async () => Promise.resolve(new Response(pages.shift())));
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  it('should read every page, reporting what it has after each.', async () => {
    const mock = serve(page(['a', 'b'], 3), page(['c'], 0));
    const seen: number[] = [];

    const found = await fetchCswRecords('https://csw', wmts, undefined, (r) => seen.push(r.length));

    expect(found).toEqual(records);
    expect(seen).toEqual([2, 3]);
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('should stop when the catalog does not advance or points past its end.', async () => {
    const stuck = serve(page(['a'], 1));
    await fetchCswRecords('https://csw', wmts);
    expect(stuck).toHaveBeenCalledTimes(1);

    const past = serve(page(['a', 'b', 'c'], 4));
    await fetchCswRecords('https://csw', wmts);
    expect(past).toHaveBeenCalledTimes(1);
  });
});

describe('picks', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('should default to the configured products, or the first of the catalog.', () => {
    expect(defaultPicks(['b', 'a'], records)).toEqual([newPick('b'), newPick('a')]);
    expect(defaultPicks([], records)).toEqual([newPick('a')]);
    expect(defaultPicks([], [])).toEqual([]);
  });

  it('should move within the list only.', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
  });

  it('should skip products the catalog does not have.', () => {
    expect(toSpecs([newPick('gone'), newPick('b')], records).map((s) => s.layerId)).toEqual(['b-layer']);
  });

  it('should remember a choice until the configuration changes or it is reset.', () => {
    savePicks(['a'], [newPick('b')]);
    expect(loadPicks(['a'])).toEqual([newPick('b')]);
    expect(loadPicks(['c'])).toBeNull();

    savePicks(['a'], null);
    expect(loadPicks(['a'])).toBeNull();
  });

  it('should ignore a damaged stored value.', () => {
    savePicks(['a'], [{ id: 'b' } as never]);
    expect(loadPicks(['a'])).toBeNull();
  });
});

describe('BaseMapStack', () => {
  const setup = () => {
    // The real map needs a ResizeObserver, which jsdom lacks
    const mapLayers = new Collection<LayerGroup>();
    const map = { getLayers: () => mapLayers } as unknown as OlMap;
    const layers: Record<string, TileLayer> = {};
    const load = vi.fn(async ({ id }: { id: string }) => {
      if (id === 'c') throw new Error('boom');
      layers[id] = new TileLayer();
      return Promise.resolve(layers[id]);
    });
    const onStatus = vi.fn();
    const stack = new BaseMapStack(map, load, onStatus);
    const shown = () => mapLayers.item(0).getLayers().getArray();
    return { stack, layers, load, onStatus, shown };
  };
  const flush = async () => new Promise((resolve) => setTimeout(resolve));
  const specs = (...ids: string[]) => toSpecs(ids.map(newPick), records);

  it('should reorder, fade and hide without loading again.', async () => {
    const { stack, layers, load, shown } = setup();
    stack.sync(specs('a', 'b'));
    await flush();
    expect(shown()).toEqual([layers.a, layers.b]);

    const [b, a] = specs('b', 'a');
    stack.sync([
      { ...b, opacity: 0.5 },
      { ...a, visible: false },
    ]);

    expect(shown()).toEqual([layers.b, layers.a]);
    expect(layers.b.getOpacity()).toBe(0.5);
    expect(layers.a.getVisible()).toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('should not add a product removed while it was loading.', async () => {
    const { stack, shown } = setup();
    stack.sync(specs('a'));
    stack.sync([]);
    await flush();

    expect(shown()).toEqual([]);
  });

  it('should report a failure, keep the others and retry when shown again.', async () => {
    const { stack, layers, load, onStatus, shown } = setup();
    stack.sync(specs('a', 'c'));
    await flush();
    expect(onStatus).toHaveBeenLastCalledWith('c', 'boom');
    expect(shown()).toEqual([layers.a]);

    stack.sync(specs('a', 'c'));
    expect(load).toHaveBeenCalledTimes(2);

    stack.sync(specs('a', 'c').map((s) => ({ ...s, visible: s.id !== 'c' })));
    stack.sync(specs('a', 'c'));
    expect(load).toHaveBeenCalledTimes(3);
  });
});
