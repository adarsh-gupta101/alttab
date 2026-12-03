import { Mail, Megaphone } from "lucide-react";
import { CONTACT_EMAIL, X_HANDLE, X_URL } from "@/lib/site";

const SLOTS = 4;

/** Right-hand column of sponsor slots. Each empty slot invites advertisers to get in touch. */
export function AdRail() {
  return (
    <aside aria-label="Sponsors" className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-[212px] shrink-0 overflow-y-auto border-l border-border bg-bg p-3 xl:block">
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-faint">Sponsors</p>
      <div className="space-y-3">
        {Array.from({ length: SLOTS }, (_, i) => (
          <AdSlot key={i} />
        ))}
      </div>
    </aside>
  );
}

function AdSlot() {
  return (
    <div className="flex min-h-[150px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface p-3 text-center transition hover:border-accent">
      <Megaphone className="h-4 w-4 text-accent" />
      <p className="text-[13px] font-semibold text-fg">Your ad here</p>
      <p className="text-[11px] leading-snug text-muted">Reach developers using {`alttab`} every day.</p>
      <a href={`mailto:${CONTACT_EMAIL}?subject=Advertising%20on%20alttab`} className="mt-1 inline-flex max-w-full items-start gap-1 text-[11px] font-medium text-accent hover:underline" title={CONTACT_EMAIL}>
        <Mail className="mt-0.5 h-3 w-3 shrink-0" />
        <span>
          {CONTACT_EMAIL.split("@")[0]}
          <wbr />@{CONTACT_EMAIL.split("@")[1]}
        </span>
      </a>
      <a href={X_URL} target="_blank" rel="noopener noreferrer" className="text-[10.5px] text-muted hover:text-fg">
        or DM on 𝕏 @{X_HANDLE}
      </a>
    </div>
  );
}
