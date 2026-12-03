"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronRight, Flame } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Select, TextArea, TextInput, Toggle, Toolbar } from "@/components/ui/kit";

type Lang = "java" | "python" | "node" | "dotnet" | "go";

const SAMPLES: Record<Lang, string> = {
  java: `org.springframework.web.util.NestedServletException: Request processing failed; nested exception is com.acme.orders.OrderException: Could not place order 8812
	at org.springframework.web.servlet.FrameworkServlet.processRequest(FrameworkServlet.java:1014)
	at org.springframework.web.servlet.FrameworkServlet.doPost(FrameworkServlet.java:909)
	at javax.servlet.http.HttpServlet.service(HttpServlet.java:681)
	at org.apache.catalina.core.ApplicationFilterChain.internalDoFilter(ApplicationFilterChain.java:227)
	at org.apache.catalina.core.ApplicationFilterChain.doFilter(ApplicationFilterChain.java:162)
	at com.acme.web.RequestIdFilter.doFilter(RequestIdFilter.java:41)
	at org.apache.catalina.core.ApplicationFilterChain.internalDoFilter(ApplicationFilterChain.java:189)
	at org.apache.catalina.core.StandardWrapperValve.invoke(StandardWrapperValve.java:197)
	at org.apache.tomcat.util.threads.ThreadPoolExecutor$Worker.run(ThreadPoolExecutor.java:659)
	at java.base/java.lang.Thread.run(Thread.java:833)
Caused by: com.acme.orders.OrderException: Could not place order 8812
	at com.acme.orders.OrderService.place(OrderService.java:88)
	at com.acme.orders.OrderService$$EnhancerBySpringCGLIB$$5b1c.place(<generated>)
	at org.springframework.aop.framework.CglibAopProxy$DynamicAdvisedInterceptor.intercept(CglibAopProxy.java:708)
	at com.acme.orders.OrderController.create(OrderController.java:52)
	at java.base/jdk.internal.reflect.NativeMethodAccessorImpl.invoke0(Native Method)
	at java.base/java.lang.reflect.Method.invoke(Method.java:568)
	at org.springframework.web.method.support.InvocableHandlerMethod.doInvoke(InvocableHandlerMethod.java:205)
	... 48 more
Caused by: org.postgresql.util.PSQLException: ERROR: duplicate key value violates unique constraint "orders_ref_key"
  Detail: Key (ref)=(A-8812) already exists.
	at org.postgresql.core.v3.QueryExecutorImpl.receiveErrorResponse(QueryExecutorImpl.java:2675)
	at org.postgresql.jdbc.PgPreparedStatement.executeUpdate(PgPreparedStatement.java:152)
	at com.zaxxer.hikari.pool.HikariProxyPreparedStatement.executeUpdate(HikariProxyPreparedStatement.java)
	at org.hibernate.engine.jdbc.internal.ResultSetReturnImpl.executeUpdate(ResultSetReturnImpl.java:197)
	at com.acme.orders.OrderRepository.insert(OrderRepository.java:31)
	at com.acme.orders.OrderService.place(OrderService.java:81)
	... 55 more`,
  python: `Traceback (most recent call last):
  File "/app/.venv/lib/python3.12/site-packages/flask/app.py", line 1473, in wsgi_app
    response = self.full_dispatch_request()
  File "/app/.venv/lib/python3.12/site-packages/flask/app.py", line 882, in full_dispatch_request
    rv = self.dispatch_request()
  File "/app/api/orders.py", line 52, in create_order
    order = service.place(payload)
  File "/app/services/order_service.py", line 88, in place
    total = sum(item["price"] * item["qty"] for item in payload["items"])
  File "/app/services/order_service.py", line 88, in <genexpr>
    total = sum(item["price"] * item["qty"] for item in payload["items"])
KeyError: 'price'`,
  node: `TypeError: Cannot read properties of undefined (reading 'id')
    at OrderService.place (/app/src/services/orderService.js:88:31)
    at async OrderController.create (/app/src/controllers/orderController.js:52:19)
    at async /app/node_modules/express-async-handler/index.js:3:14
    at Layer.handle [as handle_request] (/app/node_modules/express/lib/router/layer.js:95:5)
    at next (/app/node_modules/express/lib/router/route.js:149:13)
    at Route.dispatch (/app/node_modules/express/lib/router/route.js:119:3)
    at process.processTicksAndRejections (node:internal/process/task_queues:95:5)`,
  dotnet: `System.InvalidOperationException: Sequence contains no elements
   at System.Linq.ThrowHelper.ThrowNoElementsException()
   at System.Linq.Enumerable.First[TSource](IEnumerable\`1 source)
   at Acme.Orders.OrderService.Place(OrderRequest req) in /src/Acme.Orders/OrderService.cs:line 88
   at Acme.Orders.OrdersController.Create(OrderRequest req) in /src/Acme.Orders/OrdersController.cs:line 52
   at Microsoft.AspNetCore.Mvc.Infrastructure.ActionMethodExecutor.SyncObjectResultExecutor.Execute(IActionResultTypeMapper mapper)
   at Microsoft.AspNetCore.Mvc.Infrastructure.ControllerActionInvoker.InvokeActionMethodAsync()`,
  go: `panic: runtime error: invalid memory address or nil pointer dereference
[signal SIGSEGV: segmentation violation code=0x1 addr=0x18 pc=0x6b2f1a]

goroutine 42 [running]:
github.com/acme/orders/internal/service.(*OrderService).Place(0x0, {0xc0001b2000, 0x3})
	/app/internal/service/order.go:88 +0x3a
github.com/acme/orders/internal/api.(*Handler).CreateOrder(0xc00012c0a0, {0x8f1e20, 0xc0002a0000}, 0xc000294000)
	/app/internal/api/orders.go:52 +0x1c5
net/http.HandlerFunc.ServeHTTP(0xc000110040, {0x8f1e20, 0xc0002a0000}, 0xc000294000)
	/usr/local/go/src/net/http/server.go:2166 +0x29
net/http.(*conn).serve(0xc0001f6000, {0x8f2a28, 0xc0000f8f00})
	/usr/local/go/src/net/http/server.go:2120 +0x5d0
created by net/http.(*Server).Serve in goroutine 1
	/usr/local/go/src/net/http/server.go:3285 +0x4b4`,
};

