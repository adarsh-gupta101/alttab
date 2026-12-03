import { fail, hostname, json, wrap, UA, type Ctx } from "../../functions-lib/util";

/** GET /api/whois?q=example.com | 8.8.8.8 | AS13335: RDAP (the JSON successor to WHOIS) via rdap.org bootstrap. */
export const onRequestGet = ({ request }: Ctx) => wrap(async () => {
  const raw = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (!raw) return fail("Enter a domain, IP address or ASN");
  let path: string;
  if (/^as\d+$/i.test(raw)) path = `autnum/${raw.slice(2)}`;
  else if (/^\d{1,3}(\.\d{1,3}){3}(\/\d+)?$/.test(raw) || /^[0-9a-f:]+:[0-9a-f:]*(\/\d+)?$/i.test(raw)) path = `ip/${raw}`;
  else {
    const h = hostname(raw);
    // RDAP is keyed on the registrable domain; strip subdomains for common single-label TLDs
    const parts = h.split(".");
    const twoLevel = /^(co|com|net|org|gov|ac|edu)\.[a-z]{2}$/.test(parts.slice(-2).join("."));
    path = `domain/${parts.slice(twoLevel ? -3 : -2).join(".")}`;
  }
  const r = await fetch(`https://rdap.org/${path}`, { headers: { accept: "application/rdap+json, application/json", "user-agent": UA }, redirect: "follow" });
  if (r.status === 404) return fail("No RDAP record found (unregistered, or the registry doesn't run RDAP).", 404);
  if (!r.ok) return fail(`RDAP server answered HTTP ${r.status}`, 502);
  return json({ source: r.url, data: await r.json() });
});
