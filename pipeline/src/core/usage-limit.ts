// What happens when a subscription's usage limit runs out in the middle of a film: the message is
// recognised, the time it resets is worked out, and the panel carries on after that.
import { z } from "zod";
import { offsetMs } from "./schedule";

/** Kept with the stage it stopped. */
export const LimitSchema = z.object({
  by: z.enum(["Claude", "OpenAI"]),
  /** The provider's own words. */
  said: z.string(),
  /** session: the 5-hour limit, back within hours. other: weekly, per-model or spending limits, which can take days. */
  kind: z.enum(["session", "other"]),
  /** Known for a session limit only. */
  resetsAt: z.string().nullable(),
  hitAt: z.string(),
  /** The run was only asked to go this far. */
  until: z.string().optional(),
  /** False once you say it should wait for you. */
  auto: z.boolean().default(true),
});
export type Limit = z.infer<typeof LimitSchema>;

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Clocks differ a little, so it waits a moment past the reset. */
const AFTER_RESET = 2 * MIN;
/** Never sooner than this after the limit was hit, so a wrong time can't make it knock again and again. */
const APART = 10 * MIN;

const CLAUDE = /^(?:you['’]ve (?:hit|reached) your\b.{0,40}\blimit|you['’]re out of (?:extra usage|usage credits)|(?:claude )?(?:ai )?usage limit reached)/i;

/** True for a message that is a limit notice, and not an answer that happens to mention one. */
export const isClaudeLimit = (text: string) => text.trim().length < 400 && CLAUDE.test(text.trim());

/** "resets 1:30am (Asia/Kolkata)" as a moment. Null when it can't be the reset of a 5-hour limit. */
export function sessionReset(text: string, now = Date.now()): string | null {
  const m = /resets\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?(?:\s*\(([^)]+)\))?/i.exec(text);
  if (!m) return null;
  const hour = (Number(m[1]) % 12) + (m[3]!.toLowerCase() === "p" ? 12 : 0);
  const zone = m[4]?.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const local = new Date(now + offsetMs(now, zone));
    const at = [-1, 0, 1].map((day) => {
      const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + day, hour, Number(m[2] ?? 0));
      return wall - offsetMs(wall - offsetMs(wall, zone), zone);
    });
    // Ahead, but no further than the limit is long; or only just past.
    const found = at.find((t) => t > now && t - now <= 5 * HOUR + 10 * MIN) ?? at.find((t) => t <= now && now - t <= HOUR);
    return found === undefined ? null : new Date(found).toISOString();
  } catch {
    return null; // a time zone this computer doesn't know
  }
}

export function readLimit(by: Limit["by"], said: string, now = Date.now()): Limit {
  // A dated reset ("resets Dec 28, 4am"), or a limit by the week, by model or in money, isn't back tonight.
  const session = by === "Claude" && /\byour (?:(?:5|five)[- ]hour |session |usage )?limit\b/i.test(said) && !/week|month/i.test(said);
  const resetsAt = session ? sessionReset(said, now) : null;
  return { by, said: said.trim(), kind: resetsAt ? "session" : "other", resetsAt, hitAt: new Date(now).toISOString(), auto: true };
}

/** When the panel carries on by itself, in ms; null when it waits for you. */
export function continuesAt(l: Limit): number | null {
  if (!l.auto || l.kind !== "session" || !l.resetsAt) return null;
  return Math.max(Date.parse(l.resetsAt) + AFTER_RESET, Date.parse(l.hitAt) + APART);
}

/** The step a limit stopped, if one did. */
export function pausedStep(stages: Record<string, { limit?: Limit | undefined }>): { stage: string; limit: Limit } | null {
  for (const [stage, s] of Object.entries(stages)) if (s.limit) return { stage, limit: s.limit };
  return null;
}

/** The CLI's exit code for a run that a usage limit paused, so the panel doesn't call it a failure. */
export const PAUSED_EXIT = 75;
