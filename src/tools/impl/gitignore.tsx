"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Search } from "lucide-react";
import { usePref } from "@/lib/storage";
import { CopyButton, DownloadButton, Pane, TextArea } from "@/components/ui/kit";

const T: Record<string, string> = {
  Node: "node_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.pnpm-store/\n.npm/\n.yarn/*\n!.yarn/releases\n.eslintcache\n*.tsbuildinfo\ncoverage/\n.nyc_output/",
  "Next.js": ".next/\nout/\nnext-env.d.ts\n.vercel/",
  React: "build/\n.env.local\n.env.development.local\n.env.test.local\n.env.production.local",
  Vite: "dist/\ndist-ssr/\n*.local",
  Angular: ".angular/\n/dist/\n/tmp/\n/out-tsc/",
  "Vue / Nuxt": ".nuxt/\n.output/\n.nitro/\n.cache/\ndist/",
  Svelte: ".svelte-kit/\n/build/\n/package/",
  Python: "__pycache__/\n*.py[cod]\n*$py.class\n*.so\n.Python\nbuild/\ndist/\n*.egg-info/\n.eggs/\n.venv/\nvenv/\nenv/\n.pytest_cache/\n.mypy_cache/\n.ruff_cache/\n.coverage\nhtmlcov/\n.tox/\n.ipynb_checkpoints/",
  Django: "*.log\nlocal_settings.py\ndb.sqlite3\ndb.sqlite3-journal\nmedia/\nstaticfiles/",
  Java: "*.class\n*.log\n*.jar\n*.war\n*.ear\n*.nar\nhs_err_pid*\nreplay_pid*",
  Maven: "target/\npom.xml.tag\npom.xml.releaseBackup\npom.xml.versionsBackup\nrelease.properties\n.mvn/wrapper/maven-wrapper.jar",
  Gradle: ".gradle/\nbuild/\n!gradle/wrapper/gradle-wrapper.jar\n!**/src/main/**/build/\n!**/src/test/**/build/",
  Kotlin: "*.class\n.kotlin/\nout/",
  Android: "*.apk\n*.aab\n*.ap_\n.gradle/\nlocal.properties\ncaptures/\n.externalNativeBuild/\n.cxx/\n*.jks\n*.keystore\ngoogle-services.json",
  Go: "*.exe\n*.exe~\n*.dll\n*.so\n*.dylib\n*.test\n*.out\nvendor/\ngo.work\ngo.work.sum",
  Rust: "target/\n**/*.rs.bk\n*.pdb",
  "C / C++": "*.o\n*.obj\n*.a\n*.lib\n*.so\n*.dylib\n*.dll\n*.exe\n*.out\nbuild/\ncmake-build-*/\nCMakeFiles/\nCMakeCache.txt\ncompile_commands.json",
  ".NET / C#": "bin/\nobj/\n*.user\n*.suo\n*.userprefs\n.vs/\n[Dd]ebug/\n[Rr]elease/\nTestResults/\n*.nupkg\nproject.lock.json",
  PHP: "vendor/\ncomposer.phar\n.phpunit.result.cache\n.php-cs-fixer.cache",
  Laravel: "/vendor/\n/node_modules/\n/public/hot\n/public/storage\n/storage/*.key\n.env\n.env.backup\n.phpunit.result.cache\nHomestead.json\nHomestead.yaml",
  Ruby: "*.gem\n*.rbc\n/.config\n/coverage/\n/pkg/\n/spec/reports/\n/tmp/\n.bundle/\nvendor/bundle\nlog/*.log",
  Rails: "/log/*\n/tmp/*\n/storage/*\n/public/assets\n/public/packs\n/config/master.key",
  Swift: ".build/\nDerivedData/\n*.xcuserstate\nxcuserdata/\n*.xcscmblueprint\nPods/\nCarthage/Build/",
  Flutter: ".dart_tool/\n.flutter-plugins\n.flutter-plugins-dependencies\n.packages\n.pub-cache/\n.pub/\nbuild/\n*.iml",
  Unity: "/[Ll]ibrary/\n/[Tt]emp/\n/[Oo]bj/\n/[Bb]uild/\n/[Bb]uilds/\n/[Ll]ogs/\n/[Uu]ser[Ss]ettings/\n*.csproj\n*.sln\n*.pidb\n*.apk\n*.unitypackage",
  Terraform: ".terraform/\n*.tfstate\n*.tfstate.*\ncrash.log\n*.tfvars\n*.tfvars.json\noverride.tf\noverride.tf.json\n.terraformrc\nterraform.rc",
  Docker: ".docker/\ndocker-compose.override.yml",
  Serverless: ".serverless/\n.esbuild/",
  "Jupyter": ".ipynb_checkpoints/\n*/.ipynb_checkpoints/*",
  macOS: ".DS_Store\n.AppleDouble\n.LSOverride\n._*\n.Spotlight-V100\n.Trashes",
  Windows: "Thumbs.db\nehthumbs.db\nDesktop.ini\n$RECYCLE.BIN/\n*.lnk",
  Linux: "*~\n.fuse_hidden*\n.directory\n.Trash-*\n.nfs*",
  "VS Code": ".vscode/*\n!.vscode/settings.json\n!.vscode/tasks.json\n!.vscode/launch.json\n!.vscode/extensions.json\n*.code-workspace",
  JetBrains: ".idea/\n*.iml\n*.ipr\n*.iws\nout/",
  Vim: "[._]*.s[a-v][a-z]\n[._]*.sw[a-p]\nSession.vim\ntags",
  "Env files": ".env\n.env.*\n!.env.example",
  Logs: "logs/\n*.log",
};

export default function Gitignore() {
  const [picked, setPicked] = usePref("gi:picked", "Node,Next.js,macOS,Windows,VS Code,Env files");
  const [extra, setExtra] = useState("");
  const [q, setQ] = useState("");
  const set = picked.split(",").filter(Boolean);
  const out = useMemo(
    () =>
      [...set.filter((k) => T[k]).map((k) => `# ${k}\n${T[k]}`), ...(extra.trim() ? [`# Project\n${extra.trim()}`] : [])].join("\n\n") + "\n",
    [set, extra],
  );
  const toggle = (k: string) => setPicked((set.includes(k) ? set.filter((x) => x !== k) : [...set, k]).join(","));
  const keys = Object.keys(T).filter((k) => k.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search languages, frameworks, editors, OS…" className="h-10 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-sm outline-none focus:border-accent" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {keys.map((k) => (
            <button key={k} onClick={() => toggle(k)} className={clsx("rounded-full border px-3 py-1 text-[13px] transition", set.includes(k) ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:border-border-strong")}>
              {k}
            </button>
          ))}
        </div>
        <Pane title="Your own patterns">
          <TextArea value={extra} onChange={(e) => setExtra(e.target.value)} rows={5} placeholder={"uploads/\n*.sqlite\nsecrets/*.pem"} />
        </Pane>
      </div>
      <Pane title=".gitignore" actions={<><CopyButton text={out} /><DownloadButton data={out} filename=".gitignore" /></>} bodyClassName="max-h-[600px] overflow-auto">
        <pre className="p-4 font-mono text-[12.5px] leading-relaxed">{out}</pre>
      </Pane>
    </div>
  );
}
