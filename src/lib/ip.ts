/** IPv4/IPv6 parsing and formatting on BigInt. */

export type Ip = { v: 4 | 6; n: bigint };

export function parseV4(s: string): bigint | null {
  const p = s.trim().split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
  return p.reduce((a, x) => (a << 8n) | BigInt(+x), 0n);
}

export function parseV6(s: string): bigint | null {
  let t = s.trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (!t.includes(":")) return null;
  // embedded IPv4 tail (::ffff:1.2.3.4)
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (v4) { const n = parseV4(v4[1]); if (n === null) return null; t = t.slice(0, -v4[1].length) + ((n >> 16n).toString(16)) + ":" + ((n & 0xffffn).toString(16)); }
  const halves = t.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (missing < 0) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n);
}

export function parseIp(s: string): Ip | null {
  const v4 = parseV4(s);
  if (v4 !== null) return { v: 4, n: v4 };
  const v6 = parseV6(s);
  return v6 !== null ? { v: 6, n: v6 } : null;
}

export function fmtV4(n: bigint) { return [24n, 16n, 8n, 0n].map((s) => String((n >> s) & 255n)).join("."); }
export function groupsV6(n: bigint) { return Array.from({ length: 8 }, (_, i) => Number((n >> BigInt((7 - i) * 16)) & 0xffffn)); }
export function fmtV6Full(n: bigint) { return groupsV6(n).map((g) => g.toString(16).padStart(4, "0")).join(":"); }
/** RFC 5952 canonical form. */
export function fmtV6(n: bigint) {
  const g = groupsV6(n);
  let best = -1, len = 0;
  for (let i = 0; i < 8;) { if (g[i] !== 0) { i++; continue; } let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > len && j - i > 1) { best = i; len = j - i; } i = j; }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(":");
  return `${hex.slice(0, best).join(":")}::${hex.slice(best + len).join(":")}`;
}
export const fmtIp = (ip: Ip) => (ip.v === 4 ? fmtV4(ip.n) : fmtV6(ip.n));
export const bits = (v: 4 | 6) => (v === 4 ? 32 : 128);

export function parseCidr(s: string): { ip: Ip; prefix: number } | null {
  const [a, p] = s.trim().split("/");
  const ip = parseIp(a);
  if (!ip) return null;
  const max = bits(ip.v);
  if (p === undefined) {
    // dotted netmask after a space, e.g. "10.0.0.0 255.255.255.0"
    const sp = a.trim().split(/\s+/);
    if (sp.length === 2) { const ip2 = parseIp(sp[0]), m = parseV4(sp[1]); if (ip2 && m !== null) return { ip: ip2, prefix: m.toString(2).replace(/0+$/, "").length }; }
    return { ip, prefix: max };
  }
  const n = +p;
  if (!/^\d+$/.test(p) || n > max) return null;
  return { ip, prefix: n };
}

export function maskOf(prefix: number, v: 4 | 6) { const b = BigInt(bits(v)); return ((1n << b) - 1n) ^ ((1n << (b - BigInt(prefix))) - 1n); }

/** Smallest set of CIDR blocks covering [start, end]. */
export function rangeToCidrs(start: bigint, end: bigint, v: 4 | 6): string[] {
  const out: string[] = [];
  const B = bits(v);
  while (start <= end) {
    let size = B;
    while (size > 0) {
      const block = 1n << BigInt(B - size + 1);
      if (start % block !== 0n || start + block - 1n > end) break;
      size--;
    }
    out.push(`${v === 4 ? fmtV4(start) : fmtV6(start)}/${size}`);
    start += 1n << BigInt(B - size);
    if (out.length > 4096) break;
  }
  return out;
}

export function classify(ip: Ip): string {
  const n = ip.n;
  if (ip.v === 4) {
    const inR = (c: string) => { const x = parseCidr(c)!; const m = maskOf(x.prefix, 4); return (n & m) === (x.ip.n & m); };
    if (inR("10.0.0.0/8") || inR("172.16.0.0/12") || inR("192.168.0.0/16")) return "Private (RFC 1918)";
    if (inR("127.0.0.0/8")) return "Loopback";
    if (inR("169.254.0.0/16")) return "Link-local";
    if (inR("100.64.0.0/10")) return "Carrier-grade NAT (RFC 6598)";
    if (inR("224.0.0.0/4")) return "Multicast";
    if (inR("0.0.0.0/8")) return "This network";
    if (inR("192.0.2.0/24") || inR("198.51.100.0/24") || inR("203.0.113.0/24")) return "Documentation (TEST-NET)";
    if (inR("198.18.0.0/15")) return "Benchmarking";
    if (inR("240.0.0.0/4")) return n === 0xffffffffn ? "Broadcast" : "Reserved";
    return "Public";
  }
  if (n === 1n) return "Loopback";
  if (n === 0n) return "Unspecified";
  const top = n >> 112n;
  if ((n >> 32n) === 0xffffn) return "IPv4-mapped";
  if ((top & 0xfe00n) === 0xfc00n) return "Unique local (private)";
  if ((top & 0xffc0n) === 0xfe80n) return "Link-local";
  if ((top & 0xff00n) === 0xff00n) return "Multicast";
  if ((n >> 96n) === 0x20010db8n) return "Documentation";
  if ((top & 0xe000n) === 0x2000n) return "Global unicast";
  return "Reserved";
}
