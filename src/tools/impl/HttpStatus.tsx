"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Search } from "lucide-react";
import { Segmented } from "@/components/ui/kit";

type Row = [code: number, name: string, meaning: string, use?: string];

const CODES: Row[] = [
  [100, "Continue", "The client should continue sending the request body.", "Sent after a client asks with Expect: 100-continue before uploading a large body."],
  [101, "Switching Protocols", "The server is switching protocols as the client asked.", "WebSocket upgrades."],
  [102, "Processing", "WebDAV: the request is received and still being processed."],
  [103, "Early Hints", "Preliminary headers so the browser can start preloading resources.", "Send Link: rel=preload headers while the page is still being generated."],
  [200, "OK", "The request succeeded.", "Successful GET, or a PUT/PATCH/POST that returns a body."],
  [201, "Created", "A new resource was created.", "POST that creates something; include a Location header pointing at it."],
  [202, "Accepted", "The request was accepted but processing isn't finished.", "Async jobs; return a URL the client can poll."],
  [203, "Non-Authoritative Information", "The response was modified by a transforming proxy."],
  [204, "No Content", "Success, with no response body.", "DELETE, or a PUT/PATCH where you don't return the resource."],
  [205, "Reset Content", "Success; the client should reset the document view (e.g. clear a form)."],
  [206, "Partial Content", "Only part of the resource is sent, as requested by a Range header.", "Video streaming, resumable downloads."],
  [207, "Multi-Status", "WebDAV: multiple status codes for multiple sub-requests."],
  [208, "Already Reported", "WebDAV: members already listed in a previous part of the response."],
  [226, "IM Used", "The server applied instance manipulations (delta encoding)."],
  [300, "Multiple Choices", "There are several representations to choose from."],
  [301, "Moved Permanently", "The resource has a new permanent URL.", "Permanent redirects for SEO. Browsers may change POST to GET; use 308 to keep the method."],
  [302, "Found", "The resource is temporarily at another URL.", "Temporary redirects. Browsers usually switch POST to GET; use 307 to keep the method."],
  [303, "See Other", "Fetch the result from another URL with GET.", "Redirect after a form POST (Post/Redirect/Get pattern)."],
  [304, "Not Modified", "The cached version is still valid.", "Reply to If-None-Match / If-Modified-Since when nothing changed."],
  [307, "Temporary Redirect", "Temporary redirect that keeps the method and body."],
  [308, "Permanent Redirect", "Permanent redirect that keeps the method and body.", "Moving an API endpoint permanently."],
  [400, "Bad Request", "The server can't process the request because it's malformed.", "Invalid JSON, missing required fields, bad query parameters."],
  [401, "Unauthorized", "Authentication is missing or invalid.", "No token, expired token. Include a WWW-Authenticate header."],
  [402, "Payment Required", "Reserved; sometimes used for paywalls or exhausted quotas."],
  [403, "Forbidden", "The client is authenticated but not allowed.", "The user is logged in but lacks permission. Don't use it for missing login (that's 401)."],
  [404, "Not Found", "The resource doesn't exist.", "Unknown ID or route. Also used to hide resources the caller shouldn't know exist."],
  [405, "Method Not Allowed", "The method isn't supported for this resource.", "POST to a read-only endpoint. Include an Allow header."],
  [406, "Not Acceptable", "No representation matches the Accept headers."],
  [407, "Proxy Authentication Required", "The client must authenticate with the proxy."],
  [408, "Request Timeout", "The server timed out waiting for the request."],
  [409, "Conflict", "The request conflicts with the resource's current state.", "Duplicate unique keys, version conflicts, editing a stale copy."],
  [410, "Gone", "The resource was deliberately and permanently removed.", "Deleted content you want search engines to drop."],
  [411, "Length Required", "A Content-Length header is required."],
  [412, "Precondition Failed", "A precondition header (If-Match etc.) evaluated false.", "Optimistic locking with ETags."],
  [413, "Content Too Large", "The request body is larger than the server allows.", "Upload size limits."],
  [414, "URI Too Long", "The URL is longer than the server will process."],
  [415, "Unsupported Media Type", "The body's content type isn't supported.", "Client sent XML to a JSON-only endpoint."],
  [416, "Range Not Satisfiable", "The requested Range can't be served."],
  [417, "Expectation Failed", "The Expect header can't be met."],
  [418, "I'm a teapot", "An April Fools' joke from RFC 2324. Some APIs use it for requests they refuse on purpose."],
  [421, "Misdirected Request", "The request went to a server that can't produce a response for it."],
  [422, "Unprocessable Content", "The syntax is fine but the content fails validation.", "Well-formed JSON that breaks business rules (e.g. end date before start date)."],
  [423, "Locked", "WebDAV: the resource is locked."],
  [424, "Failed Dependency", "WebDAV: the request failed because a previous request failed."],
  [425, "Too Early", "The server won't risk processing a request that might be replayed."],
  [426, "Upgrade Required", "The client should switch to a different protocol."],
  [428, "Precondition Required", "The server requires conditional requests (e.g. If-Match).", "Forcing clients to use ETags to avoid lost updates."],
  [429, "Too Many Requests", "The client hit a rate limit.", "Rate limiting. Include Retry-After."],
  [431, "Request Header Fields Too Large", "Headers are too large (often huge cookies)."],
  [451, "Unavailable For Legal Reasons", "Blocked for legal reasons, such as a court order."],
  [500, "Internal Server Error", "A generic, unexpected server error.", "Unhandled exceptions. Log the details; don't leak stack traces to clients."],
  [501, "Not Implemented", "The server doesn't support the functionality required."],
  [502, "Bad Gateway", "A gateway or proxy got an invalid response from upstream.", "Your load balancer can't reach a healthy app instance."],
  [503, "Service Unavailable", "The server is temporarily overloaded or down for maintenance.", "Maintenance windows and overload shedding. Include Retry-After."],
  [504, "Gateway Timeout", "A gateway or proxy timed out waiting for upstream.", "A slow upstream query exceeded the proxy timeout."],
  [505, "HTTP Version Not Supported", "The HTTP version isn't supported."],
  [506, "Variant Also Negotiates", "Server configuration error in content negotiation."],
  [507, "Insufficient Storage", "WebDAV: the server can't store the representation."],
  [508, "Loop Detected", "WebDAV: an infinite loop was detected."],
  [510, "Not Extended", "Further extensions to the request are required."],
  [511, "Network Authentication Required", "The client must authenticate to get network access (captive portals)."],
];

