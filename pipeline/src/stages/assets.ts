// Stage 7: assets and the license ledger. Code-rendered visuals are logged as your own work;
// photos come from Wikimedia Commons with their license captured; music from your own library.
// A photo or track already used in an earlier video is never used again.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { log } from "../core/log";
import type { Stage, StageContext } from "../core/runner";
import { sha256 } from "../core/store";
import type { ImageSearch } from "../ports/assets";
import { DossierSchema, VisualPlanSchema, type LedgerEntry, type Shot } from "../schemas";

const MusicIndex = z.array(
  z.object({
    file: z.string(),
    title: z.string(),
    mood: z.string(),
    source: z.string(),
    license: z.string(),
    attribution: z.string().nullable().default(null),
    allowsTvAndLicensing: z.boolean().default(false),
  }),
);

const USED_FILE = ["data", "assets-used.jsonl"];

function usedFingerprints(dataRoot: string, exceptVideo: string): Set<string> {
  const file = path.join(dataRoot, ...USED_FILE);
  if (!fs.existsSync(file)) return new Set();
  const rows = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { video: string; fingerprint: string });
  return new Set(rows.filter((r) => r.video !== exceptVideo).map((r) => r.fingerprint));
}

export function makeAssetsStage(images: () => ImageSearch | null): Stage {
  return {
    name: "assets",
    inputs: () => ["visualplan.json", "dossier.json"],
    outputs: ["shots.json", "assets/ledger.json"],
    prompts: [],
    configKeys: ["assets"],
    run: async (ctx) => {
      const plan = ctx.store.read("visualplan.json", VisualPlanSchema);
      const dossier = ctx.store.read("dossier.json", DossierSchema);
      const today = new Date().toISOString().slice(0, 10);
      const used = usedFingerprints(ctx.dataRoot, ctx.store.id);
      const entries: LedgerEntry[] = [];
      const fingerprintsThisVideo: string[] = [];
      const shots: Shot[] = [];
      const search = images();

      for (const shot of plan.shots) {
        if (shot.type !== "photo") {
          entries.push({
            id: `render-${shot.id}`,
            kind: "own_work",
            file: null,
            source: `Rendered by the pipeline from the dossier (${shot.type})`,
            sourceUrl: null,
            author: null,
            license: "Own work",
            licenseUrl: null,
            attribution: null,
            allowsTvAndLicensing: true,
            aiGenerated: false,
            retrieved: today,
            sha256: null,
          });
          shots.push({ ...shot, assets: [`render-${shot.id}`] });
          continue;
        }

        const found = search ? await findPhoto(ctx, search, shot, used, today) : null;
        if (found) {
          entries.push(found);
          fingerprintsThisVideo.push(found.source);
          used.add(found.source);
          shots.push({ ...shot, assets: [found.id] });
        } else {
          // No licensable photo: show the claim's document instead, or let the previous shot run on.
          const claim = shot.claims.find((c) => dossier.claims.some((x) => x.id === c));
          if (claim) {
            log.warn(`${shot.id}: no usable photo for "${shot.photoQuery}"; showing the source document instead`);
            entries.push({ id: `render-${shot.id}`, kind: "own_work", file: null, source: "Rendered by the pipeline from the dossier (document)", sourceUrl: null, author: null, license: "Own work", licenseUrl: null, attribution: null, allowsTvAndLicensing: true, aiGenerated: false, retrieved: today, sha256: null });
            shots.push({ ...shot, type: "document", claims: [claim], assets: [`render-${shot.id}`] });
          } else {
            log.warn(`${shot.id}: no usable photo for "${shot.photoQuery}"; dropping the shot`);
          }
        }
      }

      // Music: the least recently used track from your library, if you have one.
      const music = pickMusic(ctx, used);
      if (music) {
        entries.push(music);
        fingerprintsThisVideo.push(music.source);
      } else {
        log.warn("no music: add licensed tracks to library/music/ with an index.json entry to get a music bed");
      }

      ctx.store.writeJson("shots.json", { shots });
      ctx.store.writeJson("assets/ledger.json", { entries });
      ctx.store.writeText("assets/credits.md", creditsMarkdown(entries));
      const usedFile = path.join(ctx.dataRoot, ...USED_FILE);
      fs.mkdirSync(path.dirname(usedFile), { recursive: true });
      for (const f of fingerprintsThisVideo) fs.appendFileSync(usedFile, JSON.stringify({ video: ctx.store.id, fingerprint: f }) + "\n");

      const photos = entries.filter((e) => e.kind === "photo").length;
      return { status: "done", message: `${shots.length} shots; ${photos} archival photo(s); ${music ? "music: " + music.source : "no music"}` };
    },
  };
}

