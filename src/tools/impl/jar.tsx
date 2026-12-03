"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Search } from "lucide-react";
import { javaVersion, parseClass } from "@/lib/classfile";
import { CodeEditor, FileDrop, formatBytes, Pane, Status } from "@/components/ui/kit";

export default function Jar() {
  const [files, setFiles] = useState<Record<string, Uint8Array> | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);

  async function load(f: File[]) {
    setErr("");
    try {
      const { unzipSync } = await import("fflate");
      setFiles(unzipSync(new Uint8Array(await f[0].arrayBuffer())));
      setName(f[0].name);
      setSel("META-INF/MANIFEST.MF");
    } catch (e) {
      setErr("Not a valid JAR/WAR (ZIP) file: " + (e as Error).message);
    }
  }

  const info = useMemo(() => {
    if (!files) return null;
    const names = Object.keys(files).filter((n) => !n.endsWith("/"));
    const classes = names.filter((n) => n.endsWith(".class"));
    const manifest = files["META-INF/MANIFEST.MF"] ? new TextDecoder().decode(files["META-INF/MANIFEST.MF"]) : "";
    const mf = Object.fromEntries(manifest.replace(/\r?\n /g, "").split(/\r?\n/).filter((l) => l.includes(":")).map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
    const majors = new Map<number, number>();
    for (const c of classes.slice(0, 400)) {
      const b = files[c];
      if (b.length > 8 && b[0] === 0xca) majors.set((b[6] << 8) | b[7], (majors.get((b[6] << 8) | b[7]) ?? 0) + 1);
    }
    const pkgs = new Map<string, number>();
    for (const c of classes) {
      const pkg = c.replace(/^(BOOT-INF|WEB-INF)\/classes\//, "").split("/").slice(0, -1).join(".") || "(default)";
      pkgs.set(pkg, (pkgs.get(pkg) ?? 0) + 1);
    }
    const libs = names.filter((n) => /^(BOOT-INF|WEB-INF)\/lib\/.+\.jar$/.test(n)).map((n) => ({ name: n.split("/").pop()!, size: files[n].length }));
    const poms = names.filter((n) => /META-INF\/maven\/.+\/pom\.properties$/.test(n)).map((n) => Object.fromEntries(new TextDecoder().decode(files[n]).split(/\r?\n/).filter((l) => l.includes("=")).map((l) => l.split("="))));
    const kind = names.some((n) => n.startsWith("BOOT-INF/")) ? "Spring Boot executable JAR" : names.some((n) => n.startsWith("WEB-INF/")) ? "Web application (WAR)" : mf["Main-Class"] ? "Executable JAR" : "Library JAR";
    return { names, classes, mf, majors: [...majors.entries()].sort((a, b) => b[1] - a[1]), pkgs: [...pkgs.entries()].sort((a, b) => b[1] - a[1]), libs, poms, kind, total: names.reduce((n, x) => n + files[x].length, 0) };
  }, [files]);

  const selected = useMemo(() => {
    if (!files || !sel || !files[sel]) return null;
    if (sel.endsWith(".class")) {
      try {
        const c = parseClass(files[sel]);
        return { text: `// ${c.version}\n${c.classFlags.join(" ")} class ${c.className}${c.superClass ? ` extends ${c.superClass}` : ""}${c.interfaces.length ? ` implements ${c.interfaces.join(", ")}` : ""} {\n${[...c.fields, ...c.methods].map((m) => "  " + m.sig).join("\n")}\n}` };
      } catch (e) {
        return { text: "Couldn't parse class: " + (e as Error).message };
      }
    }
    const d = files[sel];
    return d.subarray(0, 4000).includes(0) ? { text: `(binary, ${formatBytes(d.length)})` } : { text: new TextDecoder().decode(d.subarray(0, 300000)) };
  }, [files, sel]);

  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".jar,.war,.ear,.aar,.zip"><p className="text-sm font-medium">{name || "Drop a .jar, .war or .ear"}</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {info && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[["Type", info.kind], ["Classes", `${info.classes.length.toLocaleString()} in ${info.pkgs.length} packages`], ["Compiled for", info.majors.map(([m, n]) => `Java ${javaVersion(m)}${info.majors.length > 1 ? ` (${n})` : ""}`).join(", ") || "-"], ["Size (uncompressed)", formatBytes(info.total)]].map(([k, v]) => <div key={k} className="rounded-xl border border-border bg-surface p-3 shadow-card"><div className="text-[11px] text-faint uppercase">{k}</div><div className="mt-0.5 text-[13.5px] font-semibold">{v}</div></div>)}
          </div>
          {info.majors.length > 1 && <Status kind="info">Classes target different Java versions; the highest one decides the minimum JRE.</Status>}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="space-y-4">
              {Object.keys(info.mf).length > 0 && <Pane title="MANIFEST.MF"><table className="w-full text-[12.5px]"><tbody>{Object.entries(info.mf).map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-44 px-3 py-1 font-mono text-accent">{k}</td><td className="px-3 py-1 font-mono break-all">{String(v)}</td></tr>)}</tbody></table></Pane>}
              {info.libs.length > 0 && <Pane title={`Bundled dependencies (${info.libs.length})`} bodyClassName="max-h-64 overflow-auto"><ul className="text-[12.5px]">{info.libs.map((l) => <li key={l.name} className="flex justify-between border-b border-border px-3 py-1 font-mono"><span>{l.name}</span><span className="text-faint">{formatBytes(l.size)}</span></li>)}</ul></Pane>}
              {info.poms.length > 0 && <Pane title="Maven coordinates"><ul className="p-3 font-mono text-[12.5px]">{info.poms.map((p, i) => <li key={i}>{p.groupId}:{p.artifactId}:{p.version}</li>)}</ul></Pane>}
              <Pane title="Packages" bodyClassName="max-h-64 overflow-auto"><ul className="text-[12.5px]">{info.pkgs.map(([p, n]) => <li key={p} className="flex justify-between border-b border-border px-3 py-1 font-mono"><span>{p}</span><span className="text-faint">{n}</span></li>)}</ul></Pane>
            </div>
            <div className="space-y-3">
              <Pane title={`Files (${info.names.length})`}>
                <div className="relative border-b border-border p-2"><Search className="absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-faint" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter (e.g. Controller, .properties)" className="h-8 w-full rounded-md bg-surface-2 pl-7 text-[13px] outline-none" /></div>
                <ul className="max-h-60 overflow-auto text-[12px]">{info.names.filter((n) => !q || n.toLowerCase().includes(q.toLowerCase())).slice(0, 1000).map((n) => <li key={n}><button onClick={() => setSel(n)} className={clsx("flex w-full justify-between border-b border-border px-3 py-1 text-left font-mono hover:bg-surface-2", sel === n && "bg-accent-soft")}><span className="truncate">{n}</span><span className="text-faint">{formatBytes(files![n].length)}</span></button></li>)}</ul>
              </Pane>
              {selected && <Pane title={sel!} bodyClassName="max-h-[360px] overflow-auto"><CodeEditor value={selected.text} readOnly lang={sel!.endsWith(".class") ? "java" : sel!.endsWith(".xml") ? "xml" : sel!.endsWith(".json") ? "json" : sel!.endsWith(".yml") || sel!.endsWith(".yaml") ? "yaml" : "text"} minHeight="0" /></Pane>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
