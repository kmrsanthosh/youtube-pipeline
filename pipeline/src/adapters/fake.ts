// A scripted stand-in for the model and the web, for tests and `--demo` runs. It uses the invented
// company from the style mockups, Northgate Wholesale, so nothing here is a factual claim.
import { tokenize } from "../checks/visual";
import { ffmpeg } from "../core/media";
import type { FetchedDoc, Fetcher } from "../ports/fetcher";
import type { TtsClient, TtsResult } from "../ports/tts";
import { DEMO_URL, NOTELY_DOCS } from "../tutorial/demo-app";
import type { LlmCapabilities, LlmClient, LlmRequest, LlmResult } from "../ports/llm";

interface FixtureSource {
  url: string;
  title: string;
  publisher: string;
  kind: "primary" | "secondary";
  text: string;
  claims: { text: string; kind: "number" | "date" | "fact" | "quote" | "allegation"; value: number | null; unit: string | null; quote: string }[];
}

const FILLER =
  "This passage is part of an invented document used to demonstrate the pipeline. It describes a fictional company and makes no claim about any real business, person or market. ";

export const DEMO_SOURCES: FixtureSource[] = [
  {
    url: "https://demo.invalid/northgate/10-k-2025",
    title: "Northgate Wholesale Inc. Annual Report (Form 10-K), fiscal 2025",
    publisher: "Northgate Wholesale (SEC filing)",
    kind: "primary",
    text:
      FILLER.repeat(3) +
      "Membership fee income was $3.3 billion in fiscal 2025, compared with $3.0 billion in fiscal 2024. " +
      "Operating income was $4.9 billion in fiscal 2025. " +
      "The company operated 612 warehouses at the end of fiscal 2025. " +
      "The renewal rate in the United States and Canada was 92.4% at year end. " +
      FILLER.repeat(3),
    claims: [
      { text: "Membership fee income was $3.3 billion in fiscal 2025.", kind: "number", value: 3.3, unit: "USD billions", quote: "Membership fee income was $3.3 billion in fiscal 2025" },
      { text: "Operating income was $4.9 billion in fiscal 2025.", kind: "number", value: 4.9, unit: "USD billions", quote: "Operating income was $4.9 billion in fiscal 2025." },
      { text: "Northgate operated 612 warehouses at the end of fiscal 2025.", kind: "number", value: 612, unit: "warehouses", quote: "The company operated 612 warehouses at the end of fiscal 2025." },
      // The model "misremembers" this quote; the quote check drops it.
      { text: "About 95% of members renew each year.", kind: "number", value: 0.95, unit: "share", quote: "renewal rate of 95% across all regions" },
    ],
  },
  {
    url: "https://demo.invalid/northgate/10-k-2021",
    title: "Northgate Wholesale Inc. Annual Report (Form 10-K), fiscal 2021",
    publisher: "Northgate Wholesale (SEC filing)",
    kind: "primary",
    text:
      FILLER.repeat(3) +
      "Membership fee income was $2.1 billion in fiscal 2021. Operating income was $3.0 billion in fiscal 2021, an increase of 9% over the prior year. " +
      FILLER.repeat(3),
    claims: [
      { text: "Membership fee income was $2.1 billion in fiscal 2021.", kind: "number", value: 2.1, unit: "USD billions", quote: "Membership fee income was $2.1 billion in fiscal 2021." },
      { text: "Operating income was $3.0 billion in fiscal 2021.", kind: "number", value: 3.0, unit: "USD billions", quote: "Operating income was $3.0 billion in fiscal 2021" },
    ],
  },
  {
    url: "https://demo.invalid/northgate/investor-day",
    title: "Northgate Wholesale Investor Day 2025, prepared remarks",
    publisher: "Northgate Wholesale (company statement)",
    kind: "primary",
    text:
      FILLER.repeat(3) +
      "\u201cWe are a membership business that happens to sell groceries,\u201d said chief executive Dana Whitfield. " +
      "Whitfield said the company keeps its markup on goods at or below 14 percent. " +
      FILLER.repeat(3),
    claims: [
      { text: "CEO Dana Whitfield: \"We are a membership business that happens to sell groceries.\"", kind: "quote", value: null, unit: null, quote: "\"We are a membership business that happens to sell groceries,\" said chief executive Dana Whitfield" },
      { text: "Northgate says it keeps its markup on goods at or below 14%.", kind: "number", value: 0.14, unit: "share", quote: "keeps its markup on goods at or below 14 percent" },
    ],
  },
  {
    url: "https://demo.invalid/stats/retail-trade-2025",
    title: "Annual Retail Trade Report 2025",
    publisher: "National statistics office (invented)",
    kind: "primary",
    text: FILLER.repeat(3) + "Sales at warehouse clubs and supercenters rose 6.1% in 2025, faster than total retail sales. " + FILLER.repeat(3),
    claims: [
      { text: "Sales at warehouse clubs and supercenters rose 6.1% in 2025.", kind: "number", value: 0.061, unit: "share", quote: "Sales at warehouse clubs and supercenters rose 6.1% in 2025" },
    ],
  },
  {
    url: "https://demo.invalid/regulator/auto-renewal",
    title: "Regulator closes inquiry into Northgate automatic renewals",
    publisher: "Consumer regulator press release (invented)",
    kind: "primary",
    text: FILLER.repeat(3) + "The commission closed its inquiry into Northgate's automatic renewal practices in March 2025 without taking action. " + FILLER.repeat(3),
    claims: [
      { text: "The consumer regulator closed its inquiry into Northgate's automatic renewals in March 2025 without taking action.", kind: "date", value: null, unit: null, quote: "closed its inquiry into Northgate's automatic renewal practices in March 2025 without taking action" },
    ],
  },
  {
    url: "https://demo.invalid/trade/fee-increase",
    title: "Northgate raises membership fee for the first time since 2017",
    publisher: "Retail trade journal (invented)",
    kind: "secondary",
    text: FILLER.repeat(3) + "Northgate raised its basic membership fee from $60 to $65 in September 2024, its first increase since 2017. " + FILLER.repeat(3),
    claims: [
      { text: "Northgate raised its basic membership fee from $60 to $65 in September 2024, the first rise since 2017.", kind: "number", value: 65, unit: "USD", quote: "raised its basic membership fee from $60 to $65 in September 2024, its first increase since 2017" },
    ],
  },
  {
    url: "https://demo.invalid/news/visits",
    title: "How often do warehouse club members really shop?",
    publisher: "Business newspaper (invented)",
    kind: "secondary",
    text: FILLER.repeat(3) + "Analysts estimate that the average Northgate shopper visits a warehouse 2.4 times a month. " + FILLER.repeat(3),
    claims: [
      { text: "Analysts estimate the average Northgate shopper visits 2.4 times a month.", kind: "number", value: 2.4, unit: "visits per month", quote: "Analysts estimate that the average Northgate shopper visits a warehouse 2.4 times a month" },
    ],
  },
  {
    url: "https://demo.invalid/survey/members",
    title: "Warehouse club member survey 2025",
    publisher: "Consumer research firm (invented)",
    kind: "secondary",
    text: FILLER.repeat(3) + "In a survey of 2,000 members, 41% said the membership fee made them shop more often to get their money's worth. " + FILLER.repeat(3),
    claims: [
      { text: "In a survey of 2,000 members, 41% said the fee made them shop more often.", kind: "number", value: 0.41, unit: "share", quote: "In a survey of 2,000 members, 41% said the membership fee made them shop more often" },
    ],
  },
];

