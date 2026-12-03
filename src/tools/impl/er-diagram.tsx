"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import type { ToolProps } from "..";
import { isDark, renderMermaid } from "@/lib/mermaid";
import { kindOf, parseDdl, type Table } from "@/lib/sqlDdl";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, downloadBlob, Pane, Status } from "@/components/ui/kit";

const SQL = `CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(100)
);
CREATE TABLE teams (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE memberships (
  user_id BIGINT REFERENCES users(id),
  team_id INT REFERENCES teams(id),
  role VARCHAR(20) DEFAULT 'member',
  PRIMARY KEY (user_id, team_id)
);
CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  team_id INT NOT NULL REFERENCES teams(id),
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE tasks (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id),
  assignee_id BIGINT REFERENCES users(id),
  title TEXT NOT NULL,
  done BOOLEAN DEFAULT false
);`;

const PRISMA = `model User {
  id        Int          @id @default(autoincrement())
  email     String       @unique
  name      String?
  posts     Post[]
  profile   Profile?
}

model Profile {
  id     Int    @id @default(autoincrement())
  bio    String
  userId Int    @unique
  user   User   @relation(fields: [userId], references: [id])
}

model Post {
  id        Int        @id @default(autoincrement())
  title     String
  published Boolean    @default(false)
  authorId  Int
  author    User       @relation(fields: [authorId], references: [id])
  tags      Tag[]
}

model Tag {
  id    Int    @id @default(autoincrement())
  name  String @unique
  posts Post[]
}`;

const safe = (s: string) => s.replace(/[^\w]/g, "_");

function sqlToMermaid(tables: Table[]) {
  const lines = ["erDiagram"];
  for (const t of tables) {
    lines.push(`  ${safe(t.name)} {`);
    for (const c of t.columns) {
      const keys = [c.pk && "PK", t.foreignKeys.some((f) => f.columns.includes(c.name)) && "FK", c.unique && !c.pk && "UK"].filter(Boolean).join(",");
      lines.push(`    ${kindOf(c)} ${safe(c.name)}${keys ? " " + keys : ""}${c.nullable ? "" : ' "not null"'}`);
    }
    lines.push("  }");
  }
  for (const t of tables)
    for (const f of t.foreignKeys) {
      const col = t.columns.find((c) => c.name === f.columns[0]);
      const unique = col?.unique || (t.primaryKey.length === 1 && t.primaryKey[0] === f.columns[0]);
      lines.push(`  ${safe(f.table)} ||--${unique ? "o|" : "o{"} ${safe(t.name)} : "${f.columns.join(", ")}"`);
    }
  return lines.join("\n");
}

function prismaToMermaid(src: string) {
  const models = [...src.matchAll(/model\s+(\w+)\s*\{([^}]*)\}/g)];
  const names = new Set(models.map((m) => m[1]));
  const lines = ["erDiagram"];
  const rels: string[] = [];
  for (const [, name, body] of models) {
    lines.push(`  ${name} {`);
    for (const l of body.split("\n").map((x) => x.trim()).filter((x) => x && !x.startsWith("//") && !x.startsWith("@@"))) {
      const m = l.match(/^(\w+)\s+(\w+)(\[\])?(\?)?(.*)$/);
      if (!m) continue;
      const [, field, type, list, opt, attrs] = m;
      if (names.has(type)) {
        if (/@relation/.test(attrs)) rels.push(`  ${type} ||--${list ? "o{" : opt ? "o|" : "o{"} ${name} : "${field}"`);
        else if (list && !models.find((x) => x[1] === type)?.[2].includes(`@relation`)) rels.push(`  ${name} }o--o{ ${type} : "${field}"`);
        continue;
      }
      lines.push(`    ${type}${list ? "_list" : ""} ${field}${/@id/.test(attrs) ? " PK" : /@unique/.test(attrs) ? " UK" : ""}${opt ? ' "optional"' : ""}`);
    }
    lines.push("  }");
  }
  return [...lines, ...Array.from(new Set(rels))].join("\n");
}

export default function ErDiagram({ preset }: ToolProps) {
  const input = (preset?.input as string) ?? "sql";
  const [src, setSrc] = usePref(`er:${input}`, input === "prisma" ? PRISMA : SQL);
  const d = useDeferredValue(src);
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");
  const { code, parseError } = useMemo(() => {
    try {
      return { code: input === "prisma" ? prismaToMermaid(d) : sqlToMermaid(parseDdl(d)), parseError: "" };
    } catch (e) {
      return { code: "", parseError: (e as Error).message };
    }
  }, [d, input]);
  useEffect(() => {
    if (!code) return setErr(parseError);
    renderMermaid(code, isDark()).then((s) => { setSvg(s); setErr(""); }, (e) => setErr(String(e.message ?? e)));
  }, [code, parseError]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
      <div className="space-y-3">
        <Pane title={input === "prisma" ? "schema.prisma" : "CREATE TABLE statements"} bodyClassName="h-[520px] overflow-auto"><CodeEditor value={src} onChange={setSrc} lang={input === "prisma" ? "typescript" : "sql"} minHeight="520px" /></Pane>
        <Pane title="Mermaid source" actions={<CopyButton text={code} />}><pre className="max-h-40 overflow-auto p-3 font-mono text-[11px]">{code}</pre></Pane>
      </div>
      <div className="space-y-3">
        {err && <Status kind="error">{err}</Status>}
        <div className="flex justify-end gap-2">
          <Button size="sm" onClick={() => downloadBlob(svg, "er-diagram.svg", "image/svg+xml")} disabled={!svg}><Download className="h-3.5 w-3.5" /> SVG</Button>
        </div>
        <div className="min-h-[520px] overflow-auto rounded-2xl border border-border bg-surface p-4 [&_svg]:mx-auto [&_svg]:max-w-none" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
    </div>
  );
}
