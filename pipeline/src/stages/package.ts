// Stage 11: package. Titles (checked in code for templates, alarm words and untraced numbers),
// three thumbnails rendered in the house style, a description with real chapter timestamps,
// sources and credits, the upload flags, and the Studio checklist for what has no API.
import { DVIDS_NOTE } from "../adapters/dvids";
import { COVERR_CREDIT } from "../adapters/stock-video";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatValue } from "../checks/format";
import { filmShots, pictureLedger } from "../core/film";
import { sourceName } from "./render";
import { imageSize } from "./assets";
import { insightClaims } from "../checks/insight";
import { stopsTheRun } from "../core/llm-call";
import { untracedNumbers } from "../checks/numbers";
import { chapterStamp, titleProblems, validChapters } from "../checks/titles";
import { CHROMIUM_OPTIONS, prepareRenderBrowser } from "../core/gpu";
import { log } from "../core/log";
import { ffmpeg } from "../core/media";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext, StageOutcome } from "../core/runner";
import {
  DossierSchema,
  LedgerSchema,
  OutlineSchema,
  PackageLlm,
  ScriptSchema,
  TimingsSchema,
  SponsorSchema,
  type Package,
} from "../schemas";
import { FINAL_FILES } from "./qa";
import { demandFor, subjects, type SearchSuggest } from "../adapters/search-demand";
import { describeField, type SearchField } from "../adapters/search-gap";
import { LocalizationLlm } from "../schemas";

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "render", "index.ts");

export function makePackageStage(suggest: SearchSuggest | null, field: SearchField | null = null): Stage {
  return { ...packageStage, run: (ctx) => runPackage(ctx, suggest, field) };
}

export const packageStage: Stage = {
  name: "package",
  inputs: () => ["dossier.json", "outline.json", "script.json", "voice/timings.json", "assets/ledger.json", ...FINAL_FILES],
  outputs: ["package/package.json", "package/description.txt", "package/studio-checklist.md"],
  prompts: ["package"],
  configKeys: ["links"],
  // When and whether it uploads says nothing about the package: changing a slot must not rewrite titles.
  extraHash: (ctx) => JSON.stringify([{ ...ctx.config.publish, auto: undefined, schedule: undefined }, ctx.store.state().approvals.C ?? null, ...(ctx.store.has("sponsor.json") ? [ctx.store.readText("sponsor.json")] : [])]),
  run: (ctx) => runPackage(ctx, null, null),
};

