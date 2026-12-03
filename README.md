# alttab

500+ developer tools that run entirely in the browser. No sign-up, no uploads.

## Develop

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static export to ./out
```

## Deploy (Cloudflare Pages)

```bash
npm run build
npx wrangler pages deploy out
```

`public/_headers` sets a strict Content Security Policy (`connect-src 'self'`), so the site cannot send data anywhere.
Network tools (DNS, WHOIS, SSL checks…) will get their own Pages Functions under `functions/` and a scoped CSP.

## Adding a tool

1. Add a row to `src/lib/registry/tools.ts` with an `impl` key (and optional `preset`).
2. Create `src/tools/impl/<Name>.tsx` exporting a default component that takes `ToolProps`.
3. Register it in `src/tools/index.ts`.

The homepage, sidebar, search, category pages, sitemap and "related tools" all update automatically.
Most text tools can use the shared `<Transform>` component (`src/components/ui/Transform.tsx`).