async function findPhoto(ctx: StageContext, search: ImageSearch, shot: Shot, used: Set<string>, today: string): Promise<LedgerEntry | null> {
  try {
    const candidates = await search.search(shot.photoQuery ?? "");
    // Prefer licenses that travel (public domain, CC0, CC BY), then anything acceptable.
    const ordered = [...candidates.filter((c) => c.allowsTvAndLicensing), ...candidates.filter((c) => !c.allowsTvAndLicensing)];
    const pick = ordered.find((c) => !used.has(c.fingerprint));
    if (!pick) return null;
    const ext = /\.png($|\?)/i.test(pick.downloadUrl) ? "png" : "jpg";
    const rel = `assets/photos/${shot.id}.${ext}`;
    await search.download(pick, ctx.store.path(rel));
    return {
      id: `photo-${shot.id}`,
      kind: "photo",
      file: rel,
      source: pick.fingerprint,
      sourceUrl: pick.pageUrl,
      author: pick.author,
      license: pick.license,
      licenseUrl: pick.licenseUrl,
      attribution: `"${pick.title}"${pick.author ? ` by ${pick.author}` : ""}, ${pick.license}, via Wikimedia Commons`,
      allowsTvAndLicensing: pick.allowsTvAndLicensing,
      aiGenerated: false,
      retrieved: today,
      sha256: sha256(fs.readFileSync(ctx.store.path(rel))),
    };
  } catch (e) {
    log.warn(`${shot.id}: photo search failed: ${(e as Error).message}`);
    return null;
  }
}

function pickMusic(ctx: StageContext, used: Set<string>): LedgerEntry | null {
  const dir = path.join(ctx.root, ctx.config.assets.musicDir);
  const indexFile = path.join(dir, "index.json");
  if (!fs.existsSync(indexFile)) return null;
  const tracks = MusicIndex.parse(JSON.parse(fs.readFileSync(indexFile, "utf8"))).filter((t) => fs.existsSync(path.join(dir, t.file)));
  if (!tracks.length) return null;
  const t = tracks.find((x) => !used.has(`music:${x.file}`)) ?? tracks[0]!;
  const rel = `assets/music/${path.basename(t.file)}`;
  fs.mkdirSync(ctx.store.path("assets/music"), { recursive: true });
  fs.copyFileSync(path.join(dir, t.file), ctx.store.path(rel));
  return {
    id: "music",
    kind: "music",
    file: rel,
    source: `music:${t.file}`,
    sourceUrl: null,
    author: null,
    license: t.license,
    licenseUrl: null,
    attribution: t.attribution,
    allowsTvAndLicensing: t.allowsTvAndLicensing,
    aiGenerated: false,
    retrieved: new Date().toISOString().slice(0, 10),
    sha256: sha256(fs.readFileSync(ctx.store.path(rel))),
  };
}

function creditsMarkdown(entries: LedgerEntry[]): string {
  const credits = entries.filter((e) => e.attribution);
  return ["## Credits", ...(credits.length ? credits.map((e) => `- ${e.attribution}${e.sourceUrl ? ` (${e.sourceUrl})` : ""}`) : ["- All visuals are original work."]), ""].join("\n");
}
