"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { RefreshCw } from "lucide-react";
import type { ToolProps } from "..";
import { bytesToBase64, bytesToHex } from "@/lib/bytes";
import { Button, CopyButton, DownloadButton, NumberInput, Pane, Segmented, Select, TextInput, Toggle, Toolbar } from "@/components/ui/kit";

type Mode = "password" | "passphrase" | "string" | "apikey" | "jwt";

const WORDS = (
  "able acid aged also area army away baby back ball band bank base bath bear beat bell belt best bird blow blue boat body bold bone book boom born boss both bowl bulk burn bush busy cake calm came camp card care cart case cash cast cell chat chip city clay club coal coat code cold cook cool cope copy core cost crew crop dark data date dawn days dead deal dear debt deep desk dial diet disc dock does done door dose down draw drew drop drum dual duke dust duty each earn ease east easy edge else even ever exit face fact fair fall farm fast fate fear feed feel file fill film find fine fire firm fish five flag flat flow folk food foot ford form fort four free from fuel full fund gain game gate gave gear gift girl give glad goal goes gold golf gone good gray grew grid grow gulf hair half hall hand hang hard harm hate have head hear heat held hell help here hero high hill hire hold hole holy home hope host hour huge hung hunt hurt idea inch into iron item jazz join jump jury just keen keep kept kick kind king knee knew know lack lady laid lake land lane last late lead left lens less life lift like line link list live load loan lock logo long look lord lose loss lost love luck made mail main make male many mark mass mate meal mean meat meet menu mere mild mile milk mill mind mine miss mode mood moon more most move much must name navy near neck need news next nice nine none nose note okay once only open oral over pace pack page paid pain pair palm park part pass past path peak pick pile pine pink pipe plan play plot plug plus poem poet pole pool poor port pose post pull pure push quiz race rail rain rank rare rate read real rear rely rent rest rice rich ride ring rise risk road rock role roll roof room root rose rule rush safe sail salt same sand save seat seed seek seem seen self sell send ship shoe shop shot show shut sick side sign silk sing site size skin slip slow snow soft soil sold sole some song soon sort soul spot star stay step stop such suit sure take tale talk tall tank tape task team tech tell tend term test text than that them then they thin this thus tide tile time tiny told tone took tool tour town tree trip true tube tune turn twin type unit upon used user vast very view vote wage wait wake walk wall want warm wash wave ways weak wear week well went were west what when whom wide wife wild will wind wine wing wire wise wish with wolf wood word wore work yard yeah year your zero zone"
).split(" ");

