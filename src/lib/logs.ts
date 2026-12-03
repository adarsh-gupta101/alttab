/** Shared log helpers: level detection, timestamps, format sniffing and parsing. */

export type Level = "FATAL" | "ERROR" | "WARN" | "INFO" | "DEBUG" | "TRACE" | "";

export function detectLevel(line: string): Level {
  const m = /\b(FATAL|CRITICAL|CRIT|SEVERE|ERROR|ERR|EXCEPTION|WARN(?:ING)?|INFO|NOTICE|DEBUG|DBG|TRACE|VERBOSE)\b/i.exec(line.slice(0, 200));
  if (!m) return /^\s+at |Traceback|Exception\b/.test(line) ? "ERROR" : "";
  const v = m[1].toUpperCase();
  if (v === "FATAL" || v === "CRITICAL" || v === "CRIT") return "FATAL";
  if (v === "ERROR" || v === "ERR" || v === "SEVERE" || v === "EXCEPTION") return "ERROR";
  if (v.startsWith("WARN")) return "WARN";
  if (v === "INFO" || v === "NOTICE") return "INFO";
  if (v === "DEBUG" || v === "DBG") return "DEBUG";
  return "TRACE";
}

export const LEVEL_CLASS: Record<string, string> = {
  FATAL: "text-white bg-bad",
  ERROR: "text-bad",
  WARN: "text-warn",
  INFO: "text-accent",
  DEBUG: "text-muted",
  TRACE: "text-faint",
  "": "text-faint",
};

const TS_RE = [
  /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?/,
  /\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2} [+-]\d{4}/,
  /[A-Z][a-z]{2} +\d{1,2} \d{2}:\d{2}:\d{2}/,
];
export function findTimestamp(line: string): { text: string; ms: number } | null {
  for (const re of TS_RE) {
    const m = re.exec(line);
    if (!m) continue;
    let t = m[0].replace(",", ".");
    const clf = /(\d{2})\/([A-Z][a-z]{2})\/(\d{4}):(\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})/.exec(t);
    if (clf) t = `${clf[2]} ${clf[1]} ${clf[3]} ${clf[4]} GMT${clf[5]}${clf[6]}`;
    else if (/^[A-Z][a-z]{2} /.test(t)) t = `${t} ${new Date().getFullYear()}`;
    const ms = Date.parse(t.replace(" ", t.includes("T") ? " " : "T").replace(/T(\d{2}:\d{2}:\d{2}) (\d{4})$/, " $1 $2"));
    const ms2 = Number.isNaN(ms) ? Date.parse(t) : ms;
    if (!Number.isNaN(ms2)) return { text: m[0], ms: ms2 };
  }
  return null;
}

