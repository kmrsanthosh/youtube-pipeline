// A printed map on the desk (Natural Earth, public domain). The camera travels to each place as it
// is named, a pin drops, and a route is inked between them when the story moves.
import { geoAlbersUsa, geoGraticule10, geoMercator, geoNaturalEarth1, geoPath, type GeoPermissibleObjects, type GeoProjection } from "d3-geo";
import React, { useMemo } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import usAtlas from "us-atlas/states-10m.json";
import worldAtlas from "world-atlas/countries-50m.json";
import { MarginNote, inkOpts, Ink, seedOf } from "../hand";
import { Cam, Sheet, ease, settle, useShot, type CamKey } from "../stage";
import { C, sans, serif, TEX_PAPER_SEA } from "../theme";
import type { ShotData } from "../types";

type Topo = Topology<Record<string, GeometryCollection<{ name: string }>>>;
const world = worldAtlas as unknown as Topo;
const us = usAtlas as unknown as Topo;
const countries = feature(world, world.objects.countries!).features;
const borders = mesh(world, world.objects.countries!, (a, b) => a !== b);
const states = feature(us, us.objects.states!).features;
const stateLines = mesh(us, us.objects.states!, (a, b) => a !== b);

const X = 60;
const Y = 40;
const W = 1800;
const H = 1000;

