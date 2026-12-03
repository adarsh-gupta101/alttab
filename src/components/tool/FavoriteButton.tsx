"use client";

import clsx from "clsx";
import { Star } from "lucide-react";
import { useFavorites } from "@/lib/storage";

export function FavoriteButton({ slug }: { slug: string }) {
  const { isFavorite, toggle } = useFavorites();
  const on = isFavorite(slug);
  return (
    <button
      onClick={() => toggle(slug)}
      className={clsx(
        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition",
        on ? "border-warn/40 bg-warn/10 text-fg" : "border-border bg-surface text-muted hover:text-fg",
      )}
      aria-pressed={on}
    >
      <Star className={clsx("h-3.5 w-3.5", on && "fill-warn text-warn")} />
      {on ? "Favorited" : "Favorite"}
    </button>
  );
}
