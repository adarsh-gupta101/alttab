/* 1200×630 social preview card, rendered with next/og (satori + resvg) by scripts/gen-og.tsx. */
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ImageResponse } from "next/og";
import type { LucideIcon } from "lucide-react";
import { SITE_URL } from "@/lib/site";

const W = 1200, H = 630;
const host = SITE_URL.replace(/^https?:\/\//, "");
const font = (f: string) => fs.readFileSync(path.join(__dirname, "fonts", f));
const FONTS = [
  { name: "Geist", data: font("Geist-Regular.ttf"), weight: 400 as const, style: "normal" as const },
  { name: "Geist", data: font("Geist-SemiBold.ttf"), weight: 600 as const, style: "normal" as const },
  { name: "Geist", data: font("Geist-ExtraBold.ttf"), weight: 800 as const, style: "normal" as const },
];

/** Satori can't render lucide's forwardRef components, so icons are serialised to SVG and embedded as images. */
const iconSrc = (Icon: LucideIcon, color = "white", strokeWidth = 2.1) =>
  `data:image/svg+xml;base64,${Buffer.from(renderToStaticMarkup(createElement(Icon, { size: 24, color, strokeWidth }))).toString("base64")}`;

const LOGO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h12M12 7l5 5-5 5M20 6v12"/></svg>').toString("base64")}`;

export type Card = { title: string; description: string; eyebrow?: string; hue?: number; Icon?: LucideIcon; path?: string; badge?: string };

export function renderCard({ title, description, eyebrow, hue = 250, Icon, path: urlPath = "", badge = "Runs in your browser · No sign-up · Free" }: Card) {
  const titleSize = title.length > 40 ? 64 : title.length > 26 ? 74 : 88;
  const accent = `hsl(${hue} 90% 76%)`;
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          fontFamily: "Geist",
          color: "#f4f4f6",
          backgroundColor: "#0d0d12",
          backgroundImage: `linear-gradient(135deg, hsla(${hue}, 85%, 55%, 0.30) 0%, hsla(${hue}, 85%, 55%, 0.06) 45%, rgba(13,13,18,0) 70%)`,
        }}
      >
        {/* accent bar */}
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 8, display: "flex", backgroundImage: `linear-gradient(90deg, hsl(${hue} 85% 65%), #7c5cff)` }} />

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: "62px 72px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 58, height: 58, borderRadius: 18, backgroundImage: "linear-gradient(155deg, #9294fd, #6a3fd6)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
                <img src={LOGO} width={32} height={32} />
              </div>
              <div style={{ display: "flex", fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>
                <div style={{ display: "flex" }}>alt</div>
                <div style={{ display: "flex", color: "#9a9cff", marginLeft: -9 }}>tab</div>
              </div>
            </div>
            {eyebrow && (
              <div style={{ display: "flex", padding: "10px 24px", borderRadius: 999, border: `2px solid hsla(${hue}, 80%, 70%, 0.5)`, backgroundColor: `hsla(${hue}, 80%, 60%, 0.14)`, color: accent, fontSize: 26, fontWeight: 600 }}>
                {eyebrow}
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 60 }}>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 22 }}>
              <div style={{ display: "flex", fontSize: titleSize, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1.06 }}>{title}</div>
              <div style={{ display: "flex", fontSize: 32, lineHeight: 1.35, color: "#a7a7b6" }}>{description}</div>
            </div>
            {Icon && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 230, height: 230, flexShrink: 0, borderRadius: 70, backgroundImage: `linear-gradient(155deg, hsl(${hue} 85% 68%), hsl(${(hue + 20) % 360} 70% 44%))`, boxShadow: "inset 0 5px 0 rgba(255,255,255,0.45)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
                <img src={iconSrc(Icon)} width={120} height={120} />
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26, color: "#8a8a9b" }}>
            <div style={{ display: "flex" }}>{badge}</div>
            <div style={{ display: "flex", color: "#d4d4de", fontWeight: 600 }}>{host + urlPath}</div>
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: FONTS },
  );
}
