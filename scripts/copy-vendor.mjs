// Copies WebAssembly / worker assets that must be served as static files (not bundled).
import fs from "node:fs";
const files = [
  ["node_modules/libarchive.js/dist/worker-bundle.js", "public/vendor/libarchive/worker-bundle.js"],
  ["node_modules/libarchive.js/dist/libarchive.wasm", "public/vendor/libarchive/libarchive.wasm"],
  ["node_modules/sql.js/dist/sql-wasm.wasm", "public/vendor/sql-wasm.wasm"],
  ["node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/vendor/pdf.worker.min.mjs"],
];
for (const [from, to] of files) {
  fs.mkdirSync(to.slice(0, to.lastIndexOf("/")), { recursive: true });
  fs.copyFileSync(from, to);
}
console.log(`copied ${files.length} vendor assets`);
