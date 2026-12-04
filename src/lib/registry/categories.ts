export type CategoryId =
  | "format"
  | "validate"
  | "convert"
  | "codegen"
  | "encode"
  | "generate"
  | "text"
  | "diff"
  | "parse"
  | "api"
  | "frontend"
  | "images"
  | "files"
  | "database"
  | "devops"
  | "security"
  | "quantum"
  | "debug"
  | "time"
  | "docs"
  | "network";

export interface Category {
  id: CategoryId;
  name: string;
  /** Short label used in chips */
  short: string;
  description: string;
  /** OKLCH hue in degrees, drives the tile colour */
  hue: number;
}

export const CATEGORIES: Category[] = [
  { id: "format", name: "Formatters & Beautifiers", short: "Formatters", description: "Pretty-print, indent and minify code and data in every common language.", hue: 270 },
  { id: "validate", name: "Validators & Linters", short: "Validators", description: "Catch syntax errors, schema violations and malformed values before they ship.", hue: 150 },
  { id: "convert", name: "Data Converters", short: "Converters", description: "Convert between JSON, YAML, XML, CSV, TOML, Excel, Markdown and more.", hue: 205 },
  { id: "codegen", name: "Code Generators", short: "Codegen", description: "Turn JSON, SQL and cURL into typed models and ready-to-run code.", hue: 290 },
  { id: "encode", name: "Encoders & Decoders", short: "Encoders", description: "Base64, URL, JWT, hex, Unicode, compression and string escaping.", hue: 230 },
  { id: "generate", name: "Generators", short: "Generators", description: "IDs, fake data, passwords, configs, QR codes and boilerplate files.", hue: 25 },
  { id: "text", name: "Text & Strings", short: "Text", description: "Case conversion, sorting, de-duplication, extraction and cleanup.", hue: 330 },
  { id: "diff", name: "Diff & Compare", short: "Diff", description: "Compare text, JSON, YAML, SQL schemas, CSVs, images and logs.", hue: 60 },
  { id: "parse", name: "Regex, Parsers & Explainers", short: "Regex & Parse", description: "Test patterns and queries, and explain cron, git, chmod and JVM flags.", hue: 310 },
  { id: "api", name: "API & HTTP", short: "API & HTTP", description: "REST client, OpenAPI, GraphQL, headers, cookies and status codes.", hue: 185 },
  { id: "frontend", name: "Frontend & CSS", short: "Frontend", description: "Colours, gradients, shadows, layouts, units and live playgrounds.", hue: 350 },
  { id: "images", name: "Images & Assets", short: "Images", description: "Compress, convert, resize and optimise images, icons and SVGs.", hue: 85 },
  { id: "files", name: "Files & Archives", short: "Files", description: "Open archives, inspect binaries and view large data files locally.", hue: 45 },
  { id: "database", name: "Database & SQL", short: "Database", description: "Run SQL in the browser, visualise schemas and build connection strings.", hue: 220 },
  { id: "devops", name: "DevOps & Cloud", short: "DevOps", description: "Docker, Kubernetes, Nginx, Terraform, AWS IAM and CI configs.", hue: 195 },
  { id: "security", name: "Security & Crypto", short: "Security", description: "Hashes, HMAC, AES, RSA, certificates, TOTP and secret scanning.", hue: 0 },
  { id: "quantum", name: "Post-Quantum Security", short: "Post-Quantum", description: "Quantum-safe password checks, RSA breaking demos, Shor's algorithm, ML-KEM and ML-DSA.", hue: 300 },
  { id: "debug", name: "Debugging & Logs", short: "Debugging", description: "Analyse logs, stack traces, thread dumps and GC logs without uploading them.", hue: 15 },
  { id: "time", name: "Date, Time & Numbers", short: "Time & Numbers", description: "Timestamps, time zones, durations, number bases and calculators.", hue: 250 },
  { id: "docs", name: "Git, Docs & Markdown", short: "Docs & Git", description: "Markdown, diagrams, badges, changelogs and git command helpers.", hue: 120 },
  { id: "network", name: "Network", short: "Network", description: "CIDR maths, IP conversion, DNS, email records and live connections.", hue: 170 },
];

export const CATEGORY_MAP: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, Category>;
