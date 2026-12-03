// Runs after `next build`: drops files the site never serves and enforces Cloudflare Pages' limits
// (25 MiB per file, 20,000 files per deployment).
import fs from "node:fs";
import path from "node:path";

const OUT = "out";
const MAX_FILE = 25 * 1024 * 1024;
const MAX_FILES = 20000;

// onnxruntime's wasm is emitted by webpack, but transformers.js loads it from jsDelivr at runtime.
const UNUSED = [/^ort-wasm.*\.wasm$/];

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (UNUSED.some((r) => r.test(e.name))) fs.rmSync(p);
    else files.push(p);
  }
})(OUT);

const tooBig = files.filter((f) => fs.statSync(f).size > MAX_FILE);
for (const f of tooBig) console.error(`✗ ${f} is ${(fs.statSync(f).size / 1048576).toFixed(1)} MB (Cloudflare limit is 25 MB)`);
if (files.length > MAX_FILES) console.error(`✗ ${files.length} files (Cloudflare limit is ${MAX_FILES})`);
if (tooBig.length || files.length > MAX_FILES) process.exit(1);
console.log(`✓ ${files.length} files, all under 25 MB, ready for Cloudflare Pages`);
