// Stage 11: package. Titles (checked in code for templates, alarm words and untraced numbers),
// title and thumbnail pairs ranked among real videos (contest.ts), the three best pairs, a description with real chapter timestamps,
// sources and credits, the upload flags, and the Studio checklist for what has no API.
import { DVIDS_NOTE } from "../adapters/dvids";
import { COVERR_CREDIT } from "../adapters/stock-video";
import fs from "node:fs";
import path from "node:path";
import { formatValue } from "../checks/format";
import { looksReal, madeScenes, pictureLedger } from "../core/film";
import { sourceName } from "./render";
import { lookWords } from "../checks/look";
import { insightClaims } from "../checks/insight";
import { stopsTheRun } from "../core/llm-call";
import { untracedNumbers } from "../checks/numbers";
import { chapterStamp, titleProblems, validChapters } from "../checks/titles";
import { disclosure } from "../core/disclosure";
import { log } from "../core/log";
import { channelBrief, loadPrompt } from "../core/prompts";
import type { Stage, StageContext, StageOutcome } from "../core/runner";
import {
  DossierSchema,
  LedgerSchema,
  OutlineSchema,
  PackageLlm,
  RepackageLlm,
  ScriptSchema,
  TimingsSchema,
  SponsorSchema,
  type Dossier,
  type Package,
  type Script,
} from "../schemas";
import { FINAL_FILES } from "./qa";
import { buildThumbScenes, MAX_IDEAS, renderThumbnails, showPhotos, small, thumbnailPhotos, unit, type DrawnThumb, type ThumbSpec } from "./thumbnails";
import { runContest } from "./contest";
import { panel } from "./scout";
import type { Rivals } from "../adapters/rivals";
import type { ContentPart } from "../ports/llm";
import { demandFor, subjects, type SearchSuggest } from "../adapters/search-demand";
import { describeField, type SearchField } from "../adapters/search-gap";
import { LocalizationLlm } from "../schemas";

/** Real videos to rank against; null in the demo and tests. */
export type RivalSource = (dataRoot: string) => Promise<Rivals | null>;

export function makePackageStage(suggest: SearchSuggest | null, field: SearchField | null = null, rivals: RivalSource | null = null): Stage {
  return { ...packageStage, run: (ctx) => runPackage(ctx, suggest, field, rivals) };
}

export const packageStage: Stage = {
  name: "package",
  inputs: () => ["dossier.json", "outline.json", "script.json", "voice/timings.json", "assets/ledger.json", ...FINAL_FILES],
  outputs: ["package/package.json", "package/description.txt", "package/studio-checklist.md"],
  prompts: ["package", "package-again", "package-panel", "scout-panel", "thumbnail-judge", "scene-casting", "scene-judge", "people-judge"],
  configKeys: ["links"],
  // When and whether it uploads says nothing about the package: changing a slot must not rewrite titles.
  extraHash: (ctx) => JSON.stringify([{ ...ctx.config.publish, auto: undefined, schedule: undefined }, ctx.store.state().approvals.C ?? null, ...(ctx.store.has("sponsor.json") ? [ctx.store.readText("sponsor.json")] : [])]),
  run: (ctx) => runPackage(ctx, null, null, null),
};

