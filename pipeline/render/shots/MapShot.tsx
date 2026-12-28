// A map cut out of paper (Natural Earth, public domain): the land lies on the cream sheet with an inked coast, and
// the country being talked about is a piece of coloured paper lifted off it. The camera travels to each place as it
// is named, a pin drops, and a route is inked between them when the story moves.
import { geoAlbersUsa, geoGraticule10, geoMercator, geoNaturalEarth1, geoPath, type GeoPermissibleObjects, type GeoProjection } from "d3-geo";
import React, { useMemo } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import usAtlas from "us-atlas/states-10m.json";
import worldAtlas from "world-atlas/countries-50m.json";
import { MarginNote, inkOpts, Ink, seedOf } from "../hand";
import { Cam, ease, settle, useShot, type CamKey } from "../stage";
import { Cut, SHEET_TEX, held } from "../cut";
import { PAPERS, PRINT } from "../palette";
import { C, sans, serif } from "../theme";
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
    proj.clipExtent?.([[-700, -700], [W + 700, H + 700]]); // its straight edge stays out of the frame
    const path = geoPath(proj);
    const pool = data.us ? states : countries;
    return {
      project: (lon: number, lat: number) => proj([lon, lat]) ?? [W / 2, H / 2],
      land: pool.map((c) => path(c) ?? "").join(" "),
      lines: path(data.us ? stateLines : borders) ?? "",
      graticule: data.us ? "" : (path(geoGraticule10()) ?? ""),
      // A region too small to be seen under its own name (Hong Kong on a map of the world) is a place with a pin.
      regions: data.places.map((p) => {
        const shape = p.region ? pool.find((c) => c.properties.name === p.region) : undefined;
        if (!shape) return "";
        const [[x0, y0], [x1, y1]] = path.bounds(shape as GeoPermissibleObjects);
        return Math.max(x1 - x0, y1 - y0) < 110 ? "" : (path(shape as GeoPermissibleObjects) ?? "");
      }),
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
      <Cam keys={keys} push={0.7} tilt={17}>
        <div style={{ position: "absolute", left: X, top: Y, width: W, height: H }}>
          {/* Pale water, blue relief and one inked route. */}
          <div style={{ position: "absolute", inset: 0 }}>
            <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
              <defs>
                <pattern id={`land-${id}`} width={600} height={600} patternUnits="userSpaceOnUse">
                  <rect width={600} height={600} fill="#E2CDA4" />
                  <image href={SHEET_TEX.craft.slice(4, -1)} width={600} height={600} style={{ mixBlendMode: "soft-light" }} />
                </pattern>
                <filter id={`craft-${id}`} x="-5%" y="-5%" width="110%" height="110%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.55 0.7" numOctaves={3} seed={seed % 90} result="n" />
                  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.12  0 0 0 0 0.07  0 0 0 0 0.03  0.5 0.4 0 0 -0.36" result="g" />
                  <feComposite in="g" in2="SourceAlpha" operator="in" result="m" />
                  <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="m" /></feMerge>
                </filter>
              </defs>
              {graticule ? <path d={graticule} fill="none" stroke={PRINT.blue} strokeWidth={1.2} opacity={0.17} /> : null}
              {/* The sea is the bare sheet, with the engraver's lines following the coast. */}
              {[[44, 0.10], [27, 0.16], [12, 0.26]].map(([w, o]) => <React.Fragment key={w}><path d={land} fill="none" stroke={PRINT.blue} strokeWidth={w! + 2.6} strokeLinejoin="round" opacity={o} /><path d={land} fill="none" stroke={PRINT.paper} strokeWidth={w} strokeLinejoin="round" /></React.Fragment>)}
              <g style={{ filter: "drop-shadow(2px 3px 2px rgba(48,30,14,0.36)) drop-shadow(8px 12px 10px rgba(48,30,14,0.20))" }}>
                <path d={land} fill={`url(#land-${id})`} stroke="#FFFBF0" strokeWidth={5} strokeLinejoin="round" />
              </g>
              <path d={land} fill={`url(#land-${id})`} stroke={PRINT.ink} strokeWidth={1.7} strokeLinejoin="round" />
              <path d={lines} fill="none" stroke={PRINT.ink} strokeWidth={1.2} strokeDasharray="7 5" opacity={0.42} />
              {regions.map((d, i) => {
                const at = cue(i) - 4;
                const o = settle(held(f), at, at + 14);
                return d && held(f) >= at ? (
                  <g key={i} transform={`translate(${-5 * o} ${-9 * o})`} style={{ filter: `drop-shadow(${3 * o}px ${4 * o}px 2px rgba(48,30,14,0.4)) drop-shadow(${12 * o}px ${19 * o}px 14px rgba(48,30,14,0.3))` }}>
                    <path d={d} filter={`url(#craft-${id})`} fill={data.places[i]!.highlight || n === 1 ? PAPERS.brick : i % 2 ? PAPERS.ochre : PAPERS.teal} stroke="#FFFBF0" strokeWidth={4} strokeLinejoin="round" />
                  </g>
                ) : null;
              })}
              {data.route
                ? pos.slice(1).map((p, i) => {
                    const a = pos[i]!;
                    const at = cue(i + 1) - 16;
                    const bow = Math.hypot(p[0] - a[0], p[1] - a[1]) * 0.2;
                    return <g key={i}>{f > at ? <Ink make={(g) => g.curve([a, [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2 - bow], p], inkOpts(seed + i, { stroke: C.signal, strokeWidth: 7, disableMultiStroke: true, roughness: 0.3 }))} progress={ease(f, at, at + 22)} /> : null}</g>;
                  })
                : null}
            </svg>
          </div>
          {data.places.map((p, i) => {
            const [x, y] = pos[i]!;
            const area = regions[i] !== "";
            const t = settle(held(f), cue(i) - 5, cue(i) + 7);
            const o = ease(f, cue(i) - 5, cue(i));
            const said = (p.label ?? "").length * 15.4;
            const rows = said > 420 ? Math.ceil(said / 380) : 1;
            const tw = Math.max(p.name.length * 25 + 56, rows > 1 ? 456 : said + 48);
            const th = 74 + (p.label ? rows * 34 + 6 : 0);
            // The tag lies to the right of its pin, or to the left where it would run out of the map or cover another pin.
            const covers = (from: number) => pos.some((q, j) => j !== i && q[0] > from - 60 && q[0] < from + tw + 60 && Math.abs(q[1] - y) < th / 2 + 60);
            const [fitsRight, fitsLeft] = [x + 104 + tw < W, x - 104 - tw > 0];
            const leftSide = fitsRight && !covers(x + 104) ? false : fitsLeft && !covers(x - 104 - tw) ? true : !fitsRight;
            return (
              <React.Fragment key={i}>
                {!area && o > 0 ? (
                  <svg width={260} height={260} style={{ position: "absolute", left: x - 130, top: y - 130, overflow: "visible" }}>
                    <Ink make={(g) => g.ellipse(130, 130, 172, 160, inkOpts(seed + 30 + i, { stroke: p.highlight || n === 1 ? C.signal : C.slate, strokeWidth: 6, roughness: 1.5 }))} progress={ease(held(f), cue(i) + 3, cue(i) + 18)} />
                    <g transform={`translate(${(1 - t) * 26} ${(1 - t) * -80})`} opacity={o}>
                      <path d="M134 128 L158 96" stroke="#5A4630" strokeWidth={4} strokeLinecap="round" />
                      <ellipse cx={146} cy={143} rx={15} ry={6} fill="rgba(48,30,14,0.30)" />
                      <circle cx={160} cy={90} r={19} fill={p.highlight || n === 1 ? PAPERS.brick : PAPERS.teal} />
                      <circle cx={154} cy={83} r={6} fill="rgba(255,250,236,0.6)" />
                    </g>
                  </svg>
                ) : null}
                <div style={{ position: "absolute", ...(area ? { left: x - 250, width: 500, display: "flex", flexDirection: "column", alignItems: "center" } : leftSide ? { right: W - x + 104 } : { left: x + 104 }), top: area ? y - 40 : y - th / 2, opacity: ease(f, cue(i) + 2, cue(i) + 12), textAlign: area ? "center" : leftSide ? "right" : "left" }}>
                  <Cut w={tw} h={th} seed={`${id}tag${i}`} color={PAPERS.cream} level={2} tilt={(i % 2 ? 1 : -1) * 0.9} style={{ position: "relative" }}>
                    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
                      <span style={{ fontFamily: serif, fontWeight: 600, fontSize: 46, lineHeight: 1.08, color: C.ink, whiteSpace: "nowrap" }}>{p.name}</span>
                      {p.label ? <span style={{ fontFamily: sans, fontWeight: 500, fontSize: 28, lineHeight: 1.2, color: C.graphite, whiteSpace: rows > 1 ? "normal" : "nowrap", width: rows > 1 ? tw - 36 : undefined }}>{p.label}</span> : null}
                    </div>
                  </Cut>
                </div>
              </React.Fragment>
            );
          })}
          {note ? <MarginNote text={note} seed={seed + 8} x={Math.max(260, Math.min(W - 260, pos[main]![0] + (pos[main]![0] > W / 2 ? -300 : 300)))} y={Math.min(H - 90, pos[main]![1] + 170)} tx={pos[main]![0]} ty={pos[main]![1] + 16} w={400} /> : null}
        </div>
      </Cam>
      {heading ? (
        <div style={{ position: "absolute", ...corner, opacity: ease(f, -4, 8) }}>
          <Cut w={Math.min(1500, heading.length * 28 + 70)} h={96} seed={`${id}h`} color={PAPERS.cream} level={2} tilt={-0.6} edges={{ r: "torn" }} style={{ position: "relative" }}>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", paddingLeft: 30, fontFamily: serif, fontWeight: 600, fontSize: 56, lineHeight: 1, whiteSpace: "nowrap", color: PRINT.ink }}>{heading}</div>
          </Cut>
        </div>
      ) : null}
    </>
  );
};
