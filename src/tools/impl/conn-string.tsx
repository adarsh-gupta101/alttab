"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { ToolProps } from "..";
import { Button, CopyButton, NumberInput, Pane, Select, Status, TextInput, Toggle } from "@/components/ui/kit";

type Db = "jdbc" | "postgres" | "mongodb" | "redis";

const JDBC: Record<string, { port: number; url: (o: O) => string; driver: string }> = {
  postgresql: { port: 5432, driver: "org.postgresql.Driver", url: (o) => `jdbc:postgresql://${o.host}:${o.port}/${o.db}${q(o, { ssl: o.ssl ? "require" : "", sslmode: "" }, "postgresql")}` },
  mysql: { port: 3306, driver: "com.mysql.cj.jdbc.Driver", url: (o) => `jdbc:mysql://${o.host}:${o.port}/${o.db}${q(o, {}, "mysql")}` },
  mariadb: { port: 3306, driver: "org.mariadb.jdbc.Driver", url: (o) => `jdbc:mariadb://${o.host}:${o.port}/${o.db}${q(o, {}, "mariadb")}` },
  oracle: { port: 1521, driver: "oracle.jdbc.OracleDriver", url: (o) => `jdbc:oracle:thin:@//${o.host}:${o.port}/${o.db}` },
  sqlserver: { port: 1433, driver: "com.microsoft.sqlserver.jdbc.SQLServerDriver", url: (o) => `jdbc:sqlserver://${o.host}:${o.port};databaseName=${o.db};encrypt=${o.ssl};trustServerCertificate=${!o.ssl}` },
  h2: { port: 9092, driver: "org.h2.Driver", url: (o) => `jdbc:h2:tcp://${o.host}:${o.port}/${o.db}` },
  sqlite: { port: 0, driver: "org.sqlite.JDBC", url: (o) => `jdbc:sqlite:${o.db}` },
  db2: { port: 50000, driver: "com.ibm.db2.jcc.DB2Driver", url: (o) => `jdbc:db2://${o.host}:${o.port}/${o.db}` },
};

interface O { host: string; port: number; db: string; user: string; pass: string; ssl: boolean; params: string; srv: boolean; authDb: string; replicaSet: string; dbIndex: number; jdbcKind: string }

function q(o: O, _extra: Record<string, string>, kind: string) {
  const p = new URLSearchParams(o.params.split("&").filter(Boolean).map((x) => x.split("=") as [string, string]));
  if (kind === "postgresql" && o.ssl) p.set("sslmode", "require");
  if ((kind === "mysql" || kind === "mariadb") && o.ssl) p.set("sslMode", "REQUIRED");
  const s = p.toString();
  return s ? `?${s}` : "";
}
const enc = encodeURIComponent;

function build(db: Db, o: O): { main: string; extra: [string, string][] } {
  if (db === "jdbc") {
    const j = JDBC[o.jdbcKind];
    return { main: j.url(o), extra: [["Driver class", j.driver], ["Spring Boot", `spring.datasource.url=${j.url(o)}\nspring.datasource.username=${o.user}\nspring.datasource.password=${o.pass ? "${DB_PASSWORD}" : ""}`]] };
  }
  if (db === "postgres") {
    const p = new URLSearchParams(o.params.split("&").filter(Boolean).map((x) => x.split("=") as [string, string]));
    if (o.ssl) p.set("sslmode", "require");
    const url = `postgresql://${o.user ? enc(o.user) + (o.pass ? ":" + enc(o.pass) : "") + "@" : ""}${o.host}:${o.port}/${o.db}${p.toString() ? "?" + p : ""}`;
    return { main: url, extra: [["libpq key/value", `host=${o.host} port=${o.port} dbname=${o.db} user=${o.user}${o.pass ? ` password=${o.pass}` : ""}${o.ssl ? " sslmode=require" : ""}`], ["psql", `psql "${url}"`], ["JDBC", `jdbc:postgresql://${o.host}:${o.port}/${o.db}${o.ssl ? "?sslmode=require" : ""}`], ["Env var", `DATABASE_URL="${url}"`]] };
  }
  if (db === "mongodb") {
    const p = new URLSearchParams(o.params.split("&").filter(Boolean).map((x) => x.split("=") as [string, string]));
    if (o.authDb) p.set("authSource", o.authDb);
    if (o.replicaSet && !o.srv) p.set("replicaSet", o.replicaSet);
    if (o.ssl && !o.srv) p.set("tls", "true");
    if (o.srv) { p.set("retryWrites", "true"); p.set("w", "majority"); }
    const hosts = o.srv ? o.host : o.host.split(",").map((h) => (h.includes(":") ? h : `${h}:${o.port}`)).join(",");
    const url = `mongodb${o.srv ? "+srv" : ""}://${o.user ? enc(o.user) + (o.pass ? ":" + enc(o.pass) : "") + "@" : ""}${hosts}/${o.db}${p.toString() ? "?" + p : ""}`;
    return { main: url, extra: [["mongosh", `mongosh "${url}"`], ["Env var", `MONGODB_URI="${url}"`]] };
  }
  const url = `redis${o.ssl ? "s" : ""}://${o.user || o.pass ? `${o.user ? enc(o.user) : ""}${o.pass ? ":" + enc(o.pass) : ""}@` : ""}${o.host}:${o.port}${o.dbIndex ? `/${o.dbIndex}` : ""}`;
  return { main: url, extra: [["redis-cli", `redis-cli -u ${url}`], ["Env var", `REDIS_URL="${url}"`]] };
}