export const MapShot: React.FC<{ data: Extract<ShotData, { type: "map" }>; heading: string | null; note: string | null }> = ({ data, heading, note }) => {
  const { f, id, cue, cues, dur } = useShot();
  const seed = seedOf(id);
  const { project, land, lines, graticule, regions } = useMemo(() => {
    const pts = data.places.map((p) => [p.lon, p.lat] as [number, number]);
    let proj: GeoProjection;
    const pad: [[number, number], [number, number]] = [[90, 90], [W - 90, H - 90]];
    if (data.us) proj = geoAlbersUsa().fitExtent([[200, 130], [W - 200, H - 70]], feature(us, us.objects.nation!) as GeoPermissibleObjects);
    else {
      const lons = pts.map((p) => p[0]);
      const lats = pts.map((p) => p[1]);
      const cx = (Math.min(...lons) + Math.max(...lons)) / 2;
      const cy = (Math.min(...lats) + Math.max(...lats)) / 2;
      const spanX = Math.max(26, (Math.max(...lons) - Math.min(...lons)) * 1.5);
      const spanY = Math.max(15, (Math.max(...lats) - Math.min(...lats)) * 1.7);
      if (spanX > 150 || spanY > 95) proj = geoNaturalEarth1().fitExtent([[-40, 20], [W + 40, H - 20]], { type: "Sphere" });
      else {
        const box = { type: "MultiPoint", coordinates: [[cx - spanX / 2, Math.max(-60, cy - spanY / 2)], [cx + spanX / 2, Math.min(74, cy + spanY / 2)]] };
        proj = geoMercator().fitExtent(pad, box as GeoPermissibleObjects);
      }
    }
    proj.clipExtent?.([[-20, -20], [W + 20, H + 20]]);
    const path = geoPath(proj);
    const pool = data.us ? states : countries;
    return {
      project: (lon: number, lat: number) => proj([lon, lat]) ?? [W / 2, H / 2],
      land: pool.map((c) => path(c) ?? "").join(" "),
      lines: path(data.us ? stateLines : borders) ?? "",
      graticule: data.us ? "" : (path(geoGraticule10()) ?? ""),
      regions: data.places.map((p) => (p.region ? (path(pool.find((c) => c.properties.name === p.region) as GeoPermissibleObjects) ?? "") : "")),
    };
  }, [data]);
  const pos = data.places.map((p) => project(p.lon, p.lat) as [number, number]);
  const n = pos.length;
  // Travel only as far as keeps the map's edges off screen.
  const z = n === 1 ? 1.34 : 1.22;
  const lim = (v: number, half: number, size: number) => Math.max(half / z + 20, Math.min(size - half / z - 20, v));
  const keys: CamKey[] = [{ at: 0, x: 960, y: 540, z: 1.02 }];
  const spread = n > 1 ? Math.hypot(...[0, 1].map((k) => Math.max(...pos.map((p) => p[k]!)) - Math.min(...pos.map((p) => p[k]!)))) : 0;
  if (n === 1 || spread > 520) pos.forEach((p, i) => keys.push({ at: Math.max(4, cue(i) - 20), x: lim(X + p[0], 960, 1920), y: lim(Y + p[1], 540, 1080), z, over: 38 }));
  else keys.push({ at: Math.max(4, cue(0) - 20), x: lim(X + pos.reduce((a, p) => a + p[0], 0) / n, 960, 1920), y: lim(Y + pos.reduce((a, p) => a + p[1], 0) / n, 540, 1080), z: 1.3, over: 44 });
  const lastCue = Math.max(...cues);
  if (n > 2 && spread > 520 && dur - lastCue > 80) keys.push({ at: lastCue + 40, x: 960, y: 540, z: 1.05, over: 44 });
  // The title goes in a corner no place needs.
  const busy = (x: number, y: number) => pos.some((p) => Math.abs(p[0] / W - x) < 0.36 && Math.abs(p[1] / H - y) < 0.34);
  const corner: React.CSSProperties = !busy(0, 0) ? { left: 96, top: 62 } : !busy(1, 1) ? { right: 96, bottom: 62 } : !busy(1, 0) ? { right: 96, top: 62 } : { left: 96, top: 62 };
  const main = Math.max(0, data.places.findIndex((p) => p.highlight));
  return (
    <>
      <Cam keys={keys} push={0.7}>
        <Sheet x={X} y={Y} w={W} h={H} seed={id} tilt={0} land={false}>
          <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: TEX_PAPER_SEA }}>
            <svg width={W} height={H}>
              {graticule ? <path d={graticule} fill="none" stroke="#7E98A8" strokeWidth={1.2} opacity={0.35} /> : null}
              {/* Water lines along the coast, as on an engraved map. */}
              <path d={land} fill="none" stroke="#8FA9B8" strokeWidth={22} strokeLinejoin="round" opacity={0.22} />
              <path d={land} fill="none" stroke="#8FA9B8" strokeWidth={10} strokeLinejoin="round" opacity={0.35} />
              <path d={land} fill="#F3EAD7" stroke="#5F5747" strokeWidth={2.2} strokeLinejoin="round" />
              <path d={lines} fill="none" stroke="#8D8268" strokeWidth={1.7} strokeDasharray="7 5" />
              {regions.map((d, i) => (d ? <path key={i} d={d} fill={data.places[i]!.highlight ? C.signal : "#D9A27E"} fillOpacity={0.62 * ease(f, cue(i) - 4, cue(i) + 14)} stroke={C.signal} strokeWidth={3 * ease(f, cue(i) - 4, cue(i) + 14)} /> : null))}
              {data.route
                ? pos.slice(1).map((p, i) => {
                    const a = pos[i]!;
                    const at = cue(i + 1) - 16;
                    const bow = Math.hypot(p[0] - a[0], p[1] - a[1]) * 0.2;
                    return <g key={i}>{f > at ? <Ink make={(g) => g.curve([a, [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2 - bow], p], inkOpts(seed + i, { stroke: C.signal, strokeWidth: 7, disableMultiStroke: true, roughness: 0.6 }))} progress={ease(f, at, at + 22)} /> : null}</g>;
                  })
                : null}
            </svg>
          </div>
          {data.places.map((p, i) => {
            const [x, y] = pos[i]!;
            const t = settle(f, cue(i) - 5, cue(i) + 7);
            const o = ease(f, cue(i) - 5, cue(i));
            // Labels go to the side with more room, and away from a neighbour just to the right.
            const crowd = pos.some((q, j) => j !== i && q[0] > x && q[0] - x < 420 && Math.abs(q[1] - y) < 70);
            const leftSide = x > W - 480 || crowd;
            return (
              <React.Fragment key={i}>
                {!p.region ? (
                  <svg width={60} height={84} style={{ position: "absolute", left: x - 30, top: y - 74, opacity: o, transform: `translateY(${(1 - t) * -90}px)`, overflow: "visible", filter: "drop-shadow(6px 8px 5px rgba(40,30,15,0.4))" }}>
                    <path d="M30 74 C12 48 6 38 6 26 a24 24 0 0 1 48 0 C54 38 48 48 30 74Z" fill={p.highlight || n === 1 ? C.signal : "#41586A"} stroke="#FDFAF4" strokeWidth={3} />
                    <circle cx={30} cy={26} r={9} fill="#FDFAF4" />
                  </svg>
                ) : null}
                <div style={{ position: "absolute", ...(p.region ? { left: x - 250, width: 500, display: "flex", flexDirection: "column", alignItems: "center" } : leftSide ? { right: W - x + 42 } : { left: x + 42 }), top: p.region ? y - 40 : y - 78, opacity: ease(f, cue(i) + 2, cue(i) + 12), textAlign: p.region ? "center" : leftSide ? "right" : "left" }}>
                  <span style={{ display: "inline-block", background: "rgba(253,250,244,0.94)", padding: "5px 16px 7px", boxShadow: "0 4px 12px rgba(58,42,20,0.26)" }}>
                    <span style={{ display: "block", fontFamily: serif, fontWeight: 600, fontSize: 46, lineHeight: 1.08, color: C.ink, whiteSpace: "nowrap" }}>{p.name}</span>
                    {p.label ? <span style={{ display: "block", fontFamily: sans, fontWeight: 500, fontSize: 28, lineHeight: 1.2, color: C.graphite, maxWidth: 420 }}>{p.label}</span> : null}
                  </span>
                </div>
              </React.Fragment>
            );
          })}
          {note ? <MarginNote text={note} seed={seed + 8} x={Math.max(260, Math.min(W - 260, pos[main]![0] + (pos[main]![0] > W / 2 ? -300 : 300)))} y={Math.min(H - 90, pos[main]![1] + 170)} tx={pos[main]![0]} ty={pos[main]![1] + 16} w={400} /> : null}
        </Sheet>
      </Cam>
      {heading ? <div style={{ position: "absolute", ...corner, padding: "10px 26px 12px", background: "rgba(253,250,244,0.95)", boxShadow: "0 8px 22px rgba(58,42,20,0.28)", fontFamily: serif, fontWeight: 600, fontSize: 48, color: C.ink, transform: "rotate(-0.6deg)", opacity: ease(f, -4, 8) }}>{heading}</div> : null}
    </>
  );
};
