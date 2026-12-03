/* Infer a type model from JSON samples and emit models in many languages. */

type Prim = "string" | "integer" | "number" | "boolean" | "null";

export interface TNode {
  prims: Set<Prim>;
  array?: TNode;
  object?: ObjModel;
  /** seen as empty array with no element info */
  emptyArray?: boolean;
}

export interface Field {
  key: string;
  node: TNode;
  count: number;
}

export interface ObjModel {
  name: string;
  fields: Map<string, Field>;
  samples: number;
}

/* ───────────── naming helpers ───────────── */
const words = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
export const pascal = (s: string) => words(s).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("") || "Field";
export const camel = (s: string) => {
  const p = pascal(s);
  return p[0].toLowerCase() + p.slice(1);
};
export const snake = (s: string) => words(s).map((w) => w.toLowerCase()).join("_") || "field";

function singular(s: string) {
  if (/ies$/i.test(s)) return s.slice(0, -3) + "y";
  if (/(ss|us)$/i.test(s)) return s;
  if (/(ch|sh|x|s)es$/i.test(s)) return s.slice(0, -2);
  if (/s$/i.test(s)) return s.slice(0, -1);
  return s + "Item";
}

/* ───────────── inference ───────────── */
function newNode(): TNode {
  return { prims: new Set() };
}

function infer(v: unknown, name: string, node: TNode = newNode()): TNode {
  if (v === null) node.prims.add("null");
  else if (typeof v === "string") node.prims.add("string");
  else if (typeof v === "boolean") node.prims.add("boolean");
  else if (typeof v === "number") node.prims.add(Number.isInteger(v) ? "integer" : "number");
  else if (Array.isArray(v)) {
    if (v.length === 0 && !node.array) node.emptyArray = true;
    node.array ??= newNode();
    for (const item of v) infer(item, singular(name), node.array);
  } else if (typeof v === "object") {
    node.object ??= { name: pascal(name), fields: new Map(), samples: 0 };
    const obj = node.object;
    obj.samples++;
    for (const [k, val] of Object.entries(v as object)) {
      const f = obj.fields.get(k) ?? { key: k, node: newNode(), count: 0 };
      f.count++;
      infer(val, k, f.node);
      obj.fields.set(k, f);
    }
  }
  return node;
}

export function buildModel(data: unknown, rootName: string) {
  const root = infer(data, rootName);
  // collect objects, de-duplicate names
  const objs: ObjModel[] = [];
  const names = new Map<string, number>();
  const visit = (n: TNode) => {
    if (n.object && !objs.includes(n.object)) {
      const base = n.object.name;
      const c = names.get(base) ?? 0;
      names.set(base, c + 1);
      if (c > 0) n.object.name = base + (c + 1);
      objs.push(n.object);
      n.object.fields.forEach((f) => visit(f.node));
    }
    if (n.array) visit(n.array);
  };
  visit(root);
  return { root, objs };
}

export const isOptional = (f: Field, o: ObjModel) => f.count < o.samples;
export const isNullable = (n: TNode) => n.prims.has("null");

/** Primitive core ignoring null; "mixed" when incompatible. */
function core(n: TNode): "string" | "integer" | "number" | "boolean" | "object" | "array" | "unknown" | "mixed" {
  const p = [...n.prims].filter((x) => x !== "null");
  const kinds = new Set<string>(p);
  if (kinds.has("integer") && kinds.has("number")) kinds.delete("integer");
  if (n.object) kinds.add("object");
  if (n.array) kinds.add("array");
  if (kinds.size === 0) return "unknown";
  if (kinds.size > 1) return "mixed";
  return [...kinds][0] as never;
}

/* ───────────── emitters ───────────── */
export type Lang = "typescript" | "zod" | "java" | "python" | "pydantic" | "go" | "csharp" | "kotlin" | "swift" | "rust" | "dart" | "php";

export interface Opts {
  rootName: string;
  tsStyle?: "interface" | "type";
  javaStyle?: "class" | "lombok" | "record";
  readonly?: boolean;
  allOptional?: boolean;
}

