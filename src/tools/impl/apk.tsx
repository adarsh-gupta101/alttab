"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { CodeEditor, FileDrop, formatBytes, Pane, Status } from "@/components/ui/kit";

/* Minimal Android binary XML (AXML) decoder → XML text. */
function decodeAxml(buf: Uint8Array): string {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let strings: string[] = [];
  const ns: Record<string, string> = {};
  let out = "";
  let depth = 0;
  let off = 8;
  const str = (i: number) => (i === 0xffffffff ? "" : strings[i] ?? "");
  while (off < buf.length) {
    const type = v.getUint16(off, true);
    const headerSize = v.getUint16(off + 2, true);
    const size = v.getUint32(off + 4, true);
    if (!size) break;
    if (type === 0x0001) {
      const count = v.getUint32(off + 8, true);
      const flags = v.getUint32(off + 16, true);
      const stringsStart = v.getUint32(off + 20, true);
      const utf8 = (flags & 0x100) !== 0;
      strings = [];
      for (let i = 0; i < count; i++) {
        let p = off + stringsStart + v.getUint32(off + headerSize + i * 4, true);
        if (utf8) {
          let n = buf[p++];
          if (n & 0x80) p++;
          n = buf[p++];
          if (n & 0x80) n = ((n & 0x7f) << 8) | buf[p++];
          strings.push(new TextDecoder().decode(buf.subarray(p, p + n)));
        } else {
          let n = v.getUint16(p, true);
          p += 2;
          if (n & 0x8000) { n = ((n & 0x7fff) << 16) | v.getUint16(p, true); p += 2; }
          strings.push(new TextDecoder("utf-16le").decode(buf.subarray(p, p + n * 2)));
        }
      }
    } else if (type === 0x0100) {
      ns[str(v.getUint32(off + 20, true))] = str(v.getUint32(off + 16, true));
    } else if (type === 0x0102) {
      const name = str(v.getUint32(off + 20, true));
      const attrStart = v.getUint16(off + 24, true);
      const attrCount = v.getUint16(off + 28, true);
      const attrs: string[] = [];
      for (let i = 0; i < attrCount; i++) {
        const a = off + 16 + attrStart + i * 20;
        const nsUri = str(v.getUint32(a, true));
        const an = str(v.getUint32(a + 4, true));
        const raw = v.getUint32(a + 8, true);
        const dtype = buf[a + 15];
        const data = v.getUint32(a + 16, true);
        let val: string;
        if (raw !== 0xffffffff) val = str(raw);
        else if (dtype === 0x12) val = data ? "true" : "false";
        else if (dtype === 0x10) val = String(data | 0);
        else if (dtype === 0x11) val = `0x${data.toString(16)}`;
        else if (dtype === 0x01) val = `@0x${data.toString(16)}`;
        else val = String(data);
        const prefix = nsUri ? (ns[nsUri] ?? "android") + ":" : "";
        attrs.push(`${prefix}${an}="${val.replace(/"/g, "&quot;")}"`);
      }
      const nsDecl = depth === 0 ? Object.entries(ns).map(([u, p]) => ` xmlns:${p}="${u}"`).join("") : "";
      out += `${"  ".repeat(depth)}<${name}${nsDecl}${attrs.length ? "\n" + attrs.map((x) => "  ".repeat(depth + 2) + x).join("\n") : ""}>\n`;
      depth++;
    } else if (type === 0x0103) {
      depth--;
      out += `${"  ".repeat(depth)}</${str(v.getUint32(off + 20, true))}>\n`;
    }
    off += size;
  }
  return out;
}

const DANGEROUS = /READ_CONTACTS|WRITE_CONTACTS|READ_SMS|SEND_SMS|RECEIVE_SMS|READ_CALL_LOG|CALL_PHONE|RECORD_AUDIO|CAMERA|ACCESS_FINE_LOCATION|ACCESS_COARSE_LOCATION|ACCESS_BACKGROUND_LOCATION|READ_PHONE_STATE|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|BODY_SENSORS|SYSTEM_ALERT_WINDOW|REQUEST_INSTALL_PACKAGES|READ_MEDIA_/;