async function runPackage(ctx: StageContext, suggest: SearchSuggest | null, field: SearchField | null): Promise<StageOutcome> {
    const { store, config, bible } = ctx;
    // Once it's on YouTube, a new title or description here would only disagree with the one there.
    // `rerun --from package` clears the step's record first, so asking for a new package still works.
    if (store.has("publish.json") && store.state().stages.package?.status === "done" && packageStage.outputs.every((o) => store.has(o))) return { status: "done", message: "kept: the film is already on YouTube with this title and description" };
    if (!store.state().approvals.C) throw new Error("packaging needs the final cut approved (checkpoint C)");
    const dossier = store.read("dossier.json", DossierSchema);
    const outline = store.read("outline.json", OutlineSchema);
    const script = store.read("script.json", ScriptSchema);
    const timings = store.read("voice/timings.json", TimingsSchema);
    const history = ctx.history().filter((h) => h.id !== store.id);
    const recentTitles = history.slice(-30).map((h) => h.title);
    const angle = outline.angles[outline.chosenAngle];

    // What viewers type into YouTube about this subject, usually looked up before the outline.
    const demand = await demandFor(store, suggest, dossier.topic, field);

    const photos = thumbnailPhotos(ctx);
    const prompt = loadPrompt(ctx.root, "package", {
      titleShapes: bible.title_shapes.join("; "),
      series: bible.series.join("; "),
      lastShape: history.at(-1)?.titleShape ?? "(none yet)",
      alarmWords: bible.alarm_words.join(", "),
      recentTitles: recentTitles.length ? recentTitles.map((t) => `- ${t}`).join("\n") : "(none yet)",
      workingTitle: outline.workingTitle,
      thesis: angle?.thesis ?? "",
      hook: angle?.hook ?? "",
      insight: `${outline.computedInsight.question} = ${outline.computedInsight.result.toFixed(1)} ${outline.computedInsight.resultUnit}`,
      claims: dossier.claims.filter((c) => c.value !== null).map((c) => `${c.id} | ${c.value} ${c.unit ?? ""} | ${c.text}`).join("\n"),
      photographs: photos.size ? [...photos].map(([id, p]) => `- ${id}: ${p.says}`).join("\n") : "(none large enough: don't use the photo style)",
      firstPages: demand?.field?.length ? describeField(demand.field) : "(not available)",
      searchPhrases: demand?.phrases.length ? demand.phrases.map((p) => `- ${p}`).join("\n") : "(not available: write the phrase a curious viewer would type)",
    });
    const out = await ctx.llm.json({
      role: "packager",
      label: "package",
      system: channelBrief(bible) + "\n\n" + prompt.text,
      input: [{ type: "text", text: `Opening of the script:\n${script.paragraphs.slice(0, 3).map((p) => p.text).join("\n\n")}` }, { type: "text", text: "Package the video." }],
      output: { name: "package", schema: PackageLlm },
    });

    // Titles: code checks; the model's order breaks ties; the first three clean ones go to the A/B test.
    const own = [...dossier.claims, ...insightClaims(outline.computedInsight)];
    const names = subjects(dossier.topic);
    const tutorialRun = bible.kind === "tutorial";
    const opening = script.paragraphs.map((p) => p.text).join(" ").split(/\s+/).slice(0, 120).join(" "); // about the first 45 seconds
    const titles = out.titles.map((t, i) => {
      const problems = titleProblems(t.title, { recentTitles, alarmWords: bible.alarm_words, claims: own, extraNumbers: [] });
      if (history.at(-1) && t.shape === history.at(-1)!.titleShape) problems.push(SAME_SHAPE);
      const early = !tutorialRun && opening.length > 0 && !keepsPromise(t.keptBy, opening);
      if (early) log.warn(`title "${t.title}": the opening doesn't show where its promise is kept`);
      // Titles with a figure drew about a fifth fewer views in the 2026 channel study: worth two places, not a rejection.
      const figure = !tutorialRun && /\d/.test(t.title);
      return { title: t.title, shape: t.shape, thumbnail: t.thumbnail, score: 10 - i - problems.length * 5 - (early ? 3 : 0) - (figure ? 2 : 0) + discoveryScore(t.title, names, out.searchPhrase), problems };
    });
    const clean = usableTitles(titles);
    if (clean[0]?.problems.length) log.warn("package: every clean title has the same shape as the last video's; consider rewriting one");
    if (!clean.length) throw new Error(`every title candidate failed the checks:\n${titles.map((t) => `- ${t.title}: ${t.problems.join("; ")}`).join("\n")}`);
    const picked = testTrio(clean);
    let chosen = picked.map((t) => t.title);
    // Tutorials: numbered series per tool ("Notely #2: ..."), assigned once and kept.
    const tutorial = bible.kind === "tutorial" && store.has("request.json") ? store.readJson<{ tool: string; task: string }>("request.json") : null;
    if (tutorial) {
      const n = seriesNumber(ctx.dataRoot, tutorial.tool, store.id);
      const prefix = `${tutorial.tool} #${n}: `;
      chosen = chosen.map((t) => (t.startsWith(`${tutorial.tool} #`) ? t : prefix + t));
    }

    const hashtags = cleanHashtags(out.hashtags);

    // Chapters from the outline, timed by the narration.
    const chapters = validChapters(
      outline.chapters.flatMap((c) => {
        const p = script.paragraphs.find((x) => x.beat === c.beatIndex);
        const t = p && timings.paragraphs.find((x) => x.id === p.id);
        return t ? [{ startMs: t.startMs, title: c.title }] : [];
      }),
    );

    // Sources actually used, and credits from the ledger.
    const used = new Set(script.paragraphs.flatMap((p) => p.claims));
    const sources = dossier.sources.filter((s) => dossier.claims.some((c) => used.has(c.id) && c.source === s.id));
    const ledger = [
      ...pictureLedger(store),
      ...(store.has("scenes3d/ledger.json") ? store.read("scenes3d/ledger.json", LedgerSchema).entries : []),
      ...(store.has("earth/ledger.json") ? store.read("earth/ledger.json", LedgerSchema).entries : []),
    ];
    const credits = ledger.filter((e) => e.attribution).map((e) => e.attribution!);
    const site = config.links.site.replace(/\/$/, "");
    const affiliate = tutorial ? config.tutorial.affiliates[tutorial.tool] : undefined;
    const tested = tutorial && store.has("spec.json") && store.has("record/recording.json")
      ? `Tested with ${tutorial.tool} (${store.readJson<{ toolVersion: string }>("spec.json").toolVersion}) on ${store.readJson<{ recordedAt: string }>("record/recording.json").recordedAt.slice(0, 10)}, on a real account.`
      : null;
    const sponsor = store.has("sponsor.json") ? SponsorSchema.parse(store.readJson("sponsor.json")) : null;
    const written = [
      ...(affiliate ? [`Try ${tutorial!.tool}: ${affiliate.url} (affiliate link: I may earn a commission if you sign up, at no cost to you${affiliate.terms ? `; ${affiliate.terms}` : ""}).`, ""] : []),
      // The first ~150 characters show in search results: say plainly what the video is about.
      out.summaryLine.trim(),
      "",
      // A paid sponsor stands above the fold and says what it is; the upload carries YouTube's paid-promotion label too.
      ...(sponsor ? ["", `${sponsor.line.replace(/\s*\(ad\)\s*$/i, "")}: ${sponsor.url} (ad)`] : []),
      ...(sponsor ? [""] : []),
      out.hook.trim(),
      ...(tested ? ["", tested] : []),
      "",
      ...(chapters.length ? ["Chapters", ...chapters.map((c) => `${c.at} ${c.title}`), ""] : []),
      ...(site ? [`Sources, timeline and charts: ${site}/${store.id}/`] : []),
      ...(config.links.newsletter ? [`The newsletter (the parts that didn't fit): ${config.links.newsletter}`] : []),
      ...(site || config.links.newsletter ? [""] : []),
      "Sources",
      ...sources.map((s) => `- ${sourceName(s.title, s.publisher)} (${s.publisher}): ${s.url}`),
      ...dossier.dataSeries.map((s) => `- ${s.title}: ${s.source.split(",")[0]}`),
      "",
      ...(credits.length ? ["Credits", ...credits.map((c) => `- ${c}`), ...(ledger.some((e) => e.source.startsWith("coverr:")) ? [`- ${COVERR_CREDIT}`] : []), ...(ledger.some((e) => e.source.startsWith("dvids:")) ? [`- ${DVIDS_NOTE}`] : []), ""] : []),
      ...(out.financeTopic ? ["This video is for information only and isn't financial advice.", ""] : []),
      bible.disclosure.description ?? "",
      ...(hashtags.length ? ["", hashtags.join(" ")] : []),
    ]
      .join("\n")
      .trim();
    const description = fitDescription(written);
    if (description !== written) log.warn(`description: ${bytes(written)} bytes, and YouTube allows ${DESCRIPTION_BYTES.toLocaleString("en-US")}, so the last sources were left out (all of them are in outputs/sources.md)`);

    // Upload flags. Stylized charts and 3D need no label; realistic AI visuals do.
    const realisticAi = ledger.some((e) => e.aiGenerated && (e.kind === "ai_image" || e.kind === "ai_video"));
    const synthetic = config.publish.containsSyntheticMedia === "auto" ? realisticAi : config.publish.containsSyntheticMedia;
    const series = out.series && bible.series.includes(out.series) ? out.series : null;
    const playlistId = (series && config.publish.playlists[series]) || null;

    // Thumbnails.
    const shots = tutorial ? ["record/final.png", ...(store.has("record/recording.json") ? store.readJson<{ steps: { screenshot: string }[] }>("record/recording.json").steps.map((s) => s.screenshot).reverse() : [])] : [];
    const thumbs = await renderThumbnails(ctx, out.thumbnails.filter((t) => {
      const loose = tutorial ? [] : untracedNumbers(t.words, own);
      if (loose.length) log.warn(`thumbnail "${t.words}" left out: ${loose.join(", ")} is in no claim`);
      return !loose.length;
    }).slice(0, 3).map((t, i) => {
      const c = t.claim ? dossier.claims.find((x) => x.id === t.claim && x.value !== null) : undefined;
      const words = t.words.split(/\s+/).slice(0, 4).join(" ");
      const photo = t.style === "photo" ? photos.get(t.photo ?? "") : undefined;
      if (photo) return { words, display: c ? formatValue(c.value!, c.unit) : null, claim: c?.id ?? null, style: "photo", image: photo.file, focus: photo.focus, mark: t.mark === "circle" ? "circle" : "none" };
      if (tutorial) return { words, display: null, style: "screen", image: shots[i] ?? shots[0] ?? null, tool: tutorial.tool };
      return { words, display: c ? formatValue(c.value!, c.unit) : null, claim: c?.id ?? null, style: t.style === "photo" ? "object" : t.style, thing: t.thing, mark: t.mark };
    }));

    const pkg: Package = {
      titles,
      chosen,
      thumbnails: thumbs,
      description,
      tags: fitTags([out.searchPhrase, ...out.tags, ...names]),
      chapters,
      flags: { containsSyntheticMedia: synthetic, selfDeclaredMadeForKids: false, hasPaidProductPlacement: sponsor !== null },
      categoryId: config.publish.categoryId,
      defaultLanguage: config.publish.defaultLanguage,
      playlistId,
      searchPhrase: out.searchPhrase,
      pairs: tutorial ? [] : picked.map((t) => t.thumbnail),
      hashtags,
      pinnedComment: out.pinnedComment,
      localizations: await localize(ctx, chosen[0]!, out.summaryLine, out.hook, chapters, description),
    };
    store.writeJson("package/package.json", pkg);
    store.writeText("package/description.txt", description + "\n");
    fs.copyFileSync(store.path("voice/captions.srt"), store.path("package/captions.srt"));
    store.writeText("package/studio-checklist.md", studioChecklist(store.id, pkg));
    const langs = Object.keys(pkg.localizations);
    return { status: "done", message: `title: "${chosen[0]}"; search phrase "${out.searchPhrase}"; ${thumbs.length} thumbnails; ${chapters.length} chapters${langs.length ? `; translated into ${langs.join(", ")}` : ""}` };
}

