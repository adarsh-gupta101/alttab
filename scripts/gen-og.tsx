// Renders the 1200×630 social preview images into public/og/ (run before `next build`).
// Next's opengraph-image route convention can't prerender dynamic segments under `output: "export"`,
// so the images are generated here and referenced explicitly from each page's metadata.
import fs from "node:fs";
import sharp from "sharp";
import path from "node:path";
import { CATEGORIES, TOOL_COUNT, TOOLS, toolsInCategory, CATEGORY_MAP } from "@/lib/registry";
import { CATEGORY_ICONS, toolIcon } from "@/lib/registry/icons";
import { renderCard } from "./og-card";

const OUT = "public/og";
// Bump when the card design changes so cached images are re-rendered.
const VERSION = "2";

type Job = { file: string; key: string; render: () => Response };

const jobs: Job[] = [
  {
    file: "home.jpg",
    key: `home|${TOOL_COUNT}`,
    render: () =>
      renderCard({
        title: `${TOOL_COUNT} developer tools. Nothing leaves your browser.`,
        description: "Formatters, converters, encoders, generators and log analysers in one fast, private place.",
      }),
  },
  ...CATEGORIES.map((c) => ({
    file: `category/${c.id}.jpg`,
    key: `cat|${c.id}|${c.name}|${c.description}|${c.hue}|${toolsInCategory(c.id).length}`,
    render: () => renderCard({ title: c.name, description: c.description, eyebrow: `${toolsInCategory(c.id).length} tools`, hue: c.hue, Icon: CATEGORY_ICONS[c.id], path: `/category/${c.id}` }),
  })),
  ...TOOLS.map((t) => {
    const cat = CATEGORY_MAP[t.category];
    return {
      file: `${t.slug}.jpg`,
      key: `tool|${t.slug}|${t.name}|${t.description}|${cat.short}|${cat.hue}|${!!t.network}|${toolIcon(t).displayName}`,
      render: () =>
        renderCard({
          title: t.name,
          description: t.description,
          eyebrow: cat.short,
          hue: cat.hue,
          Icon: toolIcon(t),
          path: `/${t.slug}`,
          badge: t.network ? "Free · No sign-up" : "Runs in your browser · No uploads · Free",
        }),
    };
  }),
];

async function main() {
  const manifestPath = path.join(OUT, ".manifest.json");
  let manifest: Record<string, string> = {};
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch { /* first run */ }
  const next: Record<string, string> = {};
  let rendered = 0;
  const t0 = Date.now();
  const only = process.env.OG_ONLY?.split(",");
  for (const job of only ? jobs.filter((j) => only.some((o) => j.file.startsWith(o))) : jobs) {
    const key = `${VERSION}|${job.key}`;
    const file = path.join(OUT, job.file);
    next[job.file] = key;
    if (manifest[job.file] === key && fs.existsSync(file)) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const res = job.render();
    const png = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(file, await sharp(png).jpeg({ quality: 84, mozjpeg: true }).toBuffer());
    rendered++;
  }
  if (!only) {
    for (const f of Object.keys(manifest)) if (!(f in next)) fs.rmSync(path.join(OUT, f), { force: true });
    fs.writeFileSync(manifestPath, JSON.stringify(next, null, 0));
  }
  console.log(`og images: ${jobs.length} total, ${rendered} rendered in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
