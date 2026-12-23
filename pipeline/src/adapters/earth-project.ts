// The camera move of a zoom, and the Google Earth Studio project (.esp) that makes it. The move is
// worked out here, frame by frame, so the camera reaches the town and the site on the words that name
// them and the site stays in the exact centre of the picture, where the film draws its ring.

/** Earth Studio's own vertical field of view for a new project, in degrees. */
export const FOV = 20;
const EARTH = 6_371_000;
const rad = Math.PI / 180;

export interface Dive {
  lat: number;
  lon: number;
  /** Height of the ground there above sea level, in metres. */
  ground: number;
  frames: number;
  fps: number;
  /** Frames at which the town and the site are reached. */
  townAt: number;
  siteAt: number;
  /** Metres across the picture at the start, over the town and at the site. */
  wide: number;
  town: number;
  site: number;
}
export interface Camera {
  lat: number;
  lon: number;
  alt: number;
  pan: number;
  tilt: number;
}

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** How far back the camera stands for so many metres to fill the width of the picture. */
export const distanceFor = (width: number, aspect = 16 / 9) => width / 2 / (Math.tan((FOV / 2) * rad) * aspect);

export function cameraAt(d: Dive, frame: number): Camera {
  const a = smooth(frame / d.townAt);
  const b = smooth((frame - d.townAt * 0.9) / Math.max(1, d.siteAt - d.townAt * 0.9));
  const mix = (x: number, y: number, t: number) => Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * t);
  // Down through the scales at an even pace, then never quite still.
  const settle = 1 - 0.05 * Math.max(0, Math.min(1, (frame - d.siteAt) / Math.max(1, d.frames - d.siteAt)));
  const far = distanceFor(mix(mix(d.wide, d.town, a), d.site, b)) * settle;
  // Straight down from space; leaning over only for the last stretch, to the angle the 3D cities were photographed at.
  const tilt = 52 * smooth((frame - d.townAt) / Math.max(1, d.siteAt - d.townAt));
  const pan = 14 * smooth((frame - d.townAt) / Math.max(1, d.siteAt - d.townAt)) + 5 * Math.max(0, (frame - d.siteAt) / Math.max(1, d.frames - d.siteAt));
  const back = (far * Math.sin(tilt * rad)) / EARTH / rad;
  return { lat: d.lat - back * Math.cos(pan * rad), lon: d.lon - (back * Math.sin(pan * rad)) / Math.cos(d.lat * rad), alt: d.ground + far * Math.cos(tilt * rad), pan, tilt };
}

/** Height of the ground above sea level, in metres. The camera leans over, so a wrong height would put the site off centre. */
export async function groundAt(lat: number, lon: number): Promise<number> {
  let why = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2000 * attempt));
    try {
      const res = await fetch(`https://api.opentopodata.org/v1/mapzen?locations=${lat.toFixed(6)},${lon.toFixed(6)}`, { signal: AbortSignal.timeout(20_000) });
      const j = (await res.json()) as { results?: { elevation: number | null }[] };
      const h = j.results?.[0]?.elevation;
      if (res.ok && typeof h === "number") return h;
      why = `HTTP ${res.status}`;
    } catch (e) {
      why = (e as Error).message;
    }
  }
  throw new Error(`couldn't look up the height of the ground (${why})`);
}

/** Earth Studio stores altitude as a share of this many metres. */
const ALTITUDE = 65_117_481;

export function earthProject(d: Dive, name: string, size: { width: number; height: number }): Record<string, unknown> {
  const at: number[] = [];
  // Every other frame: the camera then has no room to stray, and Earth Studio still opens the project quickly.
  for (let f = 0; f < d.frames; f += 2) at.push(f);
  if (at.at(-1) !== d.frames) at.push(d.frames);
  const cams = at.map((f) => cameraAt(d, f));
  const track = (type: string, values: number[], range: Record<string, number | boolean> = {}) => ({ type, inTimeline: true, value: { relative: values[0], ...range }, keyframes: values.map((value, i) => ({ time: at[i]! / d.frames, value })) });
  // Longitude and latitude are stored as a share of what is left above a minimum, which keeps a small move precise.
  const above = (values: number[], top: number) => {
    const min = Math.min(...values) - 1e-6;
    return [values.map((v) => (v - min) / (top - min)), { minValueRange: min }] as const;
  };
  const pans = cams.map((c) => c.pan);
  const panMax = Math.max(1, ...pans);
  return {
    modelVersion: 17,
    settings: { name, frameRate: d.fps, dimensions: { width: size.width, height: size.height }, duration: d.frames, timeFormat: "frames" },
    scenes: [{
      animationModel: { roving: false, logarithmic: false, groupedPosition: true },
      duration: d.frames,
      attributes: [
        { type: "cameraGroup", inTimeline: true, attributes: [
          { type: "cameraPositionGroup", inTimeline: true, attributes: [track("longitude", ...above(cams.map((c) => c.lon), 180)), track("latitude", ...above(cams.map((c) => c.lat), 90)), track("altitude", cams.map((c) => c.alt / ALTITUDE), { logarithmic: false })] },
          { type: "cameraTargetEffect", attributes: [{ type: "enabled", value: {} }, { type: "poi", attributes: [{ type: "longitudePOI", value: {} }, { type: "latitudePOI", value: {} }, { type: "altitudePOI", value: { logarithmic: false } }] }, { type: "influence", value: {} }] },
          { type: "cameraRotationGroup", inTimeline: true, attributes: [track("rotationX", pans.map((p) => p / panMax), { minValueRange: 0, maxValueRange: panMax }), track("rotationY", cams.map((c) => c.tilt / 180)), { type: "rotationZ", value: {} }] },
          { type: "cameraLensGroup", attributes: [{ type: "fov", value: {} }, { type: "exposure", value: {} }, { type: "aperture", value: {} }, { type: "minFocusLength", value: {} }] },
        ] },
        { type: "environmentGroup", attributes: [
          { type: "sunGroup", attributes: [{ type: "sunVisibility", value: {} }, { type: "worldTime", value: { relative: 0.5 } }] },
          { type: "cloudGroup", attributes: [{ type: "cloudVisibility", value: {} }, { type: "cloudopacity", value: {} }, { type: "cloudheight", value: {} }, { type: "clouddate", value: { relative: 0.95 } }] },
          { type: "starsPlanetsGroup", attributes: [{ type: "starsEnabled", value: {} }] },
          { type: "seawaterGroup", attributes: [{ type: "seawater", value: {} }, { type: "influence", value: { relative: 1 } }] },
          { type: "buildingsEnabled", value: {} },
        ] },
      ],
      cameraExport: { logarithmic: false, modelVersion: 2 },
    }],
    playbackManager: { range: { start: 0, end: d.frames } },
  };
}
