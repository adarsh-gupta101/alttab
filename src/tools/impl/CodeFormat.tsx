"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { formatCode, type FmtLang } from "@/lib/formatters";
import { usePref } from "@/lib/storage";
import { Segmented, Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import type { Lang } from "@/components/ui/Editor";

const SAMPLES: Record<FmtLang, string> = {
  xml: `<?xml version="1.0"?><catalog><book id="bk101"><author>Gambardella, Matthew</author><title>XML Developer's Guide</title><price>44.95</price></book><book id="bk102"><author>Ralls, Kim</author><title>Midnight Rain</title><price>5.95</price></book></catalog>`,
  html: `<!DOCTYPE html><html><head><title>Demo</title><style>body{margin:0;font-family:sans-serif}</style></head><body><nav class="top"><ul><li><a href="/">Home</a></li><li><a href="/docs">Docs</a></li></ul></nav><main><h1>Hello</h1><p>Some <b>bold</b> text.</p></main><!-- footer --></body></html>`,
  css: `.card{display:flex;gap:12px;padding:16px 20px;border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,.05)}.card:hover{transform:translateY(-1px)}@media (max-width:600px){.card{flex-direction:column}}`,
  scss: `$brand:#6d5cff;.btn{padding:8px 14px;background:$brand;&:hover{background:darken($brand,8%)}&--ghost{background:none;color:$brand}}`,
  less: `@brand:#6d5cff;.btn{padding:8px 14px;background:@brand;&:hover{background:darken(@brand,8%)}.mixin(){color:red}}`,
  javascript: `const fetchUsers=async(page=1)=>{const res=await fetch(\`/api/users?page=\${page}\`,{headers:{Accept:'application/json'}});if(!res.ok){throw new Error('Request failed: '+res.status)}const {data,total}=await res.json();return data.filter(u=>u.active).map(u=>({id:u.id,name:u.firstName+' '+u.lastName}))}`,
  typescript: `interface User{id:number;name:string;roles?:string[]}export function isAdmin(u:User):boolean{return (u.roles??[]).includes('admin')}export const byId=(users:User[],id:number):User|undefined=>users.find(u=>u.id===id)`,
  tsx: `export function Card({title,children}:{title:string;children:React.ReactNode}){const [open,setOpen]=useState(false);return <div className="card" onClick={()=>setOpen(!open)}><h3>{title}</h3>{open&&<div className="body">{children}</div>}</div>}`,
  yaml: `services:\n    web:\n        image: nginx:1.27\n        ports: [ "80:80" ]\n        environment:\n          - MODE=production\n    db:\n      image: postgres:16\n`,
  toml: `[package]\nname="alttab"\nversion="1.0.0"\n[dependencies]\nserde={version="1",features=["derive"]}\ntokio  =  "1"\n`,
  graphql: `query GetUser($id:ID!){user(id:$id){id name posts(first:5){edges{node{id title}}}}}`,
  markdown: `#  Title\nSome text with   extra spaces.\n* item one\n+ item two\n|a|b|\n|-|-|\n|1|2|\n`,
  java: `public class Main{public static void main(String[] args){List<String> names=List.of("ada","alan","grace");for(String n:names){if(n.length()>3){System.out.println(n.toUpperCase());}}}}`,
  python: `def greet(name,greeting = 'Hello'):\n  if name==None: raise ValueError( 'name required' )\n  return f'{greeting}, {name}!'\nusers=[ {'name':'ada','age':36},{'name':'alan','age':41} ]\n`,
  go: `package main\nimport "fmt"\nfunc main(){\nnames:=[]string{"ada","alan"}\nfor i,n:=range names{\nfmt.Println(i,n)}\n}\n`,
  php: `<?php\nnamespace App;\nclass UserService{public function __construct(private Repo $repo){}\npublic function find(int $id):?User{return $this->repo->find($id)??null;}}`,
  c: `#include <stdio.h>\nint main(int argc,char**argv){for(int i=0;i<argc;i++){printf("%d: %s\\n",i,argv[i]);}return 0;}`,
  cpp: `#include <vector>\n#include <iostream>\nint main(){std::vector<int> v{3,1,2};std::sort(v.begin(),v.end());for(auto x:v){std::cout<<x<<"\\n";}}`,
  csharp: `public class OrderService{private readonly IRepo _repo;public OrderService(IRepo repo){_repo=repo;}public async Task<Order> Get(int id){var o=await _repo.Find(id);if(o==null){throw new NotFoundException();}return o;}}`,
  shell: `#!/bin/bash\nset -euo pipefail\nfor f in *.log;do\nif [ -s "$f" ];then\necho "processing $f"\ngzip "$f"\nfi\ndone\n`,
  dockerfile: `from node:20-alpine as build\nworkdir /app\ncopy package*.json ./\nrun npm ci && \\\n   npm cache clean --force\ncopy . .\nrun npm run build\n\n\n\nfrom nginx:1.27-alpine\ncopy --from=build /app/dist /usr/share/nginx/html\nexpose 80`,
  proto: `syntax="proto3";package shop;message Order{string id=1;repeated Item items=2;map<string,string> meta=3;}message Item{string sku=1;int32 qty=2;}service Orders{rpc Get(GetReq) returns (Order);}`,
  nginx: `server {\nlisten 80;\nserver_name example.com;\nlocation / {\nproxy_pass http://127.0.0.1:3000;\nproxy_set_header Host $host;\n}\nlocation /static/ {\nroot /var/www;\nexpires 30d;\n}\n}`,
  hcl: `resource "aws_s3_bucket" "logs" {\nbucket = "my-logs"\nforce_destroy = true\ntags = {\nEnvironment = "prod"\nTeam = "platform"\n}\n}\n`,
};

const EDITOR_LANG: Partial<Record<FmtLang, Lang>> = {
  xml: "xml", html: "html", css: "css", scss: "css", less: "css", javascript: "javascript", typescript: "typescript", tsx: "jsx",
  yaml: "yaml", markdown: "markdown", java: "java", python: "python", go: "go", php: "java", c: "java", cpp: "java", csharp: "java", proto: "java", hcl: "text",
};
const EXT: Record<FmtLang, string> = {
  xml: "xml", html: "html", css: "css", scss: "scss", less: "less", javascript: "js", typescript: "ts", tsx: "tsx", yaml: "yaml", toml: "toml",
  graphql: "graphql", markdown: "md", java: "java", python: "py", go: "go", php: "php", c: "c", cpp: "cpp", csharp: "cs", shell: "sh",
  dockerfile: "Dockerfile", proto: "proto", nginx: "conf", hcl: "tf",
};
const MINIFIABLE: FmtLang[] = ["xml", "html", "css", "scss", "less", "javascript"];
const PRETTIER: FmtLang[] = ["javascript", "typescript", "tsx", "css", "scss", "less", "html", "yaml", "graphql", "markdown", "php", "xml"];
const CLANG: FmtLang[] = ["java", "c", "cpp", "csharp", "proto"];

export default function CodeFormat({ preset }: ToolProps) {
  const lang = (preset?.lang as FmtLang) ?? "javascript";
  const [mode, setMode] = useState<"format" | "minify">(preset?.minify ? "minify" : "format");
  const [indent, setIndent] = usePref(`fmt-indent:${lang}`, lang === "go" ? 8 : ["python", "java", "php", "csharp", "c", "cpp"].includes(lang) ? 4 : 2);
  const [tabs, setTabs] = usePref(`fmt-tabs:${lang}`, lang === "go");
  const [width, setWidth] = usePref("fmt-width", 100);
  const [single, setSingle] = usePref("fmt-single", false);
  const [semi, setSemi] = usePref("fmt-semi", true);
  const [style, setStyle] = usePref(`fmt-style:${lang}`, lang === "java" ? "Google" : lang === "csharp" ? "Microsoft" : lang === "c" ? "LLVM" : "Google");

  const run = useCallback(
    async (code: string) => {
      const t0 = performance.now();
      const out = await formatCode(lang, code, { indent, useTabs: tabs, printWidth: width, singleQuote: single, semi, style }, mode === "minify");
      const a = new TextEncoder().encode(code).length;
      const b = new TextEncoder().encode(out).length;
      return {
        output: out,
        note: { kind: "ok" as const, text: `${mode === "minify" ? "Minified" : "Formatted"} in ${Math.round(performance.now() - t0)} ms · ${a.toLocaleString()} B → ${b.toLocaleString()} B${mode === "minify" && a ? ` (−${Math.round((1 - b / a) * 100)}%)` : ""}` },
      };
    },
    [lang, indent, tabs, width, single, semi, style, mode],
  );

  const js = ["javascript", "typescript", "tsx"].includes(lang);
  return (
    <Transform
      id={`fmt:${lang}`}
      sample={SAMPLES[lang]}
      run={run}
      inputLang={EDITOR_LANG[lang] ?? "text"}
      outputLang={EDITOR_LANG[lang] ?? "text"}
      downloadName={lang === "dockerfile" ? "Dockerfile" : `formatted.${EXT[lang]}`}
      options={
        <>
          {MINIFIABLE.includes(lang) && <Segmented value={mode} onChange={setMode} options={[["format", "Beautify"], ["minify", "Minify"]]} />}
          {mode === "format" && lang !== "go" && (
            <>
              <Select label="Indent" value={indent} onChange={setIndent} options={[[2, "2"], [4, "4"], [8, "8"]]} />
              <Toggle checked={tabs} onChange={setTabs} label="Tabs" />
            </>
          )}
          {mode === "format" && (PRETTIER.includes(lang) || lang === "python") && <Select label="Width" value={width} onChange={setWidth} options={[[80, "80"], [100, "100"], [120, "120"]]} />}
          {mode === "format" && (js || lang === "python") && <Toggle checked={single} onChange={setSingle} label="Single quotes" />}
          {mode === "format" && js && <Toggle checked={semi} onChange={setSemi} label="Semicolons" />}
          {mode === "format" && CLANG.includes(lang) && (
            <Select label="Style" value={style} onChange={setStyle} options={["Google", "Chromium", "LLVM", "Mozilla", "WebKit", "Microsoft", "GNU"].map((s) => [s, s === "Chromium" && lang === "java" ? "AOSP / Chromium" : s] as [string, string])} />
          )}
        </>
      }
    />
  );
}
