"use client";

import { useState } from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { parseClass } from "@/lib/classfile";
import { CopyButton, FileDrop, Pane, Status, Toggle } from "@/components/ui/kit";

export default function Javap() {
  const [cls, setCls] = useState<ReturnType<typeof parseClass> | null>(null);
  const [err, setErr] = useState("");
  const [showCode, setShowCode] = useState(true);
  const [open, setOpen] = useState<Set<number>>(new Set([0, 1]));

  async function load(f: File[]) {
    setErr("");
    try {
      let buf = new Uint8Array(await f[0].arrayBuffer());
      if (buf[0] === 0x50 && buf[1] === 0x4b) {
        const { unzipSync } = await import("fflate");
        const files = unzipSync(buf, { filter: (x) => x.name.endsWith(".class") });
        const first = Object.keys(files)[0];
        if (!first) throw new Error("No .class files in this archive. Use the JAR Inspector to browse it.");
        buf = files[first];
      }
      setCls(parseClass(buf));
    } catch (e) {
      setErr((e as Error).message);
      setCls(null);
    }
  }

  const text = cls
    ? `// Compiled from ${cls.sourceFile || "?"} · class file ${cls.version}\n${cls.classFlags.join(" ")} class ${cls.className}${cls.superClass && cls.superClass !== "java.lang.Object" ? ` extends ${cls.superClass}` : ""}${cls.interfaces.length ? ` implements ${cls.interfaces.join(", ")}` : ""} {\n${cls.fields.map((f) => `  ${f.sig}`).join("\n")}${cls.fields.length ? "\n\n" : ""}${cls.methods.map((m) => `  ${m.sig}${showCode && m.bytecode.length ? `\n    Code:\n${m.bytecode.map((b) => "    " + b).join("\n")}` : ""}`).join("\n\n")}\n}\n`
    : "";

  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".class,.jar"><p className="text-sm font-medium">Drop a .class file (or a .jar to open its first class)</p><p className="text-xs text-muted">Shows the class structure and bytecode like <code>javap -c -p</code>. Parsed in your browser.</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {cls && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[["Class", cls.className], ["Extends", cls.superClass || "-"], ["Compiled for", cls.version], ["Source file", cls.sourceFile || "-"]].map(([k, v]) => <div key={k} className="rounded-xl border border-border bg-surface p-3 shadow-card"><div className="text-[11px] text-faint uppercase">{k}</div><div className="mt-0.5 font-mono text-[13px] font-semibold break-all">{v}</div></div>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Pane title={`${cls.fields.length} fields · ${cls.methods.length} methods`} bodyClassName="max-h-[600px] overflow-auto">
              <div className="p-2 font-mono text-[12.5px]">
                {cls.fields.map((f, i) => <div key={i} className="px-2 py-0.5 text-[oklch(0.58_0.17_260)]">{f.sig}</div>)}
                {cls.methods.map((m, i) => (
                  <div key={i}>
                    <button onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} className="flex w-full items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-surface-2">
                      <ChevronRight className={clsx("h-3.5 w-3.5 shrink-0 text-faint transition-transform", open.has(i) && "rotate-90")} />
                      <span className="font-medium">{m.sig}</span>
                      <span className="ml-auto text-[11px] text-faint">{m.bytecode.length} ops</span>
                    </button>
                    {open.has(i) && m.bytecode.length > 0 && <pre className="ml-5 border-l border-border pl-3 text-[11.5px] text-muted">{m.bytecode.join("\n")}</pre>}
                  </div>
                ))}
              </div>
            </Pane>
            <Pane title="javap -c -p output" actions={<><Toggle checked={showCode} onChange={setShowCode} label="Bytecode" /><CopyButton text={text} /></>} bodyClassName="max-h-[600px] overflow-auto">
              <pre className="p-3.5 font-mono text-[12px]">{text}</pre>
            </Pane>
          </div>
          <p className="text-xs text-faint">This is a disassembler: it shows declarations and JVM bytecode, not reconstructed Java statements.</p>
        </>
      )}
    </div>
  );
}
