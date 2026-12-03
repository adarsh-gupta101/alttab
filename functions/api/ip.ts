import { json, type Ctx } from "../../functions-lib/util";

/** GET /api/ip: the caller's public IP plus what Cloudflare's edge knows about the connection. */
export const onRequestGet = async ({ request }: Ctx) => {
  const cf = ((request as unknown as { cf?: Record<string, unknown> }).cf ?? {}) as Record<string, unknown>;
  const h = request.headers;
  return json({
    ip: h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? "unknown",
    ipv6: (h.get("cf-connecting-ip") ?? "").includes(":"),
    country: cf.country, city: cf.city, region: cf.region, regionCode: cf.regionCode, postalCode: cf.postalCode,
    continent: cf.continent, latitude: cf.latitude, longitude: cf.longitude, timezone: cf.timezone,
    asn: cf.asn, asOrganization: cf.asOrganization, colo: cf.colo,
    httpProtocol: cf.httpProtocol, tlsVersion: cf.tlsVersion, tlsCipher: cf.tlsCipher, clientTcpRtt: cf.clientTcpRtt,
    userAgent: h.get("user-agent"), acceptLanguage: h.get("accept-language"),
  });
};
