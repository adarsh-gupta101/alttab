import { CATEGORIES, CATEGORY_MAP, type Category, type CategoryId } from "./categories";
import { TOOLS, type ToolDef } from "./tools";

export { CATEGORIES, CATEGORY_MAP, TOOLS };
export type { Category, CategoryId, ToolDef };

export const TOOL_COUNT = TOOLS.length;

const BY_SLUG = new Map(TOOLS.map((t) => [t.slug, t]));

export function getTool(slug: string): ToolDef | undefined {
  return BY_SLUG.get(slug);
}

export function toolsInCategory(id: CategoryId): ToolDef[] {
  return TOOLS.filter((t) => t.category === id);
}

export const POPULAR_TOOLS = TOOLS.filter((t) => t.popular);
export const SPOTLIGHT_TOOLS = TOOLS.filter((t) => t.spotlight);

export function categoryCount(id: CategoryId): number {
  return TOOLS.reduce((n, t) => n + (t.category === id ? 1 : 0), 0);
}

/** Tools that share an implementation or category, for the "related" strip. */
export function relatedTools(tool: ToolDef, limit = 8): ToolDef[] {
  const sameImpl = tool.impl ? TOOLS.filter((t) => t.impl === tool.impl && t.slug !== tool.slug) : [];
  const sameCat = TOOLS.filter((t) => t.category === tool.category && t.slug !== tool.slug && !sameImpl.includes(t));
  return [...sameImpl, ...sameCat].slice(0, limit);
}

/* ───────────── Search ───────────── */

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9#+.]+/g, " ").trim();
}

interface Indexed {
  tool: ToolDef;
  name: string;
  hay: string;
}

const INDEX: Indexed[] = TOOLS.map((tool) => ({
  tool,
  name: norm(tool.name),
  hay: norm(
    [tool.name, tool.slug.replace(/-/g, " "), tool.description, CATEGORY_MAP[tool.category].name, ...(tool.keywords ?? [])].join(" "),
  ),
}));

/** Small, dependency-free ranked search: every query token must match somewhere. */
export function searchTools(query: string, pool?: ToolDef[]): ToolDef[] {
  const q = norm(query.replace(/\bto\b/g, " to "));
  if (!q) return pool ?? TOOLS;
  const tokens = q.split(" ").filter(Boolean);
  const allowed = pool ? new Set(pool.map((t) => t.slug)) : null;
  const scored: [number, ToolDef][] = [];
  for (const item of INDEX) {
    if (allowed && !allowed.has(item.tool.slug)) continue;
    let score = 0;
    let ok = true;
    for (const tok of tokens) {
      const inName = item.name.indexOf(tok);
      if (inName === 0) score += 12;
      else if (inName > 0) score += item.name.includes(" " + tok) ? 9 : 5;
      else {
        const inHay = item.hay.indexOf(tok);
        if (inHay < 0) {
          ok = false;
          break;
        }
        score += item.hay.includes(" " + tok) || inHay === 0 ? 3 : 1;
      }
    }
    if (!ok) continue;
    if (item.name === q) score += 30;
    if (item.tool.popular) score += 2;
    score -= item.name.length / 40;
    scored.push([score, item.tool]);
  }
  return scored.sort((a, b) => b[0] - a[0]).map(([, t]) => t);
}
