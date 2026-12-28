import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { expect } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../src/extract.ts"
import { programConfig } from "./program-config.ts"

/** Small programs written in a test, and what the types of their functions are in TSIR. */

type Extraction = Awaited<ReturnType<typeof extractTypeValid>>

/** Extracts the files, each a list of declarations, whatever is refused of them. */
export async function extraction(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-extracted-"))
  try {
    for (const [name, lines] of Object.entries(files)) {
      const file = join(dir, name.endsWith(".json") ? name : `${name}.ts`)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, lines.join("\n"))
    }
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true, types: [] }, files: Object.keys(files).filter((name) => !name.startsWith("node_modules/")).map((name) => `${name}.ts`) }))
    return await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Extracts the files, none of whose declarations may be refused, and gives their modules by name. */
export async function extracted(files: Readonly<Record<string, readonly string[]>>): Promise<ReadonlyMap<string, TsirModule>> {
  const { program, outcomes } = await extraction(files)
  expect(outcomes.filter((o) => o.codes.length > 0).map((o) => `${o.decl} ${o.codes.join()}`)).toEqual([])
  return new Map(program.modules.map((m) => [m.path.replace(/\.ts$/, ""), m]))
}

/** A record as its fields, and its constants, in the order of their names. */
function shown(module: TsirModule, type: TsirType): string {
  if (type.k === "option") return `${shown(module, type.some)}?`
  if (type.k === "array") return `${shown(module, type.elem)}[]`
  const decl = type.k === "ref" ? module.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "union") return `${decl.variants.map((v) => shown(module, { k: "ref", decl: v.record })).join(" | ")}`
  if (decl?.k !== "record") return type.k === "lit" ? JSON.stringify(type.value) : type.k
  return `${(decl.constants ?? []).map((c) => `${c.name}=${JSON.stringify(c.value)}`).join("&")}{${decl.fields.map((f) => `${f.name}: ${shown(module, f.type)}`).join("; ")}}`
}

/** The parameters and the result of each function, as {@link shown}. */
export const signatures = (module: TsirModule): Readonly<Record<string, string>> =>
  Object.fromEntries(module.functions.map((f) => [f.name, `${f.params.map((p) => shown(module, p.type)).join()} -> ${shown(module, f.result)}`]))
