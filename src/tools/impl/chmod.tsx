"use client";

import { useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { CopyButton, Pane, TextInput, Toggle } from "@/components/ui/kit";

const WHO = ["Owner", "Group", "Others"] as const;
const PERMS = [["r", "Read", 4], ["w", "Write", 2], ["x", "Execute", 1]] as const;

const PRESETS: [string, string][] = [["644", "Files: owner edits, everyone reads"], ["755", "Scripts & directories"], ["600", "Private files (SSH keys)"], ["700", "Private directory"], ["664", "Shared group files"], ["775", "Shared group directory"], ["777", "Everyone can do everything (avoid)"], ["400", "Read-only for owner"]];

function parse(v: string): number[] | null {
  const s = v.trim();
  if (/^[0-7]{3,4}$/.test(s)) return s.padStart(4, "0").split("").map(Number);
  const m = s.match(/^[-dlcbps]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])$/);
  if (!m) return null;
  let special = 0;
  const digits = [m[1], m[2], m[3]].map((g, i) => {
    let n = 0;
    if (g[0] === "r") n += 4;
    if (g[1] === "w") n += 2;
    if (/[xst]/.test(g[2])) n += 1;
    if (/[sStT]/.test(g[2])) special += [4, 2, 1][i];
    return n;
  });
  return [special, ...digits];
}

function symbolic(d: number[]) {
  const [sp, ...ug] = d;
  return ug
    .map((n, i) => {
      const r = n & 4 ? "r" : "-";
      const w = n & 2 ? "w" : "-";
      const x = n & 1;
      const s = sp & [4, 2, 1][i];
      const c = i < 2 ? (s ? (x ? "s" : "S") : x ? "x" : "-") : s ? (x ? "t" : "T") : x ? "x" : "-";
      return r + w + c;
    })
    .join("");
}

function explain(d: number[]) {
  const words = (n: number) => [n & 4 && "read", n & 2 && "write", n & 1 && "execute"].filter(Boolean).join(", ") || "nothing";
  const out = WHO.map((w, i) => `${w} can ${words(d[i + 1])}.`);
  if (d[0] & 4) out.push("setuid: runs with the owner's privileges.");
  if (d[0] & 2) out.push("setgid: runs with the group's privileges (on directories, new files inherit the group).");
  if (d[0] & 1) out.push("Sticky bit: only the owner can delete files in this directory (like /tmp).");
  if (d[3] & 2) out.push("⚠ Others can write: anyone on the system can modify this.");
  return out;
}