const FRAMEWORK: Record<Lang, RegExp> = {
  java: /^(?:java\.|javax\.|jakarta\.|jdk\.|sun\.|com\.sun\.|org\.springframework\.|org\.apache\.|org\.hibernate\.|org\.postgresql\.|com\.zaxxer\.|io\.netty\.|reactor\.|kotlin\.|kotlinx\.|com\.fasterxml\.|org\.junit\.|org\.mockito\.|net\.bytebuddy\.|org\.eclipse\.|io\.undertow\.|org\.glassfish\.|com\.google\.|io\.micrometer\.|org\.slf4j\.|ch\.qos\.|io\.grpc\.|org\.jboss\.|feign\.|okhttp3\.|retrofit2\.|java\.base\/)|\$\$(?:Enhancer|FastClass|SpringCGLIB)|<generated>/,
  python: /site-packages|dist-packages|\/lib\/python\d|<frozen |\/usr\/lib\//,
  node: /node_modules|node:internal|\(internal\/|\(node:|^\s*at (?:async )?(?:process\.|Module\.|Object\.<anonymous> \(node:)/,
  dotnet: /\bat (?:System\.|Microsoft\.|Npgsql\.|Newtonsoft\.|Castle\.|Autofac\.|lambda_method)/,
  go: /\/usr\/local\/go\/src|^\s*(?:runtime|net\/http|net|syscall|internal|reflect|sync)[./(]|\/go\/pkg\/mod\//,
};

interface Line {
  text: string;
  kind: "header" | "frame" | "more" | "detail" | "blank";
  app?: boolean;
}
interface Block {
  title: string;
  lines: Line[];
}

function detect(t: string): Lang {
  if (/Traceback \(most recent call last\)|File ".*", line \d+/.test(t)) return "python";
  if (/goroutine \d+ \[|^panic: /m.test(t)) return "go";
  if (/\bat .+ in .+:line \d+|System\.\w+Exception/.test(t)) return "dotnet";
  if (/\bat .+\(.+\.(?:js|ts|mjs|cjs):\d+:\d+\)|node:internal/.test(t)) return "node";
  return "java";
}

function frameKey(lang: Lang, line: string): string {
  if (lang === "python") return line.match(/File "([^"]+)"/)?.[1] ?? line;
  if (lang === "go") return line.trim();
  return line.replace(/^\s*at\s+/, "");
}

function parse(text: string, lang: Lang, mine: string[]): Block[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: Block[] = [];
  let cur: Block | null = null;
  const isMine = (s: string) => mine.some((p) => p && s.includes(p));
  const fw = FRAMEWORK[lang];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const t = l.trim();
    if (!t) {
      cur?.lines.push({ text: "", kind: "blank" });
      continue;
    }
    let isFrame = false;
    let key = t;
    if (lang === "python") {
      if (/^File "/.test(t)) {
        isFrame = true;
        const code = lines[i + 1]?.trim();
        if (code && !/^File "/.test(code) && /^\s{4,}/.test(lines[i + 1])) {
          key = `${t}\n      ${code}`;
          i++;
        }
      }
    } else if (lang === "go") {
      if (/^\S.*\(.*\)$/.test(t) && /^\s+\/.+\.go:\d+/.test(lines[i + 1] ?? "")) {
        isFrame = true;
        key = `${t}\n      ${lines[i + 1].trim()}`;
        i++;
      }
    } else isFrame = /^at\s/.test(t);

    if (isFrame) {
      if (!cur) blocks.push((cur = { title: "(frames)", lines: [] }));
      const k = frameKey(lang, key);
      const app = mine.length ? isMine(k) : !fw.test(k) && !fw.test(key);
      cur.lines.push({ text: key, kind: "frame", app });
    } else if (/^\.\.\. \d+ (more|common frames omitted)/.test(t)) {
      cur?.lines.push({ text: t, kind: "more" });
    } else if (/^(Caused by:|Suppressed:|Traceback|panic:|goroutine \d+|---> |The above exception|During handling)/.test(t) || !cur || (lang === "python" && /^\w[\w.]*(Error|Exception|Warning|Interrupt|Exit)\b/.test(t)) || (lang !== "python" && cur.lines.some((x) => x.kind === "frame") && /^[\w.$]+(Exception|Error|Throwable)\b/.test(t))) {
      blocks.push((cur = { title: t, lines: [] }));
    } else cur.lines.push({ text: t, kind: "detail" });
  }
  return blocks;
}

function guessPackages(text: string, lang: Lang): string {
  if (lang !== "java") return "";
  const counts = new Map<string, number>();
  for (const m of text.matchAll(/at (?:[\w.]+\/)?([a-z][\w]*\.[a-z][\w]*)\.[\w.$]+\(/g)) {
    if (!FRAMEWORK.java.test(m[1] + ".")) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

export default function StackTrace({ preset }: ToolProps) {
  const initial = (preset?.lang as Lang | "auto") ?? "auto";
  const [text, setText] = usePref(`trace:${initial}`, SAMPLES[initial === "auto" ? "java" : initial]);
  const [langSel, setLangSel] = useState<Lang | "auto">(initial);
  const [pkgs, setPkgs] = useState("");
  const [collapse, setCollapse] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const deferred = useDeferredValue(text);

  const lang = langSel === "auto" ? detect(deferred) : langSel;
  const autoPkg = useMemo(() => guessPackages(deferred, lang), [deferred, lang]);
  const mine = (pkgs || autoPkg).split(",").map((s) => s.trim()).filter(Boolean);
  const blocks = useMemo(() => parse(deferred, lang, mine), [deferred, lang, mine.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const rootIdx = lang === "python" ? blocks.length - 1 : [...blocks].map((b, i) => [b, i] as const).reverse().find(([b]) => /^(Caused by|panic)/.test(b.title) || blocks.length === 1)?.[1] ?? 0;
  // Python prints the deepest frame last, and its exception line comes after the frames.
  const frameBlock = blocks[rootIdx]?.lines.some((l) => l.kind === "frame") ? blocks[rootIdx] : blocks[rootIdx - 1];
  const appLines = frameBlock?.lines.filter((l) => l.kind === "frame" && l.app) ?? [];
  const firstApp = lang === "python" ? appLines[appLines.length - 1] : appLines[0];
  const totalFrames = blocks.reduce((n, b) => n + b.lines.filter((l) => l.kind === "frame").length, 0);
  const appFrames = blocks.reduce((n, b) => n + b.lines.filter((l) => l.kind === "frame" && l.app).length, 0);

  const cleaned = blocks
    .map((b) => {
      const out = [b.title];
      let hidden = 0;
      for (const l of b.lines) {
        if (l.kind === "frame" && !l.app && collapse) hidden++;
        else {
          if (hidden) {
            out.push(`    … ${hidden} framework frame${hidden > 1 ? "s" : ""}`);
            hidden = 0;
          }
          if (l.kind !== "blank") out.push("    " + l.text);
        }
      }
      if (hidden) out.push(`    … ${hidden} framework frame${hidden > 1 ? "s" : ""}`);
      return out.join("\n");
    })
    .join("\n");

  return (
    <div className="space-y-4">
      <Toolbar className="!mb-0">
        <Select value={langSel} onChange={setLangSel} options={[["auto", `Auto-detect (${lang})`], ["java", "Java / Kotlin"], ["python", "Python"], ["node", "Node.js"], ["dotnet", ".NET"], ["go", "Go"]]} />
        <label className="flex min-w-[240px] flex-1 items-center gap-2">
          <span className="text-[12px] font-medium whitespace-nowrap text-muted">My packages</span>
          <TextInput value={pkgs} onChange={(e) => setPkgs(e.target.value)} placeholder={autoPkg ? `auto: ${autoPkg}` : lang === "java" ? "com.mycompany" : "path or module, e.g. /app/src"} className="flex-1 font-mono" />
        </label>
        <Toggle checked={collapse} onChange={setCollapse} label="Hide framework frames" />
      </Toolbar>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Pane title="Paste a stack trace">
          <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={24} className="text-[12px] whitespace-pre" wrap="off" />
        </Pane>
        <div className="space-y-3">
          {blocks.length > 0 && (
            <div className="rounded-xl border border-bad/30 bg-bad/5 p-4">
              <div className="flex items-center gap-2 text-[12px] font-semibold tracking-wide text-bad uppercase">
                <Flame className="h-4 w-4" /> Root cause
              </div>
              <p className="mt-1.5 font-mono text-[13px] font-medium break-words">{blocks[rootIdx]?.title.replace(/^Caused by:\s*/, "")}</p>
              {blocks[rootIdx]?.lines.filter((l) => l.kind === "detail").slice(0, 2).map((l, i) => (
                <p key={i} className="mt-1 font-mono text-[12px] text-muted">{l.text}</p>
              ))}
              {firstApp && (
                <p className="mt-2 text-[12.5px] text-muted">
                  First frame in your code: <code className="font-mono text-fg">{firstApp.text.split("\n")[0].replace(/^at\s+/, "")}</code>
                </p>
              )}
              <p className="mt-2 text-[11.5px] text-faint">
                {blocks.length} exception block{blocks.length > 1 ? "s" : ""} · {totalFrames} frames · {appFrames} in your code
              </p>
            </div>
          )}
          <Pane title="Cleaned trace" actions={<CopyButton text={cleaned} label="Copy cleaned" />} bodyClassName="max-h-[560px] overflow-auto">
            <div className="p-2 font-mono text-[12px] leading-[1.7]">
              {blocks.map((b, bi) => {
                const groups: (Line | Line[])[] = [];
                for (const l of b.lines) {
                  if (l.kind === "blank") continue;
                  if (collapse && l.kind === "frame" && !l.app) {
                    const last = groups[groups.length - 1];
                    if (Array.isArray(last)) last.push(l);
                    else groups.push([l]);
                  } else groups.push(l);
                }
                return (
                  <div key={bi} className={clsx("mb-2 rounded-lg px-2.5 py-1.5", bi === rootIdx && "bg-bad/5 ring-1 ring-bad/20")}>
                    <div className={clsx("font-semibold break-words", bi === rootIdx ? "text-bad" : "text-fg")}>{b.title}</div>
                    {groups.map((g, gi) => {
                      if (Array.isArray(g)) {
                        const k = `${bi}-${gi}`;
                        const open = expanded.has(k);
                        return (
                          <div key={gi}>
                            <button
                              onClick={() => setExpanded((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                              className="flex items-center gap-1 pl-4 text-faint hover:text-muted"
                            >
                              <ChevronRight className={clsx("h-3 w-3 transition-transform", open && "rotate-90")} />
                              {g.length} framework frame{g.length > 1 ? "s" : ""}
                            </button>
                            {open && g.map((l, li) => <div key={li} className="pl-8 whitespace-pre-wrap text-faint">{l.text}</div>)}
                          </div>
                        );
                      }
                      return (
                        <div key={gi} className={clsx("pl-4 whitespace-pre-wrap break-all", g.kind === "frame" && g.app && "rounded bg-accent-soft/70 font-medium text-fg", g.kind === "frame" && !g.app && "text-faint", g.kind === "more" && "text-faint italic", g.kind === "detail" && "text-muted")}>
                          {g.text}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </Pane>
        </div>
      </div>
    </div>
  );
}