const CLASSES: [string, string, string][] = [
  ["1", "1xx Informational", "text-[oklch(0.6_0.12_230)]"],
  ["2", "2xx Success", "text-ok"],
  ["3", "3xx Redirection", "text-[oklch(0.6_0.16_290)]"],
  ["4", "4xx Client error", "text-warn"],
  ["5", "5xx Server error", "text-bad"],
];

export default function HttpStatus() {
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("all");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CODES.filter(([c, n, m, u]) => (cls === "all" || String(c)[0] === cls) && (!s || String(c).startsWith(s) || n.toLowerCase().includes(s) || m.toLowerCase().includes(s) || (u ?? "").toLowerCase().includes(s)));
  }, [q, cls]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by code, name or situation, e.g. 'rate limit' or 'redirect'" className="h-10 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-sm outline-none focus:border-accent" autoFocus />
        </div>
        <Segmented value={cls} onChange={setCls} options={[["all", "All"], ["1", "1xx"], ["2", "2xx"], ["3", "3xx"], ["4", "4xx"], ["5", "5xx"]]} />
      </div>
      {CLASSES.filter(([k]) => cls === "all" || cls === k).map(([k, label, color]) => {
        const list = rows.filter(([c]) => String(c)[0] === k);
        if (!list.length) return null;
        return (
          <section key={k} className="mb-6">
            <h3 className={clsx("mb-2 text-sm font-semibold", color)}>{label}</h3>
            <div className="grid gap-2 md:grid-cols-2">
              {list.map(([code, name, meaning, use]) => (
                <div key={code} className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
                  <div className="flex items-baseline gap-2.5">
                    <span className={clsx("font-mono text-lg font-bold tabular-nums", color)}>{code}</span>
                    <span className="font-semibold">{name}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">{meaning}</p>
                  {use && (
                    <p className="mt-1.5 text-[12.5px]">
                      <span className="font-medium text-fg/80">When to use: </span>
                      <span className="text-muted">{use}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {rows.length === 0 && <p className="py-12 text-center text-sm text-muted">No status codes match “{q}”.</p>}
    </div>
  );
}
