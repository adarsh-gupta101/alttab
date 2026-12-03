"use client";

import { useMemo, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { usePref } from "@/lib/storage";
import { CopyButton, DownloadButton, Pane, Segmented, Select, TextArea, TextInput, Toggle } from "@/components/ui/kit";

export default function Readme() {
  const [name, setName] = usePref("rd:name", "awesome-cli");
  const [desc, setDesc] = usePref("rd:desc", "A fast, zero-config command line tool that does one thing well.");
  const [repo, setRepo] = usePref("rd:repo", "octocat/awesome-cli");
  const [pkg, setPkg] = usePref("rd:pkg", "npm");
  const [license, setLicense] = usePref("rd:license", "MIT");
  const [features, setFeatures] = usePref("rd:features", "Zero configuration\nWorks offline\nCross-platform (macOS, Linux, Windows)");
  const [usage, setUsage] = usePref("rd:usage", "awesome-cli init\nawesome-cli build --watch");
  const [sections, setSections] = useState({ badges: true, toc: true, contributing: true, tests: true, roadmap: false, acknowledgements: false, screenshot: true });
  const [view, setView] = useState<"md" | "preview">("preview");

  const md = useMemo(() => {
    const install = { npm: `npm install -g ${name}`, pip: `pip install ${name}`, cargo: `cargo install ${name}`, go: `go install github.com/${repo}@latest`, brew: `brew install ${name}`, docker: `docker run --rm ghcr.io/${repo}:latest` }[pkg] ?? "";
    const badges = sections.badges
      ? [
          `![License](https://img.shields.io/github/license/${repo})`,
          `![Build](https://img.shields.io/github/actions/workflow/status/${repo}/ci.yml?branch=main)`,
          pkg === "npm" ? `![npm](https://img.shields.io/npm/v/${name})` : pkg === "pip" ? `![PyPI](https://img.shields.io/pypi/v/${name})` : pkg === "cargo" ? `![crates.io](https://img.shields.io/crates/v/${name})` : "",
          `![Stars](https://img.shields.io/github/stars/${repo}?style=social)`,
        ].filter(Boolean).join(" ") + "\n\n"
      : "";
    const toc = ["Features", "Installation", "Usage", ...(sections.tests ? ["Running tests"] : []), ...(sections.roadmap ? ["Roadmap"] : []), ...(sections.contributing ? ["Contributing"] : []), "License"];
    const parts = [
      `# ${name}\n\n${badges}${desc}`,
      sections.screenshot ? `![Screenshot](docs/screenshot.png)` : "",
      sections.toc ? `## Table of contents\n\n${toc.map((t) => `- [${t}](#${t.toLowerCase().replace(/\s+/g, "-")})`).join("\n")}` : "",
      `## Features\n\n${features.split("\n").filter(Boolean).map((f) => `- ${f}`).join("\n")}`,
      `## Installation\n\n\`\`\`bash\n${install}\n\`\`\``,
      `## Usage\n\n\`\`\`bash\n${usage}\n\`\`\``,
      sections.tests ? `## Running tests\n\n\`\`\`bash\n${{ npm: "npm test", pip: "pytest", cargo: "cargo test", go: "go test ./...", brew: "make test", docker: "make test" }[pkg]}\n\`\`\`` : "",
      sections.roadmap ? `## Roadmap\n\n- [x] First release\n- [ ] Plugin system\n- [ ] Windows installer` : "",
      sections.contributing ? `## Contributing\n\nPull requests are welcome. For major changes, open an issue first to discuss what you would like to change.\n\n1. Fork the repository\n2. Create a branch: \`git checkout -b feat/my-feature\`\n3. Commit your changes: \`git commit -m "feat: add my feature"\`\n4. Push and open a pull request` : "",
      sections.acknowledgements ? `## Acknowledgements\n\n- Thanks to everyone who contributed.` : "",
      `## License\n\n[${license}](LICENSE) © ${new Date().getFullYear()} ${repo.split("/")[0]}`,
    ];
    return parts.filter(Boolean).join("\n\n") + "\n";
  }, [name, desc, repo, pkg, license, features, usage, sections]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Project name" />
          <TextInput value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" />
        </div>
        <TextInput value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="One-line description" className="w-full" />
        <div className="flex flex-wrap gap-2">
          <Select label="Install via" value={pkg} onChange={setPkg} options={[["npm", "npm"], ["pip", "pip"], ["cargo", "cargo"], ["go", "go install"], ["brew", "Homebrew"], ["docker", "Docker"]]} />
          <Select label="License" value={license} onChange={setLicense} options={["MIT", "Apache-2.0", "GPL-3.0", "BSD-3-Clause", "ISC", "MPL-2.0", "Unlicense"].map((l) => [l, l] as [string, string])} />
        </div>
        <Pane title="Features (one per line)"><TextArea value={features} onChange={(e) => setFeatures(e.target.value)} rows={4} /></Pane>
        <Pane title="Usage examples"><TextArea value={usage} onChange={(e) => setUsage(e.target.value)} rows={3} /></Pane>
        <div className="flex flex-wrap gap-3">
          {(Object.keys(sections) as (keyof typeof sections)[]).map((k) => (
            <Toggle key={k} checked={sections[k]} onChange={(v) => setSections({ ...sections, [k]: v })} label={k[0].toUpperCase() + k.slice(1)} />
          ))}
        </div>
      </div>
      <Pane title={<Segmented size="sm" value={view} onChange={setView} options={[["preview", "Preview"], ["md", "Markdown"]]} />} actions={<><CopyButton text={md} /><DownloadButton data={md} filename="README.md" /></>} bodyClassName="max-h-[680px] overflow-auto">
        {view === "md" ? <pre className="p-4 font-mono text-[12.5px] whitespace-pre-wrap">{md}</pre> : <article className="prose-md px-6 py-4" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(md, { async: false }) as string) }} />}
      </Pane>
    </div>
  );
}
