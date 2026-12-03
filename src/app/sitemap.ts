import type { MetadataRoute } from "next";
import { CATEGORIES, TOOLS } from "@/lib/registry";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    ...CATEGORIES.map((c) => ({ url: `${SITE_URL}/category/${c.id}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...TOOLS.map((t) => ({ url: `${SITE_URL}/${t.slug}`, changeFrequency: "monthly" as const, priority: t.popular ? 0.9 : 0.6 })),
  ];
}