async function runPackage(ctx: StageContext, suggest: SearchSuggest | null, field: SearchField | null, findRivals: RivalSource | null): Promise<StageOutcome> {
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
    const rivals = bible.kind === "tutorial" || !findRivals ? null : await findRivals(ctx.dataRoot);
    if (findRivals && !rivals && bible.kind !== "tutorial") log.warn("package: no real videos to compare with: sign in to YouTube or run the scout once");
    const pictures = bible.kind === "tutorial" ? [] : await showPhotos(ctx, photos);
    const prompt = loadPrompt(ctx.root, "package", {
      ...lookWords(config.blender.look),
      hits: rivals?.hits.length ? "Real videos from channels like this one that got many times their channel's usual views in the last months follow as pictures. Work out what each one makes a stranger want to know. Learn from that; never copy a title, a phrase or a claim." : "",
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
      thumbnailPlan: outline.thumbnail || "(none)",
      renders: config.blender.enabled && config.blender.maxThumbnails > 0 ? `You may use render for up to ${config.blender.maxThumbnails} ideas.` : "render is not available for this film: use the other styles.",
      photographs: photos.size ? "They follow below, each with its id." : "(none large enough: use the object style)",
      firstPages: demand?.field?.length ? describeField(demand.field) : "(not available)",
      searchPhrases: demand?.phrases.length ? demand.phrases.map((p) => `- ${p}`).join("\n") : "(not available: write the phrase a curious viewer would type)",
    });
    const system = channelBrief(bible) + "\n\n" + prompt.text;
    const out = await ctx.llm.json({
      role: "packager",
      label: "package",
      system,
      input: [{ type: "text", text: `Opening of the script:\n${script.paragraphs.slice(0, 3).map((p) => p.text).join("\n\n")}` }, ...(await showHits(rivals)), ...pictures, { type: "text", text: "Package the video." }],
      output: { name: "package", schema: PackageLlm },
    });

    // Titles: checked in code, then ranked blind among real ones, as the scout does with topics.
    const own = [...dossier.claims, ...insightClaims(outline.computedInsight)];
    const names = subjects(dossier.topic);
    const tutorialRun = bible.kind === "tutorial";
    const opening = script.paragraphs.map((p) => p.text).join(" ").split(/\s+/).slice(0, 120).join(" "); // about the first 45 seconds
    const checkTitles = async (list: typeof out.titles) => {
      const checked = list.map((t, i) => {
        const problems = titleProblems(t.title, { recentTitles, alarmWords: bible.alarm_words, claims: own, extraNumbers: [] });
        if (history.at(-1) && t.shape === history.at(-1)!.titleShape) problems.push(SAME_SHAPE);
        const early = !tutorialRun && opening.length > 0 && !keepsPromise(t.keptBy, opening);
        if (early) log.warn(`title "${t.title}": the opening doesn't show where its promise is kept`);
        return { title: t.title, shape: t.shape, thumbnail: t.thumbnail, score: 10 - i - problems.length * 5 - (early ? 3 : 0) + discoveryScore(t.title, names, out.searchPhrase), problems };
      });
      const fine = checked.filter((t) => !t.problems.length);
      if (tutorialRun || fine.length < 2) return checked;
      const places = await panel(ctx.llm, loadPrompt(ctx.root, "scout-panel").text, [...fine.map((t) => t.title), ...(rivals?.ordinary ?? []).map((r) => r.title)], 7, "packager");
      // Being clicked counts for most; search words and a promise kept early settle what is close.
      fine.forEach((t, i) => { if (places[i] !== null) t.score = Math.round((places[i]! * 20 + discoveryScore(t.title, names, out.searchPhrase) * 0.4 - (keepsPromise(list[checked.indexOf(t)]!.keptBy, opening) ? 0 : 2)) * 10) / 10; });
      return checked;
    };
    const titles = await checkTitles(out.titles);
    const clean = usableTitles(titles);
    if (clean[0]?.problems.length) log.warn("package: every clean title has the same shape as the last video's; consider rewriting one");
    if (!clean.length) throw new Error(`every title candidate failed the checks:\n${titles.map((t) => `- ${t.title}: ${t.problems.join("; ")}`).join("\n")}`);

    // Thumbnails: every idea drawn, and the pairs ranked among real videos (contest.ts).
    const shots = tutorialRun ? ["record/final.png", ...(store.has("record/recording.json") ? store.readJson<{ steps: { screenshot: string }[] }>("record/recording.json").steps.map((s) => s.screenshot).reverse() : [])] : [];
    const usableIdeas = (list: typeof out.thumbnails) => list.map((t, i) => ({ t, n: i + 1 })).filter(({ t }) => {
      const loose = tutorialRun ? [] : untracedNumbers([t.words, t.label ?? "", ...t.labels].join(" "), own);
      if (loose.length) log.warn(`thumbnail "${t.words}" left out: ${loose.join(", ")} is in no claim`);
      return !loose.length;
    }).slice(0, tutorialRun ? 3 : MAX_IDEAS);
    const kept = usableIdeas(out.thumbnails);
    const built = await buildThumbScenes(ctx, tutorialRun ? [] : kept.flatMap(({ t, n }) => (t.style === "render" && t.staged ? [{ n, idea: t.idea, staged: t.staged }] : [])));
    const specOf = (t: (typeof out.thumbnails)[number], scene?: NonNullable<ThumbSpec["photos"]>[number]): ThumbSpec => {
      const c = t.claim ? dossier.claims.find((x) => x.id === t.claim && x.value !== null) : undefined;
      const words = t.words.split(/\s+/).slice(0, 5).join(" ");
      const pics: NonNullable<ThumbSpec["photos"]> = t.photos.flatMap((p) => {
        const f = photos.get(p.id);
        return f ? [{ file: f.file, width: f.width, height: f.height, focus: { x: unit(p.x), y: unit(p.y) }, subject: unit(p.height), wide: unit(p.width) }] : [];
      });
      if (scene) pics.unshift(scene);
      // A layout short of a photograph falls back to the next one that can be drawn.
      const style = t.style === "render" ? "photo" : t.style === "split" && pics.length < 2 ? "photo" : t.style === "board" && pics.length < 2 ? "photo" : t.style;
      return { words, display: c ? formatValue(c.value!, c.unit) : null, claim: c?.id ?? null, style: style !== "object" && !pics.length ? "object" : style, photos: style === "object" ? [] : pics.slice(0, style === "photo" ? 1 : style === "split" ? 2 : 4), spotlight: t.spotlight, label: t.label, labels: t.labels.slice(0, 2), thing: t.thing, mark: t.mark, type: t.type, accent: t.accent };
    };
    // Drawings from an earlier packaging would sit beside the new ones and look chosen.
    fs.rmSync(store.path("package/thumbnail-ideas"), { recursive: true, force: true });
    for (const f of ["thumbnail-1.png", "thumbnail-2.png", "thumbnail-3.png", "thumbnail-judge.json", "contest.json"]) fs.rmSync(store.path(`package/${f}`), { force: true });
    let pairs: { title: string; thumb: number; beats: number | null }[] = [];
    let thumbs: DrawnThumb[];
    if (tutorialRun) {
      const tool = store.has("request.json") ? store.readJson<{ tool: string }>("request.json").tool : "";
      thumbs = await renderThumbnails(ctx, kept.map(({ t }, i) => ({ words: t.words.split(/\s+/).slice(0, 4).join(" "), display: null, style: "screen", image: shots[i] ?? shots[0] ?? null, tool })), "package/thumbnail-ideas");
    } else {
      const about = (drawn: ThumbSpec[]) => `${angle?.thesis ?? ""}\n\nThe film opens: ${opening}\n\nThe film's facts:\n${dossier.claims.map((c) => `- ${c.text}`).join("\n")}\n\nThe figures drawn: ${drawn.map((s, i) => (s.claim ? `thumbnail ${i + 1}: ${s.display} = ${dossier.claims.find((c) => c.id === s.claim)?.text}` : "")).filter(Boolean).join("; ") || "none"}`;
      const contest = await runContest(ctx, {
        ideas: kept.map(({ t, n }) => ({ key: `a${n}`, spec: specOf(t, built.pictures.get(n)) })),
        titles: testTrio(clean, 12).map((t) => ({ title: t.title, key: `a${t.thumbnail}` })),
        rivals,
        dir: "package/thumbnail-ideas",
        about,
        claims: own,
        again: async (report) => {
          const more = await ctx.llm.json({
            role: "packager",
            label: "package (second round)",
            system: `${system}\n\n${loadPrompt(ctx.root, "package-again").text}\n\nThe render style is not available in this round.`,
            input: [{ type: "text", text: `Opening of the script:\n${script.paragraphs.slice(0, 3).map((p) => p.text).join("\n\n")}` }, ...pictures, { type: "text", text: `The titles of your first round:\n${titles.map((t) => `- ${t.title}`).join("\n")}` }, ...report, { type: "text", text: "Write the second round." }],
            output: { name: "repackage", schema: RepackageLlm },
          });
          const fresh = await checkTitles(more.titles.filter((t) => !titles.some((o) => o.title === t.title)));
          titles.push(...fresh);
          const good = usableTitles(fresh).filter((t) => !t.problems.length);
          return { ideas: usableIdeas(more.thumbnails.filter((t) => t.style !== "render")).map(({ t, n }) => ({ key: `b${n}`, spec: specOf(t) })), titles: testTrio(good, 10).map((t) => ({ title: t.title, key: `b${t.thumbnail}` })) };
        },
      });
      thumbs = contest.thumbs;
      pairs = contest.pairs;
      store.writeJson("package/contest.json", { realVideos: rivals?.ordinary.length ?? 0, chosen: pairs.map((p) => ({ title: p.title, thumbnail: thumbs[p.thumb]!.file, beats: p.beats })), pairs: contest.results.map((r) => ({ title: r.title, thumbnail: thumbs[r.thumb]!.file, words: thumbs[r.thumb]!.words, place: Math.round(r.place * 100) / 100, beats: r.beats })), leftOut: { titles: contest.untrue, thumbnails: contest.looks.filter((l) => l.misleads).map((l) => ({ file: l.file, why: l.misleads })) }, looks: contest.looks });
      if (!pairs.length) throw new Error("no thumbnail can be used: every idea was left out or misleads (see package/contest.json)");
    }
    const final = (tutorialRun ? thumbs : pairs.map((p) => thumbs[p.thumb]!)).map((t, i) => {
      const file = `package/thumbnail-${i + 1}.png`;
      fs.copyFileSync(store.path(t.file), store.path(file));
      return { ...t, file };
    });
    let chosen = tutorialRun ? testTrio(clean).map((t) => t.title) : pairs.map((p) => p.title);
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

    // Credits from the ledger.
    const ledger = [
      ...pictureLedger(store),
      ...(store.has("scenes3d/ledger.json") ? store.read("scenes3d/ledger.json", LedgerSchema).entries : []),
      ...(store.has("earth/ledger.json") ? store.read("earth/ledger.json", LedgerSchema).entries : []),
    ];
    ledger.push(...built.credits);
    const credits = ledger.filter((e) => e.attribution).map((e) => e.attribution!).filter((c, i, all) => all.indexOf(c) === i);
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
      ...sourceLines(script, dossier),
      "",
      ...(credits.length ? ["Credits", ...credits.map((c) => `- ${c}`), ...(ledger.some((e) => e.source.startsWith("coverr:")) ? [`- ${COVERR_CREDIT}`] : []), ...(ledger.some((e) => e.source.startsWith("dvids:")) ? [`- ${DVIDS_NOTE}`] : []), ""] : []),
      ...(out.financeTopic ? ["This video is for information only and isn't financial advice.", ""] : []),
      disclosure(bible, "description", store.state()),
      ...(hashtags.length ? ["", hashtags.join(" ")] : []),
    ]
      .join("\n")
      .trim();
    const description = fitDescription(written);
    if (description !== written) log.warn(`description: ${bytes(written)} bytes, and YouTube allows ${DESCRIPTION_BYTES.toLocaleString("en-US")}, so the credits were shortened and any sources that didn't fit left out (all of them are in outputs/sources.md)`);

    // Upload flags. Stylized charts and 3D need no label. Realistic AI visuals do, and so does a realistic
    // scene of something nobody filmed, however it was made (a lone object on a dark stage is neither; lifelike people always count).
    const realisticAi = ledger.some((e) => e.aiGenerated && (e.kind === "ai_image" || e.kind === "ai_video"));
    const synthetic = config.publish.containsSyntheticMedia === "auto" ? realisticAi || Object.values(madeScenes(store)).some(looksReal) : config.publish.containsSyntheticMedia;
    const series = out.series && bible.series.includes(out.series) ? out.series : null;
    const playlistId = (series && config.publish.playlists[series]) || null;

    const pkg: Package = {
      titles,
      chosen,
      thumbnails: final,
      description,
      tags: fitTags([out.searchPhrase, ...out.tags, ...names]),
      chapters,
      flags: { containsSyntheticMedia: synthetic, selfDeclaredMadeForKids: false, hasPaidProductPlacement: sponsor !== null },
      categoryId: config.publish.categoryId,
      defaultLanguage: config.publish.defaultLanguage,
      playlistId,
      searchPhrase: out.searchPhrase,
      pairs: tutorial ? [] : pairs.map((_, i) => i + 1),
      hashtags,
      pinnedComment: out.pinnedComment,
      localizations: await localize(ctx, chosen[0]!, out.summaryLine, out.hook, chapters, written),
    };
    store.writeJson("package/package.json", pkg);
    store.writeText("package/description.txt", description + "\n");
    fs.copyFileSync(store.path("voice/captions.srt"), store.path("package/captions.srt"));
    store.writeText("package/studio-checklist.md", studioChecklist(store.id, pkg, pairs.map((p) => p.beats)));
    const langs = Object.keys(pkg.localizations);
    return { status: "done", message: `title: "${chosen[0]}"${pairs[0]?.beats != null ? ` (put above ${pairs[0].beats}% of real videos)` : ""}; search phrase "${out.searchPhrase}"; ${final.length} thumbnails${tutorial ? "" : ` from ${thumbs.length} drawn`}; ${chapters.length} chapters${langs.length ? `; translated into ${langs.join(", ")}` : ""}` };
}