/** YouTube counts bytes, not letters: Hindi takes three for each. A longer one makes the whole upload fail. */
export const DESCRIPTION_BYTES = 5000;
export const bytes = (s: string) => Buffer.byteLength(s, "utf8");

/** Leaves out sources from the end of the list until it fits. Credits stay: their licences require them. */
export function fitDescription(text: string): string {
  if (bytes(text) <= DESCRIPTION_BYTES) return text;
  const lines = text.split("\n");
  const from = lines.indexOf("Sources") + 1;
  if (!from) return text;
  let to = from;
  while (lines[to]?.startsWith("- ")) to++;
  for (let kept = to - from - 1; kept >= 0; kept--) {
    const short = [...lines.slice(0, from + kept), `- and ${to - from - kept} more`, ...lines.slice(to)].join("\n");
    if (bytes(short) <= DESCRIPTION_BYTES || kept === 0) return short;
  }
  return text;
}

const SAME_SHAPE = "same title shape as the last video";

/** Titles that pass, best first. A repeated shape is a pity, not a reason to stop a finished film: such titles serve when no other does. */
export function usableTitles<T extends { score: number; problems: string[] }>(titles: T[]): T[] {
  const best = (ok: (t: T) => boolean) => titles.filter(ok).sort((a, b) => b.score - a.score);
  const fresh = best((t) => !t.problems.length);
  return fresh.length ? fresh : best((t) => t.problems.every((p) => p === SAME_SHAPE));
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}$%]+/gu, " ").trim();

