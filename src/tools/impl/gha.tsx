"use client";

import { useMemo, useState } from "react";
import { CopyButton, DownloadButton, Pane, Select, TextInput, Toggle } from "@/components/ui/kit";

type Stack = "node" | "python" | "java-maven" | "java-gradle" | "go" | "rust" | "dotnet" | "docker";

const SETUP: Record<Stack, (v: string) => string> = {
  node: (v) => `      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.version }}
          cache: npm
      - run: npm ci
      - run: npm run lint --if-present
      - run: npm test --if-present
      - run: npm run build --if-present`.replace("${{ matrix.version }}", v),
  python: (v) => `      - uses: actions/setup-python@v5
        with:
          python-version: ${v}
          cache: pip
      - run: pip install -r requirements.txt
      - run: pip install pytest ruff
      - run: ruff check .
      - run: pytest -q`,
  "java-maven": (v) => `      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: ${v}
          cache: maven
      - run: mvn -B verify`,
  "java-gradle": (v) => `      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: ${v}
      - uses: gradle/actions/setup-gradle@v4
      - run: ./gradlew build`,
  go: (v) => `      - uses: actions/setup-go@v5
        with:
          go-version: ${v}
      - run: go vet ./...
      - run: go test -race ./...
      - run: go build ./...`,
  rust: () => `      - uses: dtolnay/rust-toolchain@stable
        with:
          components: clippy, rustfmt
      - uses: Swatinem/rust-cache@v2
      - run: cargo fmt --check
      - run: cargo clippy -- -D warnings
      - run: cargo test`,
  dotnet: (v) => `      - uses: actions/setup-dotnet@v4
        with:
          dotnet-version: ${v}
      - run: dotnet restore
      - run: dotnet build --no-restore -c Release
      - run: dotnet test --no-build -c Release`,
  docker: () => `      - uses: docker/setup-buildx-action@v3
      - run: docker build -t app:ci .`,
};
const DEF_VERSIONS: Record<Stack, string> = { node: "20.x, 22.x", python: "3.11, 3.12", "java-maven": "21", "java-gradle": "21", go: "1.23", rust: "stable", dotnet: "8.0.x", docker: "" };

export default function Gha() {
  const [stack, setStack] = useState<Stack>("node");
  const [name, setName] = useState("CI");
  const [branches, setBranches] = useState("main");
  const [versions, setVersions] = useState("");
  const [os, setOs] = useState("ubuntu-latest");
  const [pr, setPr] = useState(true);
  const [manual, setManual] = useState(true);
  const [schedule, setSchedule] = useState(false);
  const [cancel, setCancel] = useState(true);
  const [publish, setPublish] = useState(false);

  const yaml = useMemo(() => {
    const vs = (versions || DEF_VERSIONS[stack]).split(",").map((s) => s.trim()).filter(Boolean);
    const matrix = vs.length > 1;
    const v = matrix ? "${{ matrix.version }}" : vs[0] ?? "";
    const br = branches.split(",").map((b) => b.trim()).filter(Boolean);
    const on = [
      `  push:\n    branches: [${br.join(", ")}]`,
      pr ? `  pull_request:\n    branches: [${br.join(", ")}]` : "",
      manual ? "  workflow_dispatch:" : "",
      schedule ? `  schedule:\n    - cron: "0 3 * * 1" # Mondays 03:00 UTC` : "",
    ].filter(Boolean);
    const pub =
      publish
        ? `

  docker:
    needs: build
    if: github.ref == 'refs/heads/${br[0] ?? "main"}' && github.event_name == 'push'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: true
          tags: ghcr.io/\${{ github.repository }}:latest,ghcr.io/\${{ github.repository }}:\${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max`
        : "";
    return `name: ${name}

on:
${on.join("\n")}

permissions:
  contents: read
${cancel ? `
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true
` : ""}
jobs:
  build:
    runs-on: ${os}${matrix ? `
    strategy:
      fail-fast: false
      matrix:
        version: [${vs.map((x) => (/^[\d.]+$/.test(x) ? `"${x}"` : x)).join(", ")}]` : ""}
    steps:
      - uses: actions/checkout@v4
${SETUP[stack](v)}${pub}
`;
  }, [stack, name, branches, versions, os, pr, manual, schedule, cancel, publish]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <Select label="Stack" value={stack} onChange={(s) => { setStack(s); setVersions(""); }} options={[["node", "Node.js"], ["python", "Python"], ["java-maven", "Java (Maven)"], ["java-gradle", "Java (Gradle)"], ["go", "Go"], ["rust", "Rust"], ["dotnet", ".NET"], ["docker", "Docker build only"]]} />
        <label className="flex items-center gap-2"><span className="w-24 text-[12px] text-muted">Workflow name</span><TextInput value={name} onChange={(e) => setName(e.target.value)} className="flex-1" /></label>
        <label className="flex items-center gap-2"><span className="w-24 text-[12px] text-muted">Branches</span><TextInput value={branches} onChange={(e) => setBranches(e.target.value)} className="flex-1" /></label>
        {stack !== "docker" && stack !== "rust" && <label className="flex items-center gap-2"><span className="w-24 text-[12px] text-muted">Versions</span><TextInput value={versions} onChange={(e) => setVersions(e.target.value)} placeholder={DEF_VERSIONS[stack]} className="flex-1" /></label>}
        <Select label="Runner" value={os} onChange={setOs} options={[["ubuntu-latest", "ubuntu-latest"], ["windows-latest", "windows-latest"], ["macos-latest", "macos-latest"]]} />
        <div className="grid gap-2">
          <Toggle checked={pr} onChange={setPr} label="Run on pull requests" />
          <Toggle checked={manual} onChange={setManual} label="Manual trigger (workflow_dispatch)" />
          <Toggle checked={schedule} onChange={setSchedule} label="Weekly schedule" />
          <Toggle checked={cancel} onChange={setCancel} label="Cancel superseded runs" />
          <Toggle checked={publish} onChange={setPublish} label="Build & push image to GHCR" />
        </div>
      </div>
      <Pane title=".github/workflows/ci.yml" actions={<><CopyButton text={yaml} /><DownloadButton data={yaml} filename="ci.yml" /></>}>
        <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed">{yaml}</pre>
      </Pane>
    </div>
  );
}
