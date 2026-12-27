// Ranking things blind: they are dealt into mixed groups, several times in different company, and a model
// orders each group without knowing whose is whose. Asked this way about real videos it puts the more
// watched one first clearly more often than chance (research_notes/"YouTube discovery").
import { log } from "./log";
import { stopsTheRun } from "./llm-call";

/**
 * Each item's average place, from 0 (last) to 1 (first); null where no usable answer came. `ask` gets the
 * indexes of one group and returns their order as numbers from 1. With `orders`, those are the groups, as given.
 */
export async function blindRank(count: number, ask: (group: number[], call: number) => Promise<number[]>, opts: { rounds: number; group: number; seed?: number; what: string; orders?: number[][] }): Promise<(number | null)[]> {
  let state = opts.seed ?? 7;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const places = Array.from({ length: count }, (): number[] => []);
  const groups: number[][] = [];
  if (opts.orders) groups.push(...opts.orders);
  for (let round = 0; !opts.orders && round < opts.rounds; round++) {
    const order = places.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const n = Math.max(1, Math.round(order.length / opts.group));
    // Dealt out like cards, so that no group is much smaller than the others.
    groups.push(...Array.from({ length: n }, (_, g) => order.filter((_, i) => i % n === g)).filter((g) => g.length > 1));
  }
  await Promise.all(
    groups.map(async (g, i) => {
      try {
        const valid = [...new Set(await ask(g, i + 1))].filter((k) => k >= 1 && k <= g.length);
        if (valid.length < g.length * 0.9) return;
        valid.forEach((k, at) => places[g[k - 1]!]!.push(1 - at / (valid.length - 1)));
      } catch (e) {
        if (stopsTheRun(e)) throw e;
        log.warn(`${opts.what}: a round was lost (${(e as Error).message.slice(0, 120)})`);
      }
    }),
  );
  return places.map((p) => (p.length ? p.reduce((a, b) => a + b, 0) / p.length : null));
}

/** How many of the real ones a place beats, in per cent; null with too few to say. */
export function beatsShare(place: number | null, real: (number | null)[]): number | null {
  const field = real.filter((p): p is number => p !== null);
  return place === null || field.length < 10 ? null : Math.round((100 * field.filter((p) => p < place).length) / field.length);
}
