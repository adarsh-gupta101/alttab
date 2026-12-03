"use client";

import { useCallback, useState } from "react";
import { format, type SqlLanguage } from "sql-formatter";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Segmented, Select } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `select u.id, u.name, count(o.id) as orders, sum(o.total) total_spent from users u left join orders o on o.user_id = u.id and o.status in ('paid','shipped') where u.created_at >= '2026-01-01' and u.deleted_at is null group by u.id, u.name having count(o.id) > 3 order by total_spent desc limit 50;
-- top customers
insert into audit_log (actor, action, created_at) values ('system', 'report', now());`;

const DIALECTS: [SqlLanguage, string][] = [
  ["sql", "Standard SQL"], ["mysql", "MySQL"], ["mariadb", "MariaDB"], ["postgresql", "PostgreSQL"], ["plsql", "Oracle PL/SQL"],
  ["transactsql", "SQL Server (T-SQL)"], ["sqlite", "SQLite"], ["bigquery", "BigQuery"], ["snowflake", "Snowflake"], ["redshift", "Redshift"],
  ["spark", "Spark SQL"], ["db2", "IBM Db2"], ["trino", "Trino / Presto"], ["n1ql", "Couchbase N1QL"],
];

/** Minify SQL without touching string literals or quoted identifiers. */
function minify(sql: string) {
  let out = "";
  let i = 0;
  let pendingSpace = false;
  const tight = /[,;()=<>+*/]/;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "'" || c === '"' || c === "`") {
      let j = i + 1;
      while (j < sql.length && !(sql[j] === c && sql[j + 1] !== c)) j += sql[j] === c ? 2 : 1;
      if (pendingSpace && out && !tight.test(out[out.length - 1])) out += " ";
      pendingSpace = false;
      out += sql.slice(i, j + 1);
      i = j + 1;
    } else if (c === "-" && sql[i + 1] === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
      pendingSpace = true;
    } else if (c === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? sql.length : end + 2;
      pendingSpace = true;
    } else if (/\s/.test(c)) {
      pendingSpace = true;
      i++;
    } else {
      if (pendingSpace && out && !tight.test(c) && !tight.test(out[out.length - 1])) out += " ";
      pendingSpace = false;
      out += c;
      if (c === ";") out += "\n";
      i++;
    }
  }
  return out.replace(/\n /g, "\n").trim();
}

export default function SqlFormat({ preset }: ToolProps) {
  const [dialect, setDialect] = usePref<SqlLanguage>(`sql-dialect:${preset?.dialect ?? "sql"}`, (preset?.dialect as SqlLanguage) ?? "sql");
  const [mode, setMode] = useState<"format" | "minify">(preset?.minify ? "minify" : "format");
  const [kwCase, setKwCase] = usePref<"upper" | "lower" | "preserve">("sql-kwcase", "upper");
  const [indent, setIndent] = usePref("sql-indent", 2);
  const [style, setStyle] = usePref<"standard" | "tabularLeft" | "tabularRight">("sql-style", "standard");

  const run = useCallback(
    (input: string) => {
      if (mode === "minify") return { output: minify(input) };
      const out = format(input, { language: dialect, keywordCase: kwCase, functionCase: kwCase, dataTypeCase: kwCase, tabWidth: indent, indentStyle: style, linesBetweenQueries: 2 });
      return { output: out };
    },
    [dialect, kwCase, indent, style, mode],
  );

  return (
    <Transform
      id="sql"
      sample={SAMPLE}
      run={run}
      inputLang="sql"
      outputLang="sql"
      downloadName="query.sql"
      accept=".sql,.txt"
      options={
        <>
          <Segmented value={mode} onChange={setMode} options={[["format", "Format"], ["minify", "Minify"]]} />
          <Select value={dialect} onChange={setDialect} options={DIALECTS} />
          {mode === "format" && (
            <>
              <Select label="Keywords" value={kwCase} onChange={setKwCase} options={[["upper", "UPPER"], ["lower", "lower"], ["preserve", "Keep"]]} />
              <Select label="Indent" value={indent} onChange={setIndent} options={[[2, "2"], [4, "4"]]} />
              <Select label="Style" value={style} onChange={setStyle} options={[["standard", "Standard"], ["tabularLeft", "Tabular left"], ["tabularRight", "Tabular right"]]} />
            </>
          )}
        </>
      }
    />
  );
}
