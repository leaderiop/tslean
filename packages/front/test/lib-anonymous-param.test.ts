import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P0-72: `ts-lean extract` crashed (an uncaught SchemaError at `externals[0].params[0].model`) when an admitted
 * `Object.keys` took a declared record. The resolved signature is `keys(o: {})`; the type mapper turned the anonymous,
 * member-less `{}` into `{ k: "lib", model: "lib:__type" }`, an id `LibModelId` rejects. The front unit tests never
 * decoded, so nothing saw it. Every extraction here is DECODED, as the CLI does before writing. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const COMPILER_OPTIONS = { strict: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true }

/** Extracts a one-file strict project. One reflective call per project: two call sites of one external are widened to
 * `opaque` by `oneEntryPerExternal`, which would hide the parameter of the other. */
async function extractSource(source: string): Promise<Awaited<ReturnType<typeof extractProgram>>> {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "tsl-lib-anon-param-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, files: ["input.ts"] }))
    writeFileSync(join(dir, "input.ts"), source)
    return await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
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
  it("Object.keys over a declared record: the program decodes, keyCount extracts, the `{}` parameter is opaque", async () => {
    const { program, outcomes } = await extractSource(reflect("keyCount", "number", "Object.keys(c).length"))
    expect(libTypeModels(program).filter((id) => !/^(?:lib|pkg):[^/]+\/.+#[^#]+$/.test(id))).toEqual([])
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(outcomes.find((o) => o.decl.endsWith("#keyCount"))?.status).toBe("extracted")
    const keys = program.modules.flatMap((m) => m.externals).find((e) => e.id === "x:es/ObjectConstructor#keys")
    expect(keys?.params).toEqual([{ k: "opaque", origin: keys?.origin }])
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

  it("a declared `{}` parameter is refused TSL-E116 at its declaration, and the program decodes", async () => {
    const { program, outcomes } = await extractSource("export function anything(x: {}): number {\n  return 1\n}\n")
    expect(() => decodeTsirProgram(program)).not.toThrow()
    const outcome = outcomes.find((o) => o.decl.endsWith("#anything"))
    expect({ status: outcome?.status, codes: outcome?.codes, line: outcome?.span?.line }).toEqual({ status: "refused", codes: ["TSL-E116"], line: 1 })
  })

  it("the committed ownership fixtures extract to a decodable program; r-exact-literal's keyCount extracts", async () => {
    const { program, outcomes } = await extractProgram("fixtures/ownership/tsconfig.json", { repoRoot: repositoryRoot() })
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(outcomes.find((o) => o.decl === "v:fixtures/ownership/positive/r-exact-literal.ts#keyCount")?.status).toBe("extracted")
  })
})
