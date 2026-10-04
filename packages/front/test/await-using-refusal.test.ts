import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-CHK-09 (C09.7): `using` and `await using` dispose their value when the
 * block ends, and the model does not run that. A function body that declares
 * one is a refused declaration with a located TSL-E245 — `await using` was
 * lowered as a `const` (it carries `Using | Const`) and its disposal dropped.
 * Tested at `extractProgram`, the interface every consumer reads. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/await-using-refusal/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

describe("using / await using inside a function body is refused (TSL-E245)", () => {
  it.each([
    ["awaitUsingBody", "await using"],
    ["usingBody", "using"],
    ["usingForOfHead", "using"],
    ["awaitUsingForOfHead", "await using"],
    ["usingForInit", "using"],
  ])("%s is refused with a located TSL-E245 that names `%s`", async (name, keyword) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: ["TSL-E245"] })
    // `using` is a substring of `await using`: match the keyword the message
    // opens its explanation with.
    const diagnostics = result.program.diagnostics.filter((d) => d.code === "TSL-E245" && d.message.includes(`: \`${keyword}\` disposes its value`))
    expect(diagnostics.length).toBeGreaterThan(0)
    for (const diagnostic of diagnostics) {
      expect(diagnostic.category).toBe("error")
      expect(diagnostic.span.line).toBeGreaterThan(1)
      expect(diagnostic.message).not.toContain("hoists")
    }
  })

  it("each of the five statements is located once, at its own line", async () => {
    const result = await extracted()
    const source = readFileSync(join(repositoryRoot(), "packages/front/test/fixtures/await-using-refusal/input.ts"), "utf8").split("\n")
    const wanted = source.flatMap((text, index) => (/^\s+(await using |using |for \((await )?using )/.test(text) ? [index + 1] : []))
    const located = result.program.diagnostics.filter((d) => d.code === "TSL-E245").map((d) => d.span.line)
    expect(wanted).toHaveLength(5)
    expect([...located].sort((x, y) => x - y)).toEqual(wanted)
  })

  it("no refused body is left in the program", async () => {
    const result = await extracted()
    const names = result.program.modules.flatMap((m) => m.functions.map((f) => f.name))
    for (const refused of ["awaitUsingBody", "usingBody", "usingForOfHead", "awaitUsingForOfHead", "usingForInit"]) {
      expect(names).not.toContain(refused)
    }
  })

  it("const, let and for…of over a const are unchanged", async () => {
    const result = await extracted()
    for (const name of ["constBody", "letBody", "constForOf"]) {
      expect(outcomeOf(result, name).status).toBe("extracted")
    }
    expect(result.program.diagnostics.filter((d) => d.code === "TSL-E231")).toEqual([])
  })
})
