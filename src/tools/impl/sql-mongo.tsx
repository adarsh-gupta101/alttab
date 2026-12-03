"use client";

import { useCallback, useState } from "react";
import { Select } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `SELECT name, email, age
FROM users
WHERE age >= 18 AND status IN ('active', 'trial') AND email LIKE '%@example.com'
ORDER BY created_at DESC
LIMIT 20 OFFSET 40;`;

/* eslint-disable @typescript-eslint/no-explicit-any */
type N = any;

const colName = (c: N): string => {
  if (!c) return "";
  if (typeof c === "string") return c;
  if (c.type === "column_ref") return colName(c.column);
  if (c.expr) return colName(c.expr);
  if (c.value !== undefined) return String(c.value);
  return "";
};

function val(n: N): unknown {
  if (!n) return null;
  switch (n.type) {
    case "number": return Number(n.value);
    case "bool": case "boolean": return n.value;
    case "null": return null;
    case "expr_list": return n.value.map(val);
    case "single_quote_string": case "string": case "double_quote_string": case "backticks_quote_string": return n.value;
    default: return n.value ?? colName(n);
  }
}

function likeToRegex(p: string) {
  const body = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  return `^${body}$`.replace(/^\^\.\*/, "").replace(/\.\*\$$/, "");
}

function where(n: N): Record<string, unknown> {
  if (!n) return {};
  if (n.type === "binary_expr") {
    const op = String(n.operator).toUpperCase();
    if (op === "AND") {
      const parts = [where(n.left), where(n.right)];
      const merged: Record<string, unknown> = {};
      let conflict = false;
      for (const p of parts) for (const [k, v] of Object.entries(p)) {
        if (k in merged) conflict = true;
        merged[k] = v;
      }
      return conflict ? { $and: parts } : merged;
    }
    if (op === "OR") {
      const flat = (x: Record<string, unknown>) => (Array.isArray(x.$or) ? (x.$or as unknown[]) : [x]);
      return { $or: [...flat(where(n.left)), ...flat(where(n.right))] };
    }
    const field = colName(n.left);
    const v = val(n.right);
    switch (op) {
      case "=": return { [field]: v };
      case "!=": case "<>": return { [field]: { $ne: v } };
      case ">": return { [field]: { $gt: v } };
      case ">=": return { [field]: { $gte: v } };
      case "<": return { [field]: { $lt: v } };
      case "<=": return { [field]: { $lte: v } };
      case "IN": return { [field]: { $in: v } };
      case "NOT IN": return { [field]: { $nin: v } };
      case "LIKE": return { [field]: { $regex: likeToRegex(String(v)) } };
      case "ILIKE": return { [field]: { $regex: likeToRegex(String(v)), $options: "i" } };
      case "NOT LIKE": return { [field]: { $not: { $regex: likeToRegex(String(v)) } } };
      case "IS": return { [field]: v === null ? null : v };
      case "IS NOT": return { [field]: { $ne: v } };
      case "BETWEEN": { const [a, b] = v as unknown[]; return { [field]: { $gte: a, $lte: b } }; }
      case "NOT BETWEEN": { const [a, b] = v as unknown[]; return { $or: [{ [field]: { $lt: a } }, { [field]: { $gt: b } }] }; }
    }
    throw new Error(`Operator ${op} isn't supported yet.`);
  }
  if (n.type === "unary_expr" && String(n.operator).toUpperCase() === "NOT") return { $nor: [where(n.expr)] };
  if (n.parentheses || n.type === "expr_list") return where(n.value?.[0] ?? n);
  throw new Error("Unsupported WHERE expression.");
}

const aggName = (c: N) => {
  const name = String(c.expr.name).toLowerCase();
  const arg = c.expr.args?.expr;
  return { name, field: arg?.type === "star" ? null : colName(arg), distinct: !!c.expr.args?.distinct };
};

