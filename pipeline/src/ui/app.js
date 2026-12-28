// The control panel's page. No framework and no build step: each screen is a function that returns
// HTML for a region, and a region is only touched when its HTML changes, so what you are typing or
// watching stays put while the numbers around it move.
"use strict";
const TOKEN = document.querySelector('meta[name="ui-token"]').content;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const S = { ch: store.get("ch") === "tut" ? "tut" : "doc", demo: store.get("demo") === "1", o: null, setup: null, detail: null, detailSig: "", weekly: null, tab: "now", filter: "all", find: "", log: { id: null, from: 0, text: "" }, pendingNew: null, before: null };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fileUrl = (p, v) => "/files/" + p.split("/").map(encodeURIComponent).join("/") + (v ? `?v=${encodeURIComponent(v)}` : "");
const qs = () => `ch=${S.ch}&demo=${S.demo ? 1 : 0}`;
const label = (s) => S.o?.labels[s] ?? s;
const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  overview: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  videos: I('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m10 9.5 5 2.5-5 2.5z"/>'),
  topics: I('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.200 1 2V16h5v-.1c0-.8.4-1.500 1-2A6 6 0 0 0 12 3z"/>'),
  activity: I('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
  setup: I('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  done: I('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), running: I('<path d="M12 3a9 9 0 1 0 9 9"/>'), waiting: I('<circle cx="12" cy="12" r="8" fill="currentColor" stroke="none"/>'),
  paused: I('<path d="M9 6v12M15 6v12"/>'), failed: I('<path d="M7 7l10 10M17 7 7 17"/>'), blocked: I('<path d="M12 5v9M12 18.500v.1"/>'), next: I('<path d="m9 6 6 6-6 6"/>'), pending: I('<circle cx="12" cy="12" r="3.500"/>'),
  doc: I('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'), film: I('<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="m10 9.500 5 2.500-5 2.500z"/>'),
};

// ---------- time, said plainly ----------
function dur(sec) {
  if (sec < 50) return "under a minute";
  const m = sec / 60;
  if (m < 20) return `${Math.max(1, Math.round(m))} min`;
  const r = Math.round(m / 5) * 5;
  return r < 60 ? `${r} min` : `${Math.floor(r / 60)} h${r % 60 ? ` ${r % 60} min` : ""}`;
}
const took = (sec) => (sec < 1 ? "" : sec < 60 ? `${Math.round(sec)} s` : sec < 5400 ? `${Math.round(sec / 60)} min` : `${Math.floor(sec / 3600)} h ${Math.round((sec % 3600) / 60)} min`);
// Every time in the panel is Indian time, whatever clock the computer is on.
const IST = "Asia/Kolkata", NEW_YORK = "America/New_York", IST_AHEAD = 5.5 * 3600000;
const dayOf = (at) => new Date(at).toLocaleDateString([], { timeZone: IST, month: "short", day: "numeric" });
function clock(sec) {
  const five = 300_000, t = new Date(sec > 1200 ? Math.round((Date.now() + sec * 1000) / five) * five : Date.now() + sec * 1000);
  const time = `${t.toLocaleTimeString([], { timeZone: IST, hour: "numeric", minute: "2-digit" })} IST`;
  return dayOf(t) === dayOf(new Date()) ? time : `${t.toLocaleDateString([], { timeZone: IST, weekday: "short" })} ${time}`;
}
function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : dayOf(iso);
}
const when = (iso) => `${new Date(iso).toLocaleString([], { timeZone: IST, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} IST`;
const newYork = (iso) => new Date(iso).toLocaleString("en-US", { timeZone: NEW_YORK, weekday: "long", hour: "numeric", minute: "2-digit" });
// Runs write UTC into logs and step notes.
const istNote = (text) => text.replace(/\b(\d{4}-\d\d-\d\dT\d\d:\d\d)(:\d\d(\.\d+)?)?(Z|\b)/g, (_, t) => when(`${t}Z`));
const istLog = (text) => text.replace(/^(\d\d):(\d\d)(?=:\d\d )/gm, (_, h, m) => new Date(Date.UTC(2000, 0, 1, +h, +m) + IST_AHEAD).toISOString().slice(11, 16));
/** The same weekly slot on another clock, by way of the next time it comes round. New York's summer time moves it by an hour. */
function slotOn(day, time, from, to) {
  const [h, m] = time.split(":").map(Number);
  const wall = (at, zone) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
  const now = Math.floor(Date.now() / 60000) * 60000, here = new Date(wall(now, from));
  const ahead = (DAYS.indexOf(day) - here.getUTCDay() + 7) % 7;
  for (let week = 0; ; week++) {
    const goal = Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate() + ahead + week * 7, h, m);
    let at = goal;
    for (let i = 0; i < 2; i++) at = goal - (wall(at, from) - at); // twice: the first guess can sit across a clock change
    if (at <= now) continue;
    const there = new Date(wall(at, to));
    return { day: DAYS[there.getUTCDay()], time: there.toISOString().slice(11, 16) };
  }
}
/** The New York slot behind a day and time typed in IST. One that wasn't edited stays exactly as saved. */
/** The weekly slots in the settings: the film's, then one for each Short. */
const slotKeys = (set) => ["video", "short1", "short2", "short3"].filter((k) => set[`${k}Day`]);
function newYorkSlot(day, time, saved) {
  const shown = slotOn(saved.day, saved.time, NEW_YORK, IST);
  return shown.day === day && shown.time === time ? saved : slotOn(day, time, IST, NEW_YORK);
}
const money = (n) => `$${n.toFixed(2)}`;

// ---------- talking to the server ----------
async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { "Content-Type": "application/json", "X-UI-Token": TOKEN, ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
const send = (path, body, method = "POST") => api(path, { method, body: JSON.stringify(body) });
function toast(msg, bad) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast on" + (bad ? " bad" : "");
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove("on"), bad ? 7000 : 3500);
}
/** Starts a job. `show`: open its log (for work that has no video page to follow it on). */
async function job(args, title, { scope, show } = {}) {
  try {
    const j = await send("/api/jobs", { args, title, ch: scope?.ch ?? S.ch, demo: scope?.demo ?? S.demo });
    toast(`Started: ${title}`);
    if (show) location.hash = `#/activity/${j.id}`;
    await refresh();
    return j;
  } catch (e) { toast(e.message, true); return null; }
}
const showLog = { show: true };
const real = { scope: { ch: "doc", demo: false }, show: true };
async function openThing(target, id) {
  try { await send("/api/open", { target, id, ch: S.ch, demo: S.demo }); toast("Opened on your desktop"); } catch (e) { toast(e.message, true); }
}
/** A yes/no question in the page (the browser's own box would freeze the numbers). */
function ask(title, text, yes, danger) {
  const d = $("askDlg");
  $("askTitle").textContent = title; $("askText").textContent = text; $("askYes").textContent = yes;
  $("askYes").className = "btn " + (danger ? "danger" : "primary");
  d.showModal();
  return new Promise((done) => {
    let answer = false;
    $("askYes").onclick = () => { answer = true; d.close(); };
    $("askNo").onclick = () => d.close();
    d.onclose = () => done(answer);
  });
}

// ---------- drawing ----------
/** Replaces a region only when it changed, and carries over what you typed, ticked, opened or chose. */
function put(el, html) {
  if (!el || el._html === html) return false;
  const first = el._html === undefined;
  const kept = first ? [] : [...el.querySelectorAll("input[id], textarea[id], select[id], input.retake")].filter((i) => i.type === "file" ? i.files.length : i.type === "checkbox" || i.type === "radio" ? i.checked !== i.defaultChecked : i.tagName === "SELECT" ? i._touched : i.value !== i.defaultValue);
  const open = first ? [] : [...el.querySelectorAll("details[data-k]")].map((d) => [d.dataset.k, d.open]);
  const focus = el.contains(document.activeElement) ? document.activeElement : null;
  const range = focus && /^(text|search|textarea)$/.test(focus.type) ? [focus.selectionStart, focus.selectionEnd] : null;
  const scroll = first ? [] : [...el.querySelectorAll("[data-scroll]")].map((n) => [n.dataset.scroll, n.scrollTop]);
  el._html = html;
  el.innerHTML = html;
  for (const i of kept) {
    const now = i.id ? el.querySelector(`#${CSS.escape(i.id)}`) : [...el.querySelectorAll("input.retake")].find((x) => x.value === i.value);
    if (!now) continue;
    if (i.type === "file") now.replaceWith(i);
    else if (i.type === "checkbox" || i.type === "radio") now.checked = i.checked;
    else { now.value = i.value; now._touched = i._touched; }
  }
  for (const [k, o] of open) { const d = el.querySelector(`details[data-k="${CSS.escape(k)}"]`); if (d) d.open = o; }
  for (const [k, y] of scroll) { const n = el.querySelector(`[data-scroll="${CSS.escape(k)}"]`); if (n) n.scrollTop = y; }
  if (focus) {
    const again = focus.id ? el.querySelector(`#${CSS.escape(focus.id)}`) : focus.dataset.act ? el.querySelector(`[data-act="${focus.dataset.act}"]${focus.dataset.v ? `[data-v="${CSS.escape(focus.dataset.v)}"]` : ""}`) : null;
    again?.focus({ preventScroll: true });
    if (again && range) again.setSelectionRange(...range);
  }
  return true;
}

