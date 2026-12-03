"use client";

import { useCallback, useState } from "react";
import { Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `scalar DateTime

"A registered customer"
type User {
  id: ID!
  email: String!
  name: String
  role: Role!
  orders(first: Int = 10): [Order!]!
  createdAt: DateTime!
}

type Order {
  id: ID!
  total: Float!
  items: [LineItem!]!
  status: OrderStatus!
  customer: User
}

type LineItem { sku: String! qty: Int! }

enum Role { ADMIN EDITOR VIEWER }
enum OrderStatus { PENDING PAID SHIPPED }

interface Node { id: ID! }
union SearchResult = User | Order

input CreateOrderInput {
  customerId: ID!
  items: [LineItemInput!]!
  note: String
}
input LineItemInput { sku: String!, qty: Int! }

type Query {
  user(id: ID!): User
  search(q: String!): [SearchResult!]!
}
type Mutation { createOrder(input: CreateOrderInput!): Order! }`;

export default function GraphqlTs() {
  const [enumStyle, setEnumStyle] = useState<"union" | "enum" | "const">("union");
  const [maybe, setMaybe] = useState<"null" | "optional" | "both">("both");
  const [args, setArgs] = useState(true);
  const [ro, setRo] = useState(false);

  const run = useCallback(
    async (input: string) => {
      const g = await import("graphql");
      const schema = g.buildSchema(input, { assumeValidSDL: false });
      const scalars: Record<string, string> = { ID: "string", String: "string", Int: "number", Float: "number", Boolean: "boolean" };
      const ty = (t: import("graphql").GraphQLType, nullable = true): string => {
        if (g.isNonNullType(t)) return ty(t.ofType, false);
        const inner = g.isListType(t) ? `Array<${ty(t.ofType)}>` : g.isScalarType(t) ? (scalars[t.name] ?? `Scalars["${t.name}"]`) : t.name;
        return nullable && maybe !== "optional" ? `${inner} | null` : inner;
      };
      const opt = (t: import("graphql").GraphQLType) => (!g.isNonNullType(t) && maybe !== "null" ? "?" : "");
      const doc = (d?: string | null, pad = "") => (d ? `${pad}/** ${d.replace(/\n/g, ` ${pad}* `)} */\n` : "");
      const r = ro ? "readonly " : "";
      const out: string[] = [];
      const custom = Object.values(schema.getTypeMap()).filter((t) => g.isScalarType(t) && !scalars[t.name] && !t.name.startsWith("__"));
      if (custom.length) out.push(`export type Scalars = {\n${custom.map((s) => `  ${s.name}: ${/date|time/i.test(s.name) ? "string" : /json/i.test(s.name) ? "unknown" : "string"};`).join("\n")}\n};`);
      for (const t of Object.values(schema.getTypeMap())) {
        if (t.name.startsWith("__") || g.isScalarType(t)) continue;
        if (g.isEnumType(t)) {
          const vals = t.getValues().map((v) => v.name);
          if (enumStyle === "enum") out.push(`${doc(t.description)}export enum ${t.name} {\n${vals.map((v) => `  ${v} = "${v}",`).join("\n")}\n}`);
          else if (enumStyle === "const") out.push(`${doc(t.description)}export const ${t.name} = {\n${vals.map((v) => `  ${v}: "${v}",`).join("\n")}\n} as const;\nexport type ${t.name} = (typeof ${t.name})[keyof typeof ${t.name}];`);
          else out.push(`${doc(t.description)}export type ${t.name} = ${vals.map((v) => `"${v}"`).join(" | ")};`);
        } else if (g.isUnionType(t)) {
          out.push(`${doc(t.description)}export type ${t.name} = ${t.getTypes().map((x) => x.name).join(" | ")};`);
        } else if (g.isObjectType(t) || g.isInterfaceType(t) || g.isInputObjectType(t)) {
          const fields = Object.values(t.getFields());
          const body = fields
            .map((f) => {
              const a = "args" in f && args && f.args.length ? `  /** args: ${f.args.map((x: { name: string; type: { toString(): string } }) => `${x.name}: ${x.type.toString()}`).join(", ")} */\n` : "";
              return `${doc(f.description, "  ")}${a}  ${r}${f.name}${opt(f.type)}: ${ty(f.type)};`;
            })
            .join("\n");
          const typename = g.isObjectType(t) && !["Query", "Mutation", "Subscription"].includes(t.name) ? `  __typename?: "${t.name}";\n` : "";
          const ext = g.isObjectType(t) && t.getInterfaces().length ? ` extends ${t.getInterfaces().map((i: { name: string }) => i.name).join(", ")}` : "";
          out.push(`${doc(t.description)}export interface ${t.name}${ext} {\n${typename}${body}\n}`);
          if (g.isObjectType(t)) {
            for (const f of fields.filter((x) => x.args.length))
              out.push(`export interface ${t.name}${f.name[0].toUpperCase() + f.name.slice(1)}Args {\n${f.args.map((x: import("graphql").GraphQLArgument) => `  ${x.name}${opt(x.type)}: ${ty(x.type)};`).join("\n")}\n}`);
          }
        }
      }
      return { output: out.join("\n\n") + "\n" };
    },
    [enumStyle, maybe, args, ro],
  );
  return (
    <Transform
      id="graphql-ts"
      sample={SAMPLE}
      run={run}
      outputLang="typescript"
      inputTitle="GraphQL schema (SDL)"
      outputTitle="TypeScript"
      downloadName="graphql-types.ts"
      options={
        <>
          <Select label="Enums" value={enumStyle} onChange={setEnumStyle} options={[["union", "String unions"], ["enum", "TS enum"], ["const", "as const object"]]} />
          <Select label="Nullable" value={maybe} onChange={setMaybe} options={[["both", "field?: T | null"], ["null", "T | null"], ["optional", "field?: T"]]} />
          <Toggle checked={args} onChange={setArgs} label="Args types" />
          <Toggle checked={ro} onChange={setRo} label="readonly" />
        </>
      }
    />
  );
}
