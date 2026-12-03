"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Eye, EyeOff } from "lucide-react";
import { Button, Pane, TextInput } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
let ready: Promise<any> | null = null;
function zx() {
  return (ready ??= (async () => {
    const [{ ZxcvbnFactory }, common, en]: any[] = await Promise.all([import("@zxcvbn-ts/core"), import("@zxcvbn-ts/language-common"), import("@zxcvbn-ts/language-en")]);
    const z = new ZxcvbnFactory({ translations: en.translations, graphs: common.adjacencyGraphs, dictionary: { ...common.dictionary, ...en.dictionary } });
    return (pw: string) => z.check(pw);
  })());
}

const LABELS = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];
const COLORS = ["bg-bad", "bg-bad", "bg-warn", "bg-ok", "bg-ok"];

export default function PwStrength() {
  const [pw, setPw] = useState("Summer2026!");
  const [show, setShow] = useState(true);
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let c = false;
    zx()
      .then((fn) => {
        if (!c) { setR(pw ? fn(pw) : null); setErr(""); }
      })
      .catch((e) => {
        ready = null;
        if (!c) setErr(String(e?.message ?? e));
      });
    return () => {
      c = true;
    };
  }, [pw]);
  const pool = (/[a-z]/.test(pw) ? 26 : 0) + (/[A-Z]/.test(pw) ? 26 : 0) + (/\d/.test(pw) ? 10 : 0) + (/[^\w\s]/.test(pw) ? 33 : 0) + (/\s/.test(pw) ? 1 : 0);
  const naive = pw.length * Math.log2(Math.max(pool, 1));
  const realBits = r ? Math.log2(Math.max(1, r.guesses)) : 0;
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <TextInput value={pw} onChange={(e) => setPw(e.target.value)} type={show ? "text" : "password"} className="!h-12 flex-1 font-mono !text-lg" placeholder="Type a password (it never leaves this page)" autoComplete="off" />
        <Button onClick={() => setShow(!show)}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
      </div>
      {err && <p className="rounded-xl border border-bad/30 bg-bad/5 p-4 text-sm text-bad">Couldn’t load the strength checker: {err}</p>}
      {r && (
        <>
          <div>
            <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{LABELS[r.score]}</span><span className="text-muted">score {r.score}/4</span></div>
            <div className="grid grid-cols-5 gap-1.5">{[0, 1, 2, 3, 4].map((i) => <div key={i} className={clsx("h-2.5 rounded-full transition", i <= r.score ? COLORS[r.score] : "bg-surface-3")} />)}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Online attack (throttled, 100/h)", r.crackTimes.onlineThrottlingXPerHour.display],
              ["Online attack (10/s)", r.crackTimes.onlineNoThrottlingXPerSecond.display],
              ["Offline, slow hash (bcrypt)", r.crackTimes.offlineSlowHashingXPerSecond.display],
              ["Offline, fast hash (MD5/GPU)", r.crackTimes.offlineFastHashingXPerSecond.display],
            ].map(([k, v]) => <div key={k} className="rounded-xl border border-border bg-surface p-3 shadow-card"><div className="text-[11px] text-faint">{k}</div><div className="mt-0.5 font-semibold">{v}</div></div>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Pane title="Why">
              <div className="space-y-2 p-4 text-[13.5px]">
                {r.feedback.warning && <p className="font-medium text-bad">⚠ {r.feedback.warning}</p>}
                {r.feedback.suggestions.map((s: string) => <p key={s} className="text-muted">• {s}</p>)}
                {!r.feedback.warning && !r.feedback.suggestions.length && <p className="text-ok">No obvious weaknesses found.</p>}
                <p className="pt-2 text-[12px] text-faint">Estimated entropy: ~{realBits.toFixed(0)} bits (a naive character-set estimate would say {naive.toFixed(0)} bits; real attackers use dictionaries and patterns).</p>
              </div>
            </Pane>
            <Pane title="Patterns an attacker would try">
              <ul className="divide-y divide-border text-[13px]">{r.sequence.map((s: any, i: number) => <li key={i} className="flex justify-between gap-3 px-3.5 py-2"><code className="font-mono">{s.token}</code><span className="text-muted">{s.pattern}{s.dictionaryName ? ` (${s.dictionaryName})` : ""}{s.l33t ? ", l33t" : ""}{s.reversed ? ", reversed" : ""}</span></li>)}</ul>
            </Pane>
          </div>
        </>
      )}
      <p className="text-xs text-faint">Analysed locally with zxcvbn-ts. Long, random passphrases beat short complex ones. Use a password manager.</p>
    </div>
  );
}