function md(src) {
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const lines = src.split(/\r?\n/), out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const item = (kind, text) => { if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; } out.push(`<li>${inline(text)}</li>`); };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    if (/^```/.test(l)) { close(); const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); out.push(`<pre>${esc(buf.join("\n"))}</pre>`); continue; }
    if (/^\s*\|/.test(l)) {
      close();
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      i--;
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      out.push("<table>" + rows.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map((r, k) => "<tr>" + cells(r).map((c) => (k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join("") + "</tr>").join("") + "</table>");
      continue;
    }
    if ((m = /^(#{1,4})\s+(.*)/.exec(l))) { close(); const n = Math.min(m[1].length + 2, 6); out.push(`<h${n}>${inline(m[2])}</h${n}>`); continue; }
    if ((m = /^\s*[-*]\s+(.*)/.exec(l))) { item("ul", m[1]); continue; }
    if ((m = /^\s*\d+[.)]\s+(.*)/.exec(l))) { item("ol", m[1]); continue; }
    close();
    if (l.trim() === "" || /^<!--.*-->$/.test(l.trim())) continue;
    out.push(`<p>${inline(l)}</p>`);
  }
  close();
  return out.join("\n");
}

// ---------- pieces used on several screens ----------
const bad = (v) => v.next.who === "you" && /failed|blocked/.test(v.current?.status ?? "");
/** YouTube hasn't answered since the panel started, so what is public isn't known yet. */
const unasked = () => S.o.youtube?.state === "asking" && !S.o.youtube.at;
const gone = (v) => Boolean(v.published?.gone || (v.alone && v.shorts.length && v.shorts.every((s) => s.published?.gone)));
const uploaded = (v) => Boolean(v.published || v.shorts.some((s) => s.published));
const pillOf = (v) => uploaded(v) && unasked() && ["wait", "done"].includes(v.next.who) ? '<span class="pill">Asking YouTube</span>' : `<span class="pill ${bad(v) ? "bad" : gone(v) ? "" : v.next.who}">${bad(v) ? (v.current.status === "failed" ? "Failed" : "Stopped") : { you: "Needs you", work: "Working", ready: "Ready", wait: "Scheduled", paused: "Paused", done: v.sample ? "Test copy" : gone(v) ? "Not on YouTube" : "Published" }[v.next.who]}</span>`;
/** What it is: a film of so many minutes, or Shorts. */
const kindOf = (v) => v.alone ? `${many(v.alone, "Short")}, no film` : `${v.film.minutes.toFixed(v.film.minutes < 10 ? 1 : 0)} min film${v.film.measured ? "" : " (expected)"}${v.shortsOff ? ", no Shorts" : ""}`;
/** In demo mode the steps are pretend, so real films say nothing about them until one has run. */
const canGuess = (v) => !(S.demo && !v.track.basis);
const YOURS = ["review", "final", "specreview"];

/** Bars for the pipeline's work, coins for your turns. Big: with names, for the video's own page. */
function rail(v, big) {
  const by = Object.fromEntries(v.track.steps.map((s) => [s.name, s]));
  const parts = v.phases.map((ph) => {
    const steps = ph.stages.map((n) => by[n]);
    const state = ["running", "failed", "blocked", "paused", "waiting"].find((x) => steps.some((s) => s.status === x)) ?? (steps.every((s) => s.status === "done") ? "done" : steps.some((s) => s.status === "done") ? "part" : "pending");
    const weight = steps.reduce((n, s) => n + s.estimate, 0) || 1;
    const got = steps.reduce((n, s) => n + (s.status === "done" ? s.estimate : s.status === "running" ? s.estimate * Math.min(0.97, v.track.progress ?? (v.track.elapsed ?? 0) / Math.max(s.estimate, 1)) : 0), 0) / weight;
    const coin = YOURS.includes(ph.stages[0]);
    const word = { done: "done", running: "working", failed: "failed", blocked: "stopped", paused: "paused", waiting: "waiting for you", part: "part done", pending: "to do" }[state];
    const mark = coin ? `<div class="c ${state}"></div>` : `<div class="p ${state === "failed" || state === "blocked" ? "bad" : state}"><i style="width:${state === "done" ? 100 : Math.round(got * 100)}%"></i></div>`;
    if (!big) return mark;
    const secs = steps.reduce((n, s) => n + s.estimate, 0);
    return `<div class="${coin ? "y" : "w"} ${state}">${mark}<div><b>${esc(ph.name)}</b><span>${state === "pending" && !coin && canGuess(v) ? `about ${dur(secs)}` : word}</span></div></div>`;
  });
  const said = `${Math.round(v.track.done * 100)}% of the work done`;
  return `<div class="rail ${big ? "big" : ""}" role="${big ? "group" : "img"}" aria-label="${said}">${parts.join("")}</div>`;
}

const basis = (v) => (v.track.basis ? `Learned from ${many(v.track.basis, "film")} timed on this computer.` : S.ch === "tut" ? "A rough guess: no tutorial has been timed yet." : "Estimated from two earlier films. It gets closer with each film you make.");
/** One line: when it needs you, or when it's done. */
function etaLine(v) {
  const t = v.track;
  if (!canGuess(v)) return "";
  if (v.running) { const by = t.slow ? "after" : "around"; return t.stop ? `Needs you ${by} ${clock(t.stop.seconds)}` : `Done ${by} ${clock(t.total)}`; }
  if (!t.at || v.sample) return "";
  const here = t.stops[0]?.seconds === 0 && t.stops[0].stage === t.at;
  const next = t.stops[here ? 1 : 0];
  const about = here ? "Then about" : "About";
  return next ? `${about} ${dur(next.seconds)} of work until your next check` : t.total > 1 ? `${about} ${dur(t.total)} of work to finish` : "";
}

function nowCard(v, onPage) {
  const t = v.track, step = t.steps.find((s) => s.status === "running");
  const pct = t.progress !== null ? Math.round(t.progress * 100) : null;
  const known = canGuess(v);
  const j = S.o.jobs.find((x) => x.id === v.jobId);
  return `<div class="card now">
    <div class="row between"><div class="row"><span class="dot"></span><h2>${esc(v.next.title)}</h2>${pct !== null ? `<span class="muted">${pct}%</span>` : ""}</div>
      <div class="row">${onPage ? "" : `<a class="btn small" href="#/video/${encodeURIComponent(v.id)}">Open</a>`}${j ? `<button class="btn small" data-act="log" data-v="${j.id}">Log</button><button class="btn small danger" data-act="stop" data-v="${j.id}">Stop</button>` : ""}</div></div>
    ${onPage ? "" : `<p class="soft" style="margin-top:4px">${esc(v.topic)} <span class="muted">· ${esc(v.ai.name)}</span></p>`}
    <div class="stats"><div><span>This step</span><b>${v.live?.waiting ? "Waiting its turn" : step && t.slow && !t.progress ? "Longer than usual" : step && (known || t.progress >= 0.05) ? `${dur(t.left)} left` : t.elapsed !== null ? `${took(Math.max(1, t.elapsed))} so far` : "Starting"}</b></div>
      <div><span>${t.stop ? `Needs you: ${esc(label(t.stop.stage).replace(/^Your /, ""))}` : "Finished"}</span><b>${known ? (t.stop ? clock(t.stop.seconds) : clock(t.total)) + (t.slow ? " or later" : "") : "After this run"}</b></div>
      <div><span>${t.stop ? "Work left after that" : "All work left"}</span><b>${known && !(S.demo && !t.basisAll) ? dur(t.stop ? t.total - t.stop.seconds : t.total) : "Not timed yet"}</b></div></div>
    ${onPage ? "" : rail(v)}
    ${t.slow ? `<p class="small" style="color:var(--warn);margin-top:12px">This step is taking longer than usual (${took(t.elapsed)} so far). That can be normal; the log shows if it's still moving.</p>` : ""}
    <p class="note" style="margin-top:12px" title="${esc(v.live?.note ?? "")}">${esc(v.live?.note ?? "Starting…")}</p>
    ${known ? `<p class="muted small" style="margin-top:7px">${basis(v)}${j ? "" : " Started outside this panel, so it can only be stopped where it was started."}</p>` : j ? "" : `<p class="muted small" style="margin-top:7px">Started outside this panel.</p>`}</div>`;
}

const thumb = (v) => (v.thumb ? `<img class="thumb" src="${fileUrl(v.thumb)}" alt="" loading="lazy">` : `<div class="thumb">${document.querySelector(".brand .mark").innerHTML}</div>`);
const videoRow = (v) => `<div class="item vid">${thumb(v)}<div class="tight"><a class="t clamp" href="#/video/${encodeURIComponent(v.id)}">${esc(v.topic)}</a><p class="small muted">${dayOf(v.createdAt)} · ${esc(v.ai.name)} · ${kindOf(v)}${v.cost ? ` · ${money(v.cost)}` : ""}</p></div>
  <div class="tight nx"><div class="row">${pillOf(v)}<b class="small">${esc(v.next.title)}</b></div><p class="small muted clamp">${esc(v.current?.limit ? istNote(v.next.detail) : etaLine(v) || v.next.detail)}</p></div>
  <div>${v.sample ? "" : rail(v)}</div></div>`;

/** Where the dates come from, and what to do when YouTube can't be asked. */
function fromYouTube(any) {
  const y = S.o.youtube;
  if (!y) return "";
  const again = '<button class="btn small" data-act="askYouTube">Ask again</button>';
  if (y.state === "asking") return '<p class="small muted">Asking YouTube what is public…</p>';
  if (y.state === "ok") return any ? `<div class="row between"><p class="small muted grow">What is public comes from YouTube, asked ${esc(ago(y.at))}.</p>${again}</div>` : "";
  const last = y.at ? `These are its answers from ${esc(when(y.at))}.` : "These are the last dates it gave, and may be out of date.";
  return `<div class="stack"><p class="small" style="color:var(--warn)">${y.state === "signin" ? "The YouTube sign-in no longer works." : `YouTube couldn't be asked what is public: ${esc(y.why)}.`} ${any ? last : ""}</p><div class="row">${y.state === "signin" ? `<button class="btn small" data-act="youtube" data-v="${S.ch}">Sign in to YouTube</button>` : ""}${again}</div></div>`;
}

// ---------- overview ----------
function overview() {
  const o = S.o, vids = o.videos, busy = vids.filter((v) => v.running), you = vids.filter((v) => v.next.who === "you"), ready = vids.filter((v) => v.next.who === "ready");
  const paused = vids.filter((v) => v.next.who === "paused");
  const others = o.jobs.filter((j) => j.status === "running" && !vids.some((v) => v.jobId === j.id));
  const what = S.ch === "tut" ? "tutorial" : "video";
  const h1 = you.length ? `${many(you.length, what)} ${you.length === 1 ? "needs" : "need"} you` : busy.length ? `${many(busy.length, what)} in the works` : paused.length ? `${many(paused.length, what)} paused` : ready.length ? `${many(ready.length, what)} ready for you` : vids.length ? "All quiet" : `Make your first ${what}`;
  const sub = busy.length > 1 ? "Side by side, taking turns on the graphics card." : busy.length ? (canGuess(busy[0]) ? `${busy[0].next.title}. ${etaLine(busy[0])}.` : `${busy[0].next.title}.`) : others.length ? `Running: ${others[0].title}.` : paused.length ? `${paused[0].next.title}. ${istNote(paused[0].next.detail)}` : "Nothing is running.";
  put($("oHead"), `<div><h1>${h1}</h1><p class="muted">${esc(sub)}</p></div><button class="btn primary" data-act="new">New ${what}</button>`);
  put($("oNow"), (busy.length ? busy.map((v) => nowCard(v)).join("") : "") + others.map((j) => `<div class="card now"><div class="row between"><div class="row"><span class="dot"></span><h2>${esc(j.title)}</h2></div><div class="row"><button class="btn small" data-act="log" data-v="${j.id}">Log</button><button class="btn small danger" data-act="stop" data-v="${j.id}">Stop</button></div></div><p class="note" style="margin-top:10px">${esc(j.lastLine || "Starting…")}</p></div>`).join(""));
  $("oNowSec").hidden = !(busy.length || others.length);
  const todo = [...you, ...ready];
  put($("oYou"), todo.length ? `<div class="list">${todo.map((v) => `<div class="item"><div class="grow tight"><div class="row">${pillOf(v)}<b>${esc(v.next.title)}</b></div><a class="t clamp" style="font-weight:400" href="#/video/${encodeURIComponent(v.id)}">${esc(v.topic)}</a><p class="small muted clamp">${esc(istNote(v.next.detail))}${v.next.who === "you" && etaLine(v) ? ` ${esc(etaLine(v))}.` : ""}</p></div><a class="btn ${v.next.who === "you" ? "primary" : ""}" href="#/video/${encodeURIComponent(v.id)}">Open</a></div>`).join("")}</div>`
    : `<div class="card muted">${vids.length ? "Nothing waits for you right now." : `Start one yourself, or let the scout find topics under <a href="#/topics">Topics</a>.`}</div>`);
  put($("oAll"), vids.length ? `<div class="list">${vids.slice(0, 6).map(videoRow).join("")}</div>${vids.length > 6 ? `<p style="margin-top:11px"><a href="#/videos">All ${vids.length} videos</a></p>` : ""}` : "");
  $("oAllSec").hidden = !vids.length;
  const soon = vids.flatMap((v) => [[v.published, v.topic], ...v.shorts.map((s) => [s.published, `Short ${s.n}: ${v.topic}`])]).filter(([p]) => p?.publishAt && !p.gone && !p.public && Date.parse(p.publishAt) > Date.now()).sort((a, b) => a[0].publishAt.localeCompare(b[0].publishAt));
  const slot = (name, iso) => `<div><b>${name}</b><p class="small muted">${esc(when(iso))}</p></div>`;
  const left = setupTodo().filter((t) => !t[0]);
  const onYoutube = vids.some(uploaded);
  put($("oSide"), `<section><h2>Going public</h2><div class="card stack">${soon.map(([p, t]) => slot(esc(t), p.publishAt)).join("")}${slot("Next free slot for a video", o.slots.video)}${S.ch === "tut" ? "" : o.slots.shorts.map((at, i) => slot(o.slots.shorts.length > 1 ? `Its Short ${i + 1}` : "Its Short", at)).join("")}
      <p class="small muted">${!o.auto ? "Automatic upload is off: you upload each film." : o.checkpoints.C === "auto" ? "Films upload by themselves once they're finished." : "Films upload by themselves once you approve them."} <a href="#/setup/youtubeCard">Change</a></p>${S.demo ? "" : fromYouTube(onYoutube)}</div></section>
    ${left.length ? `<section><h2>Before your first upload</h2><div class="card stack">${left.map(([, name, why, go]) => `<div><b>${name}</b><p class="small muted">${why} <a href="#/setup/${go}">Set up</a></p></div>`).join("")}</div></section>` : ""}
    <section><h2>Recent activity</h2><div class="card">${o.jobs.length ? `<table class="mini-table">${o.jobs.slice(0, 5).map((j) => `<tr><td><a href="#/activity/${j.id}" class="soft clamp">${esc(j.title)}</a></td><td>${jobPill(j)}</td></tr>`).join("")}</table>` : '<p class="muted small">Runs you start show up here.</p>'}</div></section>`);
}

// ---------- videos ----------
const FILTERS = { all: ["All", () => true], you: ["Needs you", (v) => v.next.who === "you"], work: ["Working", (v) => v.running || v.next.who === "paused"], ready: ["Ready to publish", (v) => v.next.who === "ready"], done: ["Out or scheduled", (v) => v.next.who === "done" || v.next.who === "wait"] };
function videos() {
  put($("vFilters"), Object.entries(FILTERS).map(([k, [name, f]]) => `<button type="button" data-act="filter" data-v="${k}" aria-pressed="${S.filter === k}">${name} ${S.o.videos.filter(f).length}</button>`).join(""));
  const found = S.o.videos.filter(FILTERS[S.filter][1]).filter((v) => v.topic.toLowerCase().includes(S.find.toLowerCase()));
  put($("vList"), found.length ? `<div class="list">${found.map(videoRow).join("")}</div>` : `<div class="card empty">${S.o.videos.length ? "No video matches." : "No videos yet."}<br>${S.o.videos.length ? "" : '<button class="btn primary" data-act="new">Start one</button>'}</div>`);
}

// ---------- one video ----------
const has = (d, file) => d.files.find((f) => f.path.endsWith("/" + file));
const player = (d) => { const f = has(d, "final.mp4"), r = d.track.steps.find((s) => s.name === "render"); return f ? `<video controls preload="metadata" src="${fileUrl(f.path, r?.finishedAt)}"></video>` : ""; };
const istInput = (iso) => new Date(Date.parse(iso) + IST_AHEAD).toISOString().slice(0, 16);
const fromInput = (id) => new Date(`${$(id).value.slice(0, 16)}+05:30`);

function video() {
  const v = S.o.videos.find((x) => x.id === S.id);
  if (!v || !S.detail || S.detail.id !== S.id) return;
  const d = { ...S.detail, ...v };
  put($("dHead"), `<div><p class="small" style="margin:0 0 6px"><a href="#/videos">Videos</a></p><h1>${esc(d.topic)}</h1><div class="row small muted" style="margin-top:9px">${pillOf(d)}<span>${kindOf(d)}</span><span>Started ${esc(dayOf(d.createdAt))}</span><span title="${esc(d.ai.model)}">Made with ${esc(d.ai.name)}</span>
    ${d.cost ? `<span title="Counted at API prices; on a subscription it isn't a separate bill">Model use ${money(d.cost)} of ${money(d.limit)}</span><div class="bar ${d.cost >= d.limit ? "full" : ""}" style="width:90px"><i style="width:${Math.min(100, (100 * d.cost) / d.limit)}%"></i></div>` : ""}</div>${d.angle ? `<p class="small muted">Angle: ${esc(d.angle)}</p>` : ""}</div>
    <button class="btn" data-act="folder">Open folder</button>`);
  put($("dRail"), d.sample ? "" : rail(d, true));
  const tabs = { now: d.running ? "Now" : "Next step", files: `Files (${d.files.length})`, log: "Log", ...(d.sample ? {} : { redo: "Change something" }) };
  if (!tabs[S.tab]) S.tab = "now";
  put($("dTabs"), Object.entries(tabs).map(([k, n]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="dBody" aria-selected="${S.tab === k}" tabindex="${S.tab === k ? 0 : -1}" data-act="tab" data-v="${k}">${n}</button>`).join(""));
  $("dBody").setAttribute("aria-labelledby", `tab-${S.tab}`);
  put($("dLive"), S.tab === "now" && d.running ? nowCard(d, true) : "");
  $("dBody").hidden = S.tab === "log"; $("dLog").hidden = S.tab !== "log";
  if (S.tab === "now") { put($("dBody"), (d.running ? (player(d) ? `<div class="card"><h2 style="margin-bottom:12px">The version before this run</h2>${player(d)}</div>` : "") : refused(d) + nextCard(d) + wantedCard(d)) + shortsNote(d) + autoNote(d)); newYorkNotes(); }
  if (S.tab === "files") put($("dBody"), filesTab(d));
  if (S.tab === "redo") put($("dBody"), redoTab(d));
  if (S.tab === "log") {
    const j = S.o.jobs.find((x) => x.videoId === d.id && x.demo === S.demo && x.tutorial === (S.ch === "tut"));
    if (j) follow(j.id);
    put($("dLogHead"), j ? `<h2>${esc(j.title)}</h2>${jobPill(j)}<span class="muted small">${ago(j.startedAt)}</span><span class="grow"></span><button class="btn small" data-act="copyLog">Copy log</button>` : `<p class="muted">${d.running ? "This run was started outside the panel, so its log is in that window. The last line is on the Now tab." : "No log yet. Runs started from the panel are kept here."}</p>`);
    $("log").hidden = !j;
  }
  put($("dSteps"), stepsPanel(d));
}

