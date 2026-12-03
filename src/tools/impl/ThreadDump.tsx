"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, ChevronRight, Lock } from "lucide-react";
import { usePref } from "@/lib/storage";
import { FileDrop, Pane, Segmented, TextArea, TextInput } from "@/components/ui/kit";

interface Thread {
  name: string;
  state: string;
  daemon: boolean;
  cpu?: number;
  frames: string[];
  locked: string[];
  waitingToLock?: string;
  waitingOn?: string;
  lockClass: Record<string, string>;
  raw: string;
}

const SAMPLE = `2026-12-02 09:31:07
Full thread dump OpenJDK 64-Bit Server VM (17.0.9+9 mixed mode, sharing):

"main" #1 prio=5 os_prio=0 cpu=812.11ms elapsed=3600.12s tid=0x00007f1c0002a000 nid=0x1 waiting on condition  [0x00007f1c06b5e000]
   java.lang.Thread.State: WAITING (parking)
	at jdk.internal.misc.Unsafe.park(java.base@17.0.9/Native Method)
	at java.util.concurrent.locks.LockSupport.park(java.base@17.0.9/LockSupport.java:211)
	at org.apache.catalina.startup.Catalina.await(Catalina.java:811)
	at com.acme.Application.main(Application.java:14)

"order-worker-1" #41 prio=5 os_prio=0 cpu=1520.40ms elapsed=3500.01s tid=0x00007f1b8c01e800 nid=0x2a waiting for monitor entry  [0x00007f1b5a7fe000]
   java.lang.Thread.State: BLOCKED (on object monitor)
	at com.acme.inventory.StockService.reserve(StockService.java:61)
	- waiting to lock <0x000000071a2b3c48> (a com.acme.inventory.StockLedger)
	at com.acme.orders.OrderService.place(OrderService.java:88)
	- locked <0x000000071a2b3c10> (a com.acme.orders.OrderBook)
	at com.acme.orders.OrderWorker.run(OrderWorker.java:33)
	at java.lang.Thread.run(java.base@17.0.9/Thread.java:833)

"stock-sync-1" #42 prio=5 os_prio=0 cpu=980.02ms elapsed=3500.01s tid=0x00007f1b8c020000 nid=0x2b waiting for monitor entry  [0x00007f1b5a6fd000]
   java.lang.Thread.State: BLOCKED (on object monitor)
	at com.acme.orders.OrderService.onStockChange(OrderService.java:140)
	- waiting to lock <0x000000071a2b3c10> (a com.acme.orders.OrderBook)
	at com.acme.inventory.StockService.sync(StockService.java:97)
	- locked <0x000000071a2b3c48> (a com.acme.inventory.StockLedger)
	at com.acme.inventory.StockSyncJob.run(StockSyncJob.java:22)
	at java.lang.Thread.run(java.base@17.0.9/Thread.java:833)

"http-nio-8080-exec-1" #51 daemon prio=5 os_prio=0 cpu=310.55ms elapsed=3400.20s tid=0x00007f1b7c001000 nid=0x33 waiting for monitor entry  [0x00007f1b597fc000]
   java.lang.Thread.State: BLOCKED (on object monitor)
	at com.acme.orders.OrderService.status(OrderService.java:120)
	- waiting to lock <0x000000071a2b3c10> (a com.acme.orders.OrderBook)
	at com.acme.orders.OrderController.status(OrderController.java:71)
	at org.apache.tomcat.util.threads.ThreadPoolExecutor$Worker.run(ThreadPoolExecutor.java:659)

"http-nio-8080-exec-2" #52 daemon prio=5 os_prio=0 cpu=298.13ms elapsed=3400.20s tid=0x00007f1b7c002000 nid=0x34 waiting for monitor entry  [0x00007f1b596fb000]
   java.lang.Thread.State: BLOCKED (on object monitor)
	at com.acme.orders.OrderService.status(OrderService.java:120)
	- waiting to lock <0x000000071a2b3c10> (a com.acme.orders.OrderBook)
	at com.acme.orders.OrderController.status(OrderController.java:71)
	at org.apache.tomcat.util.threads.ThreadPoolExecutor$Worker.run(ThreadPoolExecutor.java:659)

"http-nio-8080-exec-3" #53 daemon prio=5 os_prio=0 cpu=12.80ms elapsed=3400.20s tid=0x00007f1b7c003000 nid=0x35 waiting on condition  [0x00007f1b595fa000]
   java.lang.Thread.State: WAITING (parking)
	at jdk.internal.misc.Unsafe.park(java.base@17.0.9/Native Method)
	- parking to wait for  <0x00000007101a2b30> (a java.util.concurrent.locks.AbstractQueuedSynchronizer$ConditionObject)
	at java.util.concurrent.LinkedBlockingQueue.take(java.base@17.0.9/LinkedBlockingQueue.java:435)
	at org.apache.tomcat.util.threads.TaskQueue.take(TaskQueue.java:141)
	at org.apache.tomcat.util.threads.ThreadPoolExecutor$Worker.run(ThreadPoolExecutor.java:659)

"http-nio-8080-exec-4" #54 daemon prio=5 os_prio=0 cpu=12.10ms elapsed=3400.20s tid=0x00007f1b7c004000 nid=0x36 waiting on condition  [0x00007f1b594f9000]
   java.lang.Thread.State: WAITING (parking)
	at jdk.internal.misc.Unsafe.park(java.base@17.0.9/Native Method)
	- parking to wait for  <0x00000007101a2b30> (a java.util.concurrent.locks.AbstractQueuedSynchronizer$ConditionObject)
	at java.util.concurrent.LinkedBlockingQueue.take(java.base@17.0.9/LinkedBlockingQueue.java:435)
	at org.apache.tomcat.util.threads.TaskQueue.take(TaskQueue.java:141)
	at org.apache.tomcat.util.threads.ThreadPoolExecutor$Worker.run(ThreadPoolExecutor.java:659)

"report-1" #61 prio=5 os_prio=0 cpu=88213.70ms elapsed=3300.00s tid=0x00007f1b6c001000 nid=0x40 runnable  [0x00007f1b583f7000]
   java.lang.Thread.State: RUNNABLE
	at java.util.regex.Pattern$Loop.match(java.base@17.0.9/Pattern.java:5048)
	at java.util.regex.Matcher.find(java.base@17.0.9/Matcher.java:745)
	at com.acme.reports.CsvSanitizer.clean(CsvSanitizer.java:44)
	at com.acme.reports.ReportJob.run(ReportJob.java:30)

"GC Thread#0" os_prio=0 cpu=4410.33ms elapsed=3600.11s tid=0x00007f1c00055000 nid=0x7 runnable

"Reference Handler" #2 daemon prio=10 os_prio=0 cpu=1.20ms elapsed=3600.10s tid=0x00007f1c0014f800 nid=0x9 waiting on condition  [0x00007f1bf0dfe000]
   java.lang.Thread.State: RUNNABLE
	at java.lang.ref.Reference.waitForReferencePendingList(java.base@17.0.9/Native Method)
	at java.lang.ref.Reference.processPendingReferences(java.base@17.0.9/Reference.java:253)
`;

