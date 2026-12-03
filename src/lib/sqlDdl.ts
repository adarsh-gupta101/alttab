/* A forgiving CREATE TABLE parser shared by the SQL codegen, diff, ER and dialect tools. */

export interface Column {
  name: string;
  type: string; // as written, e.g. VARCHAR(255)
  base: string; // lower-cased base type, e.g. varchar
  args: string[];
  nullable: boolean;
  pk: boolean;
  unique: boolean;
  autoInc: boolean;
  default?: string;
  references?: { table: string; column: string };
  comment?: string;
}

export interface Table {
  name: string;
  columns: Column[];
  primaryKey: string[];
  foreignKeys: { columns: string[]; table: string; refColumns: string[] }[];
  indexes: { name?: string; columns: string[]; unique: boolean }[];
}

export const unquote = (s: string) => s.trim().replace(/^[`"[]|[`"\]]$/g, "");
const ident = String.raw`(?:` + "`[^`]+`" + String.raw`|"[^"]+"|\[[^\]]+\]|[\w$.]+)`;

/** Split on commas that are not inside parentheses or quotes. */
export function splitTop(s: string, sep = ","): string[] {
  const out: string[] = [];
  let depth = 0;
  let q: string | null = null;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      cur += c;
      if (c === q) q = null;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") q = c;
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === sep && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function stripComments(sql: string) {
  return sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/#[^\n]*/g, (m) => (/^#\s*\w+\s*=/.test(m) ? m : ""));
}

const cols = (s: string) => splitTop(s).map((c) => unquote(c.replace(/\s+(ASC|DESC)$/i, "")));

export function parseDdl(input: string): Table[] {
  const sql = stripComments(input);
  const tables: Table[] = [];
  const re = new RegExp(String.raw`create\s+(?:or\s+replace\s+)?(?:global\s+|local\s+)?(?:temporary\s+|temp\s+)?table\s+(?:if\s+not\s+exists\s+)?(${ident})\s*\(`, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql))) {
    let depth = 1;
    let i = re.lastIndex;
    while (i < sql.length && depth) {
      if (sql[i] === "(") depth++;
      else if (sql[i] === ")") depth--;
      i++;
    }
    const body = sql.slice(re.lastIndex, i - 1);
    const name = unquote(m[1]).split(".").pop()!.replace(/^[`"[]|[`"\]]$/g, "");
    const t: Table = { name, columns: [], primaryKey: [], foreignKeys: [], indexes: [] };
    for (const part of splitTop(body)) {
      let mm: RegExpMatchArray | null;
      const p = part.replace(/^constraint\s+\S+\s+/i, "");
      if ((mm = p.match(/^primary\s+key\s*\(([^)]+)\)/i))) t.primaryKey = cols(mm[1]);
      else if ((mm = p.match(/^foreign\s+key\s*\(([^)]+)\)\s*references\s+(\S+?)\s*\(([^)]+)\)/i))) t.foreignKeys.push({ columns: cols(mm[1]), table: unquote(mm[2]).split(".").pop()!, refColumns: cols(mm[3]) });
      else if ((mm = p.match(/^unique\s*(?:key|index)?\s*(\S+)?\s*\(([^)]+)\)/i))) t.indexes.push({ name: mm[1] && !mm[1].startsWith("(") ? unquote(mm[1]) : undefined, columns: cols(mm[2]), unique: true });
      else if ((mm = p.match(/^(?:key|index|fulltext\s+key|spatial\s+key)\s+(\S+)?\s*\(([^)]+)\)/i))) t.indexes.push({ name: mm[1] ? unquote(mm[1]) : undefined, columns: cols(mm[2]), unique: false });
      else if (/^(check|exclude|period)\b/i.test(p)) continue;
      else {
        const cm = part.match(new RegExp(String.raw`^(${ident})\s+([\w ]+?(?:\s*\([^)]*\))?(?:\s*\[\])?(?:\s+(?:unsigned|zerofill|varying|precision|with(?:out)?\s+time\s+zone))*)(?=\s|$)(.*)$`, "is"));
        if (!cm) continue;
        const rest = cm[3] ?? "";
        const typeRaw = cm[2].trim();
        const base = typeRaw.toLowerCase().replace(/\s*\(.*$/, "").replace(/\s+(unsigned|zerofill)$/, "").trim();
        const args = (typeRaw.match(/\(([^)]*)\)/)?.[1] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        const col: Column = {
          name: unquote(cm[1]),
          type: typeRaw,
          base,
          args,
          nullable: !/\bnot\s+null\b/i.test(rest) && !/\bprimary\s+key\b/i.test(rest),
          pk: /\bprimary\s+key\b/i.test(rest),
          unique: /\bunique\b/i.test(rest),
          autoInc: /\b(auto_increment|autoincrement|identity|generated\s+(always|by\s+default)\s+as\s+identity)\b/i.test(rest) || /^(big|small)?serial\d?$/.test(base),
        };
        const def = rest.match(/\bdefault\s+('(?:[^']|'')*'|\([^)]*\)|[\w.:()-]+(?:\(\))?)/i);
        if (def) col.default = def[1];
        const ref = rest.match(new RegExp(String.raw`references\s+(${ident})\s*\(([^)]+)\)`, "i"));
        if (ref) col.references = { table: unquote(ref[1]).split(".").pop()!, column: unquote(ref[2]) };
        const cmt = rest.match(/\bcomment\s+'((?:[^']|'')*)'/i);
        if (cmt) col.comment = cmt[1];
        t.columns.push(col);
      }
    }
    for (const c of t.columns) if (c.pk && !t.primaryKey.includes(c.name)) t.primaryKey.push(c.name);
    for (const c of t.columns) if (t.primaryKey.includes(c.name)) {
      c.pk = true;
      c.nullable = false;
    }
    for (const c of t.columns) if (c.references) t.foreignKeys.push({ columns: [c.name], table: c.references.table, refColumns: [c.references.column] });
    tables.push(t);
  }
  // CREATE INDEX statements
  const idx = new RegExp(String.raw`create\s+(unique\s+)?index\s+(?:if\s+not\s+exists\s+)?(${ident})\s+on\s+(${ident})\s*(?:using\s+\w+\s*)?\(([^)]+)\)`, "gi");
  while ((m = idx.exec(sql))) {
    const t = tables.find((x) => x.name.toLowerCase() === unquote(m![3]).split(".").pop()!.toLowerCase());
    t?.indexes.push({ name: unquote(m[2]), columns: cols(m[4]), unique: !!m[1] });
  }
  if (!tables.length) throw new Error("No CREATE TABLE statements found.");
  return tables;
}