export class FakeFetcher implements Fetcher {
  async fetchText(url: string): Promise<FetchedDoc> {
    const s = [...DEMO_SOURCES, ...NOTELY_DOCS].find((d) => d.url === url);
    if (!s) throw new Error(`demo fetcher has no page for ${url}`);
    return { url, finalUrl: url, title: s.title, text: s.text, contentType: "text/plain" };
  }
}

const ZERO = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 };

export class FakeLlm implements LlmClient {
  /** Scripted answers for the tutorial demo (the invented Notely app). */
  tutorial(req: LlmRequest, all: string): unknown {
    const docs = NOTELY_DOCS;
    if (req.label === "research.discover") return docs.map((d) => `PRIMARY ${d.url}`).join("\n");
    switch (req.output?.name) {
      case "source_pick":
        return { sources: docs.map((d) => ({ url: d.url, title: d.title, publisher: d.publisher, kind: d.kind, why: "official docs" })), tickers: [] };
      case "claims": {
        const doc = req.input.find((p) => p.type === "document");
        return { claims: docs.find((d) => doc?.type === "document" && doc.title.includes(d.title))?.claims ?? [] };
      }
      case "dossier":
        return {
          summary: "Notely (invented) lets you create tagged notes and export them from Settings.",
          timeline: [],
          entities: [{ name: "Notely", role: "The tool", claims: ["c1"] }],
          disputed: [],
          surprising: [],
          openQuestions: [],
        };
      case "demo_spec":
        return {
          goal: "Create a tagged note and export your notes",
          toolVersion: "Notely web app (demo)",
          startUrl: `${DEMO_URL}reset`,
          allowedDomains: ["127.0.0.1"],
          prerequisites: ["A Notely account (the demo needs none)"],
          steps: [
            { title: "Open a new note", instruction: "Click New note.", claims: ["c1"] },
            { title: "Write the note", instruction: "Add a title, a body and a tag.", claims: ["c1"] },
            { title: "Save it", instruction: "Click Save.", claims: ["c2"] },
            { title: "Export your notes", instruction: "Open Settings and choose Export notes.", claims: ["c3", "c4"] },
          ],
          expectedResult: "The export page says Export ready: 1 note",
          verify: [
            { type: "url_contains", value: "/export" },
            { type: "text_visible", value: "Export ready: 1 note" },
          ],
          commonMistakes: ["Looking for Export in the note itself instead of Settings"],
          originalTest: { question: "Does the app match its docs?", measure: "failures" },
          risky: false,
        };
      case "action": {
        const n = (all.match(/^(ok |ERR)/gm) ?? []).length;
        const seq = [
          { action: "click", target: { role: "link", name: "New note", text: null }, value: null, step: 0 },
          { action: "fill", target: { role: "textbox", name: "Title", text: null }, value: "Weekend groceries", step: 1 },
          { action: "fill", target: { role: "textbox", name: "Body", text: null }, value: "Eggs, coffee, and a stubborn amount of spinach", step: 1 },
          { action: "select", target: { role: "combobox", name: "Tag", text: null }, value: "Personal", step: 1 },
          { action: "click", target: { role: "button", name: "Save", text: null }, value: null, step: 2 }, // the docs' name: fails
          { action: "click", target: { role: "button", name: "Save note", text: null }, value: null, step: 2 },
          { action: "click", target: { role: "button", name: "Settings", text: null }, value: null, step: 3 },
          { action: "click", target: { role: "link", name: "Export notes", text: null }, value: null, step: 3 },
        ];
        return seq[n] ? { ...seq[n], why: "next step" } : { action: "done", target: { role: null, name: null, text: null }, value: null, step: 3, why: "export page shows 1 note" };
      }
      case "script":
        return {
          paragraphs: [
            { id: "x", beat: 0, text: "In about two minutes you'll have a tagged note in Notely and an export of everything you've written. I tested this on the Notely web app today, so the buttons you see are the real ones.", claims: ["c1"], visualOnly: false, hold: false },
            { id: "x", beat: 1, text: "First, open a blank note. On the Your notes page, click New note.", claims: ["c1"], visualOnly: false, hold: false },
            { id: "x", beat: 2, text: "Now give it something to hold. Type a title, then the body, and pick a tag from the Tag menu. I went with Personal.", claims: ["c1"], visualOnly: false, hold: false },
            { id: "x", beat: 3, text: "Time to save. The docs say to click Save. There is no Save button. The button is called Save note, which cost me one failed click, so now it costs you none.", claims: ["c2", "c7"], visualOnly: false, hold: false },
            { id: "x", beat: 4, text: "Last step, the export. It isn't on the note. Open Settings, then choose Export notes.", claims: ["c3"], visualOnly: false, hold: false },
            { id: "x", beat: 5, text: "And there it is: the export page confirms the note is ready. The whole job took 7 actions. The only surprise was that renamed Save button, which is exactly the kind of thing the docs forget to mention.", claims: ["c4", "c5", "c8"], visualOnly: false, hold: false },
          ],
          cutMemo: [{ item: "Keyboard shortcuts", reason: "Not in the docs we checked; untested." }],
        };
      case "revised_paragraphs":
        return { paragraphs: [] }; // the editor keeps the draft
      case "claim_checks":
        return { checks: [], uncitedFacts: [] };
      case "policy_flags":
        return { flags: [] };
      case "vision_check":
        return { resultShown: true, personalDataVisible: false, notes: "demo" };
      case "localizations":
        return { languages: [] };
      case "frame_review":
        return { frames: [...(/Review frames ([\d, ]+)/.exec(all)?.[1] ?? "").matchAll(/\d+/g)].map((m) => ({ frame: Number(m[0]), problems: [] })) };
      case "package":
        return {
          titles: [
            { title: "Create and Export a Note (the Docs Get One Button Wrong)", shape: "How to [task] in [Tool]", why: "names the gotcha" },
            { title: "Notes, Tags and Export, Tested on the Real App", shape: "[Task] with [Tool], tested", why: "tested promise" },
            { title: "The INSANE Notely Trick!", shape: "How to [task] in [Tool]", why: "bait (should fail)" },
          ],
          hook: "A two-minute walkthrough of creating a tagged note and exporting it, recorded on the real app, including the button the docs get wrong.",
          thumbnails: [
            { words: "Docs say Save", claim: null, style: "object" },
            { words: "Export in 7 clicks", claim: null, style: "object" },
            { words: "Tested today", claim: null, style: "object" },
          ],
          tags: ["Notely tutorial", "export notes", "Notely tags"],
          searchPhrase: "notely export notes",
          summaryLine: "How to create a tagged note in Notely and export it, tested on the real app.",
          hashtags: ["#Notely", "#NoteTaking", "#Tutorial"],
          pinnedComment: "What do you export your notes to?",
          financeTopic: false,
          series: null,
        };
      case "owned":
        return {
          newsletter: {
            subject: "The button the docs got wrong",
            preview: "One renamed button, and the 7 actions it really takes.",
            body: "The docs say to click Save [c2]. The app says Save note. The whole task took 7 actions [c5].\n\nExport lives under Settings [c3].",
          },
          facebookCaption: "Notely's docs say Save. The button says Save note. A two-minute tested walkthrough. #productivity #tutorial",
        };
      default:
        throw new Error(`FakeLlm (tutorial) has no answer for ${req.label} (${req.output?.name ?? "text"})`);
    }
  }