function parseDump(text: string): Thread[] {
  const threads: Thread[] = [];
  const chunks = text.replace(/\r/g, "").split(/\n(?=")/);
  for (const chunk of chunks) {
    const head = chunk.match(/^"([^"]+)"([^\n]*)/);
    if (!head) continue;
    const meta = head[2];
    const stateMatch = chunk.match(/java\.lang\.Thread\.State: (\w+)/);
    let state = stateMatch?.[1] ?? (/runnable/.test(meta) ? "RUNNABLE" : /waiting/.test(meta) ? "WAITING" : "UNKNOWN");
    if (state === "TIMED_WAITING") state = "TIMED_WAITING";
    const cpu = meta.match(/cpu=([\d.]+)ms/)?.[1];
    const t: Thread = { name: head[1], state, daemon: /\bdaemon\b/.test(meta), cpu: cpu ? +cpu : undefined, frames: [], locked: [], lockClass: {}, raw: chunk.trim() };
    for (const line of chunk.split("\n").slice(1)) {
      const s = line.trim();
      let m: RegExpMatchArray | null;
      if (s.startsWith("at ")) t.frames.push(s.slice(3));
      else if ((m = s.match(/^- locked <(0x[0-9a-f]+)> \(a ([^)]+)\)/))) {
        t.locked.push(m[1]);
        t.lockClass[m[1]] = m[2];
      } else if ((m = s.match(/^- waiting to lock <(0x[0-9a-f]+)> \(a ([^)]+)\)/))) {
        t.waitingToLock = m[1];
        t.lockClass[m[1]] = m[2];
      } else if ((m = s.match(/^- (?:waiting on|parking to wait for)\s+<(0x[0-9a-f]+)> \(a ([^)]+)\)/))) {
        t.waitingOn = m[1];
        t.lockClass[m[1]] = m[2];
      }
    }
    threads.push(t);
  }
  return threads;
}

