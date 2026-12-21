// A tiny, safe arithmetic evaluator for the computed insight. The model proposes the formula and
// its inputs (each tied to a claim or data point); code does the arithmetic.

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+(?:e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) throw new Error(`Bad number at ${i}`);
      out.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i))!;
      out.push({ t: "id", v: m[0] });
      i += m[0].length;
    } else if ("+-*/()".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
    } else {
      throw new Error(`Unexpected character "${c}" in expression`);
    }
  }
  return out;
}

export function evaluate(expression: string, vars: Record<string, number>): number {
  const toks = tokenize(expression);
  let pos = 0;
  const peek = () => toks[pos];
  const eat = (v?: string) => {
    const t = toks[pos++];
    if (!t || (v && t.v !== v)) throw new Error(`Expected ${v ?? "a value"} in "${expression}"`);
    return t;
  };

  function primary(): number {
    const t = peek();
    if (!t) throw new Error(`Unexpected end of "${expression}"`);
    if (t.t === "op" && t.v === "(") {
      eat("(");
      const v = sum();
      eat(")");
      return v;
    }
    if (t.t === "op" && t.v === "-") {
      eat("-");
      return -primary();
    }
    if (t.t === "num") {
      pos++;
      return t.v;
    }
    if (t.t === "id") {
      pos++;
      if (!(t.v in vars)) throw new Error(`Unknown input "${t.v}" in "${expression}"`);
      return vars[t.v]!;
    }
    throw new Error(`Unexpected "${t.v}" in "${expression}"`);
  }
  function product(): number {
    let v = primary();
    for (let t = peek(); t?.t === "op" && (t.v === "*" || t.v === "/"); t = peek()) {
      pos++;
      const r = primary();
      if (t.v === "/" && r === 0) throw new Error(`Division by zero in "${expression}"`);
      v = t.v === "*" ? v * r : v / r;
    }
    return v;
  }
  function sum(): number {
    let v = product();
    for (let t = peek(); t?.t === "op" && (t.v === "+" || t.v === "-"); t = peek()) {
      pos++;
      const r = product();
      v = t.v === "+" ? v + r : v - r;
    }
    return v;
  }

  const result = sum();
  if (pos !== toks.length) throw new Error(`Unexpected trailing input in "${expression}"`);
  if (!Number.isFinite(result)) throw new Error(`"${expression}" did not produce a finite number`);
  return result;
}