function parse(url: string): Partial<O> & { kind?: Db } {
  try {
    const u = new URL(url.replace(/^jdbc:/, ""));
    const proto = u.protocol.replace(":", "");
    return { host: u.hostname, port: +u.port || undefined, db: u.pathname.replace(/^\//, ""), user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password), params: u.search.slice(1), ssl: /sslmode=require|tls=true/.test(u.search) || proto === "rediss", srv: proto === "mongodb+srv" };
  } catch {
    return {};
  }
}

export default function ConnString({ preset }: ToolProps) {
  const db = (preset?.db as Db) ?? "postgres";
  const defaults: Record<Db, Partial<O>> = { jdbc: { port: 5432, db: "app", jdbcKind: "postgresql" }, postgres: { port: 5432, db: "app" }, mongodb: { port: 27017, db: "app", authDb: "admin" }, redis: { port: 6379, db: "" } };
  const [o, setO] = useState<O>({ host: db === "mongodb" ? "cluster0.abcde.mongodb.net" : "localhost", user: db === "redis" ? "" : "app", pass: "s3cr3t!", ssl: db !== "redis", params: "", srv: db === "mongodb", replicaSet: "", dbIndex: 0, authDb: "", jdbcKind: "postgresql", port: 5432, db: "app", ...defaults[db] } as O);
  const [show, setShow] = useState(false);
  const [paste, setPaste] = useState("");
  const set = (p: Partial<O>) => setO({ ...o, ...p });
  const out = useMemo(() => build(db, o), [db, o]);
  const mask = (s: string) => (show || !o.pass ? s : s.split(enc(o.pass)).join("••••").split(o.pass).join("••••"));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        {db === "jdbc" && <Select label="Database" value={o.jdbcKind} onChange={(k) => set({ jdbcKind: k, port: JDBC[k].port })} options={Object.keys(JDBC).map((k) => [k, k] as [string, string])} />}
        {db === "mongodb" && <Toggle checked={o.srv} onChange={(v) => set({ srv: v })} label="Atlas / SRV record (mongodb+srv://)" />}
        <label className="block text-[12px] text-muted">Host{db === "mongodb" && !o.srv ? "s (comma-separated)" : ""}<TextInput value={o.host} onChange={(e) => set({ host: e.target.value })} className="mt-1 w-full font-mono" /></label>
        <div className="flex gap-2">{!(db === "mongodb" && o.srv) && o.jdbcKind !== "sqlite" && <NumberInput label="Port" value={o.port} onChange={(v) => set({ port: v })} />}{db === "redis" ? <NumberInput label="DB index" value={o.dbIndex} onChange={(v) => set({ dbIndex: v })} min={0} max={15} /> : <label className="flex flex-1 items-center gap-2 text-[12px] text-muted">Database <TextInput value={o.db} onChange={(e) => set({ db: e.target.value })} className="flex-1 font-mono" /></label>}</div>
        <div className="grid grid-cols-2 gap-2"><TextInput value={o.user} onChange={(e) => set({ user: e.target.value })} placeholder="username" className="font-mono" /><TextInput value={o.pass} onChange={(e) => set({ pass: e.target.value })} placeholder="password" type={show ? "text" : "password"} className="font-mono" /></div>
        <Toggle checked={o.ssl} onChange={(v) => set({ ssl: v })} label={db === "redis" ? "TLS (rediss://)" : "Require TLS/SSL"} />
        {db === "mongodb" && <div className="grid grid-cols-2 gap-2"><TextInput value={o.authDb} onChange={(e) => set({ authDb: e.target.value })} placeholder="authSource (admin)" /><TextInput value={o.replicaSet} onChange={(e) => set({ replicaSet: e.target.value })} placeholder="replicaSet" /></div>}
        {db !== "redis" && <label className="block text-[12px] text-muted">Extra parameters<TextInput value={o.params} onChange={(e) => set({ params: e.target.value })} placeholder="connect_timeout=10&application_name=api" className="mt-1 w-full font-mono" /></label>}
        <div className="flex gap-2 border-t border-border pt-3"><TextInput value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="…or paste a URL to parse it" className="flex-1 font-mono" /><Button size="sm" onClick={() => { const p = parse(paste); setO({ ...o, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) }); }}>Parse</Button></div>
      </div>
      <div className="space-y-3">
        <Pane title="Connection string" actions={<><Button size="sm" variant="ghost" onClick={() => setShow(!show)}>{show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button><CopyButton text={out.main} /></>}><p className="p-4 font-mono text-[13px] break-all">{mask(out.main)}</p></Pane>
        {out.extra.map(([k, v]) => <Pane key={k} title={k} actions={<CopyButton text={v} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px] whitespace-pre-wrap">{mask(v)}</pre></Pane>)}
        {/[@:/?#&]/.test(o.pass) && <Status kind="info">Special characters in the password are percent-encoded in URLs (e.g. @ → %40). That&apos;s handled for you.</Status>}
        <p className="text-xs text-faint">Put real credentials in environment variables or a secret manager, not in source code.</p>
      </div>
    </div>
  );
}
