/** A stable number from a string, for seeding. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h) % 2147483647 || 1;
}

/** A deterministic value in [0, 1) for a key. */
export const rand = (key: string) => (seedOf(key) % 10000) / 10000;
