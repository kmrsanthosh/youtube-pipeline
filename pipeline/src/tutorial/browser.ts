// The browser for tutorials (Playwright). One persistent profile per tool, so you sign in once by
// hand (`pipe browser-login`) and the agent never sees a password. Navigation is fenced to the
// spec's domains; risky buttons are refused in code; personal data is blurred before recording.
import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";
import { GPU_ARGS } from "../core/gpu";

export const VIEWPORT = { width: 1600, height: 900 };

export interface BrowserOptions {
  profileDir: string;
  headless: boolean;
  allowedDomains: string[];
  maskSelectors: string[];
  maskPatterns: string[];
  recordDir?: string;
}

export function hostAllowed(url: string, allowed: string[]): boolean {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol === "about:" || u.protocol === "data:") return true;
    host = u.hostname;
  } catch {
    return false;
  }
  return allowed.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Injected into every page: a visible cursor, a ripple on each click, and masking. */
function initScript(maskSelectors: string[], maskPatterns: string[]): string {
  return `(() => {
  const SEL = ${JSON.stringify(maskSelectors.join(", "))};
  const PATS = ${JSON.stringify(maskPatterns)}.map((p) => new RegExp(p, "g"));
  const style = () => {
    if (document.getElementById("__tut_style")) return;
    const s = document.createElement("style");
    s.id = "__tut_style";
    s.textContent = (SEL ? SEL + " { filter: blur(7px) !important; }" : "") +
      ".__tut_mask { filter: blur(7px); }" +
      "#__tut_cursor { position: fixed; z-index: 2147483647; width: 22px; height: 22px; pointer-events: none; transition: none;" +
      " background: url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2222%22 height=%2222%22><path d=%22M2 2 L2 18 L7 13 L10 20 L13 19 L10 12 L17 12 Z%22 fill=%22black%22 stroke=%22white%22 stroke-width=%221.5%22/></svg>') no-repeat; }" +
      ".__tut_ripple { position: fixed; z-index: 2147483646; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; pointer-events: none;" +
      " border: 3px solid #F2B134; animation: __tut_r 0.55s ease-out forwards; }" +
      "@keyframes __tut_r { to { transform: scale(4); opacity: 0; } }";
    document.documentElement.appendChild(s);
  };
  const maskText = (root) => {
    if (!PATS.length || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const hits = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement && n.parentElement.closest(".__tut_mask, script, style")) continue;
      if (PATS.some((p) => { p.lastIndex = 0; return p.test(n.nodeValue || ""); })) hits.push(n);
    }
    for (const n of hits) {
      const span = document.createElement("span");
      span.className = "__tut_mask";
      n.parentNode.replaceChild(span, n);
      span.appendChild(n);
    }
  };
  const cursor = () => {
    let c = document.getElementById("__tut_cursor");
    if (!c && document.body) { c = document.createElement("div"); c.id = "__tut_cursor"; document.body.appendChild(c); }
    return c;
  };
  addEventListener("mousemove", (e) => { const c = cursor(); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } }, true);
  addEventListener("mousedown", (e) => {
    const r = document.createElement("div"); r.className = "__tut_ripple";
    r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px";
    document.body && document.body.appendChild(r); setTimeout(() => r.remove(), 700);
  }, true);
  const boot = () => { style(); cursor(); maskText(document.body);
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) maskText(n); }).observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();`;
}

export async function openBrowser(o: BrowserOptions): Promise<{ context: BrowserContext; page: Page }> {
  fs.mkdirSync(o.profileDir, { recursive: true });
  const context = await chromium.launchPersistentContext(o.profileDir, {
    headless: o.headless,
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    args: GPU_ARGS,
    ...(o.recordDir ? { recordVideo: { dir: o.recordDir, size: VIEWPORT } } : {}),
  });
  await context.addInitScript(initScript(o.maskSelectors, o.maskPatterns));
  // The fence: top-level navigation only to the spec's domains.
  await context.route("**/*", (route, req) => {
    if (req.isNavigationRequest() && req.frame() === req.frame().page().mainFrame() && !hostAllowed(req.url(), o.allowedDomains)) {
      return route.abort("blockedbyclient");
    }
    return route.continue();
  });
  const page = context.pages()[0] ?? (await context.newPage());
  return { context, page };
}

/** What the agent sees: the page's accessibility tree, trimmed. */
export async function snapshot(page: Page, maxChars = 14_000): Promise<string> {
  const snap = await page.locator("body").ariaSnapshot({ timeout: 10_000 }).catch((e: Error) => `(snapshot failed: ${e.message})`);
  return snap.length > maxChars ? snap.slice(0, maxChars) + "\n… (trimmed)" : snap;
}

