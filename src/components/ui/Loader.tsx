import clsx from "clsx";

const TIPS = ["Warming up the tool", "Loading in your browser", "Nothing leaves your device"];

/** Branded loading state: the alttab arrow draws itself inside a spinning gradient ring. */
export function Loader({ label, className, style, size = "lg" }: { label?: string; className?: string; style?: React.CSSProperties; size?: "sm" | "lg" }) {
  const lg = size === "lg";
  return (
    <div role="status" aria-live="polite" style={style} className={clsx("alt-loader flex flex-col items-center justify-center gap-5", className)}>
      <div className={clsx("relative grid place-items-center", lg ? "h-24 w-24" : "h-14 w-14")}>
        <div className="alt-loader-ring absolute inset-0 rounded-[30%]" />
        <div className="alt-loader-glow absolute inset-2 rounded-[28%]" />
        <div className={clsx("relative grid place-items-center rounded-[28%] bg-gradient-to-br from-[#9294fd] to-[#6a3fd6] shadow-lg", lg ? "h-[76px] w-[76px]" : "h-11 w-11")}>
          <svg viewBox="0 0 24 24" className={lg ? "h-10 w-10" : "h-6 w-6"} fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path className="alt-loader-path" pathLength={1} d="M4 12h12M12 7l5 5-5 5" />
            <path className="alt-loader-bar" pathLength={1} d="M20 6v12" />
          </svg>
        </div>
      </div>
      {lg && (
        <div className="flex flex-col items-center gap-2.5">
          <div className="alt-loader-track h-1 w-40 overflow-hidden rounded-full bg-surface-3">
            <div className="alt-loader-shimmer h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-accent to-transparent" />
          </div>
          <div className="relative h-5 w-56 text-center text-[13px] text-muted">
            {label ? (
              <span>{label}</span>
            ) : (
              TIPS.map((t, i) => (
                <span key={t} className="alt-loader-tip absolute inset-0" style={{ animationDelay: `${i * 1.6}s` }}>
                  {t}…
                </span>
              ))
            )}
          </div>
        </div>
      )}
      <span className="sr-only">Loading</span>
    </div>
  );
}
