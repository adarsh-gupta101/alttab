"use client";

import { useMemo } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { tokenize } from "@/lib/curl";
import { usePref } from "@/lib/storage";
import { Pane, TextArea } from "@/components/ui/kit";

/* ───────── JVM ───────── */
const JVM: [RegExp, (m: RegExpMatchArray) => string, string?][] = [
  [/^-Xmx(\d+[kmgt]?)$/i, (m) => `Maximum heap size: ${m[1]}. The JVM throws OutOfMemoryError if the heap needs more.`, "memory"],
  [/^-Xms(\d+[kmgt]?)$/i, (m) => `Initial heap size: ${m[1]}. Setting it equal to -Xmx avoids resize pauses.`, "memory"],
  [/^-Xss(\d+[kmgt]?)$/i, (m) => `Thread stack size: ${m[1]}. Raise it for deep recursion; lower it for many threads.`, "memory"],
  [/^-Xmn(\d+[kmgt]?)$/i, (m) => `Young generation size: ${m[1]}.`, "memory"],
  [/^-XX:MaxRAMPercentage=([\d.]+)$/, (m) => `Heap can use up to ${m[1]}% of the container/host memory. Preferred over -Xmx in containers.`, "memory"],
  [/^-XX:InitialRAMPercentage=([\d.]+)$/, (m) => `Initial heap is ${m[1]}% of available memory.`, "memory"],
  [/^-XX:MinRAMPercentage=([\d.]+)$/, (m) => `Max heap % used on small-memory machines (<~250 MB): ${m[1]}%.`, "memory"],
  [/^-XX:MaxMetaspaceSize=(\S+)$/, (m) => `Caps class-metadata memory at ${m[1]}. Without it, Metaspace grows until native memory runs out.`, "memory"],
  [/^-XX:MetaspaceSize=(\S+)$/, (m) => `Metaspace size that triggers the first full GC for class unloading: ${m[1]}.`, "memory"],
  [/^-XX:MaxDirectMemorySize=(\S+)$/, (m) => `Limit for NIO direct (off-heap) buffers: ${m[1]}. Netty-heavy apps often need this.`, "memory"],
  [/^-XX:ReservedCodeCacheSize=(\S+)$/, (m) => `Space for JIT-compiled code: ${m[1]}.`, "memory"],
  [/^-XX:\+UseG1GC$/, () => "Use the G1 garbage collector (default since Java 9). Balanced throughput and pause times.", "gc"],
  [/^-XX:\+UseZGC$/, () => "Use ZGC: sub-millisecond pauses, scales to terabyte heaps (production-ready since Java 15).", "gc"],
  [/^-XX:\+ZGenerational$/, () => "Generational ZGC (Java 21+); default in Java 23+.", "gc"],
  [/^-XX:\+UseShenandoahGC$/, () => "Use Shenandoah: concurrent low-pause collector (OpenJDK builds).", "gc"],
  [/^-XX:\+UseParallelGC$/, () => "Use the Parallel collector: maximum throughput, longer pauses. Good for batch jobs.", "gc"],
  [/^-XX:\+UseSerialGC$/, () => "Single-threaded collector. Fine for tiny heaps and single-CPU containers.", "gc"],
  [/^-XX:MaxGCPauseMillis=(\d+)$/, (m) => `Pause-time goal for G1: ${m[1]} ms (a target, not a guarantee).`, "gc"],
  [/^-XX:G1HeapRegionSize=(\S+)$/, (m) => `G1 region size: ${m[1]} (1–32 MB, power of two). Larger regions help with big objects.`, "gc"],
  [/^-XX:InitiatingHeapOccupancyPercent=(\d+)$/, (m) => `Start concurrent G1 marking when the heap is ${m[1]}% full.`, "gc"],
  [/^-XX:ParallelGCThreads=(\d+)$/, (m) => `Use ${m[1]} threads for parallel GC phases.`, "gc"],
  [/^-XX:ConcGCThreads=(\d+)$/, (m) => `Use ${m[1]} threads for concurrent GC work.`, "gc"],
  [/^-XX:\+UseStringDeduplication$/, () => "Let G1 deduplicate identical String backing arrays to save heap.", "gc"],
  [/^-XX:\+DisableExplicitGC$/, () => "Ignore System.gc() calls from code and libraries.", "gc"],
  [/^-Xlog:gc(\S*)$/, (m) => `Unified GC logging (Java 9+)${m[1] ? `: ${m[1]}` : ""}. e.g. -Xlog:gc*:file=gc.log:time,uptime`, "logging"],
  [/^-XX:\+PrintGCDetails$/, () => "Legacy (Java 8) detailed GC logging. Replaced by -Xlog:gc* in Java 9+.", "logging"],
  [/^-Xloggc:(\S+)$/, (m) => `Legacy (Java 8) GC log file: ${m[1]}.`, "logging"],
  [/^-XX:\+HeapDumpOnOutOfMemoryError$/, () => "Write a heap dump (.hprof) when an OutOfMemoryError happens. Highly recommended in production.", "diagnostics"],
  [/^-XX:HeapDumpPath=(\S+)$/, (m) => `Where heap dumps are written: ${m[1]}.`, "diagnostics"],
  [/^-XX:\+ExitOnOutOfMemoryError$/, () => "Exit immediately on OOM so the orchestrator restarts the container.", "diagnostics"],
  [/^-XX:\+CrashOnOutOfMemoryError$/, () => "Crash (and write hs_err + core dump) on OOM.", "diagnostics"],
  [/^-XX:ErrorFile=(\S+)$/, (m) => `Where hs_err_pid crash logs go: ${m[1]}.`, "diagnostics"],
  [/^-XX:\+UnlockDiagnosticVMOptions$/, () => "Allows diagnostic -XX flags.", "diagnostics"],
  [/^-XX:\+UnlockExperimentalVMOptions$/, () => "Allows experimental -XX flags.", "diagnostics"],
  [/^-XX:NativeMemoryTracking=(\w+)$/, (m) => `Track native memory (${m[1]}); inspect with jcmd <pid> VM.native_memory.`, "diagnostics"],
  [/^-XX:StartFlightRecording(=.*)?$/, (m) => `Start Java Flight Recorder at launch${m[1] ? ` (${m[1].slice(1)})` : ""}. Low-overhead profiling.`, "diagnostics"],
  [/^-XX:\+UseContainerSupport$/, () => "Respect cgroup CPU/memory limits (on by default since Java 10 / 8u191).", "container"],
  [/^-XX:ActiveProcessorCount=(\d+)$/, (m) => `Pretend the machine has ${m[1]} CPUs (sizes thread pools and GC threads).`, "container"],
  [/^-XX:\+AlwaysPreTouch$/, () => "Touch every heap page at startup: slower start, no page-fault pauses later.", "performance"],
  [/^-XX:\+UseCompressedOops$/, () => "32-bit object pointers on 64-bit JVMs (default for heaps under ~32 GB).", "performance"],
  [/^-XX:\+UseLargePages$/, () => "Use OS huge pages for the heap.", "performance"],
  [/^-XX:TieredStopAtLevel=(\d)$/, (m) => `Stop JIT tiering at level ${m[1]}${m[1] === "1" ? " (C1 only: faster startup, slower peak)" : ""}.`, "performance"],
  [/^-XX:\+UseNUMA$/, () => "NUMA-aware memory allocation.", "performance"],
  [/^-XX:\+OptimizeStringConcat$/, () => "Optimise StringBuilder chains (on by default).", "performance"],
  [/^-XX:SharedArchiveFile=(\S+)$/, (m) => `Use a Class Data Sharing archive (${m[1]}) for faster startup.`, "performance"],
  [/^-Xshare:(\w+)$/, (m) => `Class data sharing: ${m[1]}.`, "performance"],
  [/^-Dfile\.encoding=(\S+)$/, (m) => `Default charset: ${m[1]}.`, "properties"],
  [/^-D([\w.-]+)=(.*)$/, (m) => `System property ${m[1]} = "${m[2]}" (read with System.getProperty).`, "properties"],
  [/^-javaagent:(\S+)$/, (m) => `Load a Java agent (instrumentation, APM): ${m[1]}.`, "agents"],
  [/^-agentlib:jdwp=(\S+)$/, (m) => `Enable remote debugging (JDWP): ${m[1]}. Never expose this port publicly.`, "agents"],
  [/^-ea$|^-enableassertions$/, () => "Enable assert statements.", "misc"],
  [/^-server$/, () => "Server VM (the only VM on 64-bit; ignored).", "misc"],
  [/^--add-opens=(\S+)$/, (m) => `Open package for deep reflection: ${m[1]} (needed by some frameworks on Java 17+).`, "modules"],
  [/^--add-exports=(\S+)$/, (m) => `Export internal package: ${m[1]}.`, "modules"],
  [/^--enable-preview$/, () => "Enable preview language features.", "misc"],
  [/^-XX:([+-])(\w+)$/, (m) => `${m[1] === "+" ? "Enable" : "Disable"} ${m[2]}.`, "other"],
  [/^-XX:(\w+)=(.+)$/, (m) => `Set ${m[1]} to ${m[2]}.`, "other"],
];

