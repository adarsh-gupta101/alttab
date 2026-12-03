"use client";

import { useMemo, useState } from "react";
import { CopyButton, DownloadButton, NumberInput, Pane, Select, TextInput, Toggle } from "@/components/ui/kit";

type Stack = "node" | "next" | "python" | "fastapi" | "java-maven" | "java-gradle" | "go" | "rust" | "dotnet" | "php" | "static";

function build(s: Stack, o: { version: string; port: number; nonRoot: boolean; health: boolean; entry: string }) {
  const user = o.nonRoot;
  const hc = (cmd: string) => (o.health ? `\nHEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD ${cmd}\n` : "");
  switch (s) {
    case "node":
      return `# syntax=docker/dockerfile:1
FROM node:${o.version || "22"}-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:${o.version || "22"}-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build --if-present

FROM node:${o.version || "22"}-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app .
${user ? "USER node\n" : ""}EXPOSE ${o.port}
${hc(`wget -qO- http://localhost:${o.port}/health || exit 1`)}CMD ["node", "${o.entry || "dist/index.js"}"]
`;
    case "next":
      return `# syntax=docker/dockerfile:1
# Requires output: "standalone" in next.config.js
FROM node:${o.version || "22"}-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM node:${o.version || "22"}-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:${o.version || "22"}-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=${o.port} HOSTNAME=0.0.0.0
${user ? "RUN addgroup -S app && adduser -S app -G app\n" : ""}COPY --from=build /app/public ./public
COPY --from=build ${user ? "--chown=app:app " : ""}/app/.next/standalone ./
COPY --from=build ${user ? "--chown=app:app " : ""}/app/.next/static ./.next/static
${user ? "USER app\n" : ""}EXPOSE ${o.port}
${hc(`wget -qO- http://localhost:${o.port}/ || exit 1`)}CMD ["node", "server.js"]
`;
    case "python":
    case "fastapi":
      return `# syntax=docker/dockerfile:1
FROM python:${o.version || "3.12"}-slim
ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1 \\
    PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
${user ? "RUN useradd --create-home --uid 10001 app\nUSER app\n" : ""}EXPOSE ${o.port}
${hc(`python -c "import urllib.request; urllib.request.urlopen('http://localhost:${o.port}/health')"`)}${s === "fastapi" ? `CMD ["uvicorn", "${o.entry || "main:app"}", "--host", "0.0.0.0", "--port", "${o.port}"]` : `CMD ["python", "${o.entry || "app.py"}"]`}
`;
    case "java-maven":
      return `# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-${o.version || "21"} AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:${o.version || "21"}-jre-alpine
WORKDIR /app
${user ? "RUN addgroup -S app && adduser -S app -G app\nUSER app\n" : ""}COPY --from=build /app/target/*.jar app.jar
EXPOSE ${o.port}
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
${hc(`wget -qO- http://localhost:${o.port}/actuator/health || exit 1`)}ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
`;
    case "java-gradle":
      return `# syntax=docker/dockerfile:1
FROM gradle:8-jdk${o.version || "21"} AS build
WORKDIR /app
COPY --chown=gradle:gradle . .
RUN gradle bootJar --no-daemon -x test

FROM eclipse-temurin:${o.version || "21"}-jre-alpine
WORKDIR /app
${user ? "RUN addgroup -S app && adduser -S app -G app\nUSER app\n" : ""}COPY --from=build /app/build/libs/*.jar app.jar
EXPOSE ${o.port}
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
${hc(`wget -qO- http://localhost:${o.port}/actuator/health || exit 1`)}ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
`;
    case "go":
      return `# syntax=docker/dockerfile:1
FROM golang:${o.version || "1.23"}-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/app ${o.entry || "./cmd/server"}

FROM gcr.io/distroless/static-debian12${user ? ":nonroot" : ""}
COPY --from=build /out/app /app
EXPOSE ${o.port}
${user ? "USER nonroot:nonroot\n" : ""}ENTRYPOINT ["/app"]
`;
    case "rust":
      return `# syntax=docker/dockerfile:1
FROM rust:${o.version || "1.83"}-slim AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src
COPY . .
RUN touch src/main.rs && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/${o.entry || "app"} /usr/local/bin/app
${user ? "RUN useradd --uid 10001 app\nUSER app\n" : ""}EXPOSE ${o.port}
CMD ["app"]
`;
    case "dotnet":
      return `# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:${o.version || "8.0"} AS build
WORKDIR /src
COPY *.csproj ./
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:${o.version || "8.0"}
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:${o.port}
${user ? "USER app\n" : ""}EXPOSE ${o.port}
ENTRYPOINT ["dotnet", "${o.entry || "MyApp.dll"}"]
`;
    case "php":
      return `# syntax=docker/dockerfile:1
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-scripts --no-interaction

FROM php:${o.version || "8.3"}-apache
RUN docker-php-ext-install pdo pdo_mysql opcache && a2enmod rewrite
WORKDIR /var/www/html
COPY --from=vendor /app/vendor ./vendor
COPY . .
RUN chown -R www-data:www-data storage bootstrap/cache 2>/dev/null || true
EXPOSE 80
`;
    case "static":
      return `# syntax=docker/dockerfile:1
FROM node:${o.version || "22"}-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/${o.entry || "dist"} /usr/share/nginx/html
EXPOSE 80
${hc("wget -qO- http://localhost/ || exit 1")}`;
  }
}

const STACKS: [Stack, string, string, number, string][] = [
  ["node", "Node.js", "22", 3000, "dist/index.js"], ["next", "Next.js (standalone)", "22", 3000, ""], ["python", "Python", "3.12", 8000, "app.py"], ["fastapi", "FastAPI / Uvicorn", "3.12", 8000, "main:app"],
  ["java-maven", "Java · Maven / Spring Boot", "21", 8080, ""], ["java-gradle", "Java · Gradle / Spring Boot", "21", 8080, ""], ["go", "Go (distroless)", "1.23", 8080, "./cmd/server"], ["rust", "Rust", "1.83", 8080, "app"],
  ["dotnet", ".NET / ASP.NET Core", "8.0", 8080, "MyApp.dll"], ["php", "PHP / Laravel (Apache)", "8.3", 80, ""], ["static", "Static site (Vite/React → nginx)", "22", 80, "dist"],
];

export default function DockerfileGen() {
  const [stack, setStack] = useState<Stack>("node");
  const def = STACKS.find((s) => s[0] === stack)!;
  const [version, setVersion] = useState("");
  const [port, setPort] = useState(0);
  const [entry, setEntry] = useState("");
  const [nonRoot, setNonRoot] = useState(true);
  const [health, setHealth] = useState(true);
  const out = useMemo(() => build(stack, { version: version || def[2], port: port || def[3], nonRoot, health, entry: entry || def[4] }), [stack, version, port, nonRoot, health, entry, def]);
  const ignore = `node_modules\n.git\n.next\ndist\nbuild\ntarget\n.venv\n__pycache__\n*.log\n.env\n.env.*\nDockerfile\ndocker-compose*.yml\n.dockerignore\n`;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <Select label="Stack" value={stack} onChange={(v) => { setStack(v); setVersion(""); setPort(0); setEntry(""); }} options={STACKS.map(([v, l]) => [v, l] as [Stack, string])} className="w-full" />
        <label className="flex items-center gap-2"><span className="w-20 text-[12px] text-muted">Version</span><TextInput value={version} onChange={(e) => setVersion(e.target.value)} placeholder={def[2]} className="flex-1" /></label>
        <NumberInput label="Port" value={port || def[3]} onChange={setPort} min={1} max={65535} />
        {def[4] && <label className="flex items-center gap-2"><span className="w-20 text-[12px] text-muted">Entry</span><TextInput value={entry} onChange={(e) => setEntry(e.target.value)} placeholder={def[4]} className="flex-1 font-mono" /></label>}
        <Toggle checked={nonRoot} onChange={setNonRoot} label="Run as non-root user" />
        <Toggle checked={health} onChange={setHealth} label="HEALTHCHECK" />
        <p className="text-xs leading-relaxed text-faint">Multi-stage builds keep the final image small: build tools stay in the first stage.</p>
      </div>
      <div className="space-y-4">
        <Pane title="Dockerfile" actions={<><CopyButton text={out} /><DownloadButton data={out} filename="Dockerfile" /></>}>
          <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed">{out}</pre>
        </Pane>
        <Pane title=".dockerignore" actions={<><CopyButton text={ignore} /><DownloadButton data={ignore} filename=".dockerignore" /></>}>
          <pre className="p-4 font-mono text-[12px]">{ignore}</pre>
        </Pane>
      </div>
    </div>
  );
}
