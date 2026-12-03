import { json, type Ctx } from "../../functions-lib/util";

const MAX = 50 * 1024 * 1024;

/** GET /api/speed?bytes=N: streams N random-ish bytes (download test). */
export const onRequestGet = ({ request }: Ctx) => {
  const n = Math.min(MAX, Math.max(0, Number(new URL(request.url).searchParams.get("bytes") ?? 0) | 0));
  const chunk = new Uint8Array(64 * 1024);
  crypto.getRandomValues(chunk.subarray(0, 65536));
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(ctrl) {
      if (sent >= n) { ctrl.close(); return; }
      const size = Math.min(chunk.length, n - sent);
      ctrl.enqueue(size === chunk.length ? chunk : chunk.subarray(0, size));
      sent += size;
    },
  });
  return new Response(body, { headers: { "content-type": "application/octet-stream", "content-length": String(n), "cache-control": "no-store, no-transform", "content-encoding": "identity" } });
};

/** POST /api/speed: consumes the upload and reports how many bytes arrived. */
export const onRequestPost = async ({ request }: Ctx) => {
  let bytes = 0;
  const reader = request.body?.getReader();
  if (reader) for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > MAX) break; }
  return json({ bytes, colo: ((request as unknown as { cf?: { colo?: string } }).cf ?? {}).colo });
};
