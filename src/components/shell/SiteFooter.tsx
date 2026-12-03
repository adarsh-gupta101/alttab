import { Mail } from "lucide-react";
import { TOOL_COUNT } from "@/lib/registry";
import { CONTACT_EMAIL, X_HANDLE, X_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-8 max-w-[1400px] border-t border-border px-4 py-8 text-sm text-muted sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div className="space-y-1">
          <p>
            <span className="font-semibold text-fg">alttab</span>: {TOOL_COUNT} developer tools that run entirely in your browser.
          </p>
          <p className="text-faint">Your data never leaves this tab. Tools marked with a globe make the network request you ask for.</p>
        </div>
        <div className="space-y-1 sm:text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Enquiries &amp; business</p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline">
            <Mail className="h-3.5 w-3.5" />
            {CONTACT_EMAIL}
          </a>
          <p>
            <a href={X_URL} target="_blank" rel="noopener noreferrer" className="hover:text-fg">
              𝕏 @{X_HANDLE}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
