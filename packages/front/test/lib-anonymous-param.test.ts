import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P0-72: `ts-lean extract` crashed (an uncaught SchemaError at `externals[0].params[0].model`) when an admitted
 * `Object.keys` took a declared record. The resolved signature is `keys(o: {})`; the type mapper turned the anonymous,
 * member-less `{}` into `{ k: "lib", model: "lib:__type" }`, an id `LibModelId` rejects. The front unit tests never
 * decoded, so nothing saw it. Every extraction here is DECODED, as the CLI does before writing. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const COMPILER_OPTIONS = { strict: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true }

/** Extracts a one-file strict project in a scratch directory under the repository's (gitignored) `.tmp`, named by its
 * repository-relative tsconfig as the CLI names it (`project.tsconfig` is a repository-relative path in the schema). One
 * reflective call per project: two call sites of one external are widened to `opaque` by `oneEntryPerExternal`, which
 * would hide the parameter of the other. */
async function extractSource(source: string): Promise<Awaited<ReturnType<typeof extractProgram>>> {
  const root = repositoryRoot()
  mkdirSync(join(root, ".tmp"), { recursive: true })
  const dir = mkdtempSync(join(root, ".tmp", "tsl-lib-anon-param-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: COMPILER_OPTIONS, files: ["input.ts"] }))
    writeFileSync(join(dir, "input.ts"), source)
    return await extractProgram(join(dir, "tsconfig.json").slice(root.length + 1), { repoRoot: root })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const CONFIG = "export interface Config { readonly timeout: number }\n"
const reflect = (name: string, result: string, call: string): string =>
  `${CONFIG}export function ${name}(): ${result} {\n  const c: Config = { timeout: 1 }\n  return ${call}\n}\n`

/** Every `lib` type's model id anywhere in a program (the decoder's rejection, stated without the decoder). */
function libTypeModels(value: unknown, into: string[] = []): string[] {
  if (Array.isArray(value)) for (const item of value) libTypeModels(item, into)
  else if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>
    if (record.k === "lib" && typeof record.model === "string") into.push(record.model)
    for (const child of Object.values(record)) libTypeModels(child, into)
  }
  return into
}

describe("a member-less library parameter type never becomes an invalid model id (T-P0-72)", () => {
  it("Object.keys over a declared record: the program decodes, keyCount extracts, the `{}` parameter is a `lib:ts/…#type` value", async () => {
    const { program, outcomes } = await extractSource(reflect("keyCount", "number", "Object.keys(c).length"))
    expect(libTypeModels(program).filter((id) => !/^(?:lib|pkg):[^/]+\/.+#[^#]+$/.test(id))).toEqual([])
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(outcomes.find((o) => o.decl.endsWith("#keyCount"))?.status).toBe("extracted")
    const keys = program.modules.flatMap((m) => m.externals).find((e) => e.id === "x:es/ObjectConstructor#keys")
    expect(keys?.params).toEqual([{ k: "lib", model: "lib:ts/__type#type", args: [] }])
  })

  it.each([
    ["entryCount", "number", "Object.entries(c).length"],
    ["valueCount", "number", "Object.values(c).length"],
    ["text", "string", "JSON.stringify(c)"],
  ])("the other reflective built-ins over a declared record decode, the outcome located: %s", async (name, result, call) => {
    const { program, outcomes } = await extractSource(reflect(name, result, call))
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(outcomes.find((o) => o.decl.endsWith(`#${name}`))?.span).toBeDefined()
  })

  it("a declared `{}` parameter and a member-less generic interface keep their `lib` type, with a model id that decodes", async () => {
    const { program, outcomes } = await extractSource(
      "export interface Handle<T> {}\nexport function anything(x: {}, h: Handle<number>): number {\n  return 1\n}\n",
    )
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(outcomes.find((o) => o.decl.endsWith("#anything"))?.status).toBe("extracted")
    const anything = program.modules.flatMap((m) => m.functions).find((f) => f.name === "anything")
    expect(anything?.params.map((p) => p.type)).toEqual([
      { k: "lib", model: "lib:ts/__type#type", args: [] },
      { k: "lib", model: "lib:ts/Handle#type", args: [{ k: "num" }] },
    ])
  })

  it("the committed ownership fixtures extract to a decodable program; r-exact-literal's keyCount extracts", async () => {
    const { program, outcomes } = await extractProgram("fixtures/ownership/tsconfig.json", { repoRoot: repositoryRoot() })
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(outcomes.find((o) => o.decl === "v:fixtures/ownership/positive/r-exact-literal.ts#keyCount")?.status).toBe("extracted")
  })
})