export type Format = "json" | "logfmt" | "clf" | "syslog" | "plain";
export const CLF = /^(\S+) (\S+) (\S+) \[([^\]]+)\] "(\S+) (\S+)(?: (\S+))?" (\d{3}) (\d+|-)(?: "([^"]*)" "([^"]*)")?(?: (\S+))?/;
const SYSLOG = /^(?:<(\d+)>)?([A-Z][a-z]{2} +\d{1,2} \d{2}:\d{2}:\d{2}) (\S+) ([^:[\s]+)(?:\[(\d+)\])?: (.*)$/;

export function sniff(lines: string[]): Format {
  const s = lines.filter((l) => l.trim()).slice(0, 20);
  const n = s.length || 1;
  const frac = (f: (l: string) => boolean) => s.filter(f).length / n;
  if (frac((l) => l.trim().startsWith("{")) > 0.6) return "json";
  if (frac((l) => CLF.test(l)) > 0.6) return "clf";
  if (frac((l) => SYSLOG.test(l)) > 0.6) return "syslog";
  if (frac((l) => (l.match(/\b[\w.]+=("[^"]*"|\S+)/g)?.length ?? 0) >= 3) > 0.6) return "logfmt";
  return "plain";
}

export function parseLogfmt(line: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of line.matchAll(/([\w.-]+)=("(?:[^"\\]|\\.)*"|\S*)/g)) out[m[1]] = m[2].startsWith('"') ? m[2].slice(1, -1).replace(/\\"/g, '"') : m[2];
  return out;
}

export function parseLine(line: string, fmt: Format, custom?: RegExp): Record<string, unknown> | null {
  if (custom) { const m = custom.exec(line); return m ? { ...(m.groups ?? Object.fromEntries(m.slice(1).map((v, i) => [`$${i + 1}`, v]))) } : null; }
  switch (fmt) {
    case "json": try { const o = JSON.parse(line); return typeof o === "object" && o ? flatten(o) : null; } catch { return null; }
    case "logfmt": return parseLogfmt(line);
    case "clf": {
      const m = CLF.exec(line);
      return m ? { ip: m[1], user: m[3], time: m[4], method: m[5], path: m[6], protocol: m[7], status: +m[8], bytes: m[9] === "-" ? 0 : +m[9], referer: m[10], ua: m[11], rt: m[12] } : null;
    }
    case "syslog": {
      const m = SYSLOG.exec(line);
      return m ? { pri: m[1], time: m[2], host: m[3], app: m[4], pid: m[5], message: m[6] } : null;
    }
    default: {
      const ts = findTimestamp(line);
      const lvl = detectLevel(line);
      let rest = line;
      if (ts) rest = rest.replace(ts.text, "");
      rest = rest.replace(/^[\s[\]|:-]*/, "").replace(new RegExp(`^\\[?${lvl}\\]?\\s*[:|-]?\\s*`, "i"), "");
      const logger = /^\[?([\w.$-]+(?:\.[\w$-]+)+)\]?\s*[:-]?\s*/.exec(rest);
      const thread = /^\[([^\]]+)\]\s*/.exec(rest);
      let message = rest;
      const out: Record<string, unknown> = { time: ts?.text ?? "", level: lvl };
      if (thread) { out.thread = thread[1]; message = message.slice(thread[0].length); }
      const lg = logger ?? /^([\w.$-]+(?:\.[\w$-]+)+)\s*[:-]\s*/.exec(message);
      if (lg) { out.logger = lg[1]; message = message.slice(lg[0].length); }
      out.message = message;
      return out;
    }
  }
}

export function flatten(o: Record<string, unknown>, prefix = "", out: Record<string, unknown> = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v as Record<string, unknown>, key, out);
    else out[key] = Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return out;
}

export const SAMPLE_APP_LOG = `2026-11-30 09:14:02.118 INFO  [main] com.acme.Application - Starting Application v2.4.1 on web-01 with PID 4821
2026-11-30 09:14:03.502 INFO  [main] o.s.b.w.embedded.tomcat.TomcatWebServer - Tomcat initialized with port(s): 8080 (http)
2026-11-30 09:14:05.991 DEBUG [main] com.acme.db.Pool - HikariPool-1 - Added connection conn0: url=jdbc:postgresql://db:5432/app
2026-11-30 09:14:06.240 INFO  [main] com.acme.Application - Started Application in 4.71 seconds
2026-11-30 09:15:11.004 INFO  [http-nio-8080-exec-1] com.acme.api.OrderController - GET /api/orders/1842 200 34ms
2026-11-30 09:15:12.877 WARN  [http-nio-8080-exec-3] com.acme.api.OrderController - Slow request GET /api/orders?page=9 took 2381ms
2026-11-30 09:15:13.300 ERROR [http-nio-8080-exec-4] com.acme.payments.StripeClient - Payment failed for order 1843
java.net.SocketTimeoutException: Read timed out
	at java.base/java.net.SocketInputStream.socketRead0(Native Method)
	at com.acme.payments.StripeClient.charge(StripeClient.java:88)
	at com.acme.api.CheckoutController.pay(CheckoutController.java:41)
2026-11-30 09:15:14.020 INFO  [http-nio-8080-exec-2] com.acme.api.OrderController - POST /api/orders 201 88ms
2026-11-30 09:15:20.551 ERROR [http-nio-8080-exec-6] com.acme.api.UserController - Lookup failed for user 77
java.lang.NullPointerException: Cannot invoke "User.getEmail()" because "user" is null
	at com.acme.api.UserController.profile(UserController.java:57)
2026-11-30 09:15:22.903 WARN  [scheduler-1] com.acme.jobs.Cleanup - 412 expired sessions found, purging
2026-11-30 09:15:23.117 INFO  [scheduler-1] com.acme.jobs.Cleanup - Purged 412 sessions in 210ms
2026-11-30 09:16:01.442 ERROR [http-nio-8080-exec-1] com.acme.payments.StripeClient - Payment failed for order 1851
java.net.SocketTimeoutException: Read timed out
	at com.acme.payments.StripeClient.charge(StripeClient.java:88)
2026-11-30 09:16:30.010 TRACE [http-nio-8080-exec-5] com.acme.cache.Redis - GET user:77 -> miss
2026-11-30 09:17:45.600 FATAL [main] com.acme.Application - OutOfMemoryError: Java heap space, shutting down`;
