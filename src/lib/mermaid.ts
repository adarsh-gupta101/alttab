/* Lazy, theme-aware Mermaid renderer shared by the diagram tools. */
let ready: Promise<typeof import("mermaid").default> | null = null;
let counter = 0;

export async function renderMermaid(code: string, dark: boolean): Promise<string> {
  ready ??= import("mermaid").then((m) => m.default);
  const mermaid = await ready;
  mermaid.initialize({ startOnLoad: false, theme: dark ? "dark" : "default", securityLevel: "strict", fontFamily: "ui-sans-serif, system-ui, sans-serif", er: { useMaxWidth: false }, flowchart: { useMaxWidth: false } });
  const { svg } = await mermaid.render(`mmd-${++counter}`, code);
  return svg;
}

export const isDark = () => typeof document !== "undefined" && document.documentElement.classList.contains("dark");
