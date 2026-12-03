import clsx from "clsx";
import { CATEGORY_MAP, type CategoryId, type ToolDef } from "@/lib/registry";
import { CATEGORY_ICONS, toolIcon } from "@/lib/registry/icons";

type Size = "xs" | "sm" | "md" | "lg" | "xl";

export function ToolTile({ tool, size = "md", className }: { tool: ToolDef; size?: Size; className?: string }) {
  const Icon = toolIcon(tool);
  const hue = CATEGORY_MAP[tool.category].hue;
  return (
    <span className={clsx("tile", `tile-${size}`, className)} style={{ "--h": hue } as React.CSSProperties} aria-hidden>
      <Icon strokeWidth={2.2} />
    </span>
  );
}

export function CategoryTile({ id, size = "md", className }: { id: CategoryId; size?: Size; className?: string }) {
  const Icon = CATEGORY_ICONS[id];
  return (
    <span className={clsx("tile", `tile-${size}`, className)} style={{ "--h": CATEGORY_MAP[id].hue } as React.CSSProperties} aria-hidden>
      <Icon strokeWidth={2.2} />
    </span>
  );
}