/** Search and suggestions both reward videos people stay with, so a title's promise must be met at once: the packager has to point at the words that do it. */
export const keepsPromise = (keptBy: string, opening: string) => plain(keptBy).split(" ").length >= 4 && ` ${plain(opening)} `.includes(` ${plain(keptBy)} `);

/** The three titles for Test & Compare: the best one, then the best that differ from it. Near-copies make YouTube's test end without a winner. */
export function testTrio<T extends { title: string; shape: string }>(ranked: T[]): T[] {
  const out: T[] = [];
  const words = (s: string) => new Set(plain(s).split(" ").filter((w) => w.length > 3));
  const alike = (a: string, b: string) => {
    const [x, y] = [words(a), words(b)];
    return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size));
  };
  for (const strict of [true, false]) for (const t of ranked) {
    if (out.length >= 3 || out.includes(t)) continue;
    if (!strict || out.every((o) => alike(o.title, t.title) < 0.7)) out.push(t);
  }
  return out;
}

/** Titles that name what viewers search for rank higher among clean candidates. */
export function discoveryScore(title: string, names: string[], phrase: string): number {
  const t = title.toLowerCase();
  // Short titles are read whole on a phone; the genre's big channels average 30 to 50 characters.
  let score = title.length <= 50 ? 1 : 0;
  if (names.some((n) => t.includes(n.toLowerCase()))) score += 2;
  const words = phrase.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  if (words.length && words.filter((w) => t.includes(w)).length / words.length >= 0.6) score += 2;
  return score;
}