export interface TargetT {
  role: string | null;
  name: string | null;
  text: string | null;
}

export async function locate(page: Page, t: TargetT): Promise<Locator> {
  let loc: Locator;
  if (t.role && t.name) loc = page.getByRole(t.role as Parameters<Page["getByRole"]>[0], { name: t.name, exact: true });
  else if (t.role) loc = page.getByRole(t.role as Parameters<Page["getByRole"]>[0]);
  else if (t.text) loc = page.getByText(t.text, { exact: true });
  else throw new Error("no target: give role and name, or text");
  const n = await loc.count();
  if (n === 0) throw new Error(`nothing matches ${describe(t)}`);
  if (n > 1) {
    const visible = loc.filter({ visible: true });
    if ((await visible.count()) === 1) return visible;
    throw new Error(`${n} elements match ${describe(t)}; be more specific`);
  }
  return loc;
}

export const describe = (t: TargetT) => (t.role ? `${t.role} "${t.name ?? ""}"` : `text "${t.text ?? ""}"`);

/** {{secret:NAME}} is read from the environment at run time and never logged or shown to a model. */
export function resolveSecret(v: string | null): string | null {
  if (!v) return v;
  return v.replace(/\{\{secret:(\w+)\}\}/g, (_, k: string) => {
    const s = process.env[k];
    if (!s) throw new Error(`secret ${k} isn't set in the environment`);
    return s;
  });
}

export interface PerformOptions {
  human: boolean; // visible cursor travel and typing speed, for recording
  riskyPattern: RegExp | null; // refuse targets that match, unless the spec is marked risky
  allowedDomains: string[];
}

/** Runs one action. Returns the click point for clicks (for automatic zoom). */
export async function perform(
  page: Page,
  a: { action: string; target: TargetT; value: string | null },
  o: PerformOptions,
): Promise<{ x: number; y: number } | null> {
  const label = `${a.target.name ?? ""} ${a.target.text ?? ""}`;
  if (o.riskyPattern && (a.action === "click" || a.action === "press") && o.riskyPattern.test(label)) {
    throw new Error(`refused: "${label.trim()}" looks like an action with real consequences; the spec isn't marked risky`);
  }
  switch (a.action) {
    case "navigate": {
      if (!a.value || !hostAllowed(a.value, o.allowedDomains)) throw new Error(`refused: ${a.value} is outside the allowed domains`);
      await page.goto(a.value, { waitUntil: "domcontentloaded" });
      return null;
    }
    case "wait":
      await page.waitForTimeout(1200);
      return null;
    case "press":
      await page.keyboard.press(a.value ?? "Enter");
      return null;
  }
  const loc = await locate(page, a.target);
  await loc.scrollIntoViewIfNeeded({ timeout: 5_000 });
  const box = await loc.boundingBox();
  const point = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
  if (point && o.human) {
    await page.mouse.move(point.x, point.y, { steps: 22 });
    await page.waitForTimeout(250);
  }
  switch (a.action) {
    case "click":
      if (point && o.human) await page.mouse.click(point.x, point.y);
      else await loc.click({ timeout: 8_000 });
      break;
    case "fill": {
      const v = resolveSecret(a.value) ?? "";
      if (o.human) {
        await loc.click({ timeout: 8_000 });
        await loc.fill("");
        await loc.pressSequentially(v, { delay: Math.max(18, Math.min(55, 2600 / Math.max(1, v.length))) });
      } else {
        await loc.fill(v, { timeout: 8_000 });
      }
      break;
    }
    case "select":
      await loc.selectOption(a.value ?? "", { timeout: 8_000 });
      break;
    default:
      throw new Error(`unknown action ${a.action}`);
  }
  await page.waitForLoadState("domcontentloaded").catch(() => undefined);
  return a.action === "click" ? point : null;
}

export async function checkVerify(page: Page, checks: { type: string; value: string }[]) {
  const out: { type: string; value: string; ok: boolean }[] = [];
  for (const c of checks) {
    let ok = false;
    if (c.type === "url_contains") ok = page.url().includes(c.value);
    else if (c.type === "text_visible") ok = await page.getByText(c.value).first().isVisible().catch(() => false);
    out.push({ ...c, ok });
  }
  return out;
}

export function profileDirFor(dataRoot: string, tool: string): string {
  return path.join(dataRoot, "data", "browser", tool.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
}
