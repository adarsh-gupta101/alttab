/* Parse a cURL command and generate equivalent code. */

export interface CurlReq {
  method: string;
  url: string;
  headers: [string, string][];
  body?: string;
  bodyKind?: "json" | "form" | "raw";
  multipart?: { name: string; value: string; file: boolean }[];
  auth?: [string, string];
  insecure: boolean;
  follow: boolean;
  compressed: boolean;
}

/** POSIX-ish shell tokenizer: quotes, $'…', escapes, line continuations (\ and ^). */
export function tokenize(cmd: string): string[] {
  const s = cmd.replace(/\\\r?\n/g, " ").replace(/\^\r?\n/g, " ").replace(/`\r?\n/g, " ");
  const out: string[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      if (has) out.push(cur);
      cur = "";
      has = false;
      i++;
    } else if (c === "'") {
      const j = s.indexOf("'", i + 1);
      cur += s.slice(i + 1, j < 0 ? s.length : j);
      has = true;
      i = j < 0 ? s.length : j + 1;
    } else if (c === "$" && s[i + 1] === "'") {
      let j = i + 2;
      while (j < s.length && s[j] !== "'") {
        if (s[j] === "\\") {
          const n = s[j + 1];
          cur += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n;
          j += 2;
        } else cur += s[j++];
      }
      has = true;
      i = j + 1;
    } else if (c === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== '"') {
        if (s[j] === "\\" && /["\\$`]/.test(s[j + 1])) {
          cur += s[j + 1];
          j += 2;
        } else cur += s[j++];
      }
      has = true;
      i = j + 1;
    } else if (c === "\\" && i + 1 < s.length) {
      cur += s[i + 1];
      has = true;
      i += 2;
    } else {
      cur += c;
      has = true;
      i++;
    }
  }
  if (has) out.push(cur);
  return out;
}