/** YouTube shows the first three hashtags above the title; more than 15 and it ignores them all. */
export function cleanHashtags(tags: string[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const h = "#" + t.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "");
    if (h.length > 2 && !out.some((x) => x.toLowerCase() === h.toLowerCase())) out.push(h);
  }
  return out.slice(0, 3);
}

/** YouTube rejects an upload whose tags total over 500 characters (a tag with spaces counts its quotes). */
export function fitTags(tags: string[]): string[] {
  const out: string[] = [];
  let total = 0;
  for (const raw of tags) {
    const t = raw.replace(/[<>,]/g, "").replace(/\s+/g, " ").trim();
    if (!t || t.length > 100 || out.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    const cost = t.length + (t.includes(" ") ? 2 : 0) + (out.length ? 1 : 0);
    if (total + cost > 500) break;
    out.push(t);
    total += cost;
  }
  return out;
}

/** Title and description in the languages YouTube's auto-dubbing serves, so viewers searching in them find the video. */
async function localize(ctx: StageContext, title: string, summaryLine: string, hook: string, chapters: { at: string; title: string }[], description: string): Promise<Package["localizations"]> {
  const langs = ctx.config.publish.localizations.filter((l) => l !== ctx.config.publish.defaultLanguage);
  if (!langs.length) return {};
  try {
    const out = await ctx.llm.json({
      role: "packager",
      label: "package.localize",
      system:
        "You translate a YouTube video's title, description opening and chapter titles for viewers in other languages. Translate the meaning naturally, the way a native speaker would title the video; keep names, numbers and dates exactly. Keep the dry, curious tone. Never add claims.",
      input: [
        { type: "text", text: `Languages: ${langs.join(", ")}\n\nTitle: ${title}\n\nSummary line: ${summaryLine}\n\nHook: ${hook}\n\nChapter titles:\n${chapters.map((c) => `- ${c.title}`).join("\n")}` },
      ],
      output: { name: "localizations", schema: LocalizationLlm },
    });
    const result: Package["localizations"] = {};
    // Everything after the opening stays as written (chapters keep their timestamps; sources and disclosures stay in English).
    const h = description.indexOf(hook.trim());
    const s0 = description.indexOf(summaryLine.trim());
    const prefix = s0 > 0 ? description.slice(0, s0) : ""; // e.g. a tutorial's affiliate disclosure, kept as written
    const rest = h >= 0 ? description.slice(h + hook.trim().length) : "";
    for (const l of out.languages) {
      if (!langs.includes(l.language) || l.title.length > 100) continue;
      let body = rest;
      chapters.forEach((c, i) => {
        if (l.chapters[i]) body = body.replace(`${c.at} ${c.title}`, `${c.at} ${l.chapters[i]}`);
      });
      result[l.language] = { title: l.title, description: fitDescription(prefix + [l.summaryLine.trim(), "", l.hook.trim()].join("\n") + body) };
    }
    return result;
  } catch (e) {
    if (stopsTheRun(e)) throw e;
    log.warn(`package: translations skipped (${(e as Error).message.slice(0, 200)})`);
    return {};
  }
}

/** A big number may only stand beside a 3D scene that draws that very number: this year's total over 2021's stacks is a false picture. */
export const sceneFits = (claim: string | null | undefined, drawn: string[]) => !claim || drawn.includes(claim);

/** Photographs in the film that can carry a thumbnail: real, large, wide, and of the subject itself. */
export function thumbnailPhotos(ctx: StageContext): Map<string, { file: string; says: string; focus: { x: number; y: number } }> {
  const { store } = ctx;
  const out = new Map<string, { file: string; says: string; focus: { x: number; y: number } }>();
  if (!store.has("shots.json")) return out;
  const ledger = new Map(pictureLedger(store).map((e) => [e.id, e]));
  for (const s of filmShots(store)) {
    const e = s.type === "photo" ? ledger.get(s.assets[0] ?? "") : undefined;
    const size = e?.kind === "photo" && e.file && store.has(e.file) ? imageSize(fs.readFileSync(store.path(e.file))) : null;
    if (!e?.file || !size || size.width < 1280 || size.height < 720) continue;
    out.set(s.id, { file: e.file, says: `${s.caption ?? s.photoQuery ?? ""} (${e.attribution ?? e.license})`, focus: s.focus ?? { x: 0.5, y: 0.45 } });
  }
  return out;
}

type ThumbSpec = { focus?: { x: number; y: number }; claim?: string | null; words: string; display: string | null; style: string; image?: string | null; tool?: string; thing?: string | null; mark?: string | null };

/** An "object" thumbnail shows its cut-out, or the video's 3D scene; with neither, the number. */
export const thumbnailProps = (s: ThumbSpec, image: string | null, seed: string) => ({
  words: s.words, display: s.display, tool: s.tool ?? "", style: s.style === "object" && !image && !s.thing ? "number" : s.style, thing: s.thing ?? null, mark: s.mark ?? "none", image, seed, focus: s.focus ?? null,
});

async function renderThumbnails(ctx: StageContext, specs: ThumbSpec[]) {
  const { store } = ctx;
  const pub = store.path("render-public");
  fs.rmSync(pub, { recursive: true, force: true });
  fs.mkdirSync(pub, { recursive: true });
  // A still of the Blender scene, if the video has one, for the "object" thumbnail.
  let image: string | null = null;
  const [scene, clip] = Object.entries(store.has("scenes3d/index.json") ? store.readJson<Record<string, string>>("scenes3d/index.json") : {})[0] ?? [];
  const drawn = scene && store.has("shots.json") ? (filmShots(store).find((s) => s.id === scene)?.claims ?? []) : [];
  if (clip) {
    await ffmpeg(["-sseof", "-0.5", "-i", store.path(clip), "-frames:v", "1", "-c:v", "png", path.join(pub, "scene.png")]);
    image = "scene.png";
  }
  // Every image goes into the public folder before bundling: the bundle serves only what's there then.
  const images = specs.map((s, i) => {
    if (s.image && store.has(s.image)) {
      const name = `shot-${i}${path.extname(s.image)}`;
      fs.copyFileSync(store.path(s.image), path.join(pub, name));
      return name;
    }
    return sceneFits(s.claim, drawn) ? image : null;
  });
  const { bundle } = await import("@remotion/bundler");
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  await prepareRenderBrowser(ctx.config);
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: pub });
  const out: { file: string; words: string; display: string | null; style: string }[] = [];
  for (const [i, s] of specs.entries()) {
    const img = images[i] ?? null;
    const props = thumbnailProps(s, img, `${store.id}-${i}`);
    const composition = await selectComposition({ serveUrl, id: "Thumbnail", inputProps: props, chromiumOptions: CHROMIUM_OPTIONS });
    const file = `package/thumbnail-${i + 1}.png`;
    fs.mkdirSync(store.path("package"), { recursive: true });
    await renderStill({ serveUrl, composition, inputProps: props, output: store.path(file), imageFormat: "png", chromiumOptions: CHROMIUM_OPTIONS });
    out.push({ file, words: s.words, display: s.display, style: props.style });
  }
  fs.rmSync(pub, { recursive: true, force: true });
  return out;
}

