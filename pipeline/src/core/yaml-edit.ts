// Edits one value in a YAML file and leaves every other byte alone (comments, alignment, line
// endings). The yaml library's own toString() reformats the whole file, which is unkind to a
// hand-kept config.yaml.
import { parseDocument, type Node } from "yaml";

type Scalar = string | number | boolean | null;
export type YamlValue = Scalar | Record<string, Scalar>;

function renderScalar(v: Scalar): string {
  if (typeof v === "string") {
    const plain = /^[A-Za-z][A-Za-z0-9_.\/-]*$/.test(v) && !/^(true|false|null|yes|no|on|off|~)$/i.test(v);
    return plain ? v : JSON.stringify(v);
  }
  return v === null ? "null" : String(v);
}

function render(v: YamlValue): string {
  if (v !== null && typeof v === "object") return `{ ${Object.entries(v).map(([k, x]) => `${k}: ${renderScalar(x)}`).join(", ")} }`;
  return renderScalar(v);
}

/** Sets the value at keyPath, which must already exist, by replacing only its text. */
export function setYamlValue(text: string, keyPath: string[], value: YamlValue): string {
  const doc = parseDocument(text);
  const node = doc.getIn(keyPath, true) as Node | undefined;
  if (!node?.range) throw new Error(`config has no ${keyPath.join(".")} to change`);
  const [start, end] = node.range;
  return text.slice(0, start) + render(value) + text.slice(end);
}

/** Reads a plain value (scalars and flat maps). */
export function getYamlValue(text: string, keyPath: string[]): unknown {
  let o: unknown = parseDocument(text).toJS();
  for (const k of keyPath) o = o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined;
  return o;
}
