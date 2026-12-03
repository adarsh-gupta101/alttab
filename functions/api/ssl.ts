import { fail, hostname, json, wrap, UA, type Ctx } from "../../functions-lib/util";

type CrtRow = { id: number; issuer_name: string; common_name: string; name_value: string; not_before: string; not_after: string; serial_number: string; entry_timestamp: string };

/** GET /api/ssl?host=example.com: live HTTPS handshake check plus certificates from Certificate Transparency logs (crt.sh). */
export const onRequestGet = ({ request }: Ctx) => wrap(async () => {
  const host = hostname(new URL(request.url).searchParams.get("host"));
  if (!host.includes(".")) return fail("Enter a public domain name");

  // 1) Does a TLS handshake + HTTP request succeed? Workers reject invalid/expired/mismatched certs.
  const t0 = Date.now();
  let live: { ok: boolean; status?: number; error?: string; ms: number; hsts?: string | null; server?: string | null };
  try {
    const r = await fetch(`https://${host}/`, { method: "HEAD", redirect: "manual", headers: { "user-agent": UA } });
    live = { ok: true, status: r.status, ms: Date.now() - t0, hsts: r.headers.get("strict-transport-security"), server: r.headers.get("server") };
  } catch (e) {
    live = { ok: false, error: (e as Error).message, ms: Date.now() - t0 };
  }

  // 2) Recent certificates logged for this exact name (and wildcard parent).
  let certs: CrtRow[] = [];
  let ctError: string | undefined;
  try {
    const r = await fetch(`https://crt.sh/?q=${encodeURIComponent(host)}&output=json&exclude=expired&deduplicate=Y`, { headers: { "user-agent": UA }, cf: { cacheTtl: 900 } } as RequestInit);
    if (r.ok) certs = ((await r.json()) as CrtRow[]).sort((a, b) => b.not_before.localeCompare(a.not_before)).slice(0, 25);
    else ctError = `crt.sh answered HTTP ${r.status}`;
  } catch (e) {
    ctError = `crt.sh unreachable: ${(e as Error).message}`;
  }
  return json({ host, live, certs: certs.map((c) => ({ id: c.id, issuer: c.issuer_name, cn: c.common_name, names: c.name_value.split("\n"), notBefore: c.not_before, notAfter: c.not_after, serial: c.serial_number, logged: c.entry_timestamp })), ctError });
});
