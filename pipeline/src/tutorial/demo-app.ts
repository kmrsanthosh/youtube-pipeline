// "Notely": a tiny invented notes app served locally, so the whole tutorial pipeline (explore,
// record, verify, render) runs for real without any account. Its docs (below) say the button is
// "Save" while the app says "Save note": the kind of mismatch tutorials should catch.
import http from "node:http";

export const DEMO_PORT = Number(process.env.NOTELY_PORT ?? 47821);
export const DEMO_URL = `http://127.0.0.1:${DEMO_PORT}/`;

const notes: { title: string; body: string; tag: string }[] = [];

const page = (title: string, body: string) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title} · Notely</title>
<style>
  body { margin: 0; font: 17px/1.5 system-ui, sans-serif; background: #f6f7f9; color: #1d2430; }
  header { display: flex; justify-content: space-between; align-items: center; padding: 14px 28px; background: #fff; border-bottom: 1px solid #e3e6ea; }
  header b { font-size: 20px; } header span { color: #667; font-size: 14px; }
  main { max-width: 760px; margin: 36px auto; padding: 0 20px; }
  .card { background: #fff; border: 1px solid #e3e6ea; border-radius: 10px; padding: 22px; margin-bottom: 14px; }
  label { display: block; font-weight: 600; margin: 14px 0 6px; }
  input, textarea, select { width: 100%; box-sizing: border-box; font: inherit; padding: 10px 12px; border: 1px solid #cfd5dc; border-radius: 8px; }
  textarea { min-height: 110px; }
  button, a.btn { display: inline-block; font: inherit; padding: 10px 18px; border-radius: 8px; border: 0; background: #2f6fed; color: #fff; text-decoration: none; cursor: pointer; margin-top: 16px; }
  .ghost { background: #eef1f5; color: #1d2430; }
  .menu { display: none; margin-top: 10px; } .menu.open { display: block; }
  .ok { color: #187a3c; font-weight: 600; }
  .tag { font-size: 13px; background: #eef1f5; border-radius: 99px; padding: 2px 10px; margin-left: 8px; }
</style></head><body>
<header><b>Notely</b><span>Signed in as sam.rivera@example.com</span></header>
<main>${body}</main></body></html>`;

function home(): string {
  const list = notes.length
    ? notes.map((n) => `<div class="card"><strong>${esc(n.title)}</strong><span class="tag">${esc(n.tag)}</span><p>${esc(n.body)}</p></div>`).join("")
    : `<div class="card">No notes yet.</div>`;
  return page(
    "Your notes",
    `<h1>Your notes</h1>${list}
     <a class="btn" href="/new">New note</a>
     <button class="ghost" aria-expanded="false" onclick="const m=document.getElementById('m');m.classList.toggle('open');this.setAttribute('aria-expanded',m.classList.contains('open'))">Settings</button>
     <div id="m" class="menu card"><a href="/export">Export notes</a></div>`,
  );
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function startDemoApp(): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", DEMO_URL);
    const send = (html: string) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    };
    if (url.pathname === "/reset") {
      notes.length = 0;
      return send(home());
    }
    if (url.pathname === "/new" && req.method === "GET") {
      return send(
        page(
          "New note",
          `<h1>New note</h1><form method="post" action="/new" class="card">
            <label for="t">Title</label><input id="t" name="title">
            <label for="b">Body</label><textarea id="b" name="body"></textarea>
            <label for="g">Tag</label><select id="g" name="tag"><option>Work</option><option>Personal</option></select>
            <button type="submit">Save note</button></form>`,
        ),
      );
    }
    if (url.pathname === "/new" && req.method === "POST") {
      let data = "";
      req.on("data", (c) => (data += c));
      req.on("end", () => {
        const f = new URLSearchParams(data);
        notes.push({ title: f.get("title") ?? "", body: f.get("body") ?? "", tag: f.get("tag") ?? "" });
        res.writeHead(303, { Location: "/?saved=1" });
        res.end();
      });
      return;
    }
    if (url.pathname === "/export") {
      return send(page("Export", `<h1>Export</h1><div class="card"><p class="ok">Export ready: ${notes.length} note${notes.length === 1 ? "" : "s"}</p><a href="/">Back to notes</a></div>`));
    }
    const saved = url.searchParams.get("saved") ? `<p class="ok">Note saved</p>` : "";
    return send(home().replace("<h1>Your notes</h1>", `<h1>Your notes</h1>${saved}`));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(DEMO_PORT, "127.0.0.1", () => resolve(server));
  });
}

/** Invented documentation for Notely, saved as the docs sources in demo runs. */
export const NOTELY_DOCS = [
  {
    url: "https://docs.notely.invalid/notes/create",
    title: "Create a note",
    publisher: "Notely Help Center (invented)",
    kind: "primary" as const,
    text:
      "This page is part of invented documentation for a fictional app, used to demonstrate the pipeline. ".repeat(4) +
      "To create a note, click New note on the Your notes page. Give the note a title and a body, then choose a tag. " +
      "Click Save to store the note. Saved notes appear at the top of the Your notes page. " +
      "This page is part of invented documentation for a fictional app, used to demonstrate the pipeline. ".repeat(4),
    claims: [
      { text: "To create a note, click New note on the Your notes page.", kind: "fact" as const, value: null, unit: null, quote: "To create a note, click New note on the Your notes page." },
      { text: "The docs say to click Save to store the note.", kind: "fact" as const, value: null, unit: null, quote: "Click Save to store the note." },
    ],
  },
  {
    url: "https://docs.notely.invalid/settings/export",
    title: "Export your notes",
    publisher: "Notely Help Center (invented)",
    kind: "primary" as const,
    text:
      "This page is part of invented documentation for a fictional app, used to demonstrate the pipeline. ".repeat(4) +
      "You can export all your notes at any time. Open Settings and choose Export notes. The export page confirms how many notes are ready. " +
      "This page is part of invented documentation for a fictional app, used to demonstrate the pipeline. ".repeat(4),
    claims: [
      { text: "Export is in Settings, under Export notes.", kind: "fact" as const, value: null, unit: null, quote: "Open Settings and choose Export notes." },
      { text: "The export page confirms how many notes are ready.", kind: "fact" as const, value: null, unit: null, quote: "The export page confirms how many notes are ready." },
    ],
  },
];