/** Map a SQL type to a broad logical kind. */
export function kindOf(c: Column): "int" | "bigint" | "float" | "decimal" | "bool" | "string" | "text" | "date" | "datetime" | "time" | "uuid" | "json" | "binary" | "enum" {
  const b = c.base;
  if (/^(tinyint)$/.test(b) && c.args[0] === "1") return "bool";
  if (/^(bool|boolean|bit)$/.test(b)) return "bool";
  if (/^(bigint|int8|bigserial|serial8|long)$/.test(b)) return "bigint";
  if (/^(int|integer|smallint|tinyint|mediumint|int2|int4|serial|smallserial|serial4)$/.test(b)) return "int";
  if (/^(number)$/.test(b)) return c.args[1] && c.args[1] !== "0" ? "decimal" : c.args[0] && +c.args[0] > 9 ? "bigint" : "int";
  if (/^(decimal|numeric|money|smallmoney)$/.test(b)) return "decimal";
  if (/^(float|double|real|float4|float8|double precision|binary_float|binary_double)$/.test(b)) return "float";
  if (/^(uuid|uniqueidentifier)$/.test(b)) return "uuid";
  if (/^(json|jsonb)$/.test(b)) return "json";
  if (/^(date)$/.test(b)) return "date";
  if (/^(time|timetz|time with(out)? time zone)$/.test(b)) return "time";
  if (/^(datetime|datetime2|timestamp|timestamptz|smalldatetime|datetimeoffset|timestamp with(out)? time zone)/.test(b)) return "datetime";
  if (/^(blob|bytea|binary|varbinary|longblob|mediumblob|raw|image)$/.test(b)) return "binary";
  if (/^(text|longtext|mediumtext|clob|nclob|ntext|tinytext)$/.test(b)) return "text";
  if (/^enum$/.test(b)) return "enum";
  return "string";
}

/** Infer a SQL column type from sample values. */
export function inferSqlType(values: unknown[], dialect: "postgres" | "mysql" | "sqlite" | "sqlserver" | "oracle" = "postgres"): string {
  const vs = values.filter((v) => v !== null && v !== undefined && v !== "");
  const T = {
    postgres: { int: "INTEGER", big: "BIGINT", float: "DOUBLE PRECISION", bool: "BOOLEAN", date: "DATE", ts: "TIMESTAMP", json: "JSONB", text: "TEXT", vc: (n: number) => `VARCHAR(${n})` },
    mysql: { int: "INT", big: "BIGINT", float: "DOUBLE", bool: "BOOLEAN", date: "DATE", ts: "DATETIME", json: "JSON", text: "TEXT", vc: (n: number) => `VARCHAR(${n})` },
    sqlite: { int: "INTEGER", big: "INTEGER", float: "REAL", bool: "INTEGER", date: "TEXT", ts: "TEXT", json: "TEXT", text: "TEXT", vc: () => "TEXT" },
    sqlserver: { int: "INT", big: "BIGINT", float: "FLOAT", bool: "BIT", date: "DATE", ts: "DATETIME2", json: "NVARCHAR(MAX)", text: "NVARCHAR(MAX)", vc: (n: number) => `NVARCHAR(${n})` },
    oracle: { int: "NUMBER(10)", big: "NUMBER(19)", float: "BINARY_DOUBLE", bool: "NUMBER(1)", date: "DATE", ts: "TIMESTAMP", json: "CLOB", text: "CLOB", vc: (n: number) => `VARCHAR2(${n})` },
  }[dialect];
  if (!vs.length) return T.vc(255);
  if (vs.every((v) => typeof v === "boolean" || /^(true|false)$/i.test(String(v)))) return T.bool;
  if (vs.every((v) => /^-?\d+$/.test(String(v)))) return vs.some((v) => Math.abs(Number(v)) > 2147483647) ? T.big : T.int;
  if (vs.every((v) => /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(String(v)))) return T.float;
  if (vs.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)))) return T.date;
  if (vs.every((v) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(String(v)))) return T.ts;
  if (vs.some((v) => typeof v === "object")) return T.json;
  const max = Math.max(...vs.map((v) => String(v).length));
  return max > 1000 ? T.text : T.vc(Math.max(32, 2 ** Math.ceil(Math.log2(max * 1.5))));
}

export function sqlLiteral(v: unknown, dialect = "postgres"): string {
  if (v === null || v === undefined || v === "") return "NULL";
  if (typeof v === "boolean") return dialect === "sqlite" || dialect === "oracle" || dialect === "sqlserver" ? (v ? "1" : "0") : v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(v);
  if (typeof v === "object") return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

export function quoteIdent(name: string, dialect: string) {
  if (/^[a-z_][a-z0-9_]*$/.test(name)) return name;
  return dialect === "mysql" ? `\`${name}\`` : dialect === "sqlserver" ? `[${name}]` : `"${name.replace(/"/g, '""')}"`;
}
