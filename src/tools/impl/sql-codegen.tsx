"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { kindOf, parseDdl, type Column, type Table } from "@/lib/sqlDdl";
import { camel, pascal, snake } from "@/lib/jsonTypes";
import { Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { langFor } from "@/components/ui/Editor";

type Lang = "jpa" | "prisma" | "sqlalchemy" | "typescript" | "go";

const SAMPLE = `CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  balance NUMERIC(12, 2) DEFAULT 0,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  total DECIMAL(10, 2) NOT NULL,
  placed_on DATE,
  notes TEXT
);`;

const singular = (s: string) => (/ies$/.test(s) ? s.slice(0, -3) + "y" : /(ss|us)$/.test(s) ? s : /s$/.test(s) ? s.slice(0, -1) : s);

function jpa(tables: Table[], o: { lombok: boolean }) {
  const jt = (c: Column) => ({ int: "Integer", bigint: "Long", float: "Double", decimal: "BigDecimal", bool: "Boolean", string: "String", text: "String", date: "LocalDate", datetime: c.base.includes("tz") || c.base.includes("offset") ? "OffsetDateTime" : "LocalDateTime", time: "LocalTime", uuid: "UUID", json: "String", binary: "byte[]", enum: "String" })[kindOf(c)];
  return tables
    .map((t) => {
      const cls = pascal(singular(t.name));
      const imports = new Set(["jakarta.persistence.*"]);
      const fields = t.columns.map((c) => {
        const type = jt(c);
        if (type === "BigDecimal") imports.add("java.math.BigDecimal");
        if (["LocalDate", "LocalDateTime", "LocalTime", "OffsetDateTime"].includes(type)) imports.add(`java.time.${type}`);
        if (type === "UUID") imports.add("java.util.UUID");
        const ann: string[] = [];
        if (c.pk) ann.push("@Id");
        if (c.pk && c.autoInc) ann.push("@GeneratedValue(strategy = GenerationType.IDENTITY)");
        if (c.pk && kindOf(c) === "uuid") ann.push("@GeneratedValue(strategy = GenerationType.UUID)");
        const fk = t.foreignKeys.find((f) => f.columns.length === 1 && f.columns[0] === c.name);
        if (fk) {
          return `    @ManyToOne(fetch = FetchType.LAZY${c.nullable ? "" : ", optional = false"})\n    @JoinColumn(name = "${c.name}")\n    private ${pascal(singular(fk.table))} ${camel(c.name.replace(/_id$/, ""))};`;
        }
        const colArgs = [`name = "${c.name}"`];
        if (!c.nullable && !c.pk) colArgs.push("nullable = false");
        if (c.unique) colArgs.push("unique = true");
        if (c.args[0] && ["string"].includes(kindOf(c))) colArgs.push(`length = ${c.args[0]}`);
        if (kindOf(c) === "decimal" && c.args.length) colArgs.push(`precision = ${c.args[0]}`, ...(c.args[1] ? [`scale = ${c.args[1]}`] : []));
        if (kindOf(c) === "text") ann.push("@Lob");
        ann.push(`@Column(${colArgs.join(", ")})`);
        return `${ann.map((a) => "    " + a).join("\n")}\n    private ${type} ${camel(c.name)};`;
      });
      const head = o.lombok ? "@Getter\n@Setter\n@NoArgsConstructor\n" : "";
      if (o.lombok) imports.add("lombok.*");
      const accessors = o.lombok
        ? ""
        : "\n\n" +
          t.columns
            .filter((c) => !t.foreignKeys.some((f) => f.columns[0] === c.name))
            .map((c) => `    public ${jt(c)} get${pascal(c.name)}() { return ${camel(c.name)}; }\n    public void set${pascal(c.name)}(${jt(c)} ${camel(c.name)}) { this.${camel(c.name)} = ${camel(c.name)}; }`)
            .join("\n\n");
      return `${[...imports].map((i) => `import ${i};`).join("\n")}\n\n@Entity\n@Table(name = "${t.name}")\n${head}public class ${cls} {\n\n${fields.join("\n\n")}${accessors}\n}`;
    })
    .join("\n\n// ─────────────────────────────\n\n");
}

function prisma(tables: Table[]) {
  const pt = (c: Column) => ({ int: "Int", bigint: "BigInt", float: "Float", decimal: "Decimal", bool: "Boolean", string: "String", text: "String", date: "DateTime", datetime: "DateTime", time: "DateTime", uuid: "String", json: "Json", binary: "Bytes", enum: "String" })[kindOf(c)];
  const back: Record<string, string[]> = {};
  tables.forEach((t) => t.foreignKeys.forEach((f) => (back[f.table] ??= []).push(t.name)));
  const blocks = tables.map((t) => {
    const model = pascal(singular(t.name));
    const lines = t.columns.map((c) => {
      const attrs: string[] = [];
      if (c.pk && t.primaryKey.length === 1) attrs.push("@id");
      if (c.autoInc) attrs.push("@default(autoincrement())");
      else if (kindOf(c) === "uuid" && c.default) attrs.push("@default(uuid())");
      else if (c.default && /now\(\)|current_timestamp/i.test(c.default)) attrs.push("@default(now())");
      else if (c.default && /^(true|false)$/i.test(c.default)) attrs.push(`@default(${c.default.toLowerCase()})`);
      else if (c.default && /^-?\d+(\.\d+)?$/.test(c.default)) attrs.push(`@default(${c.default})`);
      else if (c.default && /^'.*'$/.test(c.default)) attrs.push(`@default("${c.default.slice(1, -1)}")`);
      if (c.unique) attrs.push("@unique");
      const name = camel(c.name);
      if (name !== c.name) attrs.push(`@map("${c.name}")`);
      const k = kindOf(c);
      if (k === "uuid") attrs.push("@db.Uuid");
      else if (k === "string" && c.args[0]) attrs.push(`@db.VarChar(${c.args[0]})`);
      else if (k === "decimal" && c.args.length) attrs.push(`@db.Decimal(${c.args.join(", ")})`);
      else if (k === "date") attrs.push("@db.Date");
      return `  ${name} ${pt(c)}${c.nullable && !c.pk ? "?" : ""}${attrs.length ? " " + attrs.join(" ") : ""}`;
    });
    for (const f of t.foreignKeys) {
      const target = pascal(singular(f.table));
      const col = t.columns.find((c) => c.name === f.columns[0]);
      lines.push(`  ${camel(f.columns[0].replace(/_id$/, ""))} ${target}${col?.nullable ? "?" : ""} @relation(fields: [${f.columns.map(camel).join(", ")}], references: [${f.refColumns.map(camel).join(", ")}])`);
    }
    for (const from of back[t.name] ?? []) lines.push(`  ${camel(from)} ${pascal(singular(from))}[]`);
    if (t.primaryKey.length > 1) lines.push(`\n  @@id([${t.primaryKey.map(camel).join(", ")}])`);
    t.indexes.forEach((ix) => lines.push(`  @@${ix.unique ? "unique" : "index"}([${ix.columns.map(camel).join(", ")}])`));
    if (model !== t.name) lines.push(`  @@map("${t.name}")`);
    return `model ${model} {\n${lines.join("\n")}\n}`;
  });
  return `generator client {\n  provider = "prisma-client-js"\n}\n\ndatasource db {\n  provider = "postgresql"\n  url      = env("DATABASE_URL")\n}\n\n${blocks.join("\n\n")}\n`;
}

function sqlalchemy(tables: Table[]) {
  const imp = new Set(["String", "ForeignKey"]);
  const st = (c: Column) => {
    const k = kindOf(c);
    const t = { int: "Integer", bigint: "BigInteger", float: "Float", decimal: `Numeric(${c.args.join(", ")})`, bool: "Boolean", string: c.args[0] ? `String(${c.args[0]})` : "String", text: "Text", date: "Date", datetime: `DateTime(timezone=${c.base.includes("tz") ? "True" : "False"})`, time: "Time", uuid: "Uuid", json: "JSON", binary: "LargeBinary", enum: "String" }[k];
    imp.add(t.replace(/\(.*$/, ""));
    return t;
  };
  const py = (c: Column) => ({ int: "int", bigint: "int", float: "float", decimal: "Decimal", bool: "bool", string: "str", text: "str", date: "date", datetime: "datetime", time: "time", uuid: "uuid.UUID", json: "dict", binary: "bytes", enum: "str" })[kindOf(c)];
  const classes = tables.map((t) => {
    const cls = pascal(singular(t.name));
    const lines = t.columns.map((c) => {
      const args = [st(c)];
      const fk = t.foreignKeys.find((f) => f.columns[0] === c.name);
      if (fk) args.push(`ForeignKey("${fk.table}.${fk.refColumns[0]}")`);
      if (c.pk) args.push("primary_key=True");
      if (c.unique) args.push("unique=True");
      if (c.default && /now\(\)|current_timestamp/i.test(c.default)) args.push("server_default=func.now()"), imp.add("func");
      else if (c.default && /^(true|false)$/i.test(c.default)) args.push(`default=${c.default[0].toUpperCase() + c.default.slice(1).toLowerCase()}`);
      else if (c.default && /^-?\d+(\.\d+)?$/.test(c.default)) args.push(`default=${c.default}`);
      else if (c.default && /^'.*'$/.test(c.default)) args.push(`default="${c.default.slice(1, -1)}"`);
      const opt = c.nullable && !c.pk;
      return `    ${snake(c.name)}: Mapped[${opt ? `Optional[${py(c)}]` : py(c)}] = mapped_column(${args.join(", ")})`;
    });
    t.foreignKeys.forEach((f) => lines.push(`    ${snake(f.columns[0].replace(/_id$/, ""))}: Mapped["${pascal(singular(f.table))}"] = relationship()`));
    return `class ${cls}(Base):\n    __tablename__ = "${t.name}"\n\n${lines.join("\n")}`;
  });
  return `import uuid\nfrom datetime import date, datetime, time\nfrom decimal import Decimal\nfrom typing import Optional\n\nfrom sqlalchemy import ${[...imp].filter((x) => x !== "func").sort().join(", ")}${imp.has("func") ? ", func" : ""}\nfrom sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship\n\n\nclass Base(DeclarativeBase):\n    pass\n\n\n${classes.join("\n\n\n")}\n`;
}

function ts(tables: Table[], o: { camelCase: boolean }) {
  const tt = (c: Column) => ({ int: "number", bigint: "number", float: "number", decimal: "string", bool: "boolean", string: "string", text: "string", date: "string", datetime: "Date", time: "string", uuid: "string", json: "unknown", binary: "Uint8Array", enum: "string" })[kindOf(c)];
  return tables
    .map((t) => `export interface ${pascal(singular(t.name))} {\n${t.columns.map((c) => `  ${o.camelCase ? camel(c.name) : c.name}${c.nullable && !c.pk ? "?" : ""}: ${tt(c)}${c.nullable && !c.pk ? " | null" : ""};${c.comment ? ` // ${c.comment}` : ""}`).join("\n")}\n}`)
    .join("\n\n") + "\n";
}

function go(tables: Table[]) {
  const imports = new Set<string>();
  const gt = (c: Column) => {
    const nul = c.nullable && !c.pk;
    const k = kindOf(c);
    const base = { int: "int32", bigint: "int64", float: "float64", decimal: "string", bool: "bool", string: "string", text: "string", date: "time.Time", datetime: "time.Time", time: "string", uuid: "string", json: "json.RawMessage", binary: "[]byte", enum: "string" }[k];
    if (base.startsWith("time.")) imports.add("time");
    if (base.startsWith("json.")) imports.add("encoding/json");
    if (!nul || base.startsWith("[]") || base.startsWith("json.")) return base;
    imports.add("database/sql");
    return { int32: "sql.NullInt32", int64: "sql.NullInt64", float64: "sql.NullFloat64", bool: "sql.NullBool", string: "sql.NullString", "time.Time": "sql.NullTime" }[base] ?? "*" + base;
  };
  const goName = (s: string) => pascal(s).replace(/Id$/, "ID").replace(/Url$/, "URL").replace(/^Id$/, "ID");
  const structs = tables.map((t) => {
    const rows = t.columns.map((c) => [goName(c.name), gt(c), `\`db:"${c.name}" json:"${camel(c.name)}${c.nullable ? ",omitempty" : ""}"\``]);
    const w0 = Math.max(...rows.map((r) => r[0].length));
    const w1 = Math.max(...rows.map((r) => r[1].length));
    return `// ${pascal(singular(t.name))} maps the ${t.name} table.\ntype ${pascal(singular(t.name))} struct {\n${rows.map((r) => `\t${r[0].padEnd(w0)} ${r[1].padEnd(w1)} ${r[2]}`).join("\n")}\n}`;
  });
  return `package models\n${imports.size ? `\nimport (\n${[...imports].sort().map((i) => `\t"${i}"`).join("\n")}\n)\n` : ""}\n${structs.join("\n\n")}\n`;
}

export default function SqlCodegen({ preset }: ToolProps) {
  const [lang, setLang] = useState<Lang>((preset?.lang as Lang) ?? "jpa");
  const [lombok, setLombok] = useState(true);
  const [camelCase, setCamel] = useState(true);
  const run = useCallback(
    (input: string) => {
      const tables = parseDdl(input);
      const out = lang === "jpa" ? jpa(tables, { lombok }) : lang === "prisma" ? prisma(tables) : lang === "sqlalchemy" ? sqlalchemy(tables) : lang === "typescript" ? ts(tables, { camelCase }) : go(tables);
      return { output: out, note: { kind: "ok" as const, text: `${tables.length} table${tables.length > 1 ? "s" : ""}: ${tables.map((t) => t.name).join(", ")}` } };
    },
    [lang, lombok, camelCase],
  );
  const ext = { jpa: "java", prisma: "prisma", sqlalchemy: "py", typescript: "ts", go: "go" }[lang];
  return (
    <Transform
      id="sql-codegen"
      sample={SAMPLE}
      run={run}
      inputLang="sql"
      outputLang={langFor({ jpa: "java", prisma: "typescript", sqlalchemy: "python", typescript: "typescript", go: "go" }[lang])}
      inputTitle="CREATE TABLE statements"
      outputTitle={{ jpa: "JPA entities", prisma: "schema.prisma", sqlalchemy: "SQLAlchemy 2.0 models", typescript: "TypeScript interfaces", go: "Go structs" }[lang]}
      downloadName={lang === "prisma" ? "schema.prisma" : `models.${ext}`}
      options={
        <>
          <Select value={lang} onChange={setLang} options={[["jpa", "JPA / Hibernate"], ["prisma", "Prisma"], ["sqlalchemy", "SQLAlchemy"], ["typescript", "TypeScript"], ["go", "Go"]]} />
          {lang === "jpa" && <Toggle checked={lombok} onChange={setLombok} label="Lombok" />}
          {lang === "typescript" && <Toggle checked={camelCase} onChange={setCamel} label="camelCase fields" />}
        </>
      }
    />
  );
}