/* ───────── git ───────── */
const GIT_CMDS: Record<string, string> = {
  add: "Stage changes for the next commit.", commit: "Record staged changes as a new commit.", push: "Upload local commits to a remote.", pull: "Fetch from a remote and integrate (merge or rebase) into the current branch.",
  fetch: "Download objects and refs from a remote without changing your working tree.", clone: "Copy a repository into a new directory.", checkout: "Switch branches or restore files (prefer git switch / git restore).", switch: "Switch branches.",
  restore: "Restore working-tree or staged files.", branch: "List, create, rename or delete branches.", merge: "Join another branch's history into the current one.", rebase: "Replay commits on top of another base.",
  reset: "Move HEAD (and optionally the index / working tree) to another commit.", revert: "Create a new commit that undoes an earlier commit.", stash: "Shelve uncommitted changes.", log: "Show commit history.", diff: "Show changes.",
  status: "Show the working-tree status.", tag: "Create, list or delete tags.", remote: "Manage remotes.", "cherry-pick": "Apply the changes from specific commits.", bisect: "Binary-search history for the commit that introduced a bug.",
  reflog: "Show where HEAD has been (your safety net for recovering lost commits).", clean: "Delete untracked files.", rm: "Remove files from the index and working tree.", mv: "Move or rename a tracked file.", show: "Show an object (commit, tag, file at a revision).",
  blame: "Show who last changed each line.", worktree: "Manage multiple working trees.", submodule: "Manage submodules.", config: "Get or set configuration.", init: "Create an empty repository.", archive: "Create a tar/zip of a tree.",
};
const GIT_FLAGS: Record<string, string> = {
  "-a": "stage all modified tracked files", "--all": "all branches / refs / files (depends on the command)", "-m": "use the given message", "--amend": "replace the last commit instead of adding a new one", "--no-edit": "keep the existing message",
  "-u": "set upstream tracking (push) / update tracked files (add)", "--set-upstream": "set the remote branch as upstream", "-f": "force (can overwrite remote history!)", "--force": "force (can overwrite remote history!)", "--force-with-lease": "force, but only if the remote is still where you last saw it (safer)",
  "--hard": "discard ALL working-tree and staged changes (destructive)", "--soft": "keep changes staged", "--mixed": "keep changes, unstage them (default)", "-b": "create a new branch", "-B": "create or reset a branch", "-c": "create a new branch (switch)",
  "-d": "delete (only if merged)", "-D": "force delete", "-i": "interactive", "--interactive": "interactive", "--onto": "rebase onto a different base", "--continue": "continue after resolving conflicts", "--abort": "abort and restore the original state",
  "--skip": "skip the current patch", "--rebase": "rebase instead of merge (pull)", "--ff-only": "only fast-forward; refuse to create a merge commit", "--no-ff": "always create a merge commit", "--squash": "combine into one change without a merge commit",
  "--oneline": "one line per commit", "--graph": "draw the branch graph", "--decorate": "show branch and tag names", "-p": "show patches / interactive hunks", "--stat": "show changed-file stats", "--staged": "compare staged changes", "--cached": "staged changes / index only",
  "-n": "dry run, or limit count", "--dry-run": "show what would happen", "-x": "also remove ignored files (clean) / add 'cherry picked from' (cherry-pick)", "--prune": "remove remote-tracking refs that no longer exist", "--tags": "include tags",
  "--depth": "shallow history with N commits", "--recurse-submodules": "also process submodules", "-v": "verbose", "--verbose": "verbose", "--author": "filter by author", "--since": "commits newer than a date", "--until": "commits older than a date", "--follow": "follow renames",
  "--no-verify": "skip pre-commit / pre-push hooks", "--signoff": "add a Signed-off-by trailer", "-S": "GPG-sign the commit / search the pickaxe (log)", "--patch": "pick hunks interactively", "-q": "quiet", "--include-untracked": "include untracked files (stash)", "--keep-index": "keep staged changes in place (stash)",
};
const DANGER = /--hard|(^|\s)-f\b|--force(?!-with)|clean .*-[a-z]*f|push .*--delete|branch -D|reset --hard|filter-branch|reflog expire|gc --prune=now/;