function stepsPanel(d) {
  const by = Object.fromEntries(d.track.steps.map((s) => [s.name, s]));
  const right = (s) => s.status === "running" ? (d.track.progress !== null ? `${Math.round(d.track.progress * 100)}%` : took(Math.max(1, d.track.elapsed ?? 1))) : s.status === "done" ? (s.took ? took(s.took) : "") : s.status === "waiting" ? "your turn" : s.status === "failed" ? "failed" : s.status === "paused" ? "paused" : s.status === "blocked" ? "stopped" : s.estimate && canGuess(d) ? `~${dur(s.estimate)}` : "";
  const row = (s) => {
    const line = `<span class="l">${ICON[s.status]}<span>${esc(label(s.name))}</span><span>${right(s)}</span></span>`;
    const more = [istNote(s.message ?? ""), s.finishedAt && s.status === "done" ? `Finished ${when(s.finishedAt)}` : ""].filter(Boolean).join("\n");
    return `<li class="${s.status}"><span class="sr">${s.status}</span>${more ? `<details data-k="s-${s.name}"><summary>${line}</summary><div class="m">${esc(more)}</div></details>` : `<div class="s">${line}</div>`}</li>`;
  };
  const costs = S.detail.costs.filter((c) => c.usd >= 0.005);
  return `<div class="card"><h2 style="margin-bottom:13px">Steps</h2><ul class="steps">${d.phases.map((ph) => (ph.stages.length > 1 ? `<li class="ph">${esc(ph.name)}</li>` : "") + ph.stages.map((n) => row(by[n])).join("")).join("")}</ul></div>
    ${costs.length ? `<div class="card"><details data-k="costs"><summary>Model use by step</summary><table class="mini-table">${costs.map((c) => `<tr><td>${esc(label(c.step))}</td><td>${money(c.usd)}</td></tr>`).join("")}</table></details></div>` : ""}`;
}

/** What a check found: the blocking items first. */
const findings = (title, items, more = "") => {
  const block = items.filter((x) => x.block), warn = items.filter((x) => !x.block);
  return `<div class="card"><div class="row between" style="margin-bottom:9px"><h2>${title}</h2><div class="row"><span class="pill ${block.length ? "bad" : "ok"}">${block.length} blocking</span><span class="pill ${warn.length ? "you" : "ok"}">${many(warn.length, "warning")}</span></div></div>
    <ul class="checks" data-scroll="checks">${[...block, ...warn].map((x) => `<li><span class="pill ${x.block ? "bad" : "you"}">${x.block ? "Blocks" : "Warning"}</span><div><b>${esc(x.name)}</b><div class="muted">${esc(x.detail)}</div></div></li>`).join("") || '<li class="muted">Every check passed.</li>'}</ul>${more ? `<p style="margin-top:12px">${more}</p>` : ""}</div>`;
};
/** What the pipeline found wrong with the pictures and put right by itself. */
const putRight = (fixed) => (fixed.length ? `<div class="card"><details data-k="fixed"><summary>${many(fixed.length, "picture problem")} put right for you</summary>
    <ul class="checks" data-scroll="fixed">${fixed.map((x) => `<li><span class="pill ok">Fixed</span><div><b>${Math.floor(x.atMs / 60000)}:${String(Math.floor((x.atMs % 60000) / 1000)).padStart(2, "0")}: ${esc(x.fix)}</b><div class="muted">${esc(x.problem)}</div></div></li>`).join("")}</ul></details></div>` : "");
