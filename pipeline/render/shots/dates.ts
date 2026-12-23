const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2024-09" reads as a code on screen; "Sep 2024" reads as a date. Anything else is shown as written. */
export function displayDate(d: string): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(d.trim());
  if (!m) return d;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return d;
  return m[3] ? `${month} ${Number(m[3])}, ${m[1]}` : `${month} ${m[1]}`;
}

/** Sort key of an x label ("2019", "FY2021", "2021-Q3", "2024-09", "Q1 2020"), or null if it isn't a date. */
export function dateKey(x: string): number | null {
  const y = /(?:^|\D)((?:1[6-9]|20)\d{2})(?!\d)/.exec(x);
  if (!y) return null;
  const q = /Q([1-4])/i.exec(x);
  const m = /(?:1[6-9]|20)\d{2}-(\d{2})/.exec(x);
  return Number(y[1]) + (q ? (Number(q[1]) - 1) / 4 : m ? (Number(m[1]) - 1) / 12 : 0);
}
