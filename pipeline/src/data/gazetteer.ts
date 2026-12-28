// Where places are: coordinates come from a table (Natural Earth, public domain), never from the model.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { geoArea, geoBounds, geoCentroid } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import usAtlas from "us-atlas/states-10m.json" with { type: "json" };
import worldAtlas from "world-atlas/countries-50m.json" with { type: "json" };

type Row = [name: string, alt: string, region: string, country: string, iso: string, lat: number, lon: number, pop: number];
type Topo = Topology<Record<string, GeometryCollection<{ name: string }>>>;

export interface Located {
  name: string;
  lat: number;
  lon: number;
  us: boolean;
  /** Atlas name to shade, for countries and US states. */
  region: string | null;
}

let rows: Row[] | null = null;
const cities = () => (rows ??= JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "places.json"), "utf8")) as Row[]);
const countries = feature(worldAtlas as unknown as Topo, (worldAtlas as unknown as Topo).objects.countries!).features;
const states = feature(usAtlas as unknown as Topo, (usAtlas as unknown as Topo).objects.states!).features;

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(city|state) of\b|\bthe\b/g, "").replace(/\bst\b\.?/g, "saint").replace(/[^a-z0-9]+/g, " ").trim();
const ALIAS: Record<string, string> = {
  us: "united states of america", usa: "united states of america", "u s": "united states of america", "united states": "united states of america", america: "united states of america",
  uk: "united kingdom", "u k": "united kingdom", britain: "united kingdom", "great britain": "united kingdom", england: "united kingdom",
  "czech republic": "czechia", uae: "united arab emirates", "new york city": "new york", "washington dc": "washington", "washington d c": "washington",
};
const key = (s: string) => ALIAS[norm(s)] ?? norm(s);

/** The country or state that goes by this atlas name: which atlas, and where its mainland lies, in metres on the map (Mercator). Islands and lands overseas would push the middle out to sea. */
export function shapeOf(name: string, us: boolean): { atlas: "world" | "us"; name: string; west: number; east: number; south: number; north: number } | null {
  const f = (us ? states : countries).find((x) => x.properties.name === name);
  if (!f) return null;
  const parts = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map((coordinates) => ({ type: "Polygon" as const, coordinates })) : [f.geometry];
  const main = parts.map((p) => ({ p, a: geoArea(p as never) })).sort((x, y) => y.a - x.a)[0]!.p;
  const [[w, s], [e, n]] = geoBounds(main as never);
  const x = (lon: number) => (6378137 * lon * Math.PI) / 180;
  const y = (lat: number) => 6378137 * Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(80, lat)) * Math.PI) / 360));
  return { atlas: us ? "us" : "world", name, west: x(w), east: x(e < w ? e + 360 : e), south: y(s), north: y(n) };
}

export function locate(name: string, region: string | null, country: string): Located | null {
  const n = key(name);
  const c = key(country);
  const r = region ? key(region) : null;
  const inUs = c === "united states of america" || !country.trim();
  const byCentre = (list: typeof countries, us: boolean): Located | null => {
    const hit = list.find((f) => key(f.properties.name) === n);
    if (!hit) return null;
    const [lon, lat] = geoCentroid(hit);
    return { name, lat, lon, us, region: hit.properties.name };
  };
  if (!r || r === n) {
    // "Texas", "Japan": the place is the region itself. "New York, New York" stays a city.
    if (n === c) return byCentre(countries, false);
    if (inUs && !r) {
      const s = byCentre(states, true);
      if (s && n !== "new york" && n !== "washington") return s;
    }
  }
  const sameCountry = (x: Row) => !c || key(x[3]) === c || (c.length === 2 && x[4].toLowerCase() === c);
  // Rows are sorted by population, so the first match is the city people mean.
  const hits = cities().filter((x) => (key(x[0]) === n || x[1].split("|").some((a) => a && key(a) === n)) && sameCountry(x));
  const hit = (r ? hits.find((x) => key(x[2]) === r) : undefined) ?? (r && inUs ? undefined : hits[0]);
  if (hit) return { name, lat: hit[5], lon: hit[6], us: hit[4] === "US", region: null };
  if (inUs) {
    const s = byCentre(states, true);
    if (s) return s;
  }
  return byCentre(countries, false);
}