type TypeOf = (n: TNode) => string;

function typeResolver(map: Record<string, string>, list: (s: string) => string, unknown: string, nameOf = (o: ObjModel) => o.name): TypeOf {
  const t: TypeOf = (n) => {
    const c = core(n);
    if (c === "object") return nameOf(n.object!);
    if (c === "array") return list(n.array && core(n.array) !== "unknown" ? t(n.array) : unknown);
    if (c === "unknown" || c === "mixed") return unknown;
    return map[c];
  };
  return t;
}

const validId = (k: string) => /^[A-Za-z_$][\w$]*$/.test(k);

export function emit(lang: Lang, data: unknown, o: Opts): string {
  const { root, objs } = buildModel(data, o.rootName);
  const opt = (f: Field, obj: ObjModel) => o.allOptional || isOptional(f, obj);
  const rootIsArray = !root.object && root.array?.object;

  switch (lang) {
    case "typescript": {
      const t = typeResolver({ string: "string", integer: "number", number: "number", boolean: "boolean" }, (s) => (/[|]/.test(s) ? `(${s})[]` : `${s}[]`), "unknown");
      const ty = (n: TNode) => {
        const c = core(n);
        if (c === "mixed") return [...n.prims].filter((p) => p !== "null").map((p) => (p === "integer" ? "number" : p)).filter((v, i, a) => a.indexOf(v) === i).join(" | ") || "unknown";
        return t(n);
      };
      const ro = o.readonly ? "readonly " : "";
      const blocks = objs.map((obj) => {
        const body = [...obj.fields.values()]
          .map((f) => {
            const t2 = ty(f.node);
            return `  ${ro}${validId(f.key) ? f.key : JSON.stringify(f.key)}${opt(f, obj) ? "?" : ""}: ${t2}${isNullable(f.node) && t2 !== "unknown" ? " | null" : ""};`;
          })
          .join("\n");
        return o.tsStyle === "type" ? `export type ${obj.name} = {\n${body}\n};` : `export interface ${obj.name} {\n${body}\n}`;
      });
      if (rootIsArray) blocks.unshift(`export type ${pascal(o.rootName)}List = ${root.array!.object!.name}[];`);
      return blocks.join("\n\n") + "\n";
    }
    case "zod": {
      const z = (n: TNode): string => {
        const c = core(n);
        let s: string;
        if (c === "object") s = `${camel(n.object!.name)}Schema`;
        else if (c === "array") s = `z.array(${n.array && core(n.array) !== "unknown" ? z(n.array) : "z.unknown()"})`;
        else if (c === "integer") s = "z.number().int()";
        else if (c === "number") s = "z.number()";
        else if (c === "string") s = "z.string()";
        else if (c === "boolean") s = "z.boolean()";
        else if (c === "mixed") s = `z.union([${[...n.prims].filter((p) => p !== "null").map((p) => (p === "integer" ? "z.number()" : `z.${p}()`)).join(", ")}])`;
        else s = "z.unknown()";
        return isNullable(n) && c !== "unknown" ? `${s}.nullable()` : s;
      };
      const blocks = [...objs].reverse().map((obj) => {
        const body = [...obj.fields.values()].map((f) => `  ${validId(f.key) ? f.key : JSON.stringify(f.key)}: ${z(f.node)}${opt(f, obj) ? ".optional()" : ""},`).join("\n");
        return `export const ${camel(obj.name)}Schema = z.object({\n${body}\n});\nexport type ${obj.name} = z.infer<typeof ${camel(obj.name)}Schema>;`;
      });
      return `import { z } from "zod";\n\n${blocks.join("\n\n")}\n`;
    }
    case "java": {
      const box = { string: "String", integer: "Long", number: "Double", boolean: "Boolean" };
      const t = typeResolver(box, (s) => `List<${s}>`, "Object");
      const style = o.javaStyle ?? "lombok";
      const blocks = objs.map((obj) => {
        const fields = [...obj.fields.values()];
        const ann = (f: Field) => (camel(f.key) !== f.key ? `@JsonProperty("${f.key}") ` : "");
        if (style === "record") {
          return `public record ${obj.name}(\n${fields.map((f) => `    ${ann(f)}${t(f.node)} ${camel(f.key)}`).join(",\n")}\n) {}`;
        }
        const head = style === "lombok" ? "@Data\n@NoArgsConstructor\n@AllArgsConstructor\n" : "";
        const body = fields.map((f) => `    ${ann(f)}private ${t(f.node)} ${camel(f.key)};`).join("\n");
        let accessors = "";
        if (style === "class")
          accessors =
            "\n\n" +
            fields
              .map((f) => {
                const n = camel(f.key);
                const P = pascal(f.key);
                return `    public ${t(f.node)} get${P}() { return ${n}; }\n    public void set${P}(${t(f.node)} ${n}) { this.${n} = ${n}; }`;
              })
              .join("\n\n");
        return `${head}public class ${obj.name} {\n${body}${accessors}\n}`;
      });
      const imports = ["import java.util.List;", "import com.fasterxml.jackson.annotation.JsonProperty;"];
      if (style === "lombok") imports.push("import lombok.AllArgsConstructor;", "import lombok.Data;", "import lombok.NoArgsConstructor;");
      return `${imports.join("\n")}\n\n${blocks.join("\n\n")}\n`;
    }
    case "python":
    case "pydantic": {
      const t = typeResolver({ string: "str", integer: "int", number: "float", boolean: "bool" }, (s) => `list[${s}]`, "Any");
      const pyd = lang === "pydantic";
      const blocks = [...objs].reverse().map((obj) => {
        const fields = [...obj.fields.values()];
        // dataclasses need required fields first
        const sorted = pyd ? fields : [...fields.filter((f) => !opt(f, obj)), ...fields.filter((f) => opt(f, obj))];
        const body = sorted
          .map((f) => {
            const name = snake(f.key);
            const nullable = isNullable(f.node) || opt(f, obj);
            const ty = nullable ? `${t(f.node)} | None` : t(f.node);
            if (pyd) {
              const alias = name !== f.key ? `Field(${nullable ? "None, " : ""}alias="${f.key}")` : nullable ? "None" : "";
              return `    ${name}: ${ty}${alias ? ` = ${alias}` : ""}`;
            }
            return `    ${name}: ${ty}${nullable ? " = None" : ""}`;
          })
          .join("\n");
        return pyd ? `class ${obj.name}(BaseModel):\n${body || "    pass"}` : `@dataclass\nclass ${obj.name}:\n${body || "    pass"}`;
      });
      const head = pyd ? "from __future__ import annotations\n\nfrom typing import Any\n\nfrom pydantic import BaseModel, Field" : "from __future__ import annotations\n\nfrom dataclasses import dataclass\nfrom typing import Any";
      return `${head}\n\n\n${blocks.join("\n\n\n")}\n`;
    }
    case "go": {
      const t = typeResolver({ string: "string", integer: "int64", number: "float64", boolean: "bool" }, (s) => `[]${s}`, "any");
      const goName = (k: string) => pascal(k).replace(/Id$/, "ID").replace(/Url$/, "URL").replace(/Api/, "API");
      const blocks = objs.map((obj) => {
        const fs = [...obj.fields.values()];
        const w = Math.max(...fs.map((f) => goName(f.key).length), 1);
        const types = fs.map((f) => {
          const ty = t(f.node);
          return isNullable(f.node) && !ty.startsWith("[]") && ty !== "any" ? "*" + ty : ty;
        });
        const tw = Math.max(...types.map((x) => x.length), 1);
        const body = fs.map((f, i) => `\t${goName(f.key).padEnd(w)} ${types[i].padEnd(tw)} \`json:"${f.key}${opt(f, obj) ? ",omitempty" : ""}"\``).join("\n");
        return `type ${obj.name} struct {\n${body}\n}`;
      });
      return blocks.join("\n\n") + "\n";
    }
    case "csharp": {
      const t = typeResolver({ string: "string", integer: "long", number: "double", boolean: "bool" }, (s) => `List<${s}>`, "object");
      const blocks = objs.map((obj) => {
        const body = [...obj.fields.values()]
          .map((f) => {
            const ty = t(f.node);
            const nullable = (isNullable(f.node) || opt(f, obj)) && ["long", "double", "bool"].includes(ty) ? "?" : "";
            const ref = !nullable && !["long", "double", "bool"].includes(ty) && (isNullable(f.node) || opt(f, obj)) ? "?" : "";
            return `    [JsonPropertyName("${f.key}")]\n    public ${ty}${nullable}${ref} ${pascal(f.key)} { get; set; }${!nullable && !ref && ty === "string" ? " = string.Empty;" : ""}`;
          })
          .join("\n\n");
        return `public class ${obj.name}\n{\n${body}\n}`;
      });
      return `using System.Collections.Generic;\nusing System.Text.Json.Serialization;\n\n${blocks.join("\n\n")}\n`;
    }
    case "kotlin": {
      const t = typeResolver({ string: "String", integer: "Long", number: "Double", boolean: "Boolean" }, (s) => `List<${s}>`, "JsonElement");
      const blocks = objs.map((obj) => {
        const body = [...obj.fields.values()]
          .map((f) => {
            const nullable = isNullable(f.node) || opt(f, obj);
            const ann = camel(f.key) !== f.key ? `@SerialName("${f.key}") ` : "";
            return `    ${ann}val ${camel(f.key)}: ${t(f.node)}${nullable ? "? = null" : ""}`;
          })
          .join(",\n");
        return `@Serializable\ndata class ${obj.name}(\n${body}\n)`;
      });
      return `import kotlinx.serialization.SerialName\nimport kotlinx.serialization.Serializable\nimport kotlinx.serialization.json.JsonElement\n\n${blocks.join("\n\n")}\n`;
    }
    case "swift": {
      const t = typeResolver({ string: "String", integer: "Int", number: "Double", boolean: "Bool" }, (s) => `[${s}]`, "AnyCodable");
      const blocks = objs.map((obj) => {
        const fs = [...obj.fields.values()];
        const body = fs.map((f) => `    let ${camel(f.key)}: ${t(f.node)}${isNullable(f.node) || opt(f, obj) ? "?" : ""}`).join("\n");
        const needsKeys = fs.some((f) => camel(f.key) !== f.key);
        const keys = needsKeys ? `\n\n    enum CodingKeys: String, CodingKey {\n${fs.map((f) => `        case ${camel(f.key)}${camel(f.key) !== f.key ? ` = "${f.key}"` : ""}`).join("\n")}\n    }` : "";
        return `struct ${obj.name}: Codable {\n${body}${keys}\n}`;
      });
      return `import Foundation\n\n${blocks.join("\n\n")}\n`;
    }
    case "rust": {
      const t = typeResolver({ string: "String", integer: "i64", number: "f64", boolean: "bool" }, (s) => `Vec<${s}>`, "serde_json::Value");
      const blocks = objs.map((obj) => {
        const body = [...obj.fields.values()]
          .map((f) => {
            const name = snake(f.key);
            const rename = name !== f.key ? `    #[serde(rename = "${f.key}")]\n` : "";
            const optional = isNullable(f.node) || opt(f, obj);
            const skip = opt(f, obj) ? `    #[serde(skip_serializing_if = "Option::is_none")]\n` : "";
            return `${rename}${skip}    pub ${["type", "match", "ref", "self", "fn", "mod", "use", "impl"].includes(name) ? "r#" + name : name}: ${optional ? `Option<${t(f.node)}>` : t(f.node)},`;
          })
          .join("\n");
        return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${obj.name} {\n${body}\n}`;
      });
      return `use serde::{Deserialize, Serialize};\n\n${blocks.join("\n\n")}\n`;
    }
    case "dart": {
      const t = typeResolver({ string: "String", integer: "int", number: "double", boolean: "bool" }, (s) => `List<${s}>`, "dynamic");
      const fromJson = (n: TNode, src: string): string => {
        const c = core(n);
        const nul = isNullable(n);
        if (c === "object") return nul ? `${src} == null ? null : ${n.object!.name}.fromJson(${src} as Map<String, dynamic>)` : `${n.object!.name}.fromJson(${src} as Map<String, dynamic>)`;
        if (c === "array") {
          const inner = n.array && core(n.array) !== "unknown" ? n.array : undefined;
          const map = inner && core(inner) === "object" ? `.map((e) => ${inner.object!.name}.fromJson(e as Map<String, dynamic>))` : inner ? `.map((e) => e as ${t(inner)})` : "";
          return `(${src} as List<dynamic>${nul ? "?" : ""})${nul ? "?" : ""}${map}.toList()`;
        }
        if (c === "number") return `(${src} as num${nul ? "?" : ""})${nul ? "?" : ""}.toDouble()`;
        return `${src} as ${t(n)}${nul ? "?" : ""}`;
      };
      const toJson = (n: TNode, v: string): string => {
        const c = core(n);
        const q = isNullable(n) ? "?" : "";
        if (c === "object") return `${v}${q}.toJson()`;
        if (c === "array" && n.array && core(n.array) === "object") return `${v}${q}.map((e) => e.toJson()).toList()`;
        return v;
      };
      const blocks = objs.map((obj) => {
        const fs = [...obj.fields.values()];
        const decl = fs.map((f) => `  final ${t(f.node)}${isNullable(f.node) || opt(f, obj) ? "?" : ""} ${camel(f.key)};`).join("\n");
        const ctor = `  const ${obj.name}({\n${fs.map((f) => `    ${isNullable(f.node) || opt(f, obj) ? "" : "required "}this.${camel(f.key)},`).join("\n")}\n  });`;
        const fj = `  factory ${obj.name}.fromJson(Map<String, dynamic> json) => ${obj.name}(\n${fs
          .map((f) => {
            const n = { ...f.node, prims: new Set(f.node.prims) };
            if (opt(f, obj)) n.prims.add("null");
            return `        ${camel(f.key)}: ${fromJson(n, `json['${f.key}']`)},`;
          })
          .join("\n")}\n      );`;
        const tj = `  Map<String, dynamic> toJson() => {\n${fs.map((f) => `        '${f.key}': ${toJson(opt(f, obj) ? { ...f.node, prims: new Set([...f.node.prims, "null" as const]) } : f.node, camel(f.key))},`).join("\n")}\n      };`;
        return `class ${obj.name} {\n${decl}\n\n${ctor}\n\n${fj}\n\n${tj}\n}`;
      });
      return blocks.join("\n\n") + "\n";
    }
    case "php": {
      const t = typeResolver({ string: "string", integer: "int", number: "float", boolean: "bool" }, () => "array", "mixed");
      const blocks = objs.map((obj) => {
        const fs = [...obj.fields.values()];
        const params = fs
          .map((f) => {
            const ty = t(f.node);
            const nullable = (isNullable(f.node) || opt(f, obj)) && ty !== "mixed";
            const doc = ty === "array" && f.node.array && core(f.node.array) === "object" ? `        /** @var ${f.node.array.object!.name}[] */\n` : "";
            return `${doc}        public ${o.readonly ? "readonly " : ""}${nullable ? "?" : ""}${ty} $${camel(f.key)}${nullable ? " = null" : ""},`;
          })
          .join("\n");
        return `final class ${obj.name}\n{\n    public function __construct(\n${params}\n    ) {}\n}`;
      });
      return `<?php\n\ndeclare(strict_types=1);\n\n${blocks.join("\n\n")}\n`;
    }
  }
}
