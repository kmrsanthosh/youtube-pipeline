// Stands in for `claude -p` in tests: records what it was sent and answers in the format it was asked for.
const fs = require("node:fs");
const args = process.argv.slice(2);
let stdin = "";
process.stdin.on("data", (d) => (stdin += d));
process.stdin.on("end", () => {
  const get = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
  const files = [...stdin.matchAll(/\[Image: (.+?) — open it/g)].map((m) => fs.existsSync(m[1]));
  fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify({ args, stdin, files, system: fs.readFileSync(get("--system-prompt-file"), "utf8"), noCache: process.env.DISABLE_PROMPT_CACHING ?? null, ttl: process.env.CLAUDE_CODE_PROMPT_CACHE_TTL ?? null }) + "\n");
  const fail = process.env.FAKE_CLAUDE_FAIL;
  const result = { type: "result", subtype: "success", is_error: Boolean(fail), result: fail ?? "Fees: £3bn.", total_cost_usd: 0.01, usage: { input_tokens: 10, output_tokens: 5 }, ...(get("--json-schema") && !fail ? { structured_output: { title: "Café £" } } : {}) };
  if (get("--output-format") === "stream-json") {
    console.log(JSON.stringify({ type: "system", subtype: "init" }));
    console.log(JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "{}" }] } }));
  }
  console.log(JSON.stringify(result));
  if (get("--output-format") === "stream-json") console.log(JSON.stringify({ type: "system", subtype: "done" }));
  process.exitCode = fail ? 1 : 0;
});