function findDeadlocks(threads: Thread[]): Thread[][] {
  const owner = new Map<string, Thread>();
  threads.forEach((t) => t.locked.forEach((l) => owner.set(l, t)));
  const cycles: Thread[][] = [];
  const seen = new Set<Thread>();
  for (const start of threads) {
    if (!start.waitingToLock || seen.has(start)) continue;
    const path: Thread[] = [];
    let cur: Thread | undefined = start;
    while (cur && cur.waitingToLock && !path.includes(cur)) {
      path.push(cur);
      cur = owner.get(cur.waitingToLock);
    }
    if (cur && path.includes(cur)) {
      const cycle = path.slice(path.indexOf(cur));
      if (!cycle.some((t) => seen.has(t))) cycles.push(cycle);
      cycle.forEach((t) => seen.add(t));
    }
  }
  return cycles;
}

const STATE_COLOR: Record<string, string> = {
  RUNNABLE: "bg-ok",
  BLOCKED: "bg-bad",
  WAITING: "bg-warn",
  TIMED_WAITING: "bg-[oklch(0.7_0.12_230)]",
  NEW: "bg-faint",
  TERMINATED: "bg-faint",
  UNKNOWN: "bg-border-strong",
};

const poolName = (n: string) => n.replace(/[-#\s]*\d+$/, "").replace(/-exec$/, "-exec") || n;

export default function ThreadDump() {
  const [text, setText] = usePref("input:thread-dump", SAMPLE);
  const [tab, setTab] = useState<"threads" | "groups" | "pools">("threads");
  const [filter, setFilter] = useState("");
  const [stateFilter, setStateFilter] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const deferred = useDeferredValue(text);

  const threads = useMemo(() => parseDump(deferred), [deferred]);
  const deadlocks = useMemo(() => findDeadlocks(threads), [threads]);
  const states = useMemo(() => {
    const m: Record<string, number> = {};
    threads.forEach((t) => (m[t.state] = (m[t.state] ?? 0) + 1));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [threads]);

  const contention = useMemo(() => {
    const owner = new Map<string, Thread>();
    threads.forEach((t) => t.locked.forEach((l) => owner.set(l, t)));
    const waiting = new Map<string, Thread[]>();
    threads.forEach((t) => t.waitingToLock && waiting.set(t.waitingToLock, [...(waiting.get(t.waitingToLock) ?? []), t]));
    return [...waiting.entries()].map(([lock, ws]) => ({ lock, cls: ws[0].lockClass[lock], owner: owner.get(lock), waiters: ws })).sort((a, b) => b.waiters.length - a.waiters.length);
  }, [threads]);

  const groups = useMemo(() => {
    const m = new Map<string, Thread[]>();
    threads.filter((t) => t.frames.length).forEach((t) => {
      const k = t.frames.slice(0, 8).join("\n");
      m.set(k, [...(m.get(k) ?? []), t]);
    });
    return [...m.entries()].filter(([, ts]) => ts.length > 1).sort((a, b) => b[1].length - a[1].length);
  }, [threads]);

  const pools = useMemo(() => {
    const m = new Map<string, Thread[]>();
    threads.forEach((t) => m.set(poolName(t.name), [...(m.get(poolName(t.name)) ?? []), t]));
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [threads]);

  const hotCpu = [...threads].filter((t) => t.cpu !== undefined && t.frames.length).sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0)).slice(0, 3);

  const visible = threads.filter((t) => (!stateFilter || t.state === stateFilter) && (!filter || t.name.toLowerCase().includes(filter.toLowerCase()) || t.frames.some((f) => f.toLowerCase().includes(filter.toLowerCase()))));
  const toggle = (k: string) => setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-3">
          <Pane title="Paste jstack / jcmd Thread.print output">
            <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={14} className="text-[11.5px] whitespace-pre" wrap="off" />
          </Pane>
          <FileDrop onFiles={async (f) => setText(await f[0].text())} accept=".txt,.log,.tdump,.dump" className="!p-4">
            <p className="text-[13px] font-medium">…or drop a thread dump file</p>
          </FileDrop>
        </div>

        <div className="space-y-3">
          {/* Summary */}
          <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
            <div className="flex items-baseline justify-between">
              <h3 className="font-semibold">{threads.length} threads</h3>
              <span className="text-xs text-faint">{threads.filter((t) => t.daemon).length} daemon</span>
            </div>
            <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-3">
              {states.map(([s, n]) => (
                <div key={s} className={clsx(STATE_COLOR[s] ?? "bg-faint", "transition-all")} style={{ width: `${(n / threads.length) * 100}%` }} title={`${s}: ${n}`} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {states.map(([s, n]) => (
                <button key={s} onClick={() => setStateFilter(stateFilter === s ? null : s)} className={clsx("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition", stateFilter === s ? "border-accent bg-accent-soft" : "border-border hover:border-border-strong")}>
                  <span className={clsx("h-2 w-2 rounded-full", STATE_COLOR[s] ?? "bg-faint")} />
                  {s} <span className="font-semibold tabular-nums">{n}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Findings */}
          {deadlocks.map((cycle, i) => (
            <div key={i} className="rounded-xl border border-bad/40 bg-bad/8 p-4">
              <div className="flex items-center gap-2 font-semibold text-bad">
                <AlertTriangle className="h-4 w-4" /> Deadlock detected ({cycle.length} threads)
              </div>
              <ol className="mt-2 space-y-1.5 text-[13px]">
                {cycle.map((t, j) => {
                  const next = cycle[(j + 1) % cycle.length];
                  const held = cycle[(j - 1 + cycle.length) % cycle.length].waitingToLock!;
                  return (
                    <li key={t.name} className="font-mono text-[12px]">
                      <span className="font-semibold">“{t.name}”</span> holds <span className="text-muted">{t.lockClass[held]?.split(".").pop()} &lt;{held}&gt;</span> and waits for{" "}
                      <span className="text-bad">{t.lockClass[t.waitingToLock!]?.split(".").pop()} &lt;{t.waitingToLock}&gt;</span> held by “{next.name}”
                      <div className="pl-4 text-faint">at {t.frames[0]}</div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          {contention.filter((c) => !deadlocks.some((d) => d.some((t) => t.waitingToLock === c.lock)) || c.waiters.length > 1).slice(0, 4).map((c) => (
            <div key={c.lock} className="rounded-xl border border-warn/40 bg-warn/10 p-4 text-[13px]">
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="h-4 w-4 text-warn" /> {c.waiters.length} thread{c.waiters.length > 1 ? "s" : ""} blocked on {c.cls?.split(".").pop()} &lt;{c.lock}&gt;
              </div>
              <p className="mt-1 text-muted">
                Held by {c.owner ? <span className="font-mono text-fg">“{c.owner.name}”</span> : "an unknown thread"}
                {c.owner?.frames[0] && <> at <span className="font-mono text-[12px]">{c.owner.frames[0]}</span></>}
              </p>
              <p className="mt-1 font-mono text-[12px] text-faint">{c.waiters.map((w) => w.name).join(", ")}</p>
            </div>
          ))}
          {hotCpu.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4 text-[13px] shadow-card">
              <div className="font-semibold">Highest CPU time</div>
              {hotCpu.map((t) => (
                <div key={t.name} className="mt-1.5 flex gap-3">
                  <span className="w-24 shrink-0 font-mono text-[12px] tabular-nums text-muted">{((t.cpu ?? 0) / 1000).toFixed(1)} s</span>
                  <span className="min-w-0">
                    <span className="font-mono text-[12px] font-medium">“{t.name}”</span> <span className="text-faint">{t.state}</span>
                    <div className="truncate font-mono text-[11.5px] text-faint">{t.frames[0]}</div>
                  </span>
                </div>
              ))}
            </div>
          )}
          {threads.length > 0 && !deadlocks.length && !contention.length && <div className="rounded-xl border border-ok/30 bg-ok/8 p-4 text-[13px] text-ok">No deadlocks or lock contention found.</div>}
        </div>
      </div>

      <Pane
        title={<Segmented size="sm" value={tab} onChange={setTab} options={[["threads", `Threads (${visible.length})`], ["groups", `Identical stacks (${groups.length})`], ["pools", `Pools (${pools.length})`]]} />}
        actions={tab === "threads" && <TextInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name or frame" className="!h-7 w-56 text-[12px]" />}
      >
        {tab === "threads" && (
          <ul className="max-h-[600px] divide-y divide-border overflow-auto">
            {visible.map((t) => (
              <li key={t.name + t.raw.length}>
                <button onClick={() => toggle(t.name)} className="flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] hover:bg-surface-2">
                  <ChevronRight className={clsx("h-3.5 w-3.5 shrink-0 text-faint transition-transform", open.has(t.name) && "rotate-90")} />
                  <span className={clsx("h-2 w-2 shrink-0 rounded-full", STATE_COLOR[t.state] ?? "bg-faint")} />
                  <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{t.name}</span>
                  {t.waitingToLock && <Lock className="h-3.5 w-3.5 text-bad" />}
                  <span className="hidden max-w-[40%] truncate font-mono text-[11.5px] text-faint md:block">{t.frames[0]}</span>
                  <span className="w-28 text-right text-[11px] text-muted">{t.state}</span>
                </button>
                {open.has(t.name) && <pre className="overflow-x-auto bg-surface-2 px-10 py-3 font-mono text-[11.5px] leading-relaxed">{t.raw}</pre>}
              </li>
            ))}
          </ul>
        )}
        {tab === "groups" && (
          <div className="max-h-[600px] divide-y divide-border overflow-auto">
            {groups.length === 0 && <p className="p-6 text-center text-sm text-muted">No threads share the same stack.</p>}
            {groups.map(([stack, ts]) => (
              <div key={stack} className="p-3.5">
                <div className="mb-1.5 text-[13px] font-semibold">
                  {ts.length} threads · <span className="font-normal text-muted">{ts[0].state}</span>
                </div>
                <pre className="overflow-x-auto rounded-lg bg-surface-2 p-2.5 font-mono text-[11.5px] leading-relaxed">{stack.split("\n").map((f) => "at " + f).join("\n")}</pre>
                <p className="mt-1.5 font-mono text-[11.5px] text-faint">{ts.map((t) => t.name).join(", ")}</p>
              </div>
            ))}
          </div>
        )}
        {tab === "pools" && (
          <table className="w-full text-[13px]">
            <tbody>
              {pools.map(([name, ts]) => {
                const c: Record<string, number> = {};
                ts.forEach((t) => (c[t.state] = (c[t.state] ?? 0) + 1));
                return (
                  <tr key={name} className="border-b border-border last:border-0">
                    <td className="px-3.5 py-2 font-mono text-[12.5px]">{name}</td>
                    <td className="w-16 px-3.5 py-2 text-right font-semibold tabular-nums">{ts.length}</td>
                    <td className="px-3.5 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(c).map(([s, n]) => (
                          <span key={s} className="flex items-center gap-1 text-[11.5px] text-muted">
                            <span className={clsx("h-1.5 w-1.5 rounded-full", STATE_COLOR[s] ?? "bg-faint")} />
                            {s} {n}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Pane>
    </div>
  );
}
