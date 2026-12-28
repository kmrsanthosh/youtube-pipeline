// Pictures from the air for a zoom: from the whole country down to the town, and in the US to the
// building. Only public-domain imagery is used (USGS The National Map; NASA GIBS elsewhere). The
// sharper worldwide mosaics are free for non-commercial use only, so they are not an option here.
// The place itself comes from OpenStreetMap, never from the model: a wrong coordinate is a wrong fact.
import fs from "node:fs";
import path from "node:path";
import { Pace } from "../core/pace";
import { locate } from "../data/gazetteer";
import type { Aerial } from "../schemas";

export interface Site {
  name: string;
  town: string;
  region: string | null;
  country: string;
}
export interface AerialCamera {
  /** Saves the pictures in `dir` and says what they show, or returns null when the site can't be placed for certain. */
  capture(site: Site, dir: string): Promise<(Aerial & { sourceUrl: string; attribution: string; license: string }) | null>;
  /** Upright pictures of one spot from space, each so many metres wide on the map (Mercator), for a Short. */
  above?(at: { lon: number; lat: number }, widths: number[], dir: string): Promise<{ layers: { file: string; width: number }[]; credit: string; license: string; attribution: string; sourceUrl: string }>;
}

export interface Hit {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  category?: string;
  type?: string;
  osm_type?: string;
  osm_id?: number;
  address?: Record<string, string>;
  geojson?: { type: string; coordinates: unknown };
}