  readonly name = "fake";
  readonly capabilities: LlmCapabilities = {
    serverWebSearch: true, serverWebFetch: true, citations: false, structuredOutput: true, vision: false,
    pdfInput: false, batch: false, promptCaching: false, samplingParams: false, forcedToolChoice: false,
  };
  readonly calls: string[] = [];
  private repairs = 0;

  async run(req: LlmRequest, route: { model: string }): Promise<LlmResult> {
    this.calls.push(req.label);
    const usage = { ...ZERO }; // demo runs cost nothing
    const done = (value: unknown, extra: Partial<LlmResult> = {}): LlmResult => ({
      text: typeof value === "string" ? value : JSON.stringify(value),
      searchHits: [],
      usage,
      model: route.model,
      servedByFallback: false,
      ...extra,
    });
    const all = [req.system, ...req.input.map((p) => (p.type === "text" ? p.text : p.type === "document" ? p.title : ""))].join("\n");
    if (/Notely/.test(all)) return done(this.tutorial(req, all));

    if (req.label === "research.discover") {
      return done(DEMO_SOURCES.map((s) => `${s.kind.toUpperCase()} ${s.url}`).join("\n"), {
        searchHits: DEMO_SOURCES.map((s) => ({ url: s.url, title: s.title })),
        
      });
    }
    if (req.label === "scout.search") return done("Notes: membership warehouse clubs are growing; see https://demo.invalid/northgate/10-k-2025");

    switch (req.output?.name) {
      case "source_pick":
        return done({
          sources: DEMO_SOURCES.map((s) => ({ url: s.url, title: s.title, publisher: s.publisher, kind: s.kind, why: "demo" })),
          tickers: [],
        });
      case "claims": {
        const doc = req.input.find((p) => p.type === "document");
        const src = DEMO_SOURCES.find((s) => doc && doc.type === "document" && doc.title.includes(s.title));
        return done({ claims: src?.claims ?? [] });
      }
      case "dossier":
        return done({
          summary: "Northgate Wholesale (invented) sells groceries near cost and makes most of its operating profit from membership fees.",
          timeline: [
            { date: "2021", event: "Membership fees reach $2.1 billion", claims: ["c4"] },
            { date: "2024-09", event: "First fee increase since 2017", claims: ["c10"] },
            { date: "2025", event: "Fees reach $3.3 billion; operating income $4.9 billion", claims: ["c1", "c2"] },
          ],
          entities: [{ name: "Dana Whitfield", role: "Chief executive", claims: ["c6"] }],
          disputed: [],
          surprising: [{ fact: "Fees equal about two thirds of operating income", claims: ["c1", "c2"] }],
          openQuestions: ["How much of the renewal rate depends on automatic renewal?"],
        });
      case "outline": {
        const allowed = /Allowed this time[^:]*:\s*([^\n]+)/.exec(all)?.[1]?.split(",").map((s) => s.trim()) ?? ["follow_the_money"];
        return done({
          angles: [
            { thesis: "Northgate is a membership club that uses groceries as the bait.", hook: "This card costs $65 a year, and it buys you nothing.", whyItIsNew: "Measures the fees against operating income, from filings.", against: "The company still sells far more goods than memberships by revenue." },
            { thesis: "The fee rise tests member loyalty.", hook: "Northgate waited seven years to raise its fee.", whyItIsNew: "Uses the survey.", against: "One rise in seven years says little about loyalty." },
            { thesis: "Warehouse clubs are winning retail.", hook: "Clubs grew faster than retail.", whyItIsNew: "Official statistics.", against: "The dossier has no figures for rivals." },
          ],
          chosenAngle: 0,
          structure: allowed.includes("follow_the_money") ? "follow_the_money" : allowed[0],
          workingTitle: "Why Northgate Cares More About Your Card Than Your Cart",
          titleShape: "Hidden mechanism",
          computedInsight: {
            question: "What share of operating income do membership fees equal?",
            inputs: [
              { name: "fees", value: 3.3, claim: "c1", series: null },
              { name: "operating_income", value: 4.9, claim: "c2", series: null },
            ],
            expression: "fees / operating_income * 100",
            resultUnit: "percent",
            chartIdea: "Two bars to one scale, with the ratio marked on them",
            limits: "Fees are revenue, so this compares them with profit; it doesn't make them a slice of it.",
          },
          beats: [
            { title: "The hook", purpose: "The surprising share", claims: ["c1", "c2"], approxSeconds: 30 },
            { title: "How the club works", purpose: "Markup and fees", claims: ["c7", "c3"], approxSeconds: 120 },
            { title: "The fee rise", purpose: "Loyalty test", claims: ["c10", "c12"], approxSeconds: 120 },
            { title: "The answer", purpose: "Thesis resolved", claims: ["c6", "c4", "c5"], approxSeconds: 90 },
          ],
          chapters: [
            { title: "The card", beatIndex: 0 },
            { title: "Selling near cost", beatIndex: 1 },
            { title: "Testing loyalty", beatIndex: 2 },
            { title: "What Northgate really is", beatIndex: 3 },
          ],
        });
      }
      case "script":
        return done({
          paragraphs: [
            { id: "x", beat: 0, text: "A Northgate membership card costs $65 a year. Last year, membership fees came to $3.3 billion. Operating income was $4.9 billion. Put those side by side, and the fees equal about 67 percent of the profit.", claims: ["c10", "c1", "c2"], visualOnly: false, hold: false },
            { id: "x", beat: 1, text: "The company says it keeps its markup on goods at or below 14 percent. By the end of fiscal 2025 it ran 612 warehouses.", claims: ["c7", "c3"], visualOnly: false, hold: false },
            // Deliberate error for the repair loop: 80% is in no claim.
            { id: "x", beat: 2, text: "In September 2024 the basic fee rose from $60 to $65, the first increase since 2017. Around 80% of members said they did not mind.", claims: ["c10"], visualOnly: false, hold: false },
            { id: "x", beat: 3, text: "In the words of its chief executive, \"We are a membership business that happens to sell groceries.\" Back in fiscal 2021, fees were $2.1 billion against operating income of $3.0 billion.", claims: ["c6", "c4", "c5"], visualOnly: false, hold: false },
          ],
          cutMemo: [{ item: "The renewal rate", reason: "The only quote for it failed the quote check." }],
        });
      case "claim_checks": {
        const flagged = all.includes("Around 80% of members");
        return done({
          checks: [
            // One verdict per citation: the stage blocks on any it doesn't get.
            ...(/^## Paragraph s\d/m.test(all)
              ? all.split(/^## Paragraph /m).slice(1).flatMap((x) => [...x.matchAll(/^ {2}Claim (c\d+) /gm)].map((m) => [/^\w+/.exec(x)![0], m[1]!]))
              : [["p1", "c10"], ["p1", "c1"], ["p1", "c2"], ["p2", "c7"], ["p2", "c3"], ["p3", "c12"], ["p4", "c6"], ["p4", "c4"], ["p4", "c5"]]
            ).map(([paragraph, claim]) => ({ paragraph, claim, verdict: "supported", note: "" })),
            { paragraph: "p3", claim: "c10", verdict: flagged ? "partly_supported" : "supported", note: flagged ? "The 80% figure is not in the source." : "" },
          ],
          uncitedFacts: flagged ? [{ paragraph: "p3", sentence: "Around 80% of members said they did not mind." }] : [],
        });
      }
      case "policy_flags":
        return done({ flags: [] });
      case "revised_paragraphs":
        if (req.label === "editor") {
          return done({
            paragraphs: [
              { id: "p1", beat: 0, text: "This card costs $65 a year. It buys you nothing. It lets you in. Last year, cards like it brought Northgate Wholesale $3.3 billion. The whole company's operating income was $4.9 billion. So the card money equals about 67 percent of the profit. Not a slice of it; clubs have bills too. But it does raise a question. What exactly is the grocery store for?", claims: ["c10", "c1", "c2"], visualOnly: false, hold: false },
              { id: "p2", beat: 1, text: "Start with the cart. The company says it keeps its markup on goods at or below 14 percent. So the markup is low on purpose. And the order matters: you pay the annual fee, and then you fill your cart. By the end of fiscal 2025, that was happening in 612 warehouses.", claims: ["c7", "c3"], visualOnly: false, hold: true },
              { id: "p3", beat: 2, text: "In September 2024 the basic fee went from $60 to $65. It was the first increase since 2017. Seven years is a long time to leave a price alone. Around 80% of members said they did not mind.", claims: ["c10"], visualOnly: false, hold: false },
              { id: "p4", beat: 3, text: "Its chief executive put it plainly: \"We are a membership business that happens to sell groceries.\" The older filings agree. Back in fiscal 2021, fees were $2.1 billion against operating income of $3.0 billion. So what is the grocery store for? It's the reason you keep the card.", claims: ["c6", "c4", "c5"], visualOnly: false, hold: false },
            ],
          });
        }
        this.repairs++;
        return done({
          paragraphs: [
            { id: "p3", beat: 2, text: "In September 2024 the basic fee went from $60 to $65. It was the first increase since 2017. Seven years is a long time to leave a price alone. And in one survey of 2,000 members, 41% said the fee made them shop more often. To get their money's worth, presumably.", claims: ["c10", "c12"], visualOnly: false, hold: false },
          ],
        });
      case "visual_plan":
        return done({
          shots: [
            shot("p1", "This card costs $65", "cutout", { things: [["member_card", "a year, basic", "c10"]] }),
            shot("p1", "It buys you nothing", "cutout", { things: [["cart", "buys you nothing", null, "cross"], ["door", "lets you in", null, "circle"]] }),
            shot("p1", "Last year, cards like it", "cutout", { things: [["member_card", "in membership fees", "c1", "none", true]] }),
            shot("p1", "The whole company's operating income", "insight", { heading: "The card money, measured against profit", labels: ["Membership fees", "Operating income"], caption: "Membership fees equal 67% of operating income" }),
            shot("p1", "Not a slice of it", "cutout", { things: [["receipt", "clubs have bills too", null]] }),
            shot("p1", "But it does raise", "statement", { text: "But it does raise a question. What exactly is the grocery store for?", emphasis: "grocery store" }),
            shot("p2", "Start with the cart", "document", { claims: ["c7"] }),
            shot("p2", "So the markup is low", "cutout", { things: [["price_tag", "low on purpose", null]] }),
            shot("p2", "And the order matters", "flow", { heading: "The order of events", nodes: [["You", null], ["Annual fee", "c10"], ["Your cart", null]], links: [[0, 1, "pay first"], [1, 2, "then shop"]], highlight: "1" }),
            shot("p2", "By the end of fiscal", "cutout", { things: [["warehouse", "warehouses, fiscal 2025", "c3", "none", true]] }),
            shot("p3", "In September 2024 the basic", "change", { claims: ["c10"], heading: "The basic fee", change: { from: "$60", to: "$65", when: "September 2024", since: "2017" } }),
            shot("p3", "And in one survey of", "share", { claims: ["c12"], heading: "In a survey of 2,000 members", caption: "said the fee made them shop more often" }),
            shot("p3", "To get their money's worth", "cutout", { things: [["bag", "their money's worth", null]] }),
            shot("p4", "Its chief executive put it", "quote", { claims: ["c6"], highlight: "membership business" }),
            shot("p4", "The older filings agree", "cutout", { things: [["document", "the older filings agree", null, "none", true]] }),
            shot("p4", "fees were $2.1 billion against", "scene", { heading: "Fiscal 2021: the same pattern", highlight: "c4", scene: { kind: "stacks", parts: [{ claim: "c4", label: "Membership fees", reads: null }, { claim: "c5", label: "Operating income", reads: null }], rest: null } }),
            shot("p4", "So what is the grocery", "cutout", { things: [["store", "the grocery store", null], ["member_card", "keep the card", null, "circle"]] }),
          ],
        });
      case "package":
        return done({
          titles: [
            { title: "Why Northgate Cares More About Your Card Than Your Cart", shape: "Hidden mechanism", why: "states the mechanism" },
            { title: "The SHOCKING Truth About Northgate's Fees!", shape: "Hidden mechanism", why: "bait (should fail)" },
            { title: "Why Northgate Makes 80% of Its Profit Before You Shop", shape: "Hidden mechanism", why: "number not in research (should fail)" },
            { title: "The $65 Card That Runs a Grocery Empire", shape: "Hidden mechanism", why: "concrete object" },
            { title: "How a Warehouse Club Really Makes Its Money", shape: "Hidden mechanism", why: "plain question" },
          ],
          hook: "Northgate Wholesale made $3.3 billion last year before anyone put a single thing in a cart. This is how a grocery store quietly became a membership club, and why the groceries are mostly there to keep you company.",
          thumbnails: [
            { words: "Buys you nothing", claim: "c10", style: "object", thing: "member_card", mark: "none" },
            { words: "Not the business", claim: null, style: "object", thing: "cart", mark: "cross" },
            { words: "Fees vs profit", claim: "c1", style: "object" },
          ],
          tags: ["Northgate Wholesale", "warehouse club", "membership fees", "how warehouse clubs make money", "business documentary"],
          searchPhrase: "how warehouse clubs make money",
          summaryLine: "How Northgate Wholesale built its business around the membership fee.",
          hashtags: ["#Northgate", "#WarehouseClub", "#BusinessExplained"],
          pinnedComment: "Do you have a warehouse club membership? Has it paid for itself?",
          financeTopic: false,
          series: "How X Makes Money",
        });
      // Blind rankings: the order things came in.
      case "title_order":
      case "package_order":
        return done({ order: [...all.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1])) });
      case "repackage":
        return done({ why: "demo", thumbnails: [{ words: "You pay to enter", claim: null, style: "object", thing: "door", mark: "circle" }], titles: [{ title: "The Store That Charges You to Walk In", shape: "Hidden mechanism", why: "the odd thing, said plainly", thumbnail: 1 }] });
      case "thumbnail_judge": {
        const count = new Set(all.match(/Thumbnail \d+, small/g)).size;
        return done({
          looks: Array.from({ length: count }, (_, i) => ({ thumbnail: i + 1, sees: "demo", question: "demo", readable: true, oneThing: true, misleads: null, score: 5, fix: null })),
          pairs: [{ title: 1, thumbnail: 1, why: "demo" }, { title: 2, thumbnail: 2, why: "demo" }],
        });
      }
      case "owned":
        return done({
          newsletter: {
            subject: "The $3.3 billion you pay before shopping",
            preview: "What the video didn't have room for: the fee that sat still for seven years.",
            body:
              "Northgate Wholesale earned $3.3 billion from membership fees last year [c1]. Its operating income was $4.9 billion [c2]. Put those together and the fees are about 67 percent of the profit, which is the whole story in one division.\n\n" +
              "## The fee nobody touched\n\nThe basic fee went from $60 to $65 in September 2024, the first rise since 2017 [c10]. Seven years is a long time to leave a price alone. Then again, if the price is the business, you don't poke it often.\n\n" +
              "## What didn't make the video\n\nThe renewal rate. The only quote I had for it failed our quote check, so it stayed out. If the number's real, it'll turn up in a filing; I'd rather wait than guess.\n\n" +
              "Next week: another company whose real product isn't the thing on the shelf. Reply and tell me which one you'd pick.",
          },
          facebookCaption: "Northgate made $3.3 billion before anyone filled a cart. The groceries are, it turns out, mostly a waiting room. #business #retail #documentary",
        });
      case "short":
        if (/Write Short 2 of/.test(all))
          return done({
            segments: [
              { text: "For seven years, one of the biggest warehouse clubs in the country never touched the price of its card.", claims: ["c10"], cut: "both" },
              { text: "In September 2024, Northgate Wholesale raised its basic membership from $60 to $65. That was the first rise since 2017.", claims: ["c10"], cut: "both" },
              { text: "You might expect people to walk away. But the fee does something odd to the people who pay it.", claims: [], cut: "both" },
              { text: "In a survey of 2,000 members, 41% said it made them shop there more often. They had paid to get in, so they went.", claims: ["c12"], cut: "both" },
              { text: "Analysts reckon the average shopper turns up 2.4 times a month. Each visit makes the card feel a little more like a bargain, and a little less like a bill.", claims: ["c11"], cut: "long" },
              { text: "The regulator had a look at how those cards renew themselves, and closed its inquiry in March 2025 without taking action. So the card keeps renewing, quietly, once a year.", claims: ["c9"], cut: "long" },
              { text: "So what is the card really selling the people who carry it?", claims: [], cut: "both" },
            ],
            title: "Why Northgate waited seven years to charge more",
            caption: "The fee that makes you shop more. #business #retail #explained",
          });
        return done({
          segments: [
            { text: "Northgate Wholesale made $3.3 billion last year before anyone put a single thing in a cart. How?", claims: ["c1"], cut: "both" },
            // The percentage is the film's own calculation, so a Short without a film has to do without it.
            { text: `That money is membership fees. Its operating income was $4.9 billion, so ${/There is no long film/.test(all) ? "without the cards, most of the profit would be gone" : "the fees equal about 67 percent of the profit"}.`, claims: ["c1", "c2"], cut: "both" },
            { text: "The company says it keeps its markup on goods at or below 14 percent. On purpose, apparently.", claims: ["c7"], cut: "both" },
            { text: "The groceries get you through the door. The card is the thing you are really buying, and you buy it again every year.", claims: [], cut: "both" },
            { text: "The basic fee went from $60 to $65 in September 2024, the first rise since 2017.", claims: ["c10"], cut: "long" },
            { text: "And in one survey of 2,000 members, 41% said the fee made them shop more often. To get their money's worth.", claims: ["c12"], cut: "long" },
            { text: "Its chief executive put it plainly: we are a membership business that happens to sell groceries. That was no slip of the tongue. It is the whole model, said out loud to investors, who had presumably worked it out for themselves.", claims: ["c6"], cut: "long" },
            { text: "Which raises a question about the shelves, and what they are really there for.", claims: [], cut: "both" },
          ],
          title: "The $3.3 billion you pay before shopping",
          caption: "Northgate's real product isn't on the shelves. #business #retail #explained",
        });
      // One picture for about every eight words, of each kind that needs nothing from an archive.
      case "short_look": {
        const none = { scene: null, film: null, focus: null, photoQuery: null, caption: null, places: [], close: null, paper: null, compare: [], figure: null, label: null, move: "in", enter: "cut" };
        const kinds = [
          { kind: "photo", photoQuery: "warehouse store", caption: "A warehouse store" },
          { kind: "map", places: [{ name: "Seattle", region: "Washington", country: "United States", label: null }], close: "region" },
          { kind: "photo", photoQuery: "membership card", figure: { claim: "c1", label: "in fees" } },
          { kind: "paper", paper: { claim: "c6", words: "a membership business" } },
          { kind: "photo", photoQuery: "shopping cart", figure: { claim: "c2", label: "operating income" }, move: "left" },
          { kind: "compare", compare: [{ claim: "c1", label: "Fees" }, { claim: "c2", label: "Operating income" }] },
        ];
        let k = 0;
        const shots = [...all.matchAll(/^(s\d+) \(.*?\): (.+)$/gm)].flatMap(([, segment, text]) => {
          const w = text!.split(/\s+/);
          return Array.from({ length: Math.max(1, Math.round(w.length / 8)) }, (_, i, a = Math.max(1, Math.round(w.length / 8))) => ({ ...none, segment, anchor: w.slice(Math.floor((i * w.length) / a), Math.floor((i * w.length) / a) + 3).join(" "), ...(k < kinds.length ? kinds[k++] : kinds[0]) }));
        });
        return done({ shots });
      }
      case "short_judge":
        return done({ shots: [...(/Judge (.+), one entry/.exec(all)?.[1] ?? "").matchAll(/S\d+-\d+/g)].map((m) => ({ id: m[0], problem: null, focus: null, search: null, film: null, dropLabel: false, drop: false })) });
      case "judgement": {
        const sc = { accuracy: 8, clarity: 8, voice: 7, hook: 7, pacing: 8 };
        return done({ a: sc, b: sc, preferred: "tie", why: "demo: identical scripts" });
      }
      case "localizations":
        return done({ languages: [] });
      case "viewer_check":
        return done({ scores: { openGrip: 9, openClear: 9, openContradiction: 9, throughLine: 9, obstacle: 9, escalation: 9, tension: 9, causal: 9, handoffs: 9, concrete: 9, figures: 2, hedging: 2, repeats: 2 }, drags: [] });
      case "hold_fix":
        return done({ cut: [], paragraphs: [] });
      case "openings":
        return done({ openings: [] });
      // The first version always wins, whatever its number this round.
      case "story_order":
        return done({ order: [...all.matchAll(/^Version (\d+):/gm)].map((m) => Number(m[1])) });
      case "frame_review":
        return done({ frames: [...(/Review frames ([\d, ]+)/.exec(all)?.[1] ?? "").matchAll(/\d+/g)].map((m) => ({ frame: Number(m[0]), problems: [] })) });
      case "vision_check":
        return done({ resultShown: true, personalDataVisible: false, notes: "demo" });
      case "slate":
        return done({
          topics: [
            {
              question: "How does Northgate Wholesale really make money?",
              pitch: "An invented demo topic.",
              lane: "hidden_mechanism",
              evergreen: true,
              titles: ["The Store That Sells Nothing But Doors"],
              search: "northgate wholesale",
              names: ["Northgate"],
              scores: { storyPull: 6, fall: 3, tier1Appeal: 8, adSafety: 9, primarySources: 9, legalSafety: 9, productionEase: 7 },
              evidence: "Demo only.",
              originality: { existingVideos: [], unusedSources: ["Form 10-K fee line"], newAngle: "Fee share of operating income" },
              exploration: false,
            },
          ],
        });
      default:
        throw new Error(`FakeLlm has no scripted answer for ${req.label} (${req.output?.name ?? "text"})`);
    }
  }
}

