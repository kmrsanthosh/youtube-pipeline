// Where things go when several of them share a frame, and how big a figure can be. Plain arithmetic,
// so the tests can check that nothing overlaps without drawing anything.

/** The lowest line for a shot's own words: under it is the source, which leans a little when stamped. */
export const FLOOR = 940;

/** Width of a figure in ems, in the serif: an M or a % is nearly twice as wide as a full stop is narrow. */
export const em = (s: string) => [...s].reduce((n, c) => n + (/[%MW]/.test(c) ? 1 : /[.,:' ]/.test(c) ? 0.27 : /[A-Z×−+]/.test(c) ? 0.72 : /[\d$£€¥₹¢]/.test(c) ? 0.6 : 0.5), 0);

/** The largest size, up to `max`, at which the text fits the width. */
export const fit = (text: string, max: number, width: number, per = 0.55) => Math.min(max, width / Math.max(1, text.length * per, em(text)));

/** Lines a label takes at a size, in the sans. */
export function lines(text: string, size: number, width: number): number {
  let n = 1;
  let at = 0;
  for (const word of text.split(/\s+/)) {
    const w = word.length * size * 0.55;
    if (at && at + size * 0.27 + w > width) {
      n++;
      at = w;
    } else at += (at ? size * 0.27 : 0) + w;
  }
  return n;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Link {
  from: number;
  to: number;
}

/** Where a straight line between two cards leaves the first and reaches the second. */
export function edge(a: Box, b: Box, gap = 22) {
  const p = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const q = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const k = Math.min((a.w / 2 + gap) / Math.max(1e-6, Math.abs(dx)), (a.h / 2 + gap) / Math.max(1e-6, Math.abs(dy)));
  return { x1: p.x + dx * k, y1: p.y + dy * k, x2: q.x - dx * k, y2: q.y - dy * k };
}

/** How many times an arrow runs over a card it has nothing to do with. */
export function crossings(boxes: Box[], links: Link[], pad = 14): number {
  let n = 0;
  for (const l of links) {
    const e = edge(boxes[l.from]!, boxes[l.to]!);
    boxes.forEach((b, i) => {
      if (i === l.from || i === l.to) return;
      for (let t = 0; t <= 1; t += 0.02) {
        const [x, y] = [e.x1 + (e.x2 - e.x1) * t, e.y1 + (e.y2 - e.y1) * t];
        if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) {
          n++;
          return;
        }
      }
    });
  }
  return n;
}

/** Each card's step along the arrows, or null when they go round in a circle. */
function levels(n: number, links: Link[]): number[] | null {
  const at = Array.from({ length: n }, () => 0);
  for (let round = 0; round <= n; round++) {
    let moved = false;
    for (const l of links) {
      if (at[l.to]! <= at[l.from]!) {
        at[l.to] = at[l.from]! + 1;
        moved = true;
      }
    }
    if (!moved) return at;
  }
  return null;
}

/** A row, a ring or columns: the first arrangement whose arrows miss every other card, or else the best of them. */
export function flowLayout(n: number, links: Link[], heading: boolean): Box[] {
  const down = heading ? 40 : 0;
  const row = (): Box[] => {
    const w = n <= 3 ? 390 : 320;
    const h = n <= 3 ? 290 : 250;
    const span = 1920 - 330 - w;
    return Array.from({ length: n }, (_, i) => ({ x: 165 + (n === 1 ? span / 2 : (i * span) / (n - 1)), y: 390 + down + (i % 2 ? 84 : -54), w, h }));
  };
  const ring = (): Box[] => {
    const cols = Math.ceil(n / 2);
    return Array.from({ length: n }, (_, i) => {
      const second = i >= cols;
      const inRow = second ? n - cols : cols;
      return { x: 190 + (inRow === 1 ? 595 : ((second ? n - 1 - i : i) * (1920 - 380 - 370)) / (inRow - 1)), y: 230 + down + (second ? 370 : 0), w: 370, h: 250 };
    });
  };
  const columns = (): Box[] | null => {
    const at = levels(n, links);
    if (!at) return null;
    const steps = Math.max(...at) + 1;
    const w = steps <= 3 ? 400 : 320;
    const inset = steps === 2 ? 290 : 165;
    const [top, foot] = [heading ? 225 : 100, FLOOR - 25];
    return at.map((s, i) => {
      const mates = at.flatMap((x, k) => (x === s ? [k] : []));
      const gap = mates.length > 3 ? 26 : 38;
      const h = Math.min(mates.length === 1 ? 290 : 250, (foot - top - gap * (mates.length - 1)) / mates.length);
      const all = mates.length * h + (mates.length - 1) * gap;
      return { x: steps === 1 ? 960 - w / 2 : inset + (s * (1920 - 2 * inset - w)) / (steps - 1), y: (top + foot) / 2 - all / 2 + mates.indexOf(i) * (h + gap), w, h };
    });
  };
  const ways = (n <= 4 ? [row(), columns(), n > 2 ? ring() : null] : [ring(), columns()]).filter((x) => x !== null);
  return ways.map((b) => ({ b, bad: crossings(b, links) })).reduce((a, c) => (c.bad < a.bad ? c : a)).b;
}