/** Pictures no library had. Some free sites allow only people to search and download, so you do those two clicks. */
function wantedCard(d) {
  const w = d.wanted ?? [], got = w.filter((x) => x.found);
  if (!w.length || d.running || ["package", "owned", "shorts", "upload"].includes(d.current?.stage) || !d.current) return "";
  return `<div class="card"><details data-k="wanted"${got.length ? " open" : ""}><summary>${many(w.length, "picture")} you could find by hand (optional)</summary><div class="stack">
    <p class="small muted">No library the pipeline may search had these, so the film shows a document or holds the shot before. Open a site, download one that fits, then add it here. On Mixkit, take only clips marked Free License.</p>
    <ul class="checks" data-scroll="wanted">${w.map((x) => `<li><span class="pill ${x.found ? "ok" : "you"}">${x.found ? "Added" : "Missing"}</span><div class="grow stack"><div><b>${Math.floor(x.atMs / 60000)}:${String(Math.floor((x.atMs % 60000) / 1000)).padStart(2, "0")}: ${esc(x.query)}</b><div class="muted">${esc(x.narration)}</div></div>
      <div class="row">${x.searches.map((s) => `<a class="btn small" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>`).join("")}</div>
      <div class="row"><input type="file" id="pic-${esc(x.shot)}" aria-label="File for ${esc(x.query)}" accept=".jpg,.jpeg,.png${x.film ? ",.mp4,.mov,.webm" : ""}"><select id="from-${esc(x.shot)}" aria-label="Where it came from"><option value="">It came from…</option>${d.sites.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select><button class="btn small" data-act="addPicture" data-v="${esc(x.shot)}">${x.found ? "Replace it" : "Add it"}</button></div></div></li>`).join("")}</ul>
    ${got.length ? `<div class="row"><button class="btn primary" data-act="usePictures">Put ${got.length === 1 ? "it" : `these ${got.length}`} in the film</button><span class="small muted">Only the parts of the film that change are drawn again.</span></div>` : ""}</div></details></div>`;
}
/** The last thing you asked for didn't happen (an approval refused, an upload that failed), and the video itself doesn't say so. */
function refused(d) {
  const j = S.o.jobs.find((x) => x.videoId === d.id && x.demo === S.demo && x.tutorial === (S.ch === "tut"));
  if (j?.status !== "failed" || d.current?.status === "failed") return "";
  return `<div class="card bad stack" role="alert"><h2>That didn't go through: ${esc(j.title.split(":")[0].toLowerCase())}</h2><p class="small soft" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(j.tail.join("\n"))}</p><div><button class="btn small" data-act="tab" data-v="log">See the log</button></div></div>`;
}
const override = `<details data-k="override"><summary class="small muted">Something couldn't be fixed automatically. Approve anyway</summary>
  <div class="row"><input type="text" id="overrideReason" class="grow" aria-label="Reason" placeholder="Why it's fine (kept in the record)"><button class="btn" data-act="override">Approve with this reason</button></div></details>`;
const pages = (d, f, text) => (has(d, f) ? `<a class="btn" href="${fileUrl(has(d, f).path)}" target="_blank">${text}</a>` : "");

/** On the final check: what approving does on YouTube, and the way out of it. */
function goesOut(d) {
  if (d.alone) {
    if (!d.uploads) return '<p class="small muted">Nothing is uploaded when you approve. You do that afterwards, when you\'re ready.</p>';
    return `<div class="panel stack"><label class="check"><input type="checkbox" id="up-${esc(d.id)}" checked><b>Upload and schedule ${d.alone > 1 ? "them" : "it"} when I approve</b></label><p class="small soft">Private until ${d.slots.shorts.map((iso) => `<b>${esc(when(iso))}</b> (${esc(newYork(iso))} in New York)`).join(" and ")}. You can change the time until then.</p>${S.demo ? '<p class="small muted">Demo videos never reach YouTube.</p>' : ""}</div>`;
  }
  if (!d.uploads) return '<p class="small muted">Approving packages it. You upload it afterwards, when you\'re ready.</p>';
  if (d.published) return '<p class="small muted">An earlier cut is already on YouTube, and YouTube can\'t swap the file. To replace it, delete that video in Studio first.</p>';
  const time = (iso) => `<b>${esc(when(iso))}</b> (${esc(newYork(iso))} in New York)`;
  return `<div class="panel stack"><label class="check"><input type="checkbox" id="up-${esc(d.id)}" checked><b>Upload and schedule it when I approve</b></label>
    <p class="small soft">It goes up private, with title and thumbnail 1. The film goes public ${time(d.slots.video)}.${S.ch === "tut" ? "" : ` ${!d.shortsWanted ? "" : `${d.slots.shorts.length > 1 ? "Its Shorts follow" : "Its Short follows"} ${d.slots.shorts.map(time).join(" and ")}.`}`} Until then only you can see them, and you can change the time.</p>${S.demo ? '<p class="small muted">Demo videos never reach YouTube.</p>' : ""}</div>`;
}
/** On a film still being made: that it goes to YouTube by itself, and the way out of it. */
function autoNote(d) {
  const atFinal = d.current?.stage === "final" && d.current.status === "waiting" && !d.running;
  if (!d.current || uploaded(d) || d.sample || S.demo || !S.o.auto || atFinal) return "";
  if (d.held) return `<div class="card row between"><p class="small soft grow"><b>Kept back.</b> It won't go to YouTube by itself.</p><button class="btn small" data-act="holdOff">Upload it when it's finished</button></div>`;
  return S.o.checkpoints.C === "auto" ? `<div class="card row between"><p class="small soft grow">Once finished, ${d.alone > 1 ? "they upload by themselves and go" : "it uploads by itself and goes"} public in the next free weekly slot${d.alone > 1 ? "s" : ""}.</p><button class="btn small" data-act="holdOn">Keep this one back</button></div>` : "";
}
/** On a film still being made: whether it gets Shorts. Can be changed until they are done, also while the pipeline works. */
function shortsNote(d) {
  if (S.ch === "tut" || d.alone || d.sample || !d.current || d.shorts.some((s) => s.published)) return "";
  if (d.shortsOff) return `<div class="card row between"><p class="small soft grow"><b>No Shorts.</b> Only the film is made.</p><button class="btn small" data-act="shortsOn">Make Shorts too</button></div>`;
  const now = d.running && d.track.at === "shorts", made = d.shorts.length > 0 && !now;
  return `<div class="card row between"><p class="small soft grow">${made ? `Its ${d.shorts.length > 1 ? "Shorts are" : "Short is"} made and will be uploaded after the film.` : now ? `Its ${d.shortsWanted > 1 ? `${d.shortsWanted} Shorts are` : "Short is"} being made now. What is done so far is kept if you stop them.` : `${d.shortsWanted > 1 ? `${d.shortsWanted} Shorts are` : "A Short is"} made from this film once it is packaged.`}</p><button class="btn small" data-act="shortsOff">${made ? "Don't upload them" : "Turn Shorts off"}</button></div>`;
}
const switchShorts = async (on) => { await send("/api/shorts", { id: S.id, on, demo: S.demo }); toast(on ? "This film gets Shorts" : "No Shorts for this film"); await refresh(); };
const hold = async (held) => { await send("/api/hold", { id: S.id, held, ch: S.ch, demo: S.demo }); toast(held ? "Kept back: it won't upload by itself" : "It uploads by itself once it's finished"); await refresh(); };
const keepBack = () => { const c = $(`up-${S.id}`); return c && !c.checked ? ["--no-upload"] : []; };

/** A usage limit ran out. Nothing is wrong, so it doesn't look like a failure. */
function limitCard(d, c) {
  const l = c.limit, whose = `${esc(l.by)}'s`, soon = Date.parse(l.resetsAt) <= Date.now();
  if (l.kind !== "session") return `<div class="card warn stack"><h2>Paused: ${whose} usage limit</h2><p>${esc(l.by)} says: \u201c${esc(l.said)}\u201d</p>
      <p class="soft">Nothing is lost. A limit like this can take days to reset, so it waits for you: continue once it has.</p><div class="row"><button class="btn primary" data-act="run">Continue</button></div></div>`;
  const reset = `${whose} 5-hour limit ${soon ? "reset at" : "is used up. It resets at"} <b>${esc(when(l.resetsAt))}</b>.`;
  return l.auto
    ? `<div class="card stack"><h2>Paused: ${whose} 5-hour limit</h2><p>${reset} Nothing is lost.</p>
      <p>It continues by itself ${l.continuesAt <= Date.now() ? "<b>in a moment</b>" : `at <b>${esc(when(l.continuesAt))}</b>`}. Keep this panel's window running and the computer awake. If the panel is closed then, it continues when you next open it.</p>
      <div class="row"><button class="btn" data-act="autoOff">Don't continue by itself</button><button class="btn" data-act="run">Try now</button></div></div>`
    : `<div class="card warn stack"><h2>Paused: ${whose} 5-hour limit</h2><p>${reset} Nothing is lost, and it waits for you.</p>
      <div class="row"><button class="btn primary" data-act="run">Continue</button><button class="btn" data-act="autoOn">${soon ? "Continue by itself" : "Continue by itself after the reset"}</button></div></div>`;
}

function nextCard(d) {
  const c = d.current;
  if (d.sample) return `<div class="card stack"><h2>Test copy</h2>${player(d)}<p class="small muted">Made with the real model to try things out. It can only be watched here, because demo mode would replace it with the made-up company.</p></div>`;
  if (!c) return finishedCard(d);
  const msg = c.message ? `<p class="small soft" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(istNote(c.message))}</p>` : "";
  const after = etaLine(d) ? `<p class="small muted">${esc(etaLine(d))}. ${basis(d)}</p>` : "";
  const latest = player(d) && c.stage !== "final" ? `<div class="card"><h2 style="margin-bottom:12px">The latest version</h2>${player(d)}</div>` : "";
  const issues = (d.issues ?? []).map((i) => ({ block: i.severity === "block", name: `${i.paragraph ? `${i.paragraph}: ` : ""}${i.type.replace(/_/g, " ")}`, detail: i.detail })), stuck = issues.some((i) => i.block);
  if (c.status === "waiting" && c.stage === "review") return `<div class="card warn stack"><h2>Review the script</h2>
      <p>The review page shows every paragraph beside the exact words of its sources. Look hardest at the thesis and hook, the ending, the key claims, and whether it sounds like a person.</p>
      <div class="row">${pages(d, "review.html", "Open the review page")}<button class="btn" data-act="edit">Edit the script</button><button class="btn primary" data-act="approve">Approve the script</button></div>
      <p class="muted small">If you edited it, the first approval saves your edits and checks the facts again. Approve once more when it comes back clean.</p>${after}
      <details data-k="rewrite"><summary>Ask for a rewrite</summary><textarea id="rewriteNote" rows="3" aria-label="What to change" placeholder="e.g. Lead with the 2004 late-fee decision; cut the CEO biography"></textarea>
        <div class="row" style="margin-top:9px"><button class="btn" data-act="rewrite">Rewrite with this note</button>${stuck ? '<button class="btn" data-act="useIssues">Add the blocking issues</button>' : ""}</div></details>${stuck ? override : ""}</div>${findings("Fact check", issues)}${latest}`;
  if (c.status === "waiting" && c.stage === "final") {
    const qa = d.qa ?? [], block = qa.filter((x) => !x.ok && x.severity === "block");
    if (d.alone) return `<div class="card warn stack"><h2>Watch the ${d.alone > 1 ? "Shorts" : "Short"}</h2>${d.shorts.map((s) => `<div class="stack">${s.title ? `<b>${esc(s.title)}</b>` : ""}${shortPlayer(d, s.n)}</div>`).join("")}
      ${goesOut(d)}
      <div class="row"><button class="btn primary" data-act="approve">Approve the ${d.alone > 1 ? "Shorts" : "Short"}</button></div>${after}${block.length ? override : ""}</div>${shortsAgain(d)}
      ${qa.some((x) => !x.ok) ? findings("Quality check", qa.filter((x) => !x.ok).map((x) => ({ block: x.severity === "block", name: x.name, detail: x.detail }))) : ""}`;
    return `<div class="card warn stack"><h2>Watch the video</h2>${player(d)}
      <p class="small muted">Listen once at normal speed: the same voice throughout, numbers and names said right, dry lines that land. Then check that pictures match the words and numbers are readable.</p>
      ${goesOut(d)}
      <div class="row"><button class="btn primary" data-act="approve">Approve the video</button><button class="btn" data-act="tab" data-v="redo">Send it back with a note</button></div>${after}${block.length ? override : ""}</div>
      ${qa.length ? findings("Quality check", qa.filter((x) => !x.ok).map((x) => ({ block: x.severity === "block", name: x.name, detail: x.detail })), has(d, "qa.md") ? `<button class="btn small" data-act="file" data-v="${esc(has(d, "qa.md").path)}" data-n="QA report">Full report</button>` : "") : ""}${putRight(d.repairs ?? [])}`;
  }
  if (c.status === "waiting" && c.stage === "specreview") return `<div class="card warn stack"><h2>Check the tutorial spec</h2><p>Read it before approving: the next step drives a browser in your account.</p>${msg}
      <div class="row">${has(d, "spec.md") ? `<button class="btn" data-act="file" data-v="${esc(has(d, "spec.md").path)}" data-n="Spec">Read the spec</button>` : ""}<button class="btn primary" data-act="approve">Approve the spec</button></div>${after}${override}</div>`;
  if (c.status === "waiting" && c.stage === "voice") return `<div class="card warn stack"><h2>Add the narration</h2>${msg}
      <div class="row"><input type="file" id="recFile" aria-label="Your recording" accept=".wav,.mp3,.m4a,.flac,.ogg,.aac"><button class="btn primary" data-act="upload">Use this recording</button>${pages(d, "teleprompter.html", "Open the teleprompter")}</div>${after}</div>${latest}`;
  if (c.status === "waiting" && c.stage === "upload") return `<div class="card warn stack"><h2>Sign in to YouTube</h2><p>The film is packaged and ready. Sign in once with the Google account that owns the channel, then continue: it uploads and schedules by itself.</p>
      <div class="row"><button class="btn primary" data-act="youtube" data-v="${S.ch}">Sign in to YouTube</button><button class="btn" data-act="run">Continue</button></div></div>${latest}`;
  if (c.status === "waiting" && c.stage === "earth") {
    const shots = [...(c.message ?? "").matchAll(/(?:^|[:;] )(v\d+) ([^;]*? \([\d.]+ s\))/g)];
    const why = /Not made automatically: (.*?)\. Run it again/.exec(c.message ?? "")?.[1];
    return `<div class="card warn stack"><h2>Make the Google Earth shots</h2>${!why ? msg : /^sign in once/i.test(why) ? "" : `<p>${esc(why)}</p>`}
      <p>Sign in once and these zooms are made for you: a Chrome window opens, and you close it when you see the globe. Then continue.</p>
      <div class="row"><button class="btn primary" data-act="earthLogin">Sign in to Earth Studio</button><button class="btn" data-act="run">Continue</button><button class="btn" data-act="earthSkip">Use free pictures instead</button></div>${after}
      <details data-k="earth"><summary>Make them by hand</summary><div class="stack"><div class="row">${has(d, "TO-DO.md") ? `<button class="btn" data-act="file" data-v="${esc(has(d, "TO-DO.md").path)}" data-n="Google Earth steps">Read the steps</button>` : ""}<a class="btn" href="https://earth.google.com/studio" target="_blank" rel="noopener">Open Earth Studio</a></div>
        <div class="row"><select id="earthShot" aria-label="Shot">${shots.map((m) => `<option value="${esc(m[1])}">${esc(m[1])}: ${esc(m[2])}</option>`).join("")}</select><input type="file" id="earthFile" aria-label="Video of the zoom" accept=".mp4"><button class="btn" data-act="earthUpload">Use this video</button></div>
        <div class="row"><input type="text" id="earthPath" class="grow" aria-label="Folder of frames" placeholder="Or paste the path of the folder of frames"><button class="btn" data-act="earthPath">Use these frames</button></div></div></details></div>${latest}`;
  }
  if (c.limit) return limitCard(d, c) + latest;
  if (c.status === "failed" || c.status === "blocked") {
    if (/Budget reached/.test(c.message ?? "")) return `<div class="card warn stack"><h2>Stopped at the spending limit</h2><p>It has used ${money(d.cost)} of ${money(d.limit)}, counted at API prices. On a subscription this isn't a separate bill. Nothing is lost: raise the limit and it carries on from here.</p>
        <div class="row"><a class="btn primary" href="#/setup/filmCard">Change the limit</a><button class="btn" data-act="run">Try again</button></div></div>${latest}`;
    return `<div class="card bad stack"><h2>${c.status === "failed" ? "Something failed" : "Stopped"} at ${esc(label(c.stage))}</h2>${msg}
      <div class="row"><button class="btn primary" data-act="run">Try again</button><button class="btn" data-act="tab" data-v="log">See the log</button></div><p class="muted small">Finished steps are kept. If it fails again, copy the log and bring it to Claude Code.</p>
      <details data-k="stagenote"><summary>Redo this step with a note</summary><textarea id="stageNote" rows="2" aria-label="Note for this step" placeholder="e.g. use https://… as a source"></textarea><div class="row" style="margin-top:9px"><button class="btn" data-act="rerunHere">Redo ${esc(label(c.stage))} with this note</button></div></details></div>${latest}`;
  }
  if (c.status === "waiting") return `<div class="card warn stack"><h2>Waiting at ${esc(label(c.stage))}</h2>${msg}<div class="row"><button class="btn primary" data-act="approve">Approve</button><button class="btn" data-act="run">Continue</button></div></div>${latest}`;
  return `<div class="card stack"><h2>Paused before ${esc(label(c.stage))}</h2><p class="muted">Nothing is running. This happens after a usage limit, a restart or a stop. Finished steps aren't repeated.</p>${after}<div><button class="btn primary" data-act="run">Continue</button></div></div>${latest}`;
}

/** Both cuts of a Short, each in the shape of a phone. The one for YouTube first. */
function shortPlayer(d, n) {
  const done = d.track.steps.find((s) => s.name === "shorts")?.finishedAt;
  const cut = (file, name) => { const f = d.files.find((x) => x.path.endsWith(`/${n === 1 ? "shorts" : `shorts/${n}`}/${file}`)); return f ? `<figure class="phone"><video controls preload="metadata" src="${fileUrl(f.path, done)}"></video><figcaption class="small muted">${name}</figcaption></figure>` : ""; };
  return `<div class="row phones">${cut("short-youtube.mp4", "YouTube")}${cut("short-long.mp4", "TikTok and Facebook")}</div>`;
}
/** New Shorts for something that has some. Never touches the ones on YouTube; one you deleted there makes room for a new one. */
function shortsAgain(d) {
  const left = d.shorts.filter((s) => !s.published || s.published.gone);
  if (!left.length || d.sample) return "";
  const them = left.length > 1 ? "Shorts" : d.shorts.length > 1 ? `Short ${left[0].n}` : "Short";
  return `<div class="card"><details data-k="shortsAgain"><summary>Make ${left.length > 1 ? "new" : "a new"} ${them}</summary><div class="stack">
    <p class="small muted">Another story from the same research, with new pictures.${d.alone ? "" : " The film stays as it is."}${canGuess(d) ? ` It takes about ${dur(left.length * (d.track.steps.find((s) => s.name === "shorts")?.estimate ?? 0) / Math.max(1, d.shortsWanted))}.` : ""}</p>
    <textarea id="shortsNote" rows="2" aria-label="What to do differently (optional)" placeholder="What to do differently (optional), e.g. open on the factory, not the robot"></textarea><div><button class="btn" data-act="shortsAgain">Make ${left.length > 1 ? "them" : "it"} again</button></div></div></details></div>`;
}
/** A finished film without Shorts: they can still be made, on their own. */
function makeShorts(d) {
  if (S.ch === "tut" || d.alone || d.shorts.some((s) => !s.published?.gone) || d.published?.gone) return "";
  const n = d.slots.shorts.length, out = Boolean(d.published), up = S.o.auto && !S.demo && out;
  return `<div class="card stack"><h2>Make ${d.shorts.length ? "new Shorts" : n > 1 ? `${n} Shorts` : "a Short"} from this film</h2><p class="small muted">${d.shorts.length ? "The old ones were deleted on YouTube. " : ""}Written and drawn for a phone from the film's own facts. The film itself stays as it is.${canGuess(d) ? ` It takes about ${dur(S.o.shortSeconds * n)}.` : ""}</p>
    ${up ? `<label class="check"><input type="checkbox" id="shortsUp" checked>Upload and schedule ${n > 1 ? "them" : "it"} when ${n > 1 ? "they're" : "it's"} finished</label>` : ""}<div><button class="btn primary" data-act="shortsMake">Make ${n > 1 ? "the Shorts" : "the Short"}</button></div></div>`;
}

function finishedCard(d) {
  const tut = S.ch === "tut", pub = d.published, studio = (p) => (p.videoId ? `<a class="btn small" href="https://studio.youtube.com/video/${esc(p.videoId)}/edit" target="_blank" rel="noopener">Open in YouTube Studio</a>` : "");
  const up = (p, short) => {
    if (p.gone) return `<p class="small"><b>It isn't on YouTube any more.</b> You deleted it there, or you're signed in with another account. It won't be uploaded again by itself.</p><div><button class="btn small" data-act="askYouTube">Ask YouTube again</button></div>`;
    if (unasked()) return '<div class="row"><span class="pill">Asking YouTube</span><span class="soft small">Is it public yet, and when?</span></div>';
    const ahead = p.publishAt && Date.parse(p.publishAt) > Date.now() && !p.public, act = short ? "moveShort" : "moveFilm", id = short ? `moveShort-${short}` : "moveFilm";
    const missing = short ? [] : [["thumbnail", "thumbnail"], ["captions", "captions"]].filter(([k]) => p[k] === false).map(([, n]) => n);
    return `${p.problem ? `<p class="small" style="color:var(--bad)" role="alert"><b>${esc(p.problem)}</b> Open it in Studio to see why.</p>` : ""}
      <div class="row"><span class="pill ${p.problem ? "bad" : ahead ? "wait" : "ok"}">${p.problem ? "Needs a look" : ahead ? "Scheduled" : p.public ? "Public" : "Uploaded"}</span>${p.publishAt ? `<span class="soft small">${ahead ? "Goes" : "Went"} public ${esc(when(p.publishAt))}</span>` : ""}</div>
      ${missing.length ? `<p class="small" style="color:var(--warn)">YouTube didn't take the ${missing.join(" or the ")}. Add ${missing.length > 1 ? "them" : "it"} in Studio, from the Files tab.</p>` : ""}
      <div class="row">${studio(p)}<button class="btn small" data-act="pubCheck" data-v="${esc(d.id)}">Check with YouTube</button></div>
      ${short && !p.problem && !d.alone ? '<p class="small muted">In Studio, set its <b>Related video</b> to the film. YouTube gives programs no way to do that.</p>' : ""}
      ${ahead ? `<details data-k="${id}"><summary class="small">Change the time</summary><div class="row"><input type="datetime-local" id="${id}" aria-label="New time, in IST" value="${istInput(p.publishAt)}"><span class="muted small">IST</span><button class="btn" data-act="${act}" data-v="${short ?? ""}">Move it</button></div></details>` : ""}`;
  };
  const film = `<div class="card stack"><h2>The finished film</h2>${player(d)}</div>`;
  const long = `<div class="card stack"><h2>Publish to YouTube</h2>${pub ? up(pub) : `
    <p class="small muted">Uploads <b>private</b>, and goes public at the time you pick. Thumbnail, captions and playlist are set for you. Check first; the check sends nothing.${tut ? "" : " Have 2 or 3 videos ready before the first goes out, so the channel never goes quiet."}</p>
    <div class="grid2"><label class="field"><span>Goes public at (IST)</span><input type="datetime-local" id="pubAt" value="${istInput(d.slots.video)}"></label><label class="field"><span>Thumbnail</span><select id="pubThumb"><option value="1">Thumbnail 1</option><option value="2">Thumbnail 2</option><option value="3">Thumbnail 3</option></select></label></div>
    <p class="small muted" id="pubNy"></p>
    <div class="row"><button class="btn" data-act="pubDry">Check</button><button class="btn primary" data-act="pubReal" ${S.demo ? "disabled" : ""}>Upload and schedule</button></div>${S.demo ? '<p class="small muted">Demo videos can only be checked: nothing goes to YouTube.</p>' : ""}`}
    ${has(d, "studio-checklist.md") ? `<p class="small muted">Afterwards, 5 to 7 minutes of settings: <button class="btn small" data-act="file" data-v="${esc(has(d, "studio-checklist.md").path)}" data-n="Studio checklist">Studio checklist</button></p>` : ""}</div>`;
  const several = d.shorts.length > 1;
  const short = d.shorts.map(({ n, title, published }) => `<div class="card stack"><h2>${several ? `Publish Short ${n}` : "Publish the Short"}</h2>${title ? `<p class="small soft">${esc(title)}</p>` : ""}${shortPlayer(d, n)}${published ? up(published, n) : `<label class="field" style="max-width:300px"><span>Goes public at (IST)</span><input type="datetime-local" id="shortAt-${n}" value="${istInput(d.slots.shorts[n - 1] ?? d.slots.shorts.at(-1))}"></label><p class="small muted" id="shortNy-${n}"></p>
    <div class="row"><button class="btn" data-act="shortDry" data-v="${n}">Check</button><button class="btn primary" data-act="shortReal" data-v="${n}" ${S.demo || (!pub && !d.alone) || pub?.gone ? "disabled" : ""}>Upload ${several ? `Short ${n}` : "the Short"}</button></div>
    <p class="small muted">${d.alone ? "It goes up private and goes public at the time you pick." : pub ? "Then set the Short's <b>Related video</b> to the long video in Studio." : "Upload the long video first; the Short links to it."}</p>`}</div>`).join("");
  const after = `<div class="card stack"><h2>After publishing</h2><table class="mini-table">
    <tr><td><b>Analytics</b><br><span class="small muted">Where viewers left, traced to the sentence playing at that moment</span></td><td><button class="btn small" data-act="analytics">Pull analytics</button></td></tr>
    <tr><td><b>Golden set</b><br><span class="small muted">Films that model and prompt changes are tested against</span></td><td><button class="btn small" data-act="golden">Add this film</button></td></tr>
    <tr><td><b>Appeal kit</b><br><span class="small muted">Your evidence of authorship, in case a monetization review starts</span></td><td><button class="btn small" data-act="appeal">Build it</button></td></tr></table></div>`;
  if (d.alone) return short + shortsAgain(d) + (has(d, "posting.md") ? `<div class="card row between"><p class="small muted grow">Captions for TikTok and Facebook</p><button class="btn small" data-act="file" data-v="${esc(has(d, "posting.md").path)}" data-n="Shorts posting notes">Posting notes</button></div>` : "");
  // Whatever is next comes first.
  if (pub && !pub.gone && !d.shorts.some((x) => !x.published?.gone)) return makeShorts(d) + film + long + short + after;
  return (!pub ? [long, film, short, after] : d.shorts.some((x) => !x.published) ? [short, shortsAgain(d), film, long, after] : [film, long, short, shortsAgain(d), after]).join("") + (pub ? "" : makeShorts(d));
}
async function move(short) {
  const at = fromInput(short ? `moveShort-${short}` : "moveFilm"), v = vid();
  if (isNaN(at) || at < Date.now() + 15 * 60000) throw new Error("Pick a time at least 15 minutes from now");
  if (await ask(`Move ${short ? `Short ${short}` : "the film"}?`, `It goes public ${when(at)} (${newYork(at)} in New York).`, "Move it")) return job(["publish", v.id, "--move", ...(short ? ["--short", String(short)] : []), "--at", at.toISOString()], `New date (${short ? `Short ${short}` : "film"}): ${v.topic}`);
}
function newYorkNotes() {
  for (const [from, to] of [["pubAt", "pubNy"], ...(vid()?.shorts ?? []).map(({ n }) => [`shortAt-${n}`, `shortNy-${n}`])]) {
    if (!$(from) || !$(to)) continue;
    const t = fromInput(from);
    const text = isNaN(t) ? "" : `That is ${newYork(t)} in New York. The suggested time is your next free weekly slot.`;
    if ($(to).textContent !== text) $(to).textContent = text;
  }
}

function filesTab(d) {
  const groups = [[S.detail?.alone ? "Quality check" : "Film", /final\.mp4$|qa\.md$/], ["Thumbnails and description", /package\//], ["Script and sources", /review\.html$|script\.md$|spec\.md$|dossier|outline|teleprompter|sources\.md$|TO-DO/], ["Shorts", /shorts\//], ["Posts and analytics", /owned\/|analytics\//]];
  if (!d.files.length) return '<div class="card empty">No files yet. They appear here as steps finish.</div>';
  const one = (f) => /\.png$/.test(f.path) ? `<button type="button" class="file pic" data-act="file" data-v="${esc(f.path)}" data-n="${esc(f.label)}"><img src="${fileUrl(f.path)}" alt="" loading="lazy"><span>${esc(f.label)}</span></button>`
    : /\.html$/.test(f.path) ? `<a class="file" href="${fileUrl(f.path)}" target="_blank">${ICON.doc}${esc(f.label)}</a>`
    : `<button type="button" class="file" data-act="file" data-v="${esc(f.path)}" data-n="${esc(f.label)}">${/\.mp4$/.test(f.path) ? ICON.film : ICON.doc}${esc(f.label)}</button>`;
  const seen = new Set();
  return [...groups, ["Other", /./]].map(([name, re]) => { const fs = d.files.filter((f) => !seen.has(f.path) && re.test(f.path)); fs.forEach((f) => seen.add(f.path)); return fs.length ? `<section><h2>${name}</h2><div class="files">${fs.sort((a, b) => /\.png$/.test(b.path) - /\.png$/.test(a.path)).map(one).join("")}</div></section>` : ""; }).join("");
}

function redoTab(d) {
  const what = { visualplan: "What is on screen", assets: "Photos and film clips", voice: "The narration", scenes3d: "3D scenes", storyboard: "The look of single shots", sound: "Music and sound effects", render: "Layout only", record: "The screen recording", script: "The words" };
  const off = d.running ? "disabled" : "";
  const secs = Object.fromEntries(d.track.steps.map((s, i, all) => [s.name, all.slice(i).reduce((n, x) => n + x.estimate, 0)]));
  const notes = Object.entries(d.notes ?? {}).flatMap(([s, ns]) => ns.map((n) => [s, n]));
  return `${d.running ? '<p class="card muted">Wait for the current run to finish, or stop it, before changing something.</p>' : ""}
    <div class="card stack"><h2>Redo from a step</h2><p class="small muted">That step and everything after it run again. Your note goes to the step you pick.</p>
      <label class="field"><span>Start from</span><select id="redoStage">${d.track.steps.map((s) => `<option value="${s.name}" ${s.name === (S.ch === "tut" ? "record" : "visualplan") ? "selected" : ""}>${esc(label(s.name))}${what[s.name] ? `: ${what[s.name].toLowerCase()}` : ""}${canGuess(d) && secs[s.name] > 1 ? ` (about ${dur(secs[s.name])} of work)` : ""}</option>`).join("")}</select></label>
      <label class="field"><span>Note (optional)</span><textarea id="redoNote" rows="2" placeholder="e.g. At 3:40 show the 10-K page instead of the number card"></textarea></label>
      <div><button class="btn primary" data-act="redo" ${off}>Redo from here</button></div></div>
    ${d.paragraphs.length ? `<div class="card stack"><h2>Re-voice some paragraphs</h2><p class="small muted">Tick the ones that sound wrong. Only those get a fresh reading, then the film is rendered again.</p>
      <div class="paras" data-scroll="paras">${d.paragraphs.map((p) => `<label><input type="checkbox" value="${esc(p.id)}" class="retake"><b>${esc(p.id)}</b><span class="muted">${esc(p.preview)}…</span></label>`).join("")}</div><div><button class="btn" data-act="retake" ${off}>Re-voice the ticked paragraphs</button></div></div>` : ""}
    <div class="card row between"><div><b>Run it again</b><p class="small muted">Repeats only steps whose inputs changed, for example after you edit a settings file.</p></div><button class="btn" data-act="run" ${off}>Run</button></div>
    ${notes.length ? `<div class="card"><h2 style="margin-bottom:9px">Notes you've given</h2><table class="mini-table">${notes.map(([s, n]) => `<tr><td style="width:150px" class="muted">${esc(label(s))}</td><td style="text-align:left">${esc(n)}</td></tr>`).join("")}</table></div>` : ""}`;
}

// ---------- topics and reports ----------
async function loadWeekly() { try { S.weekly = await api(`/api/weekly?${qs()}`); } catch (e) { toast(e.message, true); } }
function topics() {
  const w = S.weekly;
  if (!w) return;
  const off = S.demo || S.ch === "tut" ? "disabled" : "";
  const made = (q) => S.o.videos.find((v) => v.topic === q);
  const card = (h, p, b) => `<div class="card stack"><h2>${h}</h2><p class="small muted">${p}</p><div class="row">${b}</div></div>`;
  put($("tBody"), `<div class="card stack"><h2>Find topics</h2><p class="small muted">Searches for this week's best stories and ranks ten, each checked against your past videos.${S.demo ? " <b>Not available in demo mode.</b>" : ""}</p>
      <label class="field"><span>Ideas to include (optional, one per line)</span><textarea id="seeds" rows="3" placeholder="Costco membership fees&#10;Why Nokia lost phones"></textarea></label><div><button class="btn primary" data-act="scout" ${S.demo ? "disabled" : ""}>Find topics</button></div></div>
    ${w.slates.slice(0, 3).map((s, i) => `<div class="card"><details data-k="slate-${esc(s.date)}" ${i ? "" : "open"}><summary>Topics found ${esc(s.date)}</summary><table class="mini-table">${s.items.map((t) => `<tr><td style="width:26px" class="muted">${t.n}</td><td>${esc(t.title || t.question)}${t.title ? `<br><span class="small">${esc(t.question)}</span>` : ""}${t.ev != null ? `<br><span class="small muted">Score ${esc(t.ev)}${t.beats != null ? `, title beats ${esc(t.beats)}% of real ones` : ""}</span>` : ""}</td><td>${made(t.question) ? `<a class="btn small" href="#/video/${encodeURIComponent(made(t.question).id)}">Open</a>` : `<button class="btn small" data-act="pick" data-date="${esc(s.date)}" data-v="${esc(s.date)}-${t.n}" data-n="${t.n}" data-q="${esc(t.question)}" ${off}>Start this</button>`}</td></tr>`).join("")}</table><p style="margin-top:10px"><button class="btn small" data-act="file" data-v="${esc(s.path)}" data-n="Topics found ${esc(s.date)}">Reasons for each</button></p></details></div>`).join("")}
    <section><h2>Reports</h2><div class="grid2">
      ${card("Weekly memo", "What held viewers this week, and three changes to try next.", `<button class="btn" data-act="memo">Write this week's</button>${w.memos.slice(0, 4).map((m) => `<button class="btn small" data-act="file" data-v="${esc(m.path)}" data-n="${esc(m.name)}">${esc(m.name.replace(/\.md$/, ""))}</button>`).join("")}`)}
      ${card("Dashboard", "Every video's status, cost, views and revenue on one page.", `<button class="btn" data-act="dashboard">Rebuild</button>${w.dashboard ? `<a class="btn" href="${fileUrl(w.dashboard)}" target="_blank">Open it</a>` : ""}`)}
      ${card("Analytics", "The latest stats and retention for every published video.", '<button class="btn" data-act="analyticsAll">Pull for all videos</button>')}
      ${card("Golden set", "Approved films that model and prompt changes are tested against. Add films from their own page.", '<button class="btn" data-act="goldenList">Show the set</button>')}
      ${S.ch === "tut" ? card("Check published tutorials", "Replays each tutorial against the live tool and reports what changed.", '<button class="btn" data-act="drift">Run the check</button>') : ""}</div></section>`);
}

// ---------- activity ----------
const jobPill = (j) => `<span class="pill ${{ running: "work", done: "ok", failed: "bad", stopped: "", paused: "" }[j.status]}">${{ running: "Running", done: "Done", failed: "Failed", stopped: "Stopped", paused: "Paused" }[j.status]}</span>`;
function activity() {
  const jobs = S.o.jobs, j = jobs.find((x) => x.id === S.id) ?? jobs[0];
  put($("aJobs"), jobs.length ? jobs.map((x) => `<button type="button" class="job" data-act="log" data-v="${x.id}" ${x.id === j?.id ? 'aria-current="true"' : ""}><span class="clamp">${esc(x.title)}</span><span class="row small muted">${jobPill(x)}<span>${ago(x.startedAt)}</span>${x.endedAt ? `<span>${took(Math.max(1, (Date.parse(x.endedAt) - Date.parse(x.startedAt)) / 1000))}</span>` : ""}${x.demo ? "<span>demo</span>" : ""}</span></button>`).join("") : '<div class="empty small">Runs you start show up here, and stay after a restart.</div>');
  put($("aHead"), j ? `<h2 class="grow clamp">${esc(j.title)}</h2>${jobPill(j)}${j.videoId && j.demo === S.demo && j.tutorial === (S.ch === "tut") ? `<a class="btn small" href="#/video/${encodeURIComponent(j.videoId)}">Open the video</a>` : ""}<button class="btn small" data-act="copyLog">Copy log</button>${j.status === "running" ? `<button class="btn small danger" data-act="stop" data-v="${j.id}">Stop</button>` : ""}` : "");
  $("log").hidden = !j;
  if (j) follow(j.id);
}
function follow(id) {
  if (S.log.id === id && $("log")?._id === id) return;
  if (S.log.id !== id) S.log = { id, from: 0, text: "" };
  const pre = $("log");
  pre._id = id;
  pre.textContent = istLog(S.log.text);
  pre.scrollTop = pre.scrollHeight;
  pollLog();
}
async function pollLog() {
  const L = S.log;
  if (!L.id || L.asking) return;
  L.asking = true;
  try {
    const j = await api(`/api/jobs/${L.id}?from=${L.from}`);
    if (L !== S.log) return;
    L.over = j.status !== "running";
    if (!j.lines.length) return;
    const more = j.lines.join("\n") + "\n", pre = $("log");
    L.text += more; L.from = j.next;
    if (pre?._id === L.id) { const end = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40; pre.append(istLog(more)); if (end) pre.scrollTop = pre.scrollHeight; }
  } catch { L.over = true; } finally { L.asking = false; }
}

// ---------- setup ----------
const KEYS = [
  ["ELEVENLABS_API_KEY", "ElevenLabs", "The narrator's voice. Needs a paid plan.", "https://elevenlabs.io/app/developers/api-keys"],
  ["PIXABAY_API_KEY", "Pixabay", "Stock video. Free: log in, and the key is shown on this page.", "https://pixabay.com/api/docs/"],
  ["PEXELS_API_KEY", "Pexels (optional)", "More stock video. Free.", "https://www.pexels.com/api/"],
  ["COVERR_API_KEY", "Coverr (optional)", "More stock video. Free: register, add an app, and the key is shown.", "https://coverr.co/developers"],
  ["EUROPEANA_API_KEY", "Europeana (optional)", "Historical photographs from European museums. Free: log in, then Manage API keys.", "https://www.europeana.eu/how-to-register-for-and-manage-an-api-key"],
  ["SMITHSONIAN_API_KEY", "Smithsonian (optional)", "American history: photographs and objects, all public domain. Free: a short form.", "https://api.data.gov/signup/"],
  ["DVIDS_API_KEY", "DVIDS (optional)", "US government footage: ports, cargo, parcels. Free: sign up, add an app, and use the public key (key-…).", "https://api.dvidshub.net/docs"],
  ["YOUTUBE_API_KEY", "YouTube Data (optional)", "Shows who ranks for a search now. Free.", "https://console.cloud.google.com/apis/library/youtube.googleapis.com"],
];
async function loadSetup() {
  try { S.setup = await api("/api/voice"); } catch { return; }
  if (S.setup.channelUrl) { $("channelLink").href = S.setup.channelUrl; $("channelLink").hidden = false; }
}
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
function setupTodo() {
  const v = S.setup;
  return !v ? [] : [
    [v.keys.PIXABAY_API_KEY || v.keys.PEXELS_API_KEY || v.keys.COVERR_API_KEY, "Stock video", "A Pixabay key, so films use moving pictures.", "keysCard"],
    [v.hasElevenKey, "ElevenLabs key", v.hasElevenKey ? "Saved. It only works with a paid plan." : "For the narrator. Needs a paid plan.", "keysCard"],
    [Boolean(v.voiceId), "Your narrator", "Describe a voice, listen, and keep one.", "voiceCard"],
    [v.hasYoutubeToken, "YouTube sign-in", "So finished films can be uploaded as private.", "youtubeCard"],
  ];
}
function setup() {
  const v = S.setup;
  if (!v) return;
  const todo = setupTodo(), left = todo.filter((t) => !t[0]).length, set = v.settings;
  const opt = (value, text, now) => `<option value="${value}" ${String(now) === String(value) ? "selected" : ""}>${text}</option>`;
  const ok = (b, yes, no) => `<span class="pill ${b ? "ok" : "you"}">${b ? yes : no}</span>`;
  const toc = [["startCard", "Getting ready"], ["keysCard", "Keys"], ["modelCard", "AI model"], ["voiceCard", "Narrator"], ["filmCard", "Sound and spending"], ["youtubeCard", "YouTube"], ["toolsCard", "Tutorial tools"], ["filesCard", "Settings files"]];
  put($("sBody"), `<div class="toc">${toc.map(([id, n]) => `<button type="button" data-act="jump" data-v="${id}">${n}</button>`).join("")}</div><div>
    <div class="card" id="startCard"><div class="row between"><h2>${left ? `${many(left, "thing")} left before your first upload` : "Ready to publish"}</h2><button class="btn small" data-act="doctor">Run a health check</button></div>
      <ul class="todo" style="margin-top:9px">${todo.map(([done, name, why, go]) => `<li>${ok(done, "Done", "To do")}<div class="grow"><b>${name}</b><div class="small muted">${why}</div></div>${done ? "" : `<button class="btn small" data-act="jump" data-v="${go}" aria-label="Set up: ${name}">Set up</button>`}</li>`).join("")}</ul></div>
    <div class="card" id="keysCard"><h2>Keys</h2><p class="small muted">Saved only on this computer, in a private file that git ignores. Never shown again after saving.</p>
      ${KEYS.map(([k, name, why, url]) => `<form class="keyform" data-key="${k}" autocomplete="off"><label for="${k}"><b>${name}</b><br><span class="pill ${v.keys[k] ? "ok" : ""}">${v.keys[k] ? "Saved" : "Not set"}</span></label>
        <input type="password" id="${k}" autocomplete="new-password" spellcheck="false" placeholder="${v.keys[k] ? "Paste a new key to replace it" : "Paste the key"}" aria-describedby="${k}-help ${k}-err"><button type="button" class="btn" data-act="showKey" data-v="${k}" aria-label="Show the ${name} key">Show</button><button class="btn" aria-label="Save the ${name} key">Save</button>
        <div class="help small muted" id="${k}-help">${why} <a href="${url}" target="_blank" rel="noopener">Get the key</a></div><div class="err small" id="${k}-err" role="alert" hidden></div></form>`).join("")}</div>
    <div class="card stack" id="modelCard"><h2>AI model</h2><p class="small muted">The AI for new videos and for finding topics. Each video can be started on the other one, and keeps its AI until it's finished, so you can change this at any time. Everything else is the same for both: instructions, effort, checks, voice, 3D and rendering. Both run on your subscriptions, not paid API keys.</p>
      ${aiPicker("llm", v.llm.choice)}
      ${v.llm.held ? `<p class="small" style="color:var(--warn)">OpenAI is held at ${esc(v.llm.held)} effort (llm.codex.maxEffort in config.yaml), so its videos get less thought than Claude's.</p>` : ""}
      <div class="row"><button class="btn primary" data-act="saveLlm">Save</button><button class="btn" data-act="doctor">Check it works</button></div>
      <p class="small muted">Codex needs a one-time setup in a terminal: <code>npm install -g @openai/codex</code>, then <code>codex login</code> (signs in with your ChatGPT account).</p></div>
    <div class="card stack" id="voiceCard"><h2>Narrator</h2><table class="mini-table"><tr><td>Voice service</td><td>${esc(v.provider)}${v.provider === "elevenlabs" ? ` (${esc(v.model)})` : ""}</td></tr><tr><td>ElevenLabs key</td><td>${ok(v.hasElevenKey, "Found", "Missing")}</td></tr><tr><td>Your narrator</td><td>${v.voiceId ? `<code>${esc(v.voiceId)}</code> ${ok(true, "Set")}` : ok(false, "", "Not designed yet")}</td></tr></table>
      <details data-k="design" ${v.voiceId ? "" : "open"}><summary>Design a ${v.voiceId ? "new " : ""}narrator</summary><div class="stack"><p class="small muted">Describe the voice: age, accent, tone, pace and character. You get a few previews; keep the one you'd happily hear for 15 minutes. Each try uses a little of your ElevenLabs credit.</p>
        <label class="field"><span>Description</span><textarea id="vDesc" rows="3">${esc(v.lastDesign?.description ?? "Warm, dry, unhurried American male documentary narrator in his late thirties. Curious and lightly amused, like a friend explaining something he just read. Clear diction, low-mid pitch, no announcer voice.")}</textarea></label>
        <label class="field"><span>Sample text to read (optional, 100 to 1,000 characters)</span><textarea id="vText" rows="2" placeholder="Leave empty for the standard sample paragraph"></textarea></label><div><button class="btn primary" data-act="design" ${v.hasElevenKey ? "" : "disabled"}>Make previews</button></div>
        ${v.lastDesign ? `<h3>Latest previews</h3>${v.lastDesign.previews.map((p) => `<div class="row"><b style="width:20px">${p.n}</b><audio controls preload="none" src="${fileUrl(p.path)}" aria-label="Preview ${p.n}"></audio></div>`).join("")}
          <div class="row"><select id="vPick" aria-label="Preview to keep">${v.lastDesign.previews.map((p) => `<option value="${p.n}">Preview ${p.n}</option>`).join("")}</select><input type="text" id="vName" aria-label="Name for the voice" value="Channel narrator"><button class="btn primary" data-act="keepVoice">Keep it as the narrator</button></div><p class="small muted">This saves the voice in your ElevenLabs account and uses it for every new video.</p>` : ""}</div></details></div>
    <div class="card stack" id="filmCard"><h2>Sound and spending</h2><div class="grid2">
        <label class="field"><span>Music</span><select id="sMusic">${opt("auto", "Automatic: your tracks if any, else composed", set.music)}${opt("generated", "Composed for each film", set.music)}${opt("library", "Only tracks from library/music", set.music)}${opt("none", "No music", set.music)}</select></label>
        <label class="field"><span>Where it plays</span><select id="sWhere">${opt("moments", "Key moments: opening, turns, ending", set.musicWhere)}${opt("throughout", "All the way through", set.musicWhere)}</select></label>
        <label class="field"><span>Music level under the narrator</span><select id="sLevel">${[[-30, "Very quiet"], [-25, "Quiet"], [-20, "Noticeable"]].concat([-30, -25, -20].includes(set.musicUnderLu) ? [] : [[set.musicUnderLu, `Custom (${set.musicUnderLu} LU)`]]).map(([n, t]) => opt(n, t, set.musicUnderLu)).join("")}</select></label>
        <label class="field"><span>Spending limit for each video, in dollars</span><input type="number" id="sLimit" min="1" max="200" step="1" value="${esc(set.perVideoUsd)}"></label></div>
      <label class="check"><input type="checkbox" id="sSfx" ${set.sfx ? "checked" : ""}>A few soft sound effects (a pen on a page, a page turning)</label>
      <p class="small muted">Spending is counted at API prices; on a subscription it isn't a separate bill. A video stops at the limit and carries on once you raise it. To hear a sound change on a film you've made, redo it from Music and sound.</p><div><button class="btn primary" data-act="saveSettings">Save</button></div></div>
    <div class="card stack" id="youtubeCard"><h2>YouTube</h2><table class="mini-table"><tr><td>OAuth client file<br><span class="small muted">data/secrets/youtube-client.json, from Google Cloud Console (GETTING-STARTED.md, Step 7)</span></td><td>${ok(v.hasYoutubeClient, "Found", "Missing")}</td></tr><tr><td>Signed in</td><td>${ok(v.hasYoutubeToken, "Yes", "Not yet")}</td></tr></table><div><button class="btn" data-act="youtube" ${v.hasYoutubeClient ? "" : "disabled"}>Sign in to YouTube</button></div>
      <h3>Publishing</h3>
      <label class="check"><input type="checkbox" id="sAuto" ${set.autoUpload ? "checked" : ""}>Upload and schedule films by themselves once they're finished</label>
      <label class="check"><input type="checkbox" id="sFinal" ${set.finalCheck === "manual" ? "checked" : ""}>Wait for me to watch and approve each finished film first</label>
      <label class="check"><input type="checkbox" id="sScript" ${set.scriptCheck === "manual" ? "checked" : ""}>Wait for me to read and approve each script first</label>
      <p class="small muted">A film that fails a quality check always waits for you.</p>
      <div class="grid2">${slotKeys(set).map((k) => [k, k === "video" ? "Films go public on" : `Short ${k.slice(5)} goes public on`]).map(([k, n]) => [k, n, slotOn(set[`${k}Day`], set[`${k}Time`], NEW_YORK, IST)]).map(([k, n, at]) => `<div class="field"><span>${n} (IST)</span><div class="row" style="flex-wrap:nowrap"><select id="${k}Day" class="grow" aria-label="${n}: day">${DAYS.map((x) => opt(x, x[0].toUpperCase() + x.slice(1), at.day)).join("")}</select><input type="time" id="${k}Time" aria-label="${n}: time in IST" value="${esc(at.time)}"></div></div>`).join("")}</div>
      <p class="small muted">The slots keep to New York's clock, where most US viewers are, so in India they come an hour earlier during US summer time. One film a week: if a week (Monday to Sunday) already has a film on any day, the new one goes to the next free week. Each film gets one Short for each Short slot, and each takes its first free day after the film. Dates already set on YouTube don't move.</p>
      <details data-k="whySlots"><summary>Why these times</summary><div class="stack small soft">
        <p><b>Films, Sunday 10 a.m. in New York.</b> Three large studies put Sunday first or Sunday morning on top. The gain is small: about 3.5% more views than a channel's average day in the largest one (40 million uploads).</p>
        <p><b>Two Shorts, Tuesday and Friday 4 p.m. in New York.</b> Shorts help strangers find a new channel and go with faster subscriber growth. Nothing shows they add views to the films, and no day or hour is reliably best, so the two are simply spread over the week. After about eight films, check in Studio what they brought.</p>
        <p><b>Your own viewers beat any study.</b> Once Studio has enough data, open Analytics, Audience, "When your viewers are on YouTube". Set the time about two hours before the busiest part. YouTube doesn't let programs read that chart, so this one is yours to do.</p></div></details>
      <div><button class="btn primary" data-act="saveSlots">Save publishing</button></div></div>
    <div class="card stack" id="toolsCard"><h2>Tutorial tools</h2><p class="small muted">Sign in to a tool once, by hand. A browser opens; sign in, then close it. The session is kept, so the agent never sees your password.</p>
      <div class="grid2"><label class="field"><span>Tool</span><input type="text" id="tName" placeholder="Notion"></label><label class="field"><span>Login page</span><input type="text" id="tUrl" placeholder="https://www.notion.so/login"></label></div><div><button class="btn" data-act="toolLogin">Open browser to sign in</button></div></div>
    <div class="card stack" id="filesCard"><h2>Settings files</h2><p class="small muted">Opens on your desktop. Changes count from the next run.</p><div class="row"><button class="btn" data-act="open" data-v="config">config.yaml</button><button class="btn" data-act="open" data-v="bible">Documentary channel bible</button><button class="btn" data-act="open" data-v="tutorial-bible">Tutorial channel bible</button><button class="btn" data-act="open" data-v="pipeline">Pipeline folder</button></div></div></div>`);
}
function jump(id) { const c = $(id); if (!c) return; c.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); c.querySelector("input, textarea, select, button:not(:disabled)")?.focus({ preventScroll: true }); }

// ---------- new video ----------
const aiPicker = (name, now) => S.o.ais.map((a) => `<label class="check"><input type="radio" name="${name}" id="${name}-${a.id}" value="${a.id}" ${a.id === now ? "checked" : ""}><span><b>${esc(a.name)}</b> (${esc(a.model)})</span></label>`).join("");
const picked = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;

/** `slate`: a topic the scout found, with its date and number. */
function openNew(slate = null) {
  const f = (name, id, hint, value = "") => `<label class="field"><span>${name}</span><input type="text" id="${id}" placeholder="${hint}" value="${value}"></label>`;
  $("newBody").innerHTML = S.ch === "tut" ? `<h2 id="newTitle">New tutorial</h2><p class="small muted">Sign in to the tool once first (Setup, Tutorial tools), so the agent can use your account without seeing your password.</p>
    ${f("Tool", "nTool", "Notion", S.demo ? "Notely" : "")}${f("What the viewer will do", "nTask", "build a habit tracker", S.demo ? "create a tagged note and export it" : "")}${f("Start page (optional)", "nUrl", "https://www.notion.so/")}${f("Official docs sites, separated by commas (optional)", "nDocs", "notion.so, notion.com")}`
    : slate ? `<h2 id="newTitle">New documentary</h2><p><b>${esc(slate.q)}</b></p>` : `<h2 id="newTitle">New documentary</h2>${f("Topic, as a question", "nTopic", "Why did Blockbuster lose to Netflix?", S.demo ? "How does Northgate Wholesale really make money?" : "")}${f("Angle (optional)", "nAngle", "the late-fee decision, not the streaming story")}
    <p class="small muted">It researches, writes and fact-checks by itself, then ${S.o.checkpoints.B === "auto" ? "makes the film" : "stops for you to approve the script"}.${S.demo ? "" : " Stories with primary sources work best: annual reports, court records, official statistics."} Want ideas? <a href="#/topics" data-act="closeDialog">Topics</a> finds some.</p>`;
  S.slate = slate;
  if (S.ch !== "tut") {
    const n = S.o.slots.shorts.length;
    $("newBody").insertAdjacentHTML("beforeend", `<fieldset class="stack" id="nWhat" style="border:0;padding:0;margin:16px 0 0"><legend class="small muted" style="padding:0 0 6px">What to make</legend>
      <label class="check"><input type="radio" name="nKind" value="both" checked>The film and ${n > 1 ? `${n} Shorts` : "a Short"}</label>
      <label class="check"><input type="radio" name="nKind" value="film">The film alone, no Shorts</label>
      <label class="check"><input type="radio" name="nKind" value="shorts">Shorts only, no film</label>
      <label class="field" id="nCountRow" style="max-width:220px" hidden><span>How many Shorts</span><select id="nCount"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label></fieldset>`);
  }
  if (!S.demo) {
    const going = S.o.videos.filter((v) => v.running).length;
    $("newBody").insertAdjacentHTML("beforeend", `<fieldset class="stack" style="border:0;padding:0;margin:16px 0 0"><legend class="small muted" style="padding:0 0 6px">Made with</legend>${aiPicker("nAi", S.o.ais[0].id)}</fieldset>${going ? `<p class="small muted">${many(going, "video")} already in the works: this one is made beside ${going === 1 ? "it" : "them"}. They take turns on the graphics card, so each takes longer, and none looks worse.</p>` : ""}`);
  }
  if (S.o.auto && S.o.checkpoints.C === "auto" && !S.demo) $("newBody").insertAdjacentHTML("beforeend", '<label class="check"><input type="checkbox" id="nUpload" checked>Upload and schedule when finished</label><p class="small muted">Untick this for a test, or it goes public on your channel.</p>');
  $("newDlg").showModal();
}
$("newForm").onsubmit = async (e) => {
  e.preventDefault();
  const val = (id) => $(id).value.trim();
  let args, title;
  if (S.ch === "tut") {
    if (!val("nTool") || !val("nTask")) return toast("Fill in the tool and the task", true);
    args = ["new", "--tool", val("nTool"), "--task", val("nTask"), ...(val("nUrl") ? ["--url", val("nUrl")] : []), ...(val("nDocs") ? ["--docs", val("nDocs")] : [])];
    title = `New tutorial: ${val("nTool")}: ${val("nTask")}`;
  } else if (S.slate) {
    args = ["new", "--from-slate", S.slate.date, "--pick", S.slate.n];
    title = `New: ${S.slate.q}`;
  } else {
    if (!val("nTopic")) return toast("Write the topic first", true);
    args = ["new", val("nTopic"), ...(val("nAngle") ? ["--angle", val("nAngle")] : [])];
    title = `New: ${val("nTopic")}`;
  }
  if (picked("nKind") === "film") args.push("--no-shorts");
  if (picked("nKind") === "shorts") { args.push("--shorts-only", "--count", $("nCount").value); title = title.replace(/^New/, "New Shorts"); }
  if (picked("nAi")) args.push("--ai", picked("nAi"));
  if ($("nUpload") && !$("nUpload").checked) args.push("--no-upload");
  $("newDlg").close();
  S.pendingNew = (await job(args, title))?.id ?? null;
};

// ---------- everything you can press ----------
const vid = () => S.o.videos.find((v) => v.id === S.id);
const noted = (id) => { const n = $(id).value.trim(); return n ? ["--note", n] : []; };
async function upload(input, ext) {
  const f = $(input).files[0];
  if (!f) throw new Error("Choose a file first");
  toast("Copying the file…");
  const r = await fetch(`/api/upload?${qs()}&ext=${encodeURIComponent(ext ?? f.name.split(".").pop().toLowerCase())}`, { method: "POST", body: f, headers: { "X-UI-Token": TOKEN } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j.file;
}
const saveScript = () => send(`/api/script?${qs()}&id=${encodeURIComponent(S.id)}`, { text: $("scriptText").value }, "PUT");
async function publish(short, dry) {
  const v = vid(), at = fromInput(short ? `shortAt-${short}` : "pubAt"), what = short ? `Short ${short}` : "film";
  if (isNaN(at)) throw new Error("Pick a date and time");
  if (at < new Date()) throw new Error("Pick a time in the future");
  const args = ["publish", v.id, ...(short ? ["--short", String(short)] : []), "--at", at.toISOString(), ...(short ? [] : ["--thumbnail", $("pubThumb").value])];
  if (dry) return job([...args, "--dry-run"], `Publish check (${what}): ${v.topic}`, showLog);
  if (await ask(`Upload ${short ? what : "the film"} to YouTube?`, `"${v.topic}" uploads as private now and goes public on ${when(at)}.`, "Upload")) return job(args, `Publish ${what}: ${v.topic}`);
}
const carryOn = async (auto) => { await send("/api/limit", { id: S.id, auto, ch: S.ch, demo: S.demo }); toast(auto ? "It will continue by itself" : "It waits for you now"); await refresh(); };
const ACT = {
  new: () => openNew(),
  closeDialog: (b) => b.closest("dialog").close(),
  filter: (b) => { S.filter = b.dataset.v; draw(); },
  tab: (b) => { S.tab = b.dataset.v; draw(); $(`tab-${S.tab}`)?.focus({ preventScroll: true }); },
  log: (b) => { location.hash = `#/activity/${b.dataset.v}`; },
  copyLog: async () => { await navigator.clipboard.writeText(istLog(S.log.text)); toast("Log copied"); },
  stop: async (b) => { if (await ask("Stop this run?", "The step it's on starts over when you continue. Finished steps are kept.", "Stop it", true)) { await send(`/api/jobs/${b.dataset.v}/stop`, {}); await refresh(); } },
  file: async (b) => {
    const p = b.dataset.v, v = vid(), url = fileUrl(p, v?.track.steps.find((s) => s.name === "render")?.finishedAt);
    $("fileTitle").textContent = b.dataset.n; $("fileOpen").href = url;
    const body = $("fileBody");
    body.innerHTML = /\.png$/.test(p) ? `<img src="${url}" alt="${esc(b.dataset.n)}">` : /\.mp4$/.test(p) ? `<video controls preload="metadata" src="${url}"></video>` : '<p class="muted">Loading…</p>';
    $("fileDlg").showModal();
    if (/\.(png|mp4)$/.test(p)) return;
    const r = await fetch(url), text = await r.text();
    body.innerHTML = !r.ok ? '<p class="muted">Not found.</p>' : /\.md$/.test(p) ? `<div class="md">${md(text)}</div>` : `<div class="md"><pre>${esc(text)}</pre></div>`;
  },
  folder: () => openThing("folder", S.id),
  open: (b) => openThing(b.dataset.v),
  approve: () => job(["approve", S.id, ...keepBack()], `Approve: ${vid().topic}`),
  override: () => { const r = $("overrideReason").value.trim(); if (!r) throw new Error("Write the reason first"); return job(["approve", S.id, "--override", r, ...keepBack()], `Approve anyway: ${vid().topic}`); },
  run: () => job(["run", S.id], `Continue: ${vid().topic}`),
  holdOn: () => hold(true), holdOff: () => hold(false),
  shortsOn: () => switchShorts(true), shortsOff: () => switchShorts(false),
  shortsMake: () => { S.tab = "now"; return job(["shorts", S.id, ...($("shortsUp") && !$("shortsUp").checked ? ["--no-upload"] : [])], `Shorts: ${vid().topic}`); },
  shortsAgain: () => { const n = noted("shortsNote"), v = vid(); S.tab = "now"; return job(["shorts", S.id, "--again", ...n, ...(v.held ? ["--no-upload"] : [])], `New Shorts: ${v.topic}`); },
  askYouTube: async () => { S.o.youtube = { ...S.o.youtube, state: "asking" }; draw(); await send("/api/youtube", {}); await refresh(); },
  autoOff: () => carryOn(false), autoOn: () => carryOn(true),
  edit: async () => { $("scriptText").value = (await api(`/api/script?${qs()}&id=${encodeURIComponent(S.id)}`)).text; $("scriptDlg").showModal(); },
  scriptSave: async () => { await saveScript(); toast("Saved"); },
  scriptApprove: async () => { await saveScript(); $("scriptDlg").close(); await job(["approve", S.id], `Approve: ${vid().topic}`); },
  useIssues: () => {
    const list = S.detail.issues.filter((i) => i.severity === "block").map((i) => `- ${i.paragraph ?? "script"}: ${i.type.replace(/_/g, " ")}: ${i.detail}`).join("\n");
    const box = $("rewriteNote");
    box.value = `${box.value.trim() ? `${box.value.trim()}\n` : ""}Fix only these, and leave the rest as it is:\n${list}`;
    box.focus();
  },
  rewrite: () => { const n = noted("rewriteNote"); if (!n.length) throw new Error("Write the note first"); return job(["rerun", S.id, "--from", "script", ...n], `Rewrite: ${vid().topic}`); },
  rerunHere: () => { const s = vid().current.stage; return job(["rerun", S.id, "--from", s, ...noted("stageNote")], `Redo ${label(s)}: ${vid().topic}`); },
  redo: async () => {
    const s = $("redoStage").value, n = noted("redoNote"), names = vid().track.steps.map((x) => x.name), again = names.slice(names.indexOf(s)).filter((x) => YOURS.includes(x)).map((x) => label(x).replace(/^Your /, ""));
    if (await ask(`Redo from ${label(s)}?`, `That step and everything after it run again.${again.length ? ` You'll be asked again for: ${again.join(", ")}.` : ""}`, "Redo")) { S.tab = "now"; return job(["rerun", S.id, "--from", s, ...n], `Redo from ${label(s)}: ${vid().topic}`); }
  },
  retake: () => { const ps = [...document.querySelectorAll(".retake:checked")].map((c) => c.value); if (!ps.length) throw new Error("Tick at least one paragraph"); S.tab = "now"; return job(["retake", S.id, ...ps], `Re-voice ${ps.join(", ")}: ${vid().topic}`); },
  addPicture: async (b) => {
    const shot = b.dataset.v;
    const f = $(`pic-${shot}`).files[0], from = $(`from-${shot}`).value;
    if (!f) throw new Error("Choose a file first");
    if (!from) throw new Error("Say where it came from: its licence is kept with it");
    toast("Copying the file…");
    const r = await fetch(`/api/picture?${qs()}&id=${encodeURIComponent(S.id)}&shot=${encodeURIComponent(shot)}&from=${from}&ext=${encodeURIComponent(f.name.split(".").pop().toLowerCase())}`, { method: "POST", body: f, headers: { "X-UI-Token": TOKEN } });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    toast(`Added as ${j.file}`);
    await loadDetail();
    draw();
  },
  usePictures: () => job(["rerun", S.id, "--from", "assets"], `Your pictures: ${vid().topic}`),
  upload: async () => job(["voice-file", S.id, await upload("recFile")], `Your recording: ${vid().topic}`),
  earthUpload: async () => { const shot = $("earthShot").value; return job(["earth", S.id, shot, await upload("earthFile", "mp4")], `Google Earth shot: ${vid().topic}`); },
  earthPath: () => { const p = $("earthPath").value.trim().replace(/^"|"$/g, ""); if (!p) throw new Error("Paste the folder's path first"); return job(["earth", S.id, $("earthShot").value, p], `Google Earth shot: ${vid().topic}`); },
  earthLogin: () => job(["earth-login"], "Sign in to Google Earth Studio"),
  earthSkip: () => job(["earth", S.id, "--skip"], `Free pictures for the zooms: ${vid().topic}`),
  moveFilm: () => move(null), moveShort: (b) => move(Number(b.dataset.v)),
  pubCheck: (b) => job(["publish-check", ...(b.dataset.v ? [b.dataset.v] : [])], "Check with YouTube"),
  pubDry: () => publish(null, true), pubReal: () => publish(null, false), shortDry: (b) => publish(Number(b.dataset.v), true), shortReal: (b) => publish(Number(b.dataset.v), false),
  analytics: () => job(["analytics", S.id], `Analytics: ${vid().topic}`, showLog),
  golden: () => job(["golden", "add", S.id], `Golden set: ${vid().topic}`, showLog),
  appeal: () => job(["appeal-kit", S.id], `Appeal kit: ${vid().topic}`, showLog),
  scout: () => job(["scout", ...$("seeds").value.split("\n").map((s) => s.trim()).filter(Boolean).flatMap((s) => ["--seed", s])], "Find topics", showLog),
  pick: (b) => openNew({ date: b.dataset.date, n: b.dataset.n, q: b.dataset.q }),
  memo: () => job(["memo"], "Weekly memo", showLog), dashboard: () => job(["dashboard"], "Dashboard", showLog), analyticsAll: () => job(["analytics"], "Analytics (all videos)", showLog), goldenList: () => job(["golden"], "Golden set", showLog), drift: () => job(["drift"], "Tutorial check", showLog),
  jump: (b) => jump(b.dataset.v),
  doctor: () => job(["doctor"], "Health check", real), youtube: (b) => job(["youtube-auth"], `Sign in to YouTube${b.dataset.v === "tut" ? " (tutorial channel)" : ""}`, { scope: { ch: b.dataset.v || "doc", demo: false }, show: true }),
  showKey: (b) => { const i = $(b.dataset.v), show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; },
  saveLlm: async () => { await send("/api/llm", { choice: picked("llm") }); toast("Saved. New videos use this AI."); await loadSetup(); await refresh(); draw(); },
  saveSettings: async () => {
    const limit = Number($("sLimit").value);
    if (!(limit >= 1 && limit <= 200)) throw new Error("The spending limit must be between $1 and $200");
    await send("/api/settings", { music: $("sMusic").value, musicWhere: $("sWhere").value, musicUnderLu: Number($("sLevel").value), sfx: $("sSfx").checked, perVideoUsd: limit });
    toast("Saved"); await loadSetup(); draw();
  },
  saveSlots: async () => {
    const old = S.setup.settings, slots = {};
    for (const k of slotKeys(old)) {
      const time = $(`${k}Time`).value.slice(0, 5);
      if (!time) throw new Error("Fill in every time");
      const at = newYorkSlot($(`${k}Day`).value, time, { day: old[`${k}Day`], time: old[`${k}Time`] });
      if (k !== "video" && Object.keys(slots).some((x) => /^short\dDay$/.test(x) && slots[x] === at.day && slots[x.replace("Day", "Time")] === at.time)) throw new Error("Give each Short its own day or time");
      slots[`${k}Day`] = at.day; slots[`${k}Time`] = at.time;
    }
    await send("/api/settings", { autoUpload: $("sAuto").checked, finalCheck: $("sFinal").checked ? "manual" : "auto", scriptCheck: $("sScript").checked ? "manual" : "auto", ...slots });
    toast("Saved"); await loadSetup(); await refresh();
  },
  design: () => { const desc = $("vDesc").value.trim(), t = $("vText").value.trim(); if (!desc) throw new Error("Describe the voice first"); if (t && (t.length < 100 || t.length > 1000)) throw new Error(`The sample text must be 100 to 1,000 characters (it's ${t.length})`); return job(["voice-design", desc, ...(t ? ["--text", t] : [])], "Design narrator voices", real); },
  keepVoice: () => job(["voice-design", "--save", $("vPick").value, "--name", $("vName").value.trim() || "Channel narrator"], "Keep narrator voice", real),
  toolLogin: () => { const n = $("tName").value.trim(), u = $("tUrl").value.trim(); if (!n || !/^https?:\/\//.test(u)) throw new Error("Give the tool's name and its login page address"); return job(["browser-login", n, u], `Sign in: ${n}`, { scope: { ch: "tut", demo: false }, show: true }); },
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  // One press, one job: a slow answer must not start it twice.
  if (b._busy) return;
  b._busy = true;
  try { await ACT[b.dataset.act](b); } catch (x) { toast(x.message, true); } finally { b._busy = false; }
});
document.addEventListener("input", (e) => {
  if (e.target.tagName === "SELECT") e.target._touched = true;
  if (e.target.name === "nKind") $("nCountRow").hidden = e.target.value !== "shorts";
  if (e.target.id === "find") { S.find = e.target.value; videos(); }
  if (e.target.id === "pubAt" || e.target.id.startsWith("shortAt-")) newYorkNotes();
});
document.addEventListener("keydown", (e) => {
  if (e.target.getAttribute?.("role") !== "tab" || !/^Arrow(Left|Right)$/.test(e.key)) return;
  const tabs = [...e.target.parentElement.children], to = tabs[(tabs.indexOf(e.target) + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
  to.click();
});
document.addEventListener("submit", async (e) => {
  const k = e.target.dataset.key;
  if (!k) return;
  e.preventDefault();
  const i = $(k), err = $(`${k}-err`);
  err.hidden = true;
  try {
    if (!i.value.trim()) throw new Error("Paste the key first");
    await send("/api/keys", { name: k, value: i.value });
    i.value = "";
    toast("Key saved");
    await loadSetup(); draw();
  } catch (x) { err.textContent = x.message; err.hidden = false; i.focus(); }
});

// ---------- screens ----------
const VIEWS = {
  overview: { name: "Overview", draw: overview, html: '<div class="head" id="oHead"></div><div class="cols"><div><section id="oNowSec" hidden><h2>Happening now</h2><div id="oNow"></div></section><section><h2>Your turn</h2><div id="oYou"></div></section><section id="oAllSec"><h2>Videos</h2><div id="oAll"></div></section></div><div id="oSide"></div></div>' },
  videos: { name: "Videos", draw: videos, html: '<div class="head"><h1>Videos</h1><button class="btn primary" data-act="new">New video</button></div><div class="row between" style="margin-bottom:14px"><div class="seg" id="vFilters" role="group" aria-label="Show" style="overflow:auto"></div><input type="search" id="find" placeholder="Search topics" aria-label="Search topics"></div><div id="vList"></div>' },
  topics: { name: "Topics", draw: topics, load: loadWeekly, html: '<div class="head"><div><h1>Topics and reports</h1><p class="muted">What to make next, and how the last ones did.</p></div></div><div id="tBody"></div>' },
  activity: { name: "Activity", draw: activity, html: '<div class="head"><div><h1>Activity</h1><p class="muted">Everything you started, with its log.</p></div></div><div class="act"><div class="jobs" id="aJobs" data-scroll="jobs"></div><div class="logbox"><div class="row" id="aHead"></div><pre class="log" id="log" tabindex="0" aria-label="Log"></pre></div></div>' },
  setup: { name: "Setup", draw: setup, load: loadSetup, html: '<div class="head"><h1>Setup</h1></div><div class="setup" id="sBody"></div>' },
  video: { draw: video, load: loadDetail, html: '<div class="head" id="dHead"></div><div id="dRail"></div><div class="cols"><div><div class="tabs" id="dTabs" role="tablist"></div><div id="dLive"></div><div id="dBody" role="tabpanel"></div><div class="logbox tab-log" id="dLog" hidden><div class="row" id="dLogHead"></div><pre class="log" id="log" tabindex="0" aria-label="Log"></pre></div></div><div id="dSteps"></div></div>' },
};
async function loadDetail() {
  const id = S.id;
  try { const d = await api(`/api/video?${qs()}&id=${encodeURIComponent(id)}`); if (S.id === id) S.detail = d; }
  catch (e) { if (S.id === id) { toast(e.message, true); location.hash = "#/videos"; } }
}
function draw() {
  if (!S.o) return;
  const o = S.o, you = o.videos.filter((v) => v.next.who === "you").length, busy = o.jobs.filter((j) => j.status === "running").length;
  put($("nav"), Object.entries(VIEWS).filter(([, v]) => v.name).map(([k, v]) => `<a href="#/${k}" ${S.view === k || (k === "videos" && S.view === "video") ? 'aria-current="page"' : ""}>${ICON[k]}${v.name}${k === "videos" && you ? `<span class="n" title="${you} need you">${you}</span>` : ""}${k === "activity" && busy ? `<span class="n run" title="${busy} running">${busy}</span>` : ""}</a>`).join(""));
  const now = o.videos.find((v) => v.running);
  put($("sideNow"), now && S.view !== "overview" && S.id !== now.id ? `<a class="mini" href="#/video/${encodeURIComponent(now.id)}"><b>${esc(now.next.title)}</b><div class="bar"><i style="width:${Math.round((now.track.progress ?? now.track.done) * 100)}%"></i></div><span class="muted">${esc(etaLine(now) || now.topic)}</span></a>` : "");
  for (const b of $("channel").children) {
    b.setAttribute("aria-pressed", String(b.dataset.ch === S.ch));
    const dot = b.dataset.ch !== S.ch && (o.other.working || o.other.you) ? `<i class="${o.other.you ? "" : "run"}" title="${o.other.you ? `${o.other.you} need you` : "Working"}"></i>` : "";
    put(b, (b.dataset.ch === "tut" ? "Tutorials" : "Documentaries") + dot);
  }
  $("demoBanner").hidden = !S.demo;
  const head = you ? `(${you}) ` : now?.track.progress != null ? `${Math.round(now.track.progress * 100)}% ` : now ? "Working: " : "";
  document.title = `${head}${S.view === "video" ? (vid()?.topic ?? "Video") : VIEWS[S.view].name} · Halfpenny`;
  VIEWS[S.view].draw();
}
async function go() {
  const [view, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  const v = VIEWS[view] ? view : "overview", id = rest.length ? decodeURIComponent(rest.join("/")) : null;
  const same = S.view === v && (v !== "video" || S.id === id);
  if (v === "video" && !same) { S.tab = "now"; S.detail = null; }
  S.view = v; S.id = id;
  if (!same) { $("page").innerHTML = VIEWS[v].html; scrollTo(0, 0); if (go.ran) $("main").focus({ preventScroll: true }); if (v === "videos") $("find").value = S.find; }
  go.ran = true;
  draw();
  if (!same && VIEWS[v].load) { await VIEWS[v].load(); draw(); }
  if (v === "setup" && id) jump(id);
}

// ---------- staying up to date ----------
/** Tells you when something changed hands: the pipeline stopped and it's your turn, or it finished. */
function notice(o) {
  const now = Object.fromEntries(o.videos.map((v) => [v.id, v]));
  if (S.before) for (const v of o.videos) {
    if (!S.before[v.id]?.running || v.running) continue;
    const title = bad(v) ? `${v.current.status === "failed" ? "Failed" : "Stopped"} at ${label(v.current.stage)}` : v.next.title;
    $("say").textContent = `${title}: ${v.topic}`;
    toast(`${title}: ${v.topic}`, bad(v));
    if ($("alerts").checked && Notification.permission === "granted") { const n = new Notification(title, { body: v.topic, tag: v.id }); n.onclick = () => { window.focus(); location.hash = `#/video/${encodeURIComponent(v.id)}`; }; }
  }
  S.before = now;
}
async function refresh() {
  const asked = qs();
  try {
    const o = await api(`/api/overview?${asked}`);
    if (asked !== qs()) return;
    $("offline").hidden = true;
    S.o = o;
  } catch { $("offline").hidden = false; return; }
  const o = S.o;
  notice(o);
  const made = S.pendingNew && o.jobs.find((j) => j.id === S.pendingNew);
  if (made?.videoId && o.videos.some((v) => v.id === made.videoId)) { S.pendingNew = null; location.hash = `#/video/${encodeURIComponent(made.videoId)}`; }
  else if (made && made.status !== "running") { S.pendingNew = null; location.hash = `#/activity/${made.id}`; }
  // The heavier parts are fetched again only when something they show has changed.
  const v = S.view === "video" ? vid() : null;
  const sig = v ? `${v.id}|${v.running}|${v.cost}|` + v.track.steps.map((s) => s.status + s.finishedAt + (s.limit?.auto ?? "")).join() : S.view + o.jobs.map((j) => j.id + j.status).join();
  if (sig !== S.detailSig) { const first = !S.detailSig; S.detailSig = sig; if (!first && VIEWS[S.view]?.load) await VIEWS[S.view].load(); if (!first && S.view !== "setup") loadSetup(); }
  if (S.view) draw();
}
async function loop() { await refresh(); setTimeout(loop, document.hidden ? 5000 : 2000); }
setInterval(() => { if ($("log") && !$("log").closest("[hidden]") && !S.log.over) pollLog(); }, 1000);
addEventListener("hashchange", go);
addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

function rescope() {
  S.o = null; S.detail = null; S.weekly = null; S.before = null; S.detailSig = "";
  if (S.view === "video") location.hash = "#/videos";
  $("page").innerHTML = VIEWS[S.view].html;
  refresh().then(async () => { if (VIEWS[S.view].load) { await VIEWS[S.view].load(); draw(); } });
}
$("channel").onclick = (e) => { const ch = e.target.closest("button")?.dataset.ch; if (ch && ch !== S.ch) { S.ch = ch; store.set("ch", ch); rescope(); } };
$("demo").checked = S.demo;
$("demo").onchange = () => { S.demo = $("demo").checked; store.set("demo", S.demo ? "1" : "0"); rescope(); };
$("alerts").checked = store.get("alerts") === "1" && "Notification" in window && Notification.permission === "granted";
$("alerts").onchange = async () => {
  const on = $("alerts").checked && "Notification" in window && (await Notification.requestPermission()) === "granted";
  if ($("alerts").checked && !on) toast("Your browser blocks notifications for this page. Allow them in its site settings.", true);
  $("alerts").checked = on;
  store.set("alerts", on ? "1" : "0");
};

go();
loadSetup().then(draw);
loop();