const SETS = { upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", lower: "abcdefghijklmnopqrstuvwxyz", digits: "0123456789", symbols: "!@#$%^&*()-_=+[]{};:,.<>/?~" };
const AMBIGUOUS = /[O0oIl1|`'"]/g;
const BASE62 = SETS.digits + SETS.upper + SETS.lower;

/** Uniform random index in [0, n) using rejection sampling. */
function randInt(n: number) {
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= max);
  return buf[0] % n;
}
const pick = (s: string) => s[randInt(s.length)];

function strength(bits: number) {
  if (bits < 40) return { label: "Weak", color: "bg-bad", pct: 20 };
  if (bits < 60) return { label: "Fair", color: "bg-warn", pct: 45 };
  if (bits < 80) return { label: "Strong", color: "bg-ok", pct: 72 };
  return { label: "Very strong", color: "bg-ok", pct: 100 };
}

export default function SecretGen({ preset }: ToolProps) {
  const [mode, setMode] = useState<Mode>((preset?.mode as Mode) ?? "password");
  const [count, setCount] = useState(5);
  // password / string
  const [length, setLength] = useState(mode === "string" ? 32 : 20);
  const [opts, setOpts] = useState({ upper: true, lower: true, digits: true, symbols: true, noAmbiguous: false });
  const [charset, setCharset] = useState("alnum");
  const [custom, setCustom] = useState("abc123");
  // passphrase
  const [words, setWords] = useState(5);
  const [sep, setSep] = useState("-");
  const [cap, setCap] = useState(true);
  const [num, setNum] = useState(true);
  // api key / jwt
  const [bytes, setBytes] = useState(32);
  const [enc, setEnc] = useState<"hex" | "base64" | "base64url" | "base62">(mode === "jwt" ? "base64" : "base62");
  const [prefix, setPrefix] = useState("sk_live_");
  const [out, setOut] = useState<string[]>([]);
  const [bits, setBits] = useState(0);

  const generate = useCallback(() => {
    const n = Math.max(1, Math.min(count || 1, 500));
    let gen: () => string;
    let entropy = 0;
    if (mode === "password" || mode === "string") {
      let pool = "";
      if (mode === "password") {
        (["upper", "lower", "digits", "symbols"] as const).forEach((k) => opts[k] && (pool += SETS[k]));
        if (opts.noAmbiguous) pool = pool.replace(AMBIGUOUS, "");
      } else {
        pool = { alnum: BASE62, letters: SETS.upper + SETS.lower, lower: SETS.lower + SETS.digits, hex: "0123456789abcdef", digits: SETS.digits, custom }[charset] ?? BASE62;
      }
      pool = Array.from(new Set(pool)).join("");
      if (!pool) pool = SETS.lower;
      const L = Math.max(4, Math.min(length || 16, 512));
      entropy = L * Math.log2(pool.length);
      gen = () => {
        let s = "";
        for (let i = 0; i < L; i++) s += pick(pool);
        // guarantee one of each selected class for passwords
        if (mode === "password") {
          const req = (["upper", "lower", "digits", "symbols"] as const).filter((k) => opts[k]).map((k) => (opts.noAmbiguous ? SETS[k].replace(AMBIGUOUS, "") : SETS[k]));
          if (req.some((r) => ![...s].some((c) => r.includes(c)))) return gen();
        }
        return s;
      };
    } else if (mode === "passphrase") {
      const W = Math.max(3, Math.min(words || 5, 12));
      entropy = W * Math.log2(WORDS.length) + (num ? Math.log2(100) : 0);
      gen = () => {
        const ws = Array.from({ length: W }, () => {
          const w = WORDS[randInt(WORDS.length)];
          return cap ? w[0].toUpperCase() + w.slice(1) : w;
        });
        if (num) ws.push(String(randInt(100)));
        return ws.join(sep);
      };
    } else {
      const B = Math.max(8, Math.min(bytes || 32, 128));
      entropy = B * 8;
      gen = () => {
        const b = crypto.getRandomValues(new Uint8Array(B));
        let s: string;
        if (enc === "hex") s = bytesToHex(b);
        else if (enc === "base64") s = bytesToBase64(b);
        else if (enc === "base64url") s = bytesToBase64(b, true);
        else {
          // base62 of the same entropy
          const chars = Math.ceil((B * 8) / Math.log2(62));
          s = Array.from({ length: chars }, () => pick(BASE62)).join("");
        }
        return mode === "apikey" ? prefix + s : s;
      };
    }
    setBits(entropy);
    setOut(Array.from({ length: n }, gen));
  }, [mode, count, length, opts, charset, custom, words, sep, cap, num, bytes, enc, prefix]);

  useEffect(generate, [generate]);

  const s = strength(bits);
  const text = out.join("\n");

  return (
    <div>
      <Toolbar>
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m === "jwt") setEnc("base64");
            if (m === "apikey") setEnc("base62");
          }}
          options={[["password", "Password"], ["passphrase", "Passphrase"], ["string", "Random string"], ["apikey", "API key"], ["jwt", "JWT secret"]]}
        />
      </Toolbar>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-4 rounded-xl border border-border bg-surface p-4 shadow-card">
          {(mode === "password" || mode === "string") && (
            <div>
              <div className="mb-1 flex justify-between text-[12px] font-medium text-muted">
                <span>Length</span>
                <span className="tabular-nums text-fg">{length}</span>
              </div>
              <input type="range" min={4} max={128} value={length} onChange={(e) => setLength(+e.target.value)} className="w-full accent-[var(--accent)]" />
            </div>
          )}
          {mode === "password" && (
            <div className="grid grid-cols-2 gap-3">
              <Toggle checked={opts.upper} onChange={(v) => setOpts({ ...opts, upper: v })} label="A-Z" />
              <Toggle checked={opts.lower} onChange={(v) => setOpts({ ...opts, lower: v })} label="a-z" />
              <Toggle checked={opts.digits} onChange={(v) => setOpts({ ...opts, digits: v })} label="0-9" />
              <Toggle checked={opts.symbols} onChange={(v) => setOpts({ ...opts, symbols: v })} label="!@#$" />
              <div className="col-span-2">
                <Toggle checked={opts.noAmbiguous} onChange={(v) => setOpts({ ...opts, noAmbiguous: v })} label="Exclude look-alikes (O 0 l 1 |)" />
              </div>
            </div>
          )}
          {mode === "string" && (
            <div className="flex flex-wrap items-center gap-2">
              <Select label="Characters" value={charset} onChange={setCharset} options={[["alnum", "A-Z a-z 0-9"], ["letters", "Letters"], ["lower", "a-z 0-9"], ["hex", "Hex"], ["digits", "Digits"], ["custom", "Custom"]]} />
              {charset === "custom" && <TextInput value={custom} onChange={(e) => setCustom(e.target.value)} className="flex-1 font-mono" />}
            </div>
          )}
          {mode === "passphrase" && (
            <div className="space-y-3">
              <NumberInput label="Words" value={words} onChange={setWords} min={3} max={12} />
              <Select label="Separator" value={sep} onChange={setSep} options={[["-", "Hyphen -"], [" ", "Space"], [".", "Dot ."], ["_", "Underscore _"], ["", "None"]]} />
              <div className="flex gap-4">
                <Toggle checked={cap} onChange={setCap} label="Capitalise" />
                <Toggle checked={num} onChange={setNum} label="Add a number" />
              </div>
            </div>
          )}
          {(mode === "apikey" || mode === "jwt") && (
            <div className="space-y-3">
              <Select label="Random bytes" value={bytes} onChange={setBytes} options={[[16, "16 (128-bit)"], [24, "24 (192-bit)"], [32, "32 (256-bit)"], [48, "48 (384-bit)"], [64, "64 (512-bit)"]]} />
              <Select label="Encoding" value={enc} onChange={setEnc} options={[["base62", "Base62"], ["hex", "Hex"], ["base64", "Base64"], ["base64url", "Base64URL"]]} />
              {mode === "apikey" && (
                <label className="flex items-center gap-2">
                  <span className="text-[12px] font-medium text-muted">Prefix</span>
                  <TextInput value={prefix} onChange={(e) => setPrefix(e.target.value)} className="flex-1 font-mono" placeholder="e.g. sk_live_" />
                </label>
              )}
              {mode === "jwt" && <p className="text-xs text-muted">Use at least 32 bytes for HS256, 48 for HS384 and 64 for HS512.</p>}
            </div>
          )}
          <NumberInput label="How many" value={count} onChange={setCount} min={1} max={500} />
          <div>
            <div className="mb-1.5 flex justify-between text-[12px]">
              <span className="font-medium text-muted">Strength</span>
              <span className="font-medium">
                {s.label} · ~{Math.round(bits)} bits
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-3">
              <div className={clsx("h-full rounded-full transition-all duration-500", s.color)} style={{ width: `${s.pct}%` }} />
            </div>
          </div>
          <Button variant="primary" onClick={generate} className="w-full">
            <RefreshCw className="h-3.5 w-3.5" /> Generate new
          </Button>
        </div>
        <Pane title="Results" actions={<><CopyButton text={text} label="Copy all" /><DownloadButton data={text} filename="secrets.txt" /></>}>
          <ul className="divide-y divide-border">
            {out.map((p, i) => (
              <li key={i} className="group flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-surface-2">
                <code className="font-mono text-[14px] break-all">{p}</code>
                <CopyButton text={p} label="" />
              </li>
            ))}
          </ul>
        </Pane>
      </div>
      <p className="mt-3 text-xs text-faint">Generated with the Web Crypto API (crypto.getRandomValues) using unbiased sampling. Nothing is stored or sent.</p>
    </div>
  );
}