const R = 6378137;
export const mercator = (lon: number, lat: number): [number, number] => [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
/** Map metres to metres on the ground: Mercator stretches everything away from the equator. */
const stretch = (lat: number) => 1 / Math.cos((lat * Math.PI) / 180);

export function kmApart(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const point = (h: Hit) => ({ lat: Number(h.lat), lon: Number(h.lon) });
const HOMES = /^(house|detached|semidetached_house|residential|apartments|terrace|bungalow|farm|dormitory)$/;
/** Pumps, bins and bus stops carry the shop's name too. */
const MINOR = /^(fuel|car_wash|bicycle_parking|waste_basket|bus_stop|parking|parking_space|atm|bench|charging_station|parking_entrance)$/;

/**
 * The one place that is meant, or why it can't be told. A chain with two branches in town is not one
 * place, and nobody's home is shown from above.
 */
export function chooseSite(site: Site, hits: Hit[]): { hit: Hit } | { why: string } {
  const town = locate(site.town, site.region, site.country);
  const near = hits.filter((h) => (town && !town.region ? kmApart(town, point(h)) <= 45 : plain(h.display_name).includes(plain(site.town))));
  if (!near.length) return { why: `no "${site.name}" found in or near ${site.town}` };
  const open = near.filter((h) => !(h.category === "building" && HOMES.test(h.type ?? "")) && !(h.category === "place" && h.type === "house"));
  if (!open.length) return { why: `"${site.name}" looks like somebody's home` };
  const real = open.filter((h) => !MINOR.test(h.type ?? ""));
  const pool = real.length ? real : open;
  // An address is one place however many things stand on it; a name may belong to several.
  if (!/^\d+\s/.test(site.name.trim())) {
    const same = pool.filter((h) => plain(h.name ?? "") === plain(pool[0]!.name ?? ""));
    if (same.some((h) => kmApart(point(h), point(same[0]!)) > 1.5)) return { why: `there is more than one "${pool[0]!.name || site.name}" around ${site.town}: give its street address` };
  }
  return { hit: pool.find((h) => ring(h)) ?? pool[0]! };
}

/** The largest outer outline of a building or site, in degrees. */
function ring(h: Hit): [number, number][] | null {
  const g = h.geojson;
  if (g?.type === "Polygon") return (g.coordinates as [number, number][][])[0] ?? null;
  if (g?.type === "MultiPolygon") return (g.coordinates as [number, number][][][]).map((p) => p[0]!).sort((a, b) => b.length - a.length)[0] ?? null;
  return null;
}

/** Centre, outline and size on the ground, in metres. */
export function footprint(h: Hit): { lat: number; lon: number; outline: [number, number][] | null; size: number } {
  const r = ring(h);
  if (!r || r.length < 4) return { ...point(h), outline: null, size: 0 };
  const lons = r.map((p) => p[0]);
  const lats = r.map((p) => p[1]);
  const lon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const lat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const [cx, cy] = mercator(lon, lat);
  const k = stretch(lat);
  const step = Math.max(1, Math.ceil(r.length / 80));
  const outline = r.filter((_, i) => i % step === 0 || i === r.length - 1).map(([x, y]): [number, number] => {
    const [mx, my] = mercator(x, y);
    return [(mx - cx) / k, (cy - my) / k];
  });
  const span = (i: 0 | 1) => Math.max(...outline.map((p) => p[i])) - Math.min(...outline.map((p) => p[i]));
  return { lat, lon, outline, size: Math.max(span(0), (span(1) * 16) / 9) };
}

/** Picture widths from the country to the closest one: each about a third of the one before, so none is blown up far. */
export function widths(wide: number, close: number): number[] {
  const steps = Math.max(1, Math.ceil(Math.log(wide / close) / Math.log(3.1)));
  return Array.from({ length: steps + 1 }, (_, i) => wide * (close / wide) ** (i / steps));
}

/** Closer than this the free pictures turn to blocks. A smaller building is ringed instead. */
const MIN_CLOSE = 700;

const WIDE: [number, number] = [2560, 1440];
const UPRIGHT: [number, number] = [1440, 2560];
const USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export";
const GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi";

export function pictureUrl(lon: number, lat: number, width: number, us: boolean, [W, H]: [number, number] = WIDE): string {
  const [x, y] = mercator(lon, lat);
  const half = (width * stretch(lat)) / 2;
  const v = (half * H) / W;
  const bbox = [x - half, y - v, x + half, y + v].map((n) => n.toFixed(1)).join(",");
  if (us) return `${USGS}?${new URLSearchParams({ bbox, bboxSR: "3857", imageSR: "3857", size: `${W},${H}`, format: "jpg", f: "image" })}`;
  const landsat = width < 420_000;
  return `${GIBS}?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.1.1", REQUEST: "GetMap", LAYERS: landsat ? "Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual" : "BlueMarble_ShadedRelief_Bathymetry", ...(landsat ? { TIME: "2000-12-01" } : {}), STYLES: "", SRS: "EPSG:3857", BBOX: bbox, WIDTH: String(W), HEIGHT: String(H), FORMAT: "image/jpeg" })}`;
}

// OpenStreetMap's own search allows one request a second, for light use, with an app name.
const pace = new Pace("nominatim", () => 40);

export class OpenAerial implements AerialCamera {
  constructor(private readonly userAgent: string) {}

  private async find(q: string): Promise<Hit[]> {
    return pace.run(async () => {
      // Its turn is held until a second has passed, so no other film asks sooner either.
      const second = new Promise((r) => setTimeout(r, 1100));
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "jsonv2", polygon_geojson: "1", addressdetails: "1", limit: "8", "accept-language": "en" })}`, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(30_000) });
      await second;
      if (!res.ok) throw new Error(`OpenStreetMap search answered HTTP ${res.status}`);
      return (await res.json()) as Hit[];
    });
  }

  private async picture(url: string, file: string): Promise<void> {
    let why = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 2000 * attempt));
      try {
        const res = await fetch(url, { headers: { "User-Agent": this.userAgent }, signal: AbortSignal.timeout(60_000) });
        const buf = Buffer.from(await res.arrayBuffer());
        // An error comes back as text or a blank tile, both with HTTP 200.
        if (res.ok && buf[0] === 0xff && buf[1] === 0xd8 && buf.length > 40_000) {
          fs.writeFileSync(file, buf);
          return;
        }
        why = `HTTP ${res.status}, ${buf.length} bytes`;
      } catch (e) {
        why = (e as Error).message;
      }
    }
    throw new Error(`no picture from ${new URL(url).hostname} (${why})`);
  }

  async above(at: { lon: number; lat: number }, widths: number[], dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    const layers = widths.map((w, i) => ({ file: `${i}.jpg`, width: Math.round(w) }));
    // All from NASA: the sharper American pictures are blank over the sea and beyond the border, and a town is close enough here.
    for (let i = 0; i < layers.length; i += 2) await Promise.all(layers.slice(i, i + 2).map((l) => this.picture(pictureUrl(at.lon, at.lat, l.width / stretch(at.lat), false, UPRIGHT), path.join(dir, l.file))));
    return {
      layers,
      credit: "Imagery: NASA",
      license: "Public domain imagery",
      attribution: "Satellite imagery: NASA Global Imagery Browse Services, part of NASA's ESDIS; Landsat data from USGS (public domain)",
      sourceUrl: "https://earthdata.nasa.gov/gibs",
    };
  }

  async capture(site: Site, dir: string) {
    const parts = (withRegion: boolean) => [site.name, site.town, withRegion ? site.region : null, site.country].filter(Boolean).join(", ");
    let hits = await this.find(parts(true));
    if (!hits.length && site.region) hits = await this.find(parts(false));
    const chosen = chooseSite(site, hits);
    if ("why" in chosen) throw new Error(chosen.why);
    const { hit } = chosen;
    const at = footprint(hit);
    const us = hit.address?.country_code === "us";
    const close = us ? Math.max(MIN_CLOSE, Math.min(4000, at.size * 2.6 || 600)) : 24_000;
    const list = widths(us ? 3_600_000 : 1_800_000, close);
    fs.mkdirSync(dir, { recursive: true });
    const layers: Aerial["layers"] = [];
    // Two at a time: quick enough, and polite to a free public service.
    for (let i = 0; i < list.length; i += 2) {
      await Promise.all(list.slice(i, i + 2).map((w, k) => this.picture(pictureUrl(at.lon, at.lat, w, us), path.join(dir, `${i + k}.jpg`))));
      layers.push(...list.slice(i, i + 2).map((w, k) => ({ file: `${i + k}.jpg`, width: Math.round(w) })));
    }
    return {
      layers,
      town: us ? Math.max(16_000, close * 3) : 90_000,
      site: Math.round(close),
      lat: at.lat,
      lon: at.lon,
      outline: at.outline ? at.outline.map(([x, y]): [number, number] => [x / close, y / close]) : null,
      close: us,
      credit: us ? "Imagery: USGS / Place: OpenStreetMap" : "Imagery: NASA, Landsat 2000 / Place: OpenStreetMap",
      license: "Public domain imagery; place data ODbL",
      attribution: `${us ? "Aerial imagery: USDA, USGS The National Map (public domain)" : "Satellite imagery: NASA Global Imagery Browse Services, part of NASA's ESDIS; Landsat data from USGS (public domain)"}. Place data © OpenStreetMap contributors, ODbL`,
      sourceUrl: hit.osm_type && hit.osm_id ? `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}` : "https://www.openstreetmap.org/copyright",
    };
  }
}
