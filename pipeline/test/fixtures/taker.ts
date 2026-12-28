// A process of its own that takes a turn: `node taker.ts <log> <ms> [times]`. Used by side-by-side.test.ts.
import fs from "node:fs";
import { inTurn, introduce } from "../../src/core/turns";

const [file, ms, times] = process.argv.slice(2) as [string, string, string?];
introduce(`film ${process.pid}`);
const say = (what: string) => fs.appendFileSync(file, `${what} ${process.pid}\n`);
for (let i = 0; i < Number(times ?? 1); i++)
  await inTurn("card", "the card", async () => {
    say("in");
    await new Promise((r) => setTimeout(r, Number(ms)));
    say("out");
  });
