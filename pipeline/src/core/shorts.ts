// Where a film's Shorts live. The first keeps the plain folder, so films made when there was only one still work.
export const MAX_SHORTS = 3;
export const SHORT_NUMBERS = Array.from({ length: MAX_SHORTS }, (_, i) => i + 1);

export const shortDir = (n: number) => (n === 1 ? "shorts" : `shorts/${n}`);
export const shortFile = (n: number) => `${shortDir(n)}/shorts.json`;
export const shortRecord = (n: number) => `${shortDir(n)}/publish.json`;

/** The numbers of the Shorts this film has. */
export const madeShorts = (store: { has: (rel: string) => boolean }): number[] => SHORT_NUMBERS.filter((n) => store.has(shortFile(n)));

/** "its Short Friday" or "its Shorts Tuesday and Friday". */
export const shortsText = (times: string[]) => (times.length === 1 ? `its Short ${times[0]}` : `its Shorts ${times.slice(0, -1).join(", ")} and ${times.at(-1)}`);
