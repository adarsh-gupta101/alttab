"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Download, KeyRound } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, downloadBlob, FileDrop, Pane, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
let forgeP: Promise<any> | null = null;
const getForge = () => (forgeP ??= import("node-forge").then((m: any) => m.default ?? m));

const SAMPLE_CERT = "-----BEGIN CERTIFICATE-----\nMIID… (paste one or more certificates)\n-----END CERTIFICATE-----";

const attrs = (a: any[]) => a.map((x: any) => `${x.shortName ?? x.name}=${x.value}`).join(", ");

function describeCert(forge: any, c: any) {
  const now = new Date();
  const days = Math.round((c.validity.notAfter - now.getTime()) / 864e5);
  const san = c.getExtension("subjectAltName")?.altNames?.map((n: any) => (n.type === 7 ? n.ip : n.value)) ?? [];
  const ku = c.getExtension("keyUsage");
  const eku = c.getExtension("extKeyUsage");
  const bc = c.getExtension("basicConstraints");
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(c)).getBytes();
  const fp = (alg: string) => { const md = forge.md[alg].create(); md.update(der); return md.digest().toHex().match(/../g).join(":").toUpperCase(); };
  const pk = c.publicKey;
  return {
    days,
    rows: [
      ["Subject", attrs(c.subject.attributes)], ["Issuer", attrs(c.issuer.attributes)], ["Self-signed", c.isIssuer(c) ? "yes" : "no"],
      ["Valid from", c.validity.notBefore.toISOString()], ["Valid until", `${c.validity.notAfter.toISOString()} (${days >= 0 ? `${days} days left` : `expired ${-days} days ago`})`],
      ["Subject Alt Names", san.join(", ") || "-"], ["Serial", c.serialNumber], ["Signature", forge.pki.oids[c.signatureOid] ?? c.signatureOid],
      ["Public key", pk.n ? `RSA ${pk.n.bitLength()} bits` : "EC / other"], ["Key usage", ku ? Object.keys(ku).filter((k) => ku[k] === true).join(", ") : "-"],
      ["Extended key usage", eku ? Object.keys(eku).filter((k) => eku[k] === true).join(", ") : "-"], ["CA", bc?.cA ? `yes${bc.pathLenConstraint !== undefined ? ` (pathLen ${bc.pathLenConstraint})` : ""}` : "no"],
      ["SHA-256 fingerprint", fp("sha256")], ["SHA-1 fingerprint", fp("sha1")],
    ] as [string, string][],
  };
}

