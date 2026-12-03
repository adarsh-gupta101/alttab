"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, CopyButton, NumberInput, Pane, Segmented, Select, TextInput } from "@/components/ui/kit";

interface Cond { field: string; op: string; value: string; type: "string" | "number" | "bool" | "date" | "null" | "oid" }
const OPS: [string, string][] = [["$eq", "="], ["$ne", "≠"], ["$gt", ">"], ["$gte", "≥"], ["$lt", "<"], ["$lte", "≤"], ["$in", "in (comma list)"], ["$nin", "not in"], ["$regex", "matches regex"], ["$exists", "exists"], ["$size", "array size ="], ["$all", "contains all"], ["$elemMatch", "array has element = "]];

function cast(v: string, t: Cond["type"]): unknown {
  if (t === "number") return Number(v);
  if (t === "bool") return v === "true";
  if (t === "null") return null;
  if (t === "date") return { $date: new Date(v).toISOString() };
  if (t === "oid") return { $oid: v };
  return v;
}

export default function MongoBuilder() {
  const [coll, setColl] = useState("orders");
  const [conds, setConds] = useState<Cond[]>([{ field: "status", op: "$in", value: "paid, shipped", type: "string" }, { field: "total", op: "$gte", value: "100", type: "number" }, { field: "createdAt", op: "$gte", value: "2026-11-01", type: "date" }]);
  const [logic, setLogic] = useState<"$and" | "$or">("$and");
  const [proj, setProj] = useState("customer, total, status");
  const [sort, setSort] = useState("createdAt:-1");
  const [limit, setLimit] = useState(50);
  const [style, setStyle] = useState<"shell" | "node" | "python" | "json">("shell");

  const filter = useMemo(() => {
    const parts = conds.filter((c) => c.field).map((c) => {
      const list = () => c.value.split(",").map((x) => cast(x.trim(), c.type));
      let v: unknown;
      switch (c.op) {
        case "$eq": v = cast(c.value, c.type); break;
        case "$in": case "$nin": case "$all": v = { [c.op]: list() }; break;
        case "$regex": v = { $regex: c.value, $options: "i" }; break;
        case "$exists": v = { $exists: c.value !== "false" }; break;
        case "$size": v = { $size: Number(c.value) }; break;
        case "$elemMatch": v = { $elemMatch: { $eq: cast(c.value, c.type) } }; break;
        default: v = { [c.op]: cast(c.value, c.type) };
      }
      return { [c.field]: v };
    });
    if (logic === "$or") return parts.length ? { $or: parts } : {};
    const merged: Record<string, unknown> = {};
    let clash = false;
    parts.forEach((p) => Object.entries(p).forEach(([k, v]) => { if (k in merged) clash = true; merged[k] = v; }));
    return clash ? { $and: parts } : merged;
  }, [conds, logic]);

  const projection = Object.fromEntries(proj.split(",").map((s) => s.trim()).filter(Boolean).map((f) => (f.startsWith("-") ? [f.slice(1), 0] : [f, 1])));
  const sortObj = Object.fromEntries(sort.split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [k, d] = s.split(":"); return [k, Number(d ?? 1) < 0 ? -1 : 1]; }));
  const J = (o: unknown, py = false) => {
    let s = JSON.stringify(o, null, 2);
    if (style === "shell") s = s.replace(/\{\s*"\$date": "([^"]+)"\s*\}/g, 'ISODate("$1")').replace(/\{\s*"\$oid": "([^"]+)"\s*\}/g, 'ObjectId("$1")');
    if (py) s = s.replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None").replace(/\{\s*"\$date": "([^"]+)"\s*\}/g, 'datetime.fromisoformat("$1")');
    return s;
  };
  const code = style === "json"
    ? JSON.stringify({ filter, projection, sort: sortObj, limit }, null, 2)
    : style === "python"
      ? `db.${coll}.find(\n    ${J(filter, true).replace(/\n/g, "\n    ")},\n    ${J(projection, true)}\n).sort(${JSON.stringify(Object.entries(sortObj))}).limit(${limit})`
      : style === "node"
        ? `await db.collection("${coll}")\n  .find(${J(filter).replace(/\n/g, "\n  ")}, { projection: ${JSON.stringify(projection)} })\n  .sort(${JSON.stringify(sortObj)})\n  .limit(${limit})\n  .toArray();`
        : `db.${coll}.find(\n  ${J(filter).replace(/\n/g, "\n  ")},\n  ${JSON.stringify(projection)}\n).sort(${JSON.stringify(sortObj)}).limit(${limit})`;
  const idx = `db.${coll}.createIndex(${JSON.stringify({ ...Object.fromEntries(conds.filter((c) => c.op === "$eq" || c.op === "$in").map((c) => [c.field, 1])), ...sortObj, ...Object.fromEntries(conds.filter((c) => ["$gt", "$gte", "$lt", "$lte"].includes(c.op)).map((c) => [c.field, 1])) })})`;
  const set = (i: number, p: Partial<Cond>) => setConds(conds.map((c, j) => (j === i ? { ...c, ...p } : c)));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 text-[12px] text-muted">Collection <TextInput value={coll} onChange={(e) => setColl(e.target.value)} className="w-32 font-mono" /></label><Segmented value={logic} onChange={setLogic} options={[["$and", "Match ALL"], ["$or", "Match ANY"]]} /></div>
        <Pane title="Conditions">
          <div className="space-y-2 p-3">
            {conds.map((c, i) => (
              <div key={i} className="flex flex-wrap items-center gap-1.5">
                <TextInput value={c.field} onChange={(e) => set(i, { field: e.target.value })} placeholder="field (a.b for nested)" className="w-40 font-mono" />
                <Select value={c.op} onChange={(op) => set(i, { op })} options={OPS} />
                <TextInput value={c.value} onChange={(e) => set(i, { value: e.target.value })} placeholder="value" className="flex-1 font-mono" />
                <Select value={c.type} onChange={(type) => set(i, { type })} options={[["string", "text"], ["number", "number"], ["bool", "bool"], ["date", "date"], ["oid", "ObjectId"], ["null", "null"]]} />
                <Button size="sm" variant="ghost" onClick={() => setConds(conds.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
            <Button size="sm" onClick={() => setConds([...conds, { field: "", op: "$eq", value: "", type: "string" }])}><Plus className="h-3.5 w-3.5" /> Add condition</Button>
          </div>
        </Pane>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-[12px] text-muted">Fields to return<TextInput value={proj} onChange={(e) => setProj(e.target.value)} placeholder="a, b, -_id" className="mt-1 w-full font-mono" /></label>
          <label className="text-[12px] text-muted">Sort (field:1 or -1)<TextInput value={sort} onChange={(e) => setSort(e.target.value)} className="mt-1 w-full font-mono" /></label>
          <NumberInput label="Limit" value={limit} onChange={setLimit} min={0} />
        </div>
      </div>
      <div className="space-y-3">
        <Segmented value={style} onChange={setStyle} options={[["shell", "mongosh"], ["node", "Node.js"], ["python", "PyMongo"], ["json", "JSON"]]} />
        <Pane title="Query" actions={<CopyButton text={code} />}><pre className="overflow-x-auto p-4 font-mono text-[12.5px]">{code}</pre></Pane>
        <Pane title="Supporting index (ESR rule: Equality, Sort, Range)" actions={<CopyButton text={idx} />}><pre className="overflow-x-auto p-4 font-mono text-[12px]">{idx}</pre></Pane>
      </div>
    </div>
  );
}