function studioChecklist(id: string, p: Package): string {
  return [
    `# Studio checklist: ${id}`,
    "",
    "These settings have no API. About 5–7 minutes.",
    "",
    `- [ ] **Title and thumbnail test**, once the video is public (YouTube can't test private or scheduled videos). On a computer: Content → the video → A/B Testing → Title and thumbnail. Enter these pairs:`,
    ...p.chosen.map((t, i) => `  - ${t}${p.thumbnails[i] ? ` + ${path.basename((p.thumbnails[(p.pairs[i] ?? i + 1) - 1] ?? p.thumbnails[i]!).file)}` : ""}`),
    "  YouTube picks the winner by watch time, not clicks, within two weeks. Don't change the title or thumbnail meanwhile: that stops the test.",
    ...(p.pinnedComment ? [`- [ ] **Pin a comment** once it's public (comments are where discussion starts):`, `  > ${p.pinnedComment}`] : []),
    "- [ ] **End screen**: import it from your last video, pointing at the next video in the series.",
    "- [ ] **Ad suitability questionnaire**, if Studio shows it.",
    "- [ ] **Auto-dubbing**: leave on (Hindi, Tamil, Telugu, Bengali and more at no cost); spot-check one language.",
    "- [ ] **After four weeks**: run `npm run pipe -- analytics` and read the search terms in analytics/latest.md. Put real ones that the description doesn't mention into it, if they are true of the video.",
    "- [ ] **Shorts**: set each Short's Related video to this video.",
    `- [ ] Check the chapters appear (${p.chapters.length ? p.chapters.map((c) => c.at).join(", ") : "none: the video has too few chapters"}).`,
    "",
    `Already set through the API: privacy (private, scheduled), made-for-kids (no), paid placement (${p.flags.hasPaidProductPlacement ? "yes: YouTube shows \"Includes paid promotion\"" : "no"}), synthetic media label, captions, thumbnail 1, playlist${Object.keys(p.localizations).length ? `, translated titles and descriptions (${Object.keys(p.localizations).join(", ")})` : ""}.`,
    ...(p.searchPhrase ? ["", `Search phrase this video targets: "${p.searchPhrase}". Hashtags: ${p.hashtags.join(" ") || "none"}.`] : []),
    "",
  ].join("\n");
}

export { chapterStamp };

/** The episode number of this video in its tool's series, assigned on first packaging. */
function seriesNumber(dataRoot: string, tool: string, id: string): number {
  const file = path.join(dataRoot, "data", "series.json");
  const all: Record<string, string[]> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const list = (all[tool] ??= []);
  if (!list.includes(id)) list.push(id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(all, null, 2));
  return list.indexOf(id) + 1;
}