function explainJvm(text: string) {
  const toks = tokenize(text.replace(/\\\r?\n/g, " "));
  return toks.map((t) => {
    if (/^(java|javaw)$/.test(t)) return { t, desc: "The Java launcher.", cat: "launcher" };
    if (t === "-jar") return { t, desc: "Run the main class from the JAR's manifest.", cat: "launcher" };
    if (/\.jar$/.test(t)) return { t, desc: "Application JAR.", cat: "launcher" };
    if (t === "-cp" || t === "-classpath") return { t, desc: "Classpath follows.", cat: "launcher" };
    for (const [re, fn, cat] of JVM) {
      const m = t.match(re);
      if (m) return { t, desc: fn(m), cat: cat ?? "other" };
    }
    return { t, desc: t.startsWith("-") ? "Unrecognised option (may be vendor-specific or a typo)." : "Argument passed to the application or the previous option.", cat: t.startsWith("-") ? "unknown" : "arg" };
  });
}

function explainGit(text: string) {
  return text
    .split(/\n|&&|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const t = tokenize(line);
      const i = t[0] === "git" ? 1 : 0;
      const sub = t[i];
      const parts = t.slice(i + 1).map((a) => {
        const [flag, val] = a.startsWith("--") && a.includes("=") ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a, ""];
        if (GIT_FLAGS[flag]) return { t: a, desc: GIT_FLAGS[flag] + (val ? ` = ${val}` : "") };
        if (/^-[a-zA-Z]{2,}$/.test(a)) return { t: a, desc: a.slice(1).split("").map((c) => GIT_FLAGS[`-${c}`] ?? `-${c}`).join(" + ") };
        if (/^HEAD(~\d*|\^+)?$/.test(a)) return { t: a, desc: a === "HEAD" ? "the current commit" : `${a.match(/\d+/)?.[0] ?? (a.match(/[\^~]/g) ?? []).length} commit(s) before HEAD` };
        if (/^[0-9a-f]{7,40}$/.test(a)) return { t: a, desc: "a commit hash" };
        if (/^(origin|upstream)$/.test(a)) return { t: a, desc: "remote name" };
        if (/^(origin|upstream)\//.test(a)) return { t: a, desc: "remote-tracking branch" };
        if (a === "--") return { t: a, desc: "end of options; what follows are file paths" };
        if (a.startsWith("-")) return { t: a, desc: "option" };
        if (/[./]/.test(a) && !a.includes("..")) return { t: a, desc: "path or branch" };
        if (a.includes("..")) return { t: a, desc: a.includes("...") ? "symmetric difference between two refs" : "commits in the right ref but not the left" };
        return { t: a, desc: "branch, tag or argument" };
      });
      return { line, sub, subDesc: GIT_CMDS[sub] ?? "Unknown git command.", parts, danger: DANGER.test(line) };
    });
}

