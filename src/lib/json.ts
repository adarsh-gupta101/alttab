/** Parse JSON and turn engine errors into "line X, column Y" messages. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(describeJsonError(text, e as Error));
  }
}

/** Tiny strict JSON scanner used only to find where parsing fails (V8 often omits the position). */
function locateJsonError(s: string): { pos: number; msg: string } | null {
  let i = 0;
  const fail = (msg: string): never => {
    throw { pos: i, msg };
  };
  const ws = () => {
    while (i < s.length && " \t\n\r".includes(s[i])) i++;
  };
  const value = (): void => {
    ws();
    const c = s[i];
    if (c === "{") {
      i++;
      ws();
      if (s[i] === "}") return void i++;
      for (;;) {
        ws();
        if (s[i] !== '"') fail(s[i] === "}" ? "Trailing comma before }" : "Expected a double-quoted property name");
        str();
        ws();
        if (s[i] !== ":") fail("Expected ':' after property name");
        i++;
        value();
        ws();
        if (s[i] === ",") { i++; continue; }
        if (s[i] === "}") return void i++;
        fail("Expected ',' or '}' after property value");
      }
    } else if (c === "[") {
      i++;
      ws();
      if (s[i] === "]") return void i++;
      for (;;) {
        ws();
        if (s[i] === "]") fail("Trailing comma before ]");
        value();
        ws();
        if (s[i] === ",") { i++; continue; }
        if (s[i] === "]") return void i++;
        fail("Expected ',' or ']' after array item");
      }
    } else if (c === '"') str();
    else if (c === "-" || (c >= "0" && c <= "9")) {
      const m = s.slice(i).match(/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/);
      if (!m) fail("Invalid number");
      i += m![0].length;
    } else if (s.startsWith("true", i)) i += 4;
    else if (s.startsWith("false", i)) i += 5;
    else if (s.startsWith("null", i)) i += 4;
    else if (i >= s.length) fail("Unexpected end of input");
    else fail(c === "'" ? "Strings must use double quotes" : `Unexpected character '${c}'`);
  };
  const str = () => {
    i++;
    while (i < s.length && s[i] !== '"') {
      if (s[i] === "\\") i++;
      else if (s[i] === "\n") fail("Unterminated string (raw newline inside a string)");
      i++;
    }
    if (i >= s.length) fail("Unterminated string");
    i++;
  };
  try {
    value();
    ws();
    if (i < s.length) fail("Unexpected content after the JSON value");
    return null;
  } catch (e) {
    return e as { pos: number; msg: string };
  }
}

export function describeJsonError(text: string, e: Error): string {
  let msg = e.message;
  let pos: number | undefined;
  const m1 = msg.match(/position (\d+)/);
  if (m1) pos = Number(m1[1]);
  if (pos === undefined && !/line \d+ column \d+/.test(msg)) {
    const found = locateJsonError(text);
    if (found) {
      pos = found.pos;
      msg = found.msg;
    }
  }
  const m2 = msg.match(/line (\d+) column (\d+)/);
  let line: number, col: number;
  if (m2) {
    line = Number(m2[1]);
    col = Number(m2[2]);
  } else if (pos !== undefined) {
    const before = text.slice(0, pos);
    line = before.split("\n").length;
    col = pos - before.lastIndexOf("\n");
  } else {
    return msg;
  }
  const lineText = text.split("\n")[line - 1] ?? "";
  const clean = msg.replace(/\s*(in JSON )?at position \d+.*$/, "").replace(/^JSON\.parse: /, "");
  return `Line ${line}, column ${col}: ${clean}\n${lineText.slice(Math.max(0, col - 40), col + 40)}`;
}

export function sortKeysDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeysDeep);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as object)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => [k, sortKeysDeep((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

/** Flatten nested objects into dotted keys: {a:{b:1}} → {"a.b":1}. Arrays become a.0, a.1… */
export function flatten(obj: unknown, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (obj && typeof obj === "object" && !(Array.isArray(obj) && obj.length === 0)) {
    for (const [k, v] of Object.entries(obj as object)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && Object.keys(v).length) flatten(v, key, out);
      else out[key] = v && typeof v === "object" ? JSON.stringify(v) : v;
    }
  } else if (prefix) out[prefix] = obj;
  return out;
}

export function unflatten(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [path, v] of Object.entries(row)) {
    const parts = path.split(".");
    let cur: Record<string, unknown> = out;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) cur[p] = v;
      else {
        if (typeof cur[p] !== "object" || cur[p] === null) cur[p] = /^\d+$/.test(parts[i + 1]) ? [] : {};
        cur = cur[p] as Record<string, unknown>;
      }
    });
  }
  return out;
}