function shot(paragraph: string, anchor: string, type: string, o: { scene?: { kind: string; parts: { claim: string; label: string; reads: string | null }[]; rest: string | null }; claims?: string[]; labels?: string[]; heading?: string; highlight?: string; timelineItems?: number[]; note?: string; text?: string; emphasis?: string; caption?: string; nodes?: [string, string | null][]; links?: [number, number, string | null][]; things?: [thing: string, label: string | null, claim?: string | null, mark?: string, many?: boolean][]; change?: { from: string; to: string; when: string; since: string | null } }) {
  return {
    paragraph,
    anchor,
    type,
    heading: o.heading ?? null,
    claims: o.claims ?? [],
    labels: o.labels ?? [],
    series: [],
    timelineItems: o.timelineItems ?? [],
    highlight: o.highlight ?? null,
    table: null,
    tags: [],
    site: null,
    doodle: null,
    photoQuery: null,
    note: o.note ?? null,
    arrives: "auto",
    returnsTo: null,
    caption: o.caption ?? null,
    text: o.text ?? null,
    emphasis: o.emphasis ?? null,
    places: [],
    route: false,
    nodes: (o.nodes ?? []).map(([label, claim]) => ({ label, claim })),
    links: (o.links ?? []).map(([from, to, label]) => ({ from, to, label })),
    change: o.change ?? null,
    scene: o.scene ? { of: null, subject: null, ...o.scene, parts: o.scene.parts.map((p) => ({ piece: null, ...p })) } : null,
    things: (o.things ?? []).map(([thing, label, claim, mark, many]) => ({ thing, label, claim: claim ?? null, mark: mark ?? "none", many: many ?? false })),
  };
}

/** Silent narration with evenly spaced words, for tests on machines without a voice. */
export class FakeTts implements TtsClient {
  readonly name = "fake";
  readonly license = { text: "Silent test narration (scratch, testing only)", allowsPublishing: false };
  /** `per`: how long each word takes, in ms. */
  constructor(private readonly per = 350) {}
  async synthesize(text: string, outFile: string): Promise<TtsResult & { outFile: string }> {
    const wav = outFile.replace(/\.\w+$/, ".wav");
    const tokens = tokenize(text);
    const { per } = this;
    const durationMs = tokens.length * per + 200;
    await ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", String(durationMs / 1000), "-c:a", "pcm_s16le", wav]);
    return {
      outFile: wav,
      durationMs,
      voice: "silent",
      spans: tokens.map((t, i) => ({ charStart: t.start, charEnd: t.end, startMs: 100 + i * per, endMs: 100 + i * per + per - 40 })),
    };
  }
}
