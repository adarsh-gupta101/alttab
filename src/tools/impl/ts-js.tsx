"use client";

import { useCallback, useState } from "react";
import { Select } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `import type { Request, Response } from "express";
import { z } from "zod";

enum Role { Admin = "admin", User = "user" }

interface CreateUser {
  email: string;
  role?: Role;
}

const schema = z.object({ email: z.string().email() });

export class UserController {
  private readonly cache = new Map<string, CreateUser>();

  constructor(private readonly repo: { save(u: CreateUser): Promise<string> }) {}

  async create(req: Request<{}, {}, CreateUser>, res: Response): Promise<void> {
    const body = schema.parse(req.body) as CreateUser;
    const id: string = await this.repo.save({ ...body, role: body.role ?? Role.User });
    this.cache.set(id, body);
    res.status(201).json({ id });
  }
}

export const Badge = ({ label }: { label: string }) => <span className="badge">{label}</span>;`;

export default function TsJs() {
  const [jsx, setJsx] = useState<"preserve" | "react" | "automatic">("preserve");
  const [modules, setModules] = useState<"esm" | "cjs">("esm");
  const run = useCallback(
    async (input: string) => {
      const { transform } = await import("sucrase");
      const transforms: ("typescript" | "jsx" | "imports")[] = ["typescript"];
      if (jsx !== "preserve") transforms.push("jsx");
      if (modules === "cjs") transforms.push("imports");
      const out = transform(input, {
        transforms,
        jsxRuntime: jsx === "automatic" ? "automatic" : "classic",
        disableESTransforms: true,
        keepUnusedImports: false,
        production: true,
      });
      let code = out.code;
      try {
        const p = await import("prettier/standalone");
        code = await p.format(code, { parser: "babel", plugins: [await import("prettier/plugins/babel"), await import("prettier/plugins/estree")] as never[], printWidth: 100 });
      } catch {}
      return { output: code };
    },
    [jsx, modules],
  );
  return (
    <Transform
      id="ts-js"
      sample={SAMPLE}
      run={run}
      inputLang="jsx"
      outputLang="javascript"
      inputTitle="TypeScript / TSX"
      outputTitle="JavaScript"
      downloadName="output.js"
      options={
        <>
          <Select label="JSX" value={jsx} onChange={setJsx} options={[["preserve", "Keep JSX"], ["automatic", "react/jsx-runtime"], ["react", "React.createElement"]]} />
          <Select label="Modules" value={modules} onChange={setModules} options={[["esm", "ES modules"], ["cjs", "CommonJS"]]} />
        </>
      }
    />
  );
}