export default function Apk() {
  const [files, setFiles] = useState<Record<string, Uint8Array> | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  async function load(f: File[]) {
    setErr("");
    try {
      const { unzipSync } = await import("fflate");
      const z = unzipSync(new Uint8Array(await f[0].arrayBuffer()));
      if (!z["AndroidManifest.xml"]) throw new Error("No AndroidManifest.xml. Is this an APK? (AAB bundles keep it in base/manifest/.)");
      setFiles(z);
      setName(f[0].name);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  const info = useMemo(() => {
    if (!files) return null;
    let xml = "";
    try { xml = decodeAxml(files["AndroidManifest.xml"]); } catch (e) { xml = "Couldn't decode manifest: " + (e as Error).message; }
    const attr = (tag: string, a: string) => xml.match(new RegExp(`<${tag}[^>]*?${a}="([^"]*)"`, "s"))?.[1];
    const all = (tag: string) => [...xml.matchAll(new RegExp(`<${tag}[^>]*?android:name="([^"]*)"`, "gs"))].map((m) => m[1]);
    const names = Object.keys(files);
    const dex = names.filter((n) => /^classes\d*\.dex$/.test(n));
    const abis = Array.from(new Set(names.filter((n) => n.startsWith("lib/")).map((n) => n.split("/")[1])));
    const byDir = new Map<string, number>();
    names.forEach((n) => { const d = n.includes("/") ? n.split("/")[0] + "/" : n; byDir.set(d, (byDir.get(d) ?? 0) + files[n].length); });
    return {
      xml, pkg: attr("manifest", "package"), versionName: attr("manifest", "android:versionName"), versionCode: attr("manifest", "android:versionCode"), minSdk: attr("uses-sdk", "android:minSdkVersion"), targetSdk: attr("uses-sdk", "android:targetSdkVersion"),
      perms: all("uses-permission"), activities: all("activity"), services: all("service"), receivers: all("receiver"), providers: all("provider"), dex, abis, debuggable: /android:debuggable="true"/.test(xml), cleartext: /usesCleartextTraffic="true"/.test(xml),
      sizes: [...byDir.entries()].sort((a, b) => b[1] - a[1]), total: names.reduce((n, x) => n + files[x].length, 0),
    };
  }, [files]);
  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".apk"><p className="text-sm font-medium">{name || "Drop an .apk file"}</p><p className="text-xs text-muted">Unpacked and decoded locally.</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {info && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[["Package", info.pkg], ["Version", `${info.versionName ?? "?"} (${info.versionCode ?? "?"})`], ["SDK", `min ${info.minSdk ?? "?"} · target ${info.targetSdk ?? "?"}`], ["Native ABIs", info.abis.join(", ") || "none (pure Java/Kotlin)"]].map(([k, v]) => <div key={k} className="rounded-xl border border-border bg-surface p-3 shadow-card"><div className="text-[11px] text-faint uppercase">{k}</div><div className="mt-0.5 font-mono text-[13px] font-semibold break-all">{v ?? "-"}</div></div>)}
          </div>
          {info.debuggable && <Status kind="error">android:debuggable is true. This build should not be shipped.</Status>}
          {info.cleartext && <Status kind="info">usesCleartextTraffic is enabled (allows plain HTTP).</Status>}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <Pane title={`Permissions (${info.perms.length})`}><ul className="max-h-72 overflow-auto text-[12.5px]">{info.perms.map((p) => <li key={p} className={clsx("border-b border-border px-3 py-1 font-mono", DANGEROUS.test(p) && "text-bad")}>{p.replace("android.permission.", "")}{DANGEROUS.test(p) && <span className="ml-2 text-[10.5px] font-semibold uppercase">dangerous</span>}</li>)}</ul></Pane>
              <Pane title="Components"><div className="max-h-72 overflow-auto p-3 text-[12px]">{[["Activities", info.activities], ["Services", info.services], ["Receivers", info.receivers], ["Providers", info.providers]].map(([l, list]) => (list as string[]).length > 0 && <div key={l as string} className="mb-2"><div className="font-semibold">{l as string} ({(list as string[]).length})</div>{(list as string[]).map((x) => <div key={x} className="truncate font-mono text-muted">{x}</div>)}</div>)}</div></Pane>
              <Pane title={`Size: ${formatBytes(info.total)} uncompressed`}><table className="w-full text-[12.5px]"><tbody>{info.sizes.slice(0, 12).map(([d, s]) => <tr key={d} className="border-b border-border last:border-0"><td className="px-3 py-1 font-mono">{d}</td><td className="w-1/2 px-3"><div className="h-2 rounded bg-accent" style={{ width: `${(s / info.total) * 100}%` }} /></td><td className="px-3 py-1 text-right tabular-nums">{formatBytes(s)}</td></tr>)}</tbody></table><p className="px-3 py-2 text-[11.5px] text-faint">{info.dex.length} DEX file{info.dex.length === 1 ? "" : "s"}{info.dex.length > 1 ? " (multidex)" : ""}</p></Pane>
            </div>
            <Pane title="AndroidManifest.xml (decoded)" bodyClassName="max-h-[760px] overflow-auto"><CodeEditor value={info.xml} readOnly lang="xml" minHeight="0" /></Pane>
          </div>
        </>
      )}
    </div>
  );
}
