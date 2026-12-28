// Stands in for `codex exec` in tests: records its arguments and answers like the real CLI's
// --json mode (JSONL events on stdout, final message in the -o file).
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("codex-cli 0.179.0 (fake)"); process.exit(0); }
let stdin = "";
process.stdin.on("data", (d) => (stdin += d));
process.stdin.on("end", () => {
  const get = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
  const configs = args.flatMap((a, i) => (args[i - 1] === "-c" ? [a] : []));
  const effort = (configs.find((c) => c.startsWith("model_reasoning_effort=")) || "").split("=")[1];
  const instrFile = (configs.find((c) => c.startsWith("model_instructions_file=")) || "").split("=").slice(1).join("=").replace(/^'|'$/g, "");
  const schemaFile = get("--output-schema");
  fs.appendFileSync(process.env.FAKE_CODEX_LOG, JSON.stringify({ args, stdin, system: fs.readFileSync(instrFile, "utf8"), schema: schemaFile ? JSON.parse(fs.readFileSync(schemaFile, "utf8")) : null }) + "\n");
  const ev = (o) => console.log(JSON.stringify(o));
  ev({ type: "thread.started", thread_id: "t1" });
  ev({ type: "turn.started" });
  if (process.env.FAKE_REFUSE_HIGH && effort !== '"medium"') {
    ev({ type: "error", message: `reasoning effort ${effort} is not supported for this model on your plan` });
    process.exit(1);
  }
  const busy = { type: "error", message: "Reconnecting... 1/5 (exceeded retry limit, last status: 429 Too Many Requests)" };
  if (process.env.FAKE_RECONNECT) ev(busy);
  if (fs.readFileSync(process.env.FAKE_CODEX_LOG, "utf8").trim().split("\n").length <= Number(process.env.FAKE_BUSY || 0)) {
    ev(busy);
    ev({ type: "turn.failed", error: { message: "exceeded retry limit, last status: 429 Too Many Requests" } });
    process.exit(1);
  }
  if (configs.includes('web_search="live"')) ev({ type: "item.completed", item: { id: "w", type: "web_search", query: "x" } });
  const answer = schemaFile ? JSON.stringify({ title: "Fees", note: null, items: ["a", "b"] }) : "Plain answer.";
  ev({ type: "item.completed", item: { id: "m", type: "agent_message", text: answer } });
  ev({ type: "turn.completed", usage: { input_tokens: 1200, cached_input_tokens: 1000, output_tokens: 300, reasoning_output_tokens: 120 } });
  fs.writeFileSync(get("-o"), answer);
});
