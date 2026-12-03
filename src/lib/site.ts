/** Accepts "alttab.live", "https://alttab.live/" etc. and always yields "https://host" with no trailing slash. */
function normalizeSiteUrl(raw: string | undefined): string {
  const v = raw?.trim();
  if (!v) return "https://alttab.live";
  return (/^https?:\/\//i.test(v) ? v : `https://${v}`).replace(/\/+$/, "");
}

export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
export const SITE_NAME = "alttab";

export const CONTACT_EMAIL = "adarshguptaworks@gmail.com";
export const X_HANDLE = "Adarsh____gupta";
export const X_URL = `https://x.com/${X_HANDLE}`;
