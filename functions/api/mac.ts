import { fail, json, wrap, UA, type Ctx } from "../../functions-lib/util";

/** GET /api/mac?mac=00:1A:2B:…: vendor lookup via the public macvendors.com API (OUI database). */
export const onRequestGet = ({ request }: Ctx) => wrap(async () => {
  const raw = (new URL(request.url).searchParams.get("mac") ?? "").replace(/[^0-9a-f]/gi, "").toUpperCase();
  if (raw.length < 6) return fail("Enter at least the first 6 hex digits (the OUI)");
  const oui = raw.slice(0, 6).replace(/(..)(?=.)/g, "$1:");
  const r = await fetch(`https://api.macvendors.com/${encodeURIComponent(oui)}`, { headers: { "user-agent": UA }, cf: { cacheTtl: 86400 } } as RequestInit);
  if (r.status === 404) return json({ oui, vendor: null });
  if (r.status === 429) return fail("Lookup rate limit reached; try again in a second.", 429);
  if (!r.ok) return fail(`Vendor API answered HTTP ${r.status}`, 502);
  return json({ oui, vendor: (await r.text()).trim() });
});