export default function Explain({ preset }: ToolProps) {
  const kind = (preset?.kind as string) ?? "jvm";
  const [text, setText] = usePref(`explain:${kind}`, kind === "jvm" ? "java -Xms2g -Xmx2g -XX:+UseG1GC -XX:MaxGCPauseMillis=200 -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps -Xlog:gc*:file=gc.log:time -XX:MaxRAMPercentage=75 -Dspring.profiles.active=prod -javaagent:/otel/agent.jar -jar app.jar --server.port=8080" : "git rebase -i --autosquash HEAD~5\ngit push --force-with-lease origin feature/login\ngit reset --hard origin/main\ngit log --oneline --graph --all --since=2.weeks");
  const jvm = useMemo(() => (kind === "jvm" ? explainJvm(text) : []), [kind, text]);
  const git = useMemo(() => (kind === "git" ? explainGit(text) : []), [kind, text]);
  const CAT: Record<string, string> = { memory: "bg-[oklch(0.6_0.12_230/0.15)] text-[oklch(0.5_0.12_230)]", gc: "bg-ok/15 text-ok", logging: "bg-warn/15 text-warn", diagnostics: "bg-bad/12 text-bad", unknown: "bg-bad/15 text-bad", properties: "bg-accent-soft text-accent" };

  return (
    <div className="space-y-4">
      <Pane title={kind === "jvm" ? "Java command line or JAVA_OPTS" : "git command(s), one per line"}>
        <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={4} />
      </Pane>
      {kind === "jvm" ? (
        <Pane title={`${jvm.filter((j) => j.t.startsWith("-")).length} options explained`}>
          <ul className="divide-y divide-border">
            {jvm.map((j, i) => (
              <li key={i} className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
                <code className="shrink-0 font-mono text-[12.5px] break-all sm:w-80">{j.t}</code>
                <span className={clsx("w-fit rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", CAT[j.cat] ?? "bg-surface-3 text-muted")}>{j.cat}</span>
                <span className="text-[13px] text-muted">{j.desc}</span>
              </li>
            ))}
          </ul>
        </Pane>
      ) : (
        git.map((g, i) => (
          <div key={i} className={clsx("rounded-xl border bg-surface p-4 shadow-card", g.danger ? "border-bad/40" : "border-border")}>
            <code className="font-mono text-[14px] font-semibold">{g.line}</code>
            {g.danger && <p className="mt-1 text-[12.5px] font-medium text-bad">⚠ Destructive: this can discard work or rewrite shared history.</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <div className="rounded-lg bg-accent-soft px-2.5 py-1.5"><code className="font-mono text-[12.5px] font-semibold text-accent">git {g.sub}</code><div className="text-[12px] text-muted">{g.subDesc}</div></div>
              {g.parts.map((p, j) => (
                <div key={j} className="rounded-lg border border-border bg-surface-2 px-2.5 py-1.5"><code className="font-mono text-[12.5px]">{p.t}</code><div className="text-[12px] text-muted">{p.desc}</div></div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