function Chmod() {
  const [d, setD] = useState([0, 6, 4, 4]);
  const [input, setInput] = useState("");
  const [recursive, setRecursive] = useState(false);
  const octal = (d[0] ? String(d[0]) : "") + d.slice(1).join("");
  const toggle = (who: number, bit: number) => setD(d.map((v, i) => (i === who + 1 ? v ^ bit : v)));
  const cmd = `chmod ${recursive ? "-R " : ""}${octal} file`;
  const sym = `chmod ${recursive ? "-R " : ""}u=${symbolic([0, d[1], 0, 0]).slice(0, 3).replace(/-/g, "")},g=${symbolic([0, 0, d[2], 0]).slice(3, 6).replace(/-/g, "")},o=${symbolic([0, 0, 0, d[3]]).slice(6).replace(/-/g, "")} file`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-border bg-surface p-5 shadow-card">
        <div>
          <div className="text-[11px] text-faint uppercase">Octal</div>
          <div className="font-mono text-4xl font-bold text-accent">{octal}</div>
        </div>
        <div>
          <div className="text-[11px] text-faint uppercase">Symbolic</div>
          <div className="font-mono text-2xl">{"-" + symbolic(d)}</div>
        </div>
        <TextInput
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            const p = parse(e.target.value);
            if (p) setD(p);
          }}
          placeholder="Type 755, 0644 or rwxr-xr-x"
          className="ml-auto w-60 font-mono"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {WHO.map((w, i) => (
          <div key={w} className="rounded-xl border border-border bg-surface p-4 shadow-card">
            <div className="flex justify-between font-semibold">
              {w}
              <span className="font-mono text-accent">{d[i + 1]}</span>
            </div>
            <div className="mt-3 space-y-2">
              {PERMS.map(([k, label, bit]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={!!(d[i + 1] & bit)} onChange={() => toggle(i, bit)} className="h-4 w-4 accent-[var(--accent)]" />
                  {label} <span className="ml-auto font-mono text-faint">{k} = {bit}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 rounded-xl border border-border bg-surface p-3 text-[13px]">
        {[["setuid", 4], ["setgid", 2], ["sticky", 1]].map(([l, bit]) => (
          <label key={l} className="flex items-center gap-2"><input type="checkbox" checked={!!(d[0] & (bit as number))} onChange={() => setD([d[0] ^ (bit as number), ...d.slice(1)])} className="accent-[var(--accent)]" /> {l}</label>
        ))}
        <Toggle checked={recursive} onChange={setRecursive} label="Recursive (-R)" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="In plain words">
          <ul className="space-y-1 p-4 text-[13.5px]">{explain(d).map((l) => <li key={l} className={clsx(l.startsWith("⚠") && "text-warn")}>{l}</li>)}</ul>
        </Pane>
        <Pane title="Commands">
          {[cmd, sym].map((c) => (
            <div key={c} className="flex items-center justify-between border-b border-border px-3.5 py-2 last:border-0"><code className="font-mono text-[13px]">{c}</code><CopyButton text={c} label="" /></div>
          ))}
        </Pane>
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([p, l]) => (
          <button key={p} onClick={() => setD(parse(p)!)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-left text-[12.5px] hover:border-accent"><b className="font-mono">{p}</b> <span className="text-muted">{l}</span></button>
        ))}
      </div>
    </div>
  );
}

function Umask() {
  const [mask, setMask] = useState("022");
  const m = /^[0-7]{3,4}$/.test(mask) ? mask.slice(-3).split("").map(Number) : null;
  const file = m ? m.map((x) => 6 & ~x) : null;
  const dir = m ? m.map((x) => 7 & ~x) : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card">
        <label className="flex items-center gap-3"><span className="text-sm text-muted">umask</span><TextInput value={mask} onChange={(e) => setMask(e.target.value)} className="!h-12 w-28 text-center font-mono !text-2xl" /></label>
        {file && dir && (
          <>
            <div><div className="text-[11px] text-faint uppercase">New files</div><div className="font-mono text-2xl font-bold">{file.join("")} <span className="text-base font-normal text-muted">-{symbolic([0, ...file])}</span></div></div>
            <div><div className="text-[11px] text-faint uppercase">New directories</div><div className="font-mono text-2xl font-bold">{dir.join("")} <span className="text-base font-normal text-muted">d{symbolic([0, ...dir])}</span></div></div>
          </>
        )}
      </div>
      <Pane title="How umask works">
        <div className="space-y-2 p-4 text-[13.5px] text-muted">
          <p>The umask removes permissions from the defaults: files start at <b className="text-fg">666</b> and directories at <b className="text-fg">777</b>, then every bit set in the umask is turned off.</p>
          <p>Common values: <code className="font-mono">022</code> (files 644, dirs 755: the usual default), <code className="font-mono">002</code> (group-writable: 664/775), <code className="font-mono">077</code> (private: 600/700).</p>
          <p>Set it for a shell with <code className="font-mono">umask {mask}</code>, or permanently in ~/.bashrc or ~/.profile. For systemd services use <code className="font-mono">UMask={mask.padStart(4, "0")}</code>.</p>
        </div>
      </Pane>
    </div>
  );
}

export default function ChmodTool({ preset }: ToolProps) {
  return preset?.mode === "umask" ? <Umask /> : <Chmod />;
}