function convert(sql: string, Parser: N, style: "shell" | "node") {
  const parser = new Parser();
  const ast = parser.astify(sql, { database: "MySQL" });
  const stmt = Array.isArray(ast) ? ast[0] : ast;
  const coll = stmt.from?.[0]?.table ?? stmt.table?.[0]?.table ?? "collection";
  const db = style === "shell" ? `db.${coll}` : `db.collection("${coll}")`;
  const J = (x: unknown) => JSON.stringify(x, null, 2).replace(/"\$(\w+)":/g, '$$$1:').replace(/"(\w+)":/g, "$1:").replace(/\$(\w+):/g, '"$$$1":');
  const pretty = (x: unknown) => JSON.stringify(x, null, 2);

  if (stmt.type === "select") {
    const filter = where(stmt.where);
    const cols: N[] = stmt.columns === "*" ? [] : stmt.columns ?? [];
    const groupby: N[] = Array.isArray(stmt.groupby) ? stmt.groupby : stmt.groupby?.columns ?? [];
    const hasAgg = cols.some((c) => c.expr?.type === "aggr_func");
    const sort = (stmt.orderby ?? []).reduce((o: Record<string, number>, x: N) => ({ ...o, [colName(x.expr)]: x.type === "DESC" ? -1 : 1 }), {});
    const lim = stmt.limit?.value ?? [];
    const limit = lim.length ? Number(lim[lim.length === 2 && stmt.limit.seperator === "," ? 1 : 0].value) : undefined;
    const skip = lim.length === 2 ? Number(lim[stmt.limit.seperator === "," ? 0 : 1].value) : undefined;
    const distinct = stmt.distinct?.type === "DISTINCT";

    if (distinct && cols.length === 1 && !hasAgg) return `${db}.distinct(${pretty(colName(cols[0].expr))}${Object.keys(filter).length ? `, ${pretty(filter)}` : ""})`;

    if (hasAgg || groupby.length) {
      const pipeline: unknown[] = [];
      if (Object.keys(filter).length) pipeline.push({ $match: filter });
      const id = groupby.length === 0 ? null : groupby.length === 1 ? `$${colName(groupby[0])}` : Object.fromEntries(groupby.map((g) => [colName(g), `$${colName(g)}`]));
      const group: Record<string, unknown> = { _id: id };
      const project: Record<string, unknown> = { _id: 0 };
      for (const c of cols) {
        if (c.expr?.type === "aggr_func") {
          const a = aggName(c);
          const alias = c.as ?? (a.field ? `${a.name}_${a.field}` : a.name);
          group[alias] = a.name === "count" ? (a.field && a.distinct ? { $addToSet: `$${a.field}` } : { $sum: 1 }) : { [`$${a.name === "avg" ? "avg" : a.name}`]: `$${a.field}` };
          project[alias] = a.name === "count" && a.distinct ? { $size: `$${alias}` } : 1;
        } else {
          const f = colName(c.expr);
          project[c.as ?? f] = groupby.length === 1 ? "$_id" : `$_id.${f}`;
        }
      }
      pipeline.push({ $group: group });
      if (stmt.having) pipeline.push({ $match: where(stmt.having) });
      pipeline.push({ $project: project });
      if (Object.keys(sort).length) pipeline.push({ $sort: sort });
      if (skip) pipeline.push({ $skip: skip });
      if (limit !== undefined) pipeline.push({ $limit: limit });
      return `${db}.aggregate(${pretty(pipeline)})`;
    }

    const projection = cols.length ? Object.fromEntries([...cols.map((c) => [colName(c.expr), 1]), ...(cols.some((c) => colName(c.expr) === "_id") ? [] : [["_id", 0]])]) : null;
    let q = `${db}.find(${pretty(filter)}${projection ? `, ${pretty(projection)}` : ""})`;
    if (Object.keys(sort).length) q += `.sort(${pretty(sort)})`;
    if (skip) q += `.skip(${skip})`;
    if (limit !== undefined) q += `.limit(${limit})`;
    if (cols.length === 1 && cols[0].expr?.type === "aggr_func") q = `${db}.countDocuments(${pretty(filter)})`;
    void J;
    return q;
  }
  if (stmt.type === "insert") {
    const cols: string[] = stmt.columns ?? [];
    const docs = (stmt.values?.values ?? stmt.values ?? []).map((row: N) => Object.fromEntries(row.value.map((v: N, i: number) => [cols[i] ?? `field${i + 1}`, val(v)])));
    return docs.length === 1 ? `${db}.insertOne(${pretty(docs[0])})` : `${db}.insertMany(${pretty(docs)})`;
  }
  if (stmt.type === "update") {
    const set = Object.fromEntries(stmt.set.map((s: N) => [s.column, val(s.value)]));
    return `${db}.updateMany(\n${pretty(where(stmt.where))},\n${pretty({ $set: set })}\n)`;
  }
  if (stmt.type === "delete") return `${db}.deleteMany(${pretty(where(stmt.where))})`;
  throw new Error(`${stmt.type} statements aren't supported.`);
}

export default function SqlMongo() {
  const [style, setStyle] = useState<"shell" | "node">("shell");
  const run = useCallback(
    async (input: string) => {
      const { Parser } = await import("node-sql-parser/build/mysql");
      const stmts = input.split(/;\s*(?:\n|$)/).filter((s) => s.trim());
      return { output: stmts.map((s) => convert(s, Parser, style)).join(";\n\n") + ";\n" };
    },
    [style],
  );
  return (
    <Transform
      id="sql-mongo"
      sample={SAMPLE}
      run={run}
      inputLang="sql"
      outputLang="javascript"
      inputTitle="SQL"
      outputTitle="MongoDB query"
      downloadName="query.js"
      options={<Select value={style} onChange={setStyle} options={[["shell", "mongosh (db.users)"], ["node", "Node driver (db.collection)"]]} />}
    />
  );
}
