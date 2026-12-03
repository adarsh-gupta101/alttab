import { fail, hostname, json, wrap, type Ctx } from "../../functions-lib/util";

const TYPES = new Set(["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA", "SRV", "PTR", "DS", "DNSKEY", "HTTPS", "SVCB", "TLSA", "NAPTR"]);
const RESOLVERS: Record<string, string> = {
  cloudflare: "https://cloudflare-dns.com/dns-query",
  google: "https://dns.google/resolve",
  quad9: "https://dns.quad9.net:5053/dns-query",
};

/** GET /api/dns?name=example.com&type=MX&resolver=cloudflare: DNS-over-HTTPS (JSON) proxy. */
export const onRequestGet = ({ request }: Ctx) => wrap(async () => {
  const q = new URL(request.url).searchParams;
  const type = (q.get("type") ?? "A").toUpperCase();
  if (!TYPES.has(type)) return fail(`Unsupported record type ${type}`);
  const raw = q.get("name") ?? "";
  // PTR lookups accept a bare IP and are converted to in-addr.arpa / ip6.arpa
  const name = type === "PTR" && /^[\d.]+$|:/.test(raw.trim()) ? reverse(raw.trim()) : hostname(raw.replace(/^_/, "x_")).replace(/^x_/, "_");
  const base = RESOLVERS[q.get("resolver") ?? "cloudflare"] ?? RESOLVERS.cloudflare;
  const t0 = Date.now();
  const r = await fetch(`${base}?name=${encodeURIComponent(name)}&type=${type}&do=${q.get("dnssec") === "1"}`, { headers: { accept: "application/dns-json" } });
  if (!r.ok) return fail(`Resolver answered HTTP ${r.status}`, 502);
  const data = (await r.json()) as Record<string, unknown>;
  return json({ ...data, queried: name, type, ms: Date.now() - t0, resolver: q.get("resolver") ?? "cloudflare" });
});

function reverse(ip: string) {
  if (!ip.includes(":")) return ip.split(".").reverse().join(".") + ".in-addr.arpa";
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const full = [...h, ...Array(8 - h.length - t.length).fill("0"), ...t].map((x) => x.padStart(4, "0")).join("");
  return full.split("").reverse().join(".") + ".ip6.arpa";
}