/** Real hits as pictures with their titles and views. */
async function showHits(rivals: Rivals | null): Promise<ContentPart[]> {
  const parts = await Promise.all((rivals?.hits ?? []).map(async (h): Promise<ContentPart[]> => {
    const base64 = await small(h.file, 336).catch(() => null);
    return base64 ? [{ type: "text", text: `A real hit: "${h.title}" (${h.views.toLocaleString("en-US")} views${h.times ? `, ${h.times} times its channel's usual` : ""})` }, { type: "image", mediaType: "image/jpeg", base64 }] : [];
  }));
  return parts.flat();
}

/** YouTube counts bytes, not letters: Hindi takes three for each. A longer one makes the whole upload fail. */
export const DESCRIPTION_BYTES = 5000;
export const bytes = (s: string) => Buffer.byteLength(s, "utf8");

const PICTURE_CREDIT = /^- "(.*)"(?: by (.+))?, ([^,]+), via ([^,]+)$/;
/** Licences that ask for no credit. */
const FREE = /^(public domain|CC0|(Pixabay|Pexels|Unsplash|Coverr)\b)/i;

/**
 * The same credits in fewer letters. Creative Commons ones keep title, author and licence, one line per
 * author; the makers of pictures that need no credit are thanked by name (a Pixabay title is a list of keywords).
 */
export function shortCredits(lines: string[]): string[] {
  const out: string[] = [];
  const same = new Map<string, { at: number; titles: string[]; rest: string }>();
  const thanked = new Map<string, Set<string>>();
  for (const line of lines) {
    const [, title, author, license, via] = PICTURE_CREDIT.exec(line) ?? [];
    if (title === undefined || !license || !via) {
      out.push(line);
      continue;
    }
    if (FREE.test(license)) {
      if (via === "Coverr" && lines.includes(`- ${COVERR_CREDIT}`)) continue;
      const names = thanked.get(via) ?? new Set<string>();
      if (author) names.add(author);
      thanked.set(via, names);
      continue;
    }
    const rest = `${author ? ` by ${author}` : ""}, ${license}, via ${via}`;
    const before = author ? same.get(rest) : undefined;
    if (before) {
      before.titles.push(title);
      out[before.at] = `- ${before.titles.map((t) => `"${t}"`).join(", ")}${rest}`;
    } else {
      same.set(rest, { at: out.length, titles: [title], rest });
      out.push(line);
    }
  }
  return [...out, ...[...thanked].map(([via, names]) => `- Free to use, via ${via}${names.size ? `: ${[...names].join(", ")}` : ""}`)];
}

/** Where a list under a heading starts and ends. */
function listUnder(lines: string[], heading: string): [number, number] | null {
  const from = lines.indexOf(heading) + 1;
  if (!from) return null;
  let to = from;
  while (lines[to]?.startsWith("- ")) to++;
  return [from, to];
}

/**
 * Shortens the credits, then leaves out sources from the end of the list, until it fits. Every credit a
 * licence requires stays, so it can still be too long: whoever sends it must check. `sources`: the whole
 * list, for a description that lost some of it earlier.
 */
export function fitDescription(text: string, sources?: () => string[]): string {
  if (bytes(text) <= DESCRIPTION_BYTES) return text;
  let lines = text.split("\n");
  const credits = listUnder(lines, "Credits");
  if (credits) lines = [...lines.slice(0, credits[0]), ...shortCredits(lines.slice(...credits)), ...lines.slice(credits[1])];
  const list = listUnder(lines, "Sources");
  if (!list) return lines.join("\n");
  const all = sources?.() ?? lines.slice(...list);
  const keeping = (kept: number) => [...lines.slice(0, list[0]), ...all.slice(0, kept), ...(kept < all.length ? [`- ${kept ? "and " : ""}${all.length - kept} ${kept ? "more" : "sources"}`] : []), ...lines.slice(list[1])].join("\n");
  for (let kept = all.length; kept > 0; kept--) if (bytes(keeping(kept)) <= DESCRIPTION_BYTES) return keeping(kept);
  return keeping(0);
}

/** The sources the script's claims rest on, as the description lists them. */
export function sourceLines(script: { paragraphs: { claims: string[] }[] }, dossier: Dossier): string[] {
  const used = new Set(script.paragraphs.flatMap((p) => p.claims));
  const sources = dossier.sources.filter((s) => dossier.claims.some((c) => used.has(c.id) && c.source === s.id));
  return [...sources.map((s) => `- ${sourceName(s.title, s.publisher)} (${s.publisher}): ${s.url}`), ...dossier.dataSeries.map((s) => `- ${s.title}: ${s.source.split(",")[0]}`)];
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
export function testTrio<T extends { title: string; shape: string }>(ranked: T[], count = 3): T[] {
  const out: T[] = [];
  const words = (s: string) => new Set(plain(s).split(" ").filter((w) => w.length > 3));
  const alike = (a: string, b: string) => {
    const [x, y] = [words(a), words(b)];
    return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size));
  };
  for (const strict of [true, false]) for (const t of ranked) {
    if (out.length >= count || out.includes(t)) continue;
    if (!strict || out.every((o) => alike(o.title, t.title) < 0.7)) out.push(t);
  }
  return out;
}

/** Titles that name what viewers search for rank higher among clean candidates. */
export function discoveryScore(title: string, names: string[], phrase: string): number {
  const t = title.toLowerCase();
  // A tie-break: read whole on a phone, and long enough to say what happened. In 1,298 videos from four
  // channels, titles under 30 characters did a little worse than the same channel's others.
  let score = title.length >= 30 && title.length <= 55 ? 1 : 0;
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

export { sceneFits, thumbnailPhotos, thumbnailProps } from "./thumbnails";

function studioChecklist(id: string, p: Package, beats: (number | null)[] = []): string {
  return [
    `# Studio checklist: ${id}`,
    "",
    "These settings have no API. About 5–7 minutes.",
    "",
    `- [ ] **Title and thumbnail test**, once the video is public (YouTube can't test private or scheduled videos). On a computer: Content → the video → A/B Testing → Title and thumbnail. Enter these pairs:`,
    ...p.chosen.map((t, i) => `  - ${t}${p.thumbnails[i] ? ` + ${path.basename((p.thumbnails[(p.pairs[i] ?? i + 1) - 1] ?? p.thumbnails[i]!).file)}` : ""}${beats[i] != null ? ` (the blind panel put it above ${beats[i]}% of real videos)` : ""}`),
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