export function parseCurl(cmd: string): CurlReq {
  const t = tokenize(cmd.trim());
  if (!t.length || !/^curl(\.exe)?$/i.test(t[0])) throw new Error("The command should start with “curl”.");
  const req: CurlReq = { method: "", url: "", headers: [], insecure: false, follow: false, compressed: false };
  const data: string[] = [];
  let get = false;
  let head = false;
  const takes = new Set(["-X", "--request", "-H", "--header", "-d", "--data", "--data-raw", "--data-ascii", "--data-binary", "--data-urlencode", "--json", "-F", "--form", "--form-string", "-u", "--user", "-b", "--cookie", "-A", "--user-agent", "-e", "--referer", "--url", "-o", "--output", "-m", "--max-time", "--connect-timeout", "-x", "--proxy", "-w", "--write-out", "--retry", "--cacert", "--cert", "--key", "-T", "--upload-file"]);

  for (let i = 1; i < t.length; i++) {
    let a = t[i];
    let v: string | undefined;
    if (a.startsWith("--") && a.includes("=")) {
      v = a.slice(a.indexOf("=") + 1);
      a = a.slice(0, a.indexOf("="));
    } else if (/^-[A-Za-z]./.test(a) && takes.has(a.slice(0, 2))) {
      v = a.slice(2);
      a = a.slice(0, 2);
    }
    const val = () => v ?? t[++i] ?? "";
    switch (a) {
      case "-X": case "--request": req.method = val().toUpperCase(); break;
      case "-H": case "--header": {
        const h = val();
        const idx = h.indexOf(":");
        if (idx > 0) req.headers.push([h.slice(0, idx).trim(), h.slice(idx + 1).trim()]);
        break;
      }
      case "-d": case "--data": case "--data-raw": case "--data-ascii": case "--data-binary": {
        const d = val();
        data.push(d.startsWith("@") && a !== "--data-raw" ? `<contents of ${d.slice(1)}>` : d);
        break;
      }
      case "--data-urlencode": {
        const d = val();
        const eq = d.indexOf("=");
        data.push(eq >= 0 ? `${d.slice(0, eq)}=${encodeURIComponent(d.slice(eq + 1))}` : encodeURIComponent(d));
        break;
      }
      case "--json": {
        data.push(val());
        req.bodyKind = "json";
        if (!req.headers.some(([k]) => k.toLowerCase() === "content-type")) req.headers.push(["Content-Type", "application/json"]);
        if (!req.headers.some(([k]) => k.toLowerCase() === "accept")) req.headers.push(["Accept", "application/json"]);
        break;
      }
      case "-F": case "--form": case "--form-string": {
        const f = val();
        const eq = f.indexOf("=");
        const name = f.slice(0, eq);
        const value = f.slice(eq + 1);
        (req.multipart ??= []).push({ name, value: value.replace(/^@/, "").replace(/;type=.*$/, ""), file: value.startsWith("@") && a !== "--form-string" });
        break;
      }
      case "-u": case "--user": {
        const u = val();
        const c = u.indexOf(":");
        req.auth = c >= 0 ? [u.slice(0, c), u.slice(c + 1)] : [u, ""];
        break;
      }
      case "-b": case "--cookie": req.headers.push(["Cookie", val()]); break;
      case "-A": case "--user-agent": req.headers.push(["User-Agent", val()]); break;
      case "-e": case "--referer": req.headers.push(["Referer", val()]); break;
      case "--url": req.url = val(); break;
      case "-G": case "--get": get = true; break;
      case "-I": case "--head": head = true; break;
      case "-k": case "--insecure": req.insecure = true; break;
      case "-L": case "--location": req.follow = true; break;
      case "--compressed": req.compressed = true; break;
      default:
        if (takes.has(a)) val();
        else if (!a.startsWith("-") && !req.url) req.url = a;
    }
  }
  if (!req.url) throw new Error("No URL found in the command.");
  if (!/^[a-z]+:\/\//i.test(req.url)) req.url = "http://" + req.url;

  if (data.length) {
    if (get) {
      req.url += (req.url.includes("?") ? "&" : "?") + data.join("&");
    } else {
      req.body = data.join("&");
      const ct = req.headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
      if (!req.bodyKind) {
        if (/json/i.test(ct)) req.bodyKind = "json";
        else if (!ct) {
          req.bodyKind = "form";
          req.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
        } else req.bodyKind = /x-www-form-urlencoded/i.test(ct) ? "form" : "raw";
      }
    }
  }
  req.method ||= head ? "HEAD" : req.body || req.multipart ? "POST" : "GET";
  return req;
}

/* ───────────── generators ───────────── */
const q = (s: string) => JSON.stringify(s);
const sq = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
const hdrs = (r: CurlReq, skipCt = false) => r.headers.filter(([k]) => !(skipCt && k.toLowerCase() === "content-type"));
const basic = (r: CurlReq) => (r.auth ? btoa(`${r.auth[0]}:${r.auth[1]}`) : "");

function jsonBody(r: CurlReq): unknown | undefined {
  if (r.bodyKind !== "json" || !r.body) return undefined;
  try {
    return JSON.parse(r.body);
  } catch {
    return undefined;
  }
}
function indentJson(v: unknown, pad: string) {
  return JSON.stringify(v, null, 2).replace(/\n/g, "\n" + pad);
}
function pyLiteral(v: unknown, pad = ""): string {
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => pad + "    " + pyLiteral(x, pad + "    ")).join(",\n")}\n${pad}]` : "[]";
  if (typeof v === "object") {
    const e = Object.entries(v as object);
    return e.length ? `{\n${e.map(([k, x]) => `${pad}    ${q(k)}: ${pyLiteral(x, pad + "    ")}`).join(",\n")}\n${pad}}` : "{}";
  }
  return JSON.stringify(v);
}

export type Target = "fetch" | "axios" | "python" | "java" | "go" | "php" | "node" | "csharp" | "rust" | "ruby" | "powershell" | "http";

export function generate(r: CurlReq, target: Target): string {
  const headers = hdrs(r);
  const auth = r.auth ? basic(r) : "";
  const allHeaders: [string, string][] = auth ? [...headers, ["Authorization", `Basic ${auth}`]] : headers;
  const jb = jsonBody(r);
  const hasBody = !!r.body;

  switch (target) {
    case "fetch": {
      const lines = [`const response = await fetch(${q(r.url)}, {`, `  method: ${q(r.method)},`];
      if (allHeaders.length && !r.multipart) lines.push(`  headers: {\n${allHeaders.map(([k, v]) => `    ${q(k)}: ${q(v)},`).join("\n")}\n  },`);
      else if (r.multipart && allHeaders.filter(([k]) => k.toLowerCase() !== "content-type").length) lines.push(`  headers: {\n${allHeaders.filter(([k]) => k.toLowerCase() !== "content-type").map(([k, v]) => `    ${q(k)}: ${q(v)},`).join("\n")}\n  },`);
      if (r.multipart) lines.push("  body: form,");
      else if (jb !== undefined) lines.push(`  body: JSON.stringify(${indentJson(jb, "  ")}),`);
      else if (hasBody) lines.push(`  body: ${q(r.body!)},`);
      if (!r.follow) lines.push(`  redirect: "manual",`);
      lines.push("});", "", "const data = await response." + (r.method === "HEAD" ? "headers;" : "text();"), "console.log(response.status, data);");
      const pre = r.multipart ? `const form = new FormData();\n${r.multipart.map((m) => (m.file ? `form.append(${q(m.name)}, fileInput.files[0]); // ${m.value}` : `form.append(${q(m.name)}, ${q(m.value)});`)).join("\n")}\n\n` : "";
      return pre + lines.join("\n") + "\n";
    }
    case "axios": {
      const lines = [`import axios from "axios";`, ""];
      if (r.multipart) lines.push(`const form = new FormData();`, ...r.multipart.map((m) => (m.file ? `form.append(${q(m.name)}, fileInput.files[0]); // ${m.value}` : `form.append(${q(m.name)}, ${q(m.value)});`)), "");
      lines.push("const response = await axios({", `  method: ${q(r.method.toLowerCase())},`, `  url: ${q(r.url)},`);
      const hs = r.multipart ? headers.filter(([k]) => k.toLowerCase() !== "content-type") : headers;
      if (hs.length) lines.push(`  headers: {\n${hs.map(([k, v]) => `    ${q(k)}: ${q(v)},`).join("\n")}\n  },`);
      if (r.auth) lines.push(`  auth: { username: ${q(r.auth[0])}, password: ${q(r.auth[1])} },`);
      if (r.multipart) lines.push("  data: form,");
      else if (jb !== undefined) lines.push(`  data: ${indentJson(jb, "  ")},`);
      else if (hasBody) lines.push(`  data: ${q(r.body!)},`);
      if (!r.follow) lines.push("  maxRedirects: 0,");
      lines.push("});", "", "console.log(response.status, response.data);");
      return lines.join("\n") + "\n";
    }
    case "python": {
      const lines = ["import requests", ""];
      const hs = r.multipart ? headers.filter(([k]) => k.toLowerCase() !== "content-type") : jb !== undefined ? headers.filter(([k]) => k.toLowerCase() !== "content-type") : headers;
      if (hs.length) lines.push(`headers = {\n${hs.map(([k, v]) => `    ${q(k)}: ${q(v)},`).join("\n")}\n}`, "");
      const args = [q(r.url)];
      if (hs.length) args.push("headers=headers");
      if (r.multipart) {
        const files = r.multipart.filter((m) => m.file);
        const fields = r.multipart.filter((m) => !m.file);
        if (fields.length) {
          lines.push(`data = {\n${fields.map((m) => `    ${q(m.name)}: ${q(m.value)},`).join("\n")}\n}`);
          args.push("data=data");
        }
        if (files.length) {
          lines.push(`files = {\n${files.map((m) => `    ${q(m.name)}: open(${q(m.value)}, "rb"),`).join("\n")}\n}`);
          args.push("files=files");
        }
        lines.push("");
      } else if (jb !== undefined) {
        lines.push(`json_data = ${pyLiteral(jb)}`, "");
        args.push("json=json_data");
      } else if (hasBody) {
        lines.push(`data = ${q(r.body!)}`, "");
        args.push("data=data");
      }
      if (r.auth) args.push(`auth=(${q(r.auth[0])}, ${q(r.auth[1])})`);
      if (r.insecure) args.push("verify=False");
      if (!r.follow && r.method !== "GET") args.push("allow_redirects=False");
      lines.push(`response = requests.${["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(r.method) ? r.method.toLowerCase() : "request"}(${["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(r.method) ? "" : q(r.method) + ", "}${args.join(", ")})`);
      lines.push("print(response.status_code)", "print(response.text)");
      return lines.join("\n") + "\n";
    }
    case "java": {
      const body = r.multipart ? "/* multipart: use a library such as Apache HttpClient MultipartEntityBuilder */" : hasBody ? `HttpRequest.BodyPublishers.ofString(${q(jb !== undefined ? JSON.stringify(jb) : r.body!)})` : "HttpRequest.BodyPublishers.noBody()";
      const lines = [
        "import java.net.URI;",
        "import java.net.http.HttpClient;",
        "import java.net.http.HttpRequest;",
        "import java.net.http.HttpResponse;",
        "",
        "HttpClient client = HttpClient.newBuilder()",
        `        .followRedirects(HttpClient.Redirect.${r.follow ? "NORMAL" : "NEVER"})`,
        "        .build();",
        "",
        "HttpRequest request = HttpRequest.newBuilder()",
        `        .uri(URI.create(${q(r.url)}))`,
        `        .method(${q(r.method)}, ${body})`,
        ...allHeaders.map(([k, v]) => `        .header(${q(k)}, ${q(v)})`),
        "        .build();",
        "",
        "HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());",
        "System.out.println(response.statusCode());",
        "System.out.println(response.body());",
      ];
      return lines.join("\n") + "\n";
    }
    case "go": {
      const lines = ["package main", "", "import (", '\t"fmt"', '\t"io"', '\t"net/http"'];
      if (hasBody) lines.push('\t"strings"');
      lines.push(")", "", "func main() {");
      if (hasBody) lines.push(`\tbody := strings.NewReader(${"`" + (jb !== undefined ? JSON.stringify(jb, null, 2) : r.body!).replace(/`/g, "` + \"`\" + `") + "`"})`);
      lines.push(`\treq, err := http.NewRequest(${q(r.method)}, ${q(r.url)}, ${hasBody ? "body" : "nil"})`, "\tif err != nil {", "\t\tpanic(err)", "\t}");
      headers.forEach(([k, v]) => lines.push(`\treq.Header.Set(${q(k)}, ${q(v)})`));
      if (r.auth) lines.push(`\treq.SetBasicAuth(${q(r.auth[0])}, ${q(r.auth[1])})`);
      lines.push("", "\tclient := &http.Client{}");
      if (!r.follow) lines.splice(lines.length - 1, 1, "\tclient := &http.Client{", "\t\tCheckRedirect: func(req *http.Request, via []*http.Request) error { return http.ErrUseLastResponse },", "\t}");
      lines.push("\tresp, err := client.Do(req)", "\tif err != nil {", "\t\tpanic(err)", "\t}", "\tdefer resp.Body.Close()", "", "\tdata, _ := io.ReadAll(resp.Body)", '\tfmt.Println(resp.Status)', "\tfmt.Println(string(data))", "}");
      return lines.join("\n") + "\n";
    }
    case "php": {
      const lines = ["<?php", "", `$ch = curl_init(${sq(r.url)});`, "curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);", `curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${sq(r.method)});`];
      if (headers.length) lines.push(`curl_setopt($ch, CURLOPT_HTTPHEADER, [\n${headers.map(([k, v]) => `    ${sq(`${k}: ${v}`)},`).join("\n")}\n]);`);
      if (r.multipart) lines.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, [\n${r.multipart.map((m) => `    ${sq(m.name)} => ${m.file ? `new CURLFile(${sq(m.value)})` : sq(m.value)},`).join("\n")}\n]);`);
      else if (hasBody) lines.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, ${sq(jb !== undefined ? JSON.stringify(jb) : r.body!)});`);
      if (r.auth) lines.push(`curl_setopt($ch, CURLOPT_USERPWD, ${sq(r.auth.join(":"))});`);
      if (r.follow) lines.push("curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);");
      if (r.insecure) lines.push("curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);");
      if (r.compressed) lines.push("curl_setopt($ch, CURLOPT_ENCODING, '');");
      lines.push("", "$response = curl_exec($ch);", "$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);", "curl_close($ch);", "", "echo $status . PHP_EOL . $response;");
      return lines.join("\n") + "\n";
    }
    case "node": {
      const u = new URL(r.url);
      const lines = [`import ${u.protocol === "https:" ? "https" : "http"} from "node:${u.protocol === "https:" ? "https" : "http"}";`, ""];
      if (hasBody) lines.push(`const body = ${jb !== undefined ? `JSON.stringify(${indentJson(jb, "")})` : q(r.body!)};`, "");
      lines.push("const req = " + (u.protocol === "https:" ? "https" : "http") + ".request(", `  ${q(r.url)},`, "  {", `    method: ${q(r.method)},`);
      const hs: [string, string][] = [...allHeaders];
      if (hasBody) hs.push(["Content-Length", "__LEN__"]);
      if (hs.length) lines.push(`    headers: {\n${hs.map(([k, v]) => `      ${q(k)}: ${v === "__LEN__" ? "Buffer.byteLength(body)" : q(v)},`).join("\n")}\n    },`);
      if (r.insecure) lines.push("    rejectUnauthorized: false,");
      lines.push("  },", "  (res) => {", "    let data = \"\";", "    res.on(\"data\", (chunk) => (data += chunk));", "    res.on(\"end\", () => console.log(res.statusCode, data));", "  },", ");", "", 'req.on("error", console.error);');
      if (hasBody) lines.push("req.write(body);");
      lines.push("req.end();");
      return lines.join("\n") + "\n";
    }
    case "csharp": {
      const lines = ["using System.Net.Http;", "using System.Text;", "", `using var handler = new HttpClientHandler { AllowAutoRedirect = ${r.follow ? "true" : "false"}${r.insecure ? ", ServerCertificateCustomValidationCallback = HttpClientHandler.DangerousAcceptAnyServerCertificateValidator" : ""} };`, "using var client = new HttpClient(handler);", "", `var request = new HttpRequestMessage(new HttpMethod(${q(r.method)}), ${q(r.url)});`];
      allHeaders.filter(([k]) => k.toLowerCase() !== "content-type").forEach(([k, v]) => lines.push(`request.Headers.TryAddWithoutValidation(${q(k)}, ${q(v)});`));
      const ct = headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "text/plain";
      if (r.multipart) {
        lines.push("var form = new MultipartFormDataContent();", ...r.multipart.map((m) => (m.file ? `form.Add(new StreamContent(File.OpenRead(${q(m.value)})), ${q(m.name)}, ${q(m.value.split("/").pop()!)});` : `form.Add(new StringContent(${q(m.value)}), ${q(m.name)});`)), "request.Content = form;");
      } else if (hasBody) lines.push(`request.Content = new StringContent(${q(jb !== undefined ? JSON.stringify(jb) : r.body!)}, Encoding.UTF8, ${q(ct.split(";")[0])});`);
      lines.push("", "var response = await client.SendAsync(request);", "var body = await response.Content.ReadAsStringAsync();", "Console.WriteLine((int)response.StatusCode);", "Console.WriteLine(body);");
      return lines.join("\n") + "\n";
    }
    case "rust": {
      const lines = ["// Cargo.toml: reqwest = { version = \"0.12\", features = [\"blocking\", \"json\"] }", "use reqwest::blocking::Client;", "", "fn main() -> Result<(), Box<dyn std::error::Error>> {", "    let client = Client::builder()"];
      if (!r.follow) lines.push("        .redirect(reqwest::redirect::Policy::none())");
      if (r.insecure) lines.push("        .danger_accept_invalid_certs(true)");
      lines.push("        .build()?;", "", `    let res = client`, `        .request(reqwest::Method::${["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(r.method) ? r.method : `from_bytes(b${q(r.method)})?`}, ${q(r.url)})`);
      headers.forEach(([k, v]) => lines.push(`        .header(${q(k)}, ${q(v)})`));
      if (r.auth) lines.push(`        .basic_auth(${q(r.auth[0])}, Some(${q(r.auth[1])}))`);
      if (hasBody) lines.push(`        .body(r#"${jb !== undefined ? JSON.stringify(jb) : r.body}"#)`);
      lines.push("        .send()?;", "", '    println!("{}", res.status());', '    println!("{}", res.text()?);', "    Ok(())", "}");
      return lines.join("\n") + "\n";
    }
    case "ruby": {
      const cls = r.method[0] + r.method.slice(1).toLowerCase();
      const lines = ['require "net/http"', 'require "uri"', "", `uri = URI(${q(r.url)})`, `request = Net::HTTP::${["Get", "Post", "Put", "Patch", "Delete", "Head", "Options"].includes(cls) ? cls : "Get"}.new(uri)`];
      headers.forEach(([k, v]) => lines.push(`request[${q(k)}] = ${q(v)}`));
      if (r.auth) lines.push(`request.basic_auth(${q(r.auth[0])}, ${q(r.auth[1])})`);
      if (hasBody) lines.push(`request.body = ${q(jb !== undefined ? JSON.stringify(jb) : r.body!)}`);
      lines.push("", `response = Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == "https"${r.insecure ? ", verify_mode: OpenSSL::SSL::VERIFY_NONE" : ""}) do |http|`, "  http.request(request)", "end", "", "puts response.code", "puts response.body");
      return lines.join("\n") + "\n";
    }
    case "powershell": {
      const lines: string[] = [];
      const hs = allHeaders.filter(([k]) => k.toLowerCase() !== "content-type");
      if (hs.length) lines.push(`$headers = @{\n${hs.map(([k, v]) => `    "${k}" = "${v.replace(/"/g, '`"')}"`).join("\n")}\n}`, "");
      const ct = headers.find(([k]) => k.toLowerCase() === "content-type")?.[1];
      if (hasBody) lines.push(`$body = @'\n${jb !== undefined ? JSON.stringify(jb, null, 2) : r.body}\n'@`, "");
      const args = [`-Uri "${r.url}"`, `-Method ${r.method[0] + r.method.slice(1).toLowerCase()}`];
      if (hs.length) args.push("-Headers $headers");
      if (ct) args.push(`-ContentType "${ct}"`);
      if (hasBody) args.push("-Body $body");
      if (r.insecure) args.push("-SkipCertificateCheck");
      if (!r.follow) args.push("-MaximumRedirection 0");
      lines.push(`$response = Invoke-RestMethod ${args.join(" `\n    ")}`, "$response");
      return lines.join("\n") + "\n";
    }
    case "http": {
      const u = new URL(r.url);
      const lines = [`${r.method} ${u.pathname}${u.search} HTTP/1.1`, `Host: ${u.host}`, ...allHeaders.map(([k, v]) => `${k}: ${v}`)];
      if (r.multipart) lines.push("Content-Type: multipart/form-data; boundary=----alttab");
      const body = r.multipart ? r.multipart.map((m) => `------alttab\r\nContent-Disposition: form-data; name="${m.name}"${m.file ? `; filename="${m.value}"` : ""}\r\n\r\n${m.file ? "<file contents>" : m.value}`).join("\r\n") + "\r\n------alttab--" : r.body;
      if (body) lines.push(`Content-Length: ${new TextEncoder().encode(body).length}`, "", body);
      return lines.join("\n") + "\n";
    }
  }
}
