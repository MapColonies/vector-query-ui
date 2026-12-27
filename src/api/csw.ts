/**
 * Discovers raster products from a MapColonies CSW catalog.
 *
 * Each record carries its own WMTS capabilities URL — there is no single
 * document listing every product — so the catalog is how the base map finds
 * anything to show. Mirrors the request and record shape used by
 * MapColonies/geojson-viewer.
 */
import { credentialHeaders, type WmtsConfig } from '../config';
import { withKey } from '../map/wmts';
import { fetchWithTimeout } from './http';

export interface CswRecord {
  /** productId — stable, and what `wmts.productIds` matches against. */
  id: string;
  /** productName, for the picker. */
  title: string;
  capabilitiesUrl: string;
  /** The layer identifier inside that capabilities document. */
  layerId: string;
}

const PAGE_SIZE = 100;

const getRecordsBody = (startPosition: number) => `<?xml version="1.0" encoding="UTF-8"?>
<csw:GetRecords xmlns:csw="http://www.opengis.net/cat/csw/2.0.2" service="CSW" version="2.0.2"
  maxRecords="${PAGE_SIZE}" startPosition="${startPosition}"
  outputSchema="http://schema.mapcolonies.com/raster" xmlns:mc="http://schema.mapcolonies.com/raster">
  <csw:Query typeNames="mc:MCRasterRecord">
    <csw:ElementSetName>full</csw:ElementSetName>
    <csw:Constraint version="1.1.0">
      <Filter xmlns="http://www.opengis.net/ogc">
        <PropertyIsEqualTo>
          <PropertyName>mc:type</PropertyName>
          <Literal>RECORD_RASTER</Literal>
        </PropertyIsEqualTo>
      </Filter>
    </csw:Constraint>
  </csw:Query>
</csw:GetRecords>`;

/** Namespaced or not, depending on how the catalog serializes. */
function firstText(record: Element, names: string[]): string {
  for (const name of names) {
    const value = record.getElementsByTagName(name).item(0)?.textContent.trim();
    if (value) return value;
  }
  return '';
}

function elements(record: Element, names: string[]): Element[] {
  for (const name of names) {
    const nodes = Array.from(record.getElementsByTagName(name));
    if (nodes.length > 0) return nodes;
  }
  return [];
}

function parseRecords(doc: Document): CswRecord[] {
  const nodes = elements(doc.documentElement, ['mc:MCRasterRecord', 'MCRasterRecord']);
  return nodes.flatMap((record) => {
    const id = firstText(record, ['mc:productId', 'productId']);
    if (!id) return [];
    const links = elements(record, ['mc:links', 'links']);
    const wmtsLink = links.find((l) => l.getAttribute('scheme') === 'WMTS') ?? links.find((l) => l.getAttribute('scheme') === 'WMTS_KVP');
    const capabilitiesUrl = wmtsLink?.textContent.trim().replace(/^['"]+|['"]+$/g, '') ?? '';
    if (!capabilitiesUrl) return [];
    return [
      {
        id,
        title: firstText(record, ['mc:productName', 'productName']) || id,
        capabilitiesUrl,
        layerId: wmtsLink?.getAttribute('name') || id,
      },
    ];
  });
}

async function fetchPage(cswUrl: string, cfg: WmtsConfig, startPosition: number, signal?: AbortSignal): Promise<Document> {
  const res = await fetchWithTimeout(withKey(cswUrl, cfg), {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml', ...(cfg.apiKeyParam ? {} : credentialHeaders(cfg)) },
    body: getRecordsBody(startPosition),
    signal,
  });
  if (!res.ok) throw new Error(`CSW GetRecords failed (HTTP ${res.status})`);

  const text = await res.text();
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error(`${cswUrl} did not return a CSW document`);
  }

  const exception = doc.querySelector('ExceptionText, ServiceException')?.textContent.trim();
  if (exception) throw new Error(`CSW: ${exception}`);
  return doc;
}

/** Where the next page starts, or 0 after the last one. */
function nextPosition(doc: Document, startPosition: number): number {
  const results = elements(doc.documentElement, ['csw:SearchResults', 'SearchResults'])[0] as Element | undefined;
  const count = (name: string) => Number(results?.getAttribute(name) ?? 0);
  const next = count('nextRecord');
  // Catalogs end with 0 or with a position past the end; one that does not advance would loop forever
  return count('numberOfRecordsReturned') > 0 && next > startPosition && next <= count('numberOfRecordsMatched') ? next : 0;
}

/**
 * Every product in the catalog. `onPage` gets all those read so far after each
 * page. The catalog sits behind the same key as the tiles it lists.
 */
export async function fetchCswRecords(
  cswUrl: string,
  cfg: WmtsConfig,
  signal?: AbortSignal,
  onPage?: (records: CswRecord[]) => void
): Promise<CswRecord[]> {
  const byId = new Map<string, CswRecord>();
  let startPosition = 1;
  while (startPosition > 0) {
    // eslint-disable-next-line no-await-in-loop -- each page names the next
    const doc = await fetchPage(cswUrl, cfg, startPosition, signal);
    for (const record of parseRecords(doc)) {
      if (!byId.has(record.id)) byId.set(record.id, record);
    }
    onPage?.([...byId.values()]);
    startPosition = nextPosition(doc, startPosition);
  }
  return [...byId.values()];
}