function Decode({ csr }: { csr: boolean }) {
  const [pem, setPem] = usePref(csr ? "cert:csr" : "cert:pem", "");
  const [res, setRes] = useState<{ blocks?: { title: string; rows: [string, string][]; days?: number }[]; error?: string }>({});
  useEffect(() => {
    if (!pem.trim()) return setRes({});
    getForge().then((forge) => {
      try {
        const blocks: { title: string; rows: [string, string][]; days?: number }[] = [];
        const found = pem.match(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g) ?? [];
        if (!found.length) throw new Error("No PEM block found. Paste text starting with -----BEGIN CERTIFICATE----- or -----BEGIN CERTIFICATE REQUEST-----.");
        for (const b of found) {
          if (/CERTIFICATE REQUEST/.test(b)) {
            const r = forge.pki.certificationRequestFromPem(b);
            const ext = r.getAttribute({ name: "extensionRequest" })?.extensions ?? [];
            const san = ext.find((e: any) => e.name === "subjectAltName")?.altNames?.map((n: any) => n.value ?? n.ip) ?? [];
            blocks.push({ title: "Certificate signing request", rows: [["Subject", attrs(r.subject.attributes)], ["Subject Alt Names", san.join(", ") || "-"], ["Public key", r.publicKey.n ? `RSA ${r.publicKey.n.bitLength()} bits` : "other"], ["Signature algorithm", forge.pki.oids[r.signatureOid] ?? r.signatureOid], ["Signature valid", r.verify() ? "yes" : "NO"]] });
          } else if (/CERTIFICATE/.test(b)) {
            const c = forge.pki.certificateFromPem(b);
            const d = describeCert(forge, c);
            blocks.push({ title: `Certificate: ${c.subject.getField("CN")?.value ?? attrs(c.subject.attributes)}`, rows: d.rows, days: d.days });
          } else if (/PRIVATE KEY/.test(b)) blocks.push({ title: "Private key", rows: [["Type", b.match(/BEGIN ([^-]+)-----/)![1]], ["Note", "Never share private keys. It's only being read in this tab."]] });
          else if (/PUBLIC KEY/.test(b)) { const k = forge.pki.publicKeyFromPem(b); blocks.push({ title: "Public key", rows: [["Type", k.n ? `RSA ${k.n.bitLength()} bits` : "other"]] }); }
        }
        setRes({ blocks });
      } catch (e) {
        setRes({ error: `Couldn't parse: ${(e as Error).message}. (Only RSA keys can be decoded here; EC certificates show limited details.)` });
      }
    });
  }, [pem]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-3">
        <Pane title={csr ? "CSR (PEM)" : "Certificate(s) / chain (PEM)"}><TextArea value={pem} onChange={(e) => setPem(e.target.value)} rows={16} placeholder={csr ? "-----BEGIN CERTIFICATE REQUEST-----" : SAMPLE_CERT} className="break-all" /></Pane>
        <FileDrop onFiles={async (f) => setPem(await f[0].text())} accept=".pem,.crt,.cer,.csr,.key" className="!p-3"><p className="text-[12.5px]">…or drop a .pem / .crt / .csr file</p></FileDrop>
        {!csr && <p className="text-xs text-faint">Get a site&apos;s chain: <code>openssl s_client -connect example.com:443 -showcerts</code></p>}
      </div>
      <div className="space-y-3">
        {res.error && <Status kind="error">{res.error}</Status>}
        {res.blocks?.map((b, i) => (
          <Pane key={i} title={b.title}>
            {b.days !== undefined && <div className={clsx("px-3.5 pt-3 text-sm font-semibold", b.days < 0 ? "text-bad" : b.days < 30 ? "text-warn" : "text-ok")}>{b.days < 0 ? "Expired" : b.days < 30 ? `Expires soon (${b.days} days)` : `Valid for ${b.days} more days`}</div>}
            <table className="w-full text-[12.5px]"><tbody>{b.rows.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-40 px-3.5 py-1.5 align-top text-muted">{k}</td><td className="px-3.5 py-1.5 font-mono break-all">{v}</td></tr>)}</tbody></table>
          </Pane>
        ))}
      </div>
    </div>
  );
}

function CsrGen() {
  const [f, setF] = useState({ CN: "www.example.com", O: "Example Ltd", OU: "", L: "Bengaluru", ST: "Karnataka", C: "IN", E: "" });
  const [san, setSan] = useState("example.com, www.example.com");
  const [bits, setBits] = useState(2048);
  const [out, setOut] = useState<{ csr: string; key: string; selfSigned: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function gen() {
    setBusy(true);
    const forge = await getForge();
    const keys: any = await new Promise((res, rej) => forge.pki.rsa.generateKeyPair({ bits, workers: -1 }, (e: Error, k: any) => (e ? rej(e) : res(k))));
    const subject = Object.entries(f).filter(([, v]) => v).map(([k, v]) => (k === "E" ? { name: "emailAddress", value: v } : { shortName: k, value: v }));
    const altNames = san.split(/[\s,]+/).filter(Boolean).map((d) => (/^\d+\.\d+\.\d+\.\d+$/.test(d) ? { type: 7, ip: d } : { type: 2, value: d }));
    const csr = forge.pki.createCertificationRequest();
    csr.publicKey = keys.publicKey;
    csr.setSubject(subject);
    csr.setAttributes([{ name: "extensionRequest", extensions: [{ name: "subjectAltName", altNames }] }]);
    csr.sign(keys.privateKey, forge.md.sha256.create());
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = "01" + forge.util.bytesToHex(forge.random.getBytesSync(8));
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date(Date.now() + 365 * 864e5);
    cert.setSubject(subject);
    cert.setIssuer(subject);
    cert.setExtensions([{ name: "basicConstraints", cA: false }, { name: "keyUsage", digitalSignature: true, keyEncipherment: true }, { name: "extKeyUsage", serverAuth: true }, { name: "subjectAltName", altNames }]);
    cert.sign(keys.privateKey, forge.md.sha256.create());
    setOut({ csr: forge.pki.certificationRequestToPem(csr), key: forge.pki.privateKeyToPem(keys.privateKey), selfSigned: forge.pki.certificateToPem(cert) });
    setBusy(false);
  }
  const cmd = `openssl req -new -newkey rsa:${bits} -nodes -keyout server.key -out server.csr -subj "/${Object.entries(f).filter(([k, v]) => v && k !== "E").map(([k, v]) => `${k}=${v}`).join("/")}" -addext "subjectAltName=${san.split(/[\s,]+/).filter(Boolean).map((d) => `DNS:${d}`).join(",")}"`;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-2 rounded-xl border border-border bg-surface p-4 shadow-card">
        {([["CN", "Common name (domain)"], ["O", "Organisation"], ["OU", "Department"], ["L", "City"], ["ST", "State"], ["C", "Country (2 letters)"], ["E", "Email"]] as const).map(([k, l]) => <label key={k} className="block text-[12px] text-muted">{l}<TextInput value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="mt-0.5 w-full" /></label>)}
        <label className="block text-[12px] text-muted">Subject Alternative Names<TextInput value={san} onChange={(e) => setSan(e.target.value)} className="mt-0.5 w-full font-mono" /></label>
        <Select label="Key size" value={bits} onChange={setBits} options={[[2048, "RSA 2048"], [3072, "RSA 3072"], [4096, "RSA 4096"]]} />
        <Button variant="primary" onClick={gen} disabled={busy} className="w-full"><KeyRound className="h-4 w-4" /> {busy ? "Generating key… (a few seconds)" : "Generate CSR + private key"}</Button>
      </div>
      <div className="space-y-3">
        {out && (
          <>
            <Pane title="server.csr (send to your CA)" actions={<><CopyButton text={out.csr} /><Button size="sm" variant="ghost" onClick={() => downloadBlob(out.csr, "server.csr")}><Download className="h-3.5 w-3.5" /></Button></>}><pre className="max-h-48 overflow-auto p-3 font-mono text-[11px]">{out.csr}</pre></Pane>
            <Pane title="server.key (keep private!)" actions={<><CopyButton text={out.key} /><Button size="sm" variant="ghost" onClick={() => downloadBlob(out.key, "server.key")}><Download className="h-3.5 w-3.5" /></Button></>}><pre className="max-h-48 overflow-auto p-3 font-mono text-[11px]">{out.key}</pre></Pane>
            <Pane title="Self-signed certificate (dev/testing, 1 year)" actions={<Button size="sm" variant="ghost" onClick={() => downloadBlob(out.selfSigned, "server.crt")}><Download className="h-3.5 w-3.5" /></Button>}><pre className="max-h-40 overflow-auto p-3 font-mono text-[11px]">{out.selfSigned}</pre></Pane>
          </>
        )}
        <Pane title="Equivalent OpenSSL command" actions={<CopyButton text={cmd} />}><p className="p-3 font-mono text-[11.5px] break-all">{cmd}</p></Pane>
      </div>
    </div>
  );
}

function P12() {
  const [cert, setCert] = useState("");
  const [key, setKey] = useState("");
  const [chain, setChain] = useState("");
  const [pass, setPass] = useState("changeit");
  const [alias, setAlias] = useState("server");
  const [err, setErr] = useState("");
  async function build() {
    setErr("");
    try {
      const forge = await getForge();
      const c = forge.pki.certificateFromPem(cert);
      const k = forge.pki.privateKeyFromPem(key);
      const extra = (chain.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? []).map((p: string) => forge.pki.certificateFromPem(p));
      const p12 = forge.pkcs12.toPkcs12Asn1(k, [c, ...extra], pass, { algorithm: "aes256", friendlyName: alias });
      const der = forge.asn1.toDer(p12).getBytes();
      downloadBlob(new Blob([Uint8Array.from(der, (ch: string) => ch.charCodeAt(0))], { type: "application/x-pkcs12" }), `${alias}.p12`);
    } catch (e) {
      setErr((e as Error).message + ". Make sure the key matches the certificate and is RSA (PKCS#1 or PKCS#8 PEM, unencrypted).");
    }
  }
  const keytool = `keytool -importkeystore -srckeystore ${alias}.p12 -srcstoretype PKCS12 -srcstorepass ${pass} -destkeystore keystore.jks -deststoretype JKS -deststorepass ${pass} -alias ${alias}`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <Pane title="Certificate (PEM)"><TextArea value={cert} onChange={(e) => setCert(e.target.value)} rows={6} placeholder="-----BEGIN CERTIFICATE-----" /></Pane>
        <Pane title="Private key (PEM)"><TextArea value={key} onChange={(e) => setKey(e.target.value)} rows={6} placeholder="-----BEGIN PRIVATE KEY-----" /></Pane>
        <Pane title="CA chain / intermediates (optional)"><TextArea value={chain} onChange={(e) => setChain(e.target.value)} rows={4} /></Pane>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-surface p-3">
          <label className="flex items-center gap-2 text-[12px] text-muted">Alias <TextInput value={alias} onChange={(e) => setAlias(e.target.value)} className="w-28" /></label>
          <label className="flex items-center gap-2 text-[12px] text-muted">Password <TextInput value={pass} onChange={(e) => setPass(e.target.value)} className="w-32 font-mono" /></label>
          <Button variant="primary" onClick={build} disabled={!cert || !key}><Download className="h-4 w-4" /> Download .p12</Button>
        </div>
        {err && <Status kind="error">{err}</Status>}
        <Status kind="info">Java 9+ uses PKCS12 as its default keystore type, so the .p12 works directly (server.ssl.key-store-type=PKCS12). If you need a legacy JKS file, convert it with keytool:</Status>
        <Pane title="Convert to JKS" actions={<CopyButton text={keytool} />}><p className="p-3 font-mono text-[11.5px] break-all">{keytool}</p></Pane>
        <Pane title="Spring Boot"><pre className="p-3 font-mono text-[11.5px]">{`server.ssl.key-store=classpath:${alias}.p12\nserver.ssl.key-store-password=${pass}\nserver.ssl.key-store-type=PKCS12\nserver.ssl.key-alias=${alias}`}</pre></Pane>
      </div>
    </div>
  );
}

export default function Cert({ preset }: ToolProps) {
  const m = preset?.mode as string;
  return m === "csr" ? <Decode csr /> : m === "csr-gen" ? <CsrGen /> : m === "p12" ? <P12 /> : <Decode csr={false} />;
}
