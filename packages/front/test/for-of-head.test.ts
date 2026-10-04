import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-CHK-10 (C09.8): `lowerForOf` decodes the binding kind of the head through
 * `bindingKind`, like `lowerDeclarationList`. A `var` head is refused as `var`
 * (TSL-E231, located at the loop) whether or not the variable is read after the
 * loop; before, it was extracted when never read (silent) and refused by
 * accident as TSL-E213 otherwise. A `let` head whose body assigns the binding
 * stays modelled: the Node-vs-Lean differential in
 * `tests/differential/for-of-head.differential.test.ts` is the proof it is faithful.
 * Tested at `extractProgram`, the interface every consumer reads. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/for-of-head/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

describe("a `var` for…of head is refused as `var` (TSL-E231)", () => {
  it.each(["varHeadNoRead", "varHeadRead", "varHeadMutated", "varHeadUnused", "varHeadLabelled"])(
    "%s is refused with exactly TSL-E231",
    async (name) => {
      expect(outcomeOf(await extracted(), name)).toEqual({ status: "refused", codes: ["TSL-E231"] })
    },
  )

  it("each refusal names `var` and is located at its own loop, with no TSL-E213 by accident", async () => {
    const result = await extracted()
    const source = readFileSync(join(repositoryRoot(), "packages/front/test/fixtures/for-of-head/input.ts"), "utf8").split("\n")
    const wanted = source.flatMap((text, index) => (/\bfor \(var /.test(text) ? [index + 1] : []))
    expect(wanted).toHaveLength(5)
    const located = result.program.diagnostics.filter((d) => d.code === "TSL-E231")
    expect([...located.map((d) => d.span.line)].sort((x, y) => x - y)).toEqual(wanted)
    for (const diagnostic of located) {
      expect(diagnostic.category).toBe("error")
      expect(diagnostic.message).toContain("`var`")
    }
    expect(result.program.diagnostics.filter((d) => d.code === "TSL-E213")).toEqual([])
  })

  it("no refused body is left in the program", async () => {
    const result = await extracted()
    const names = result.program.modules.flatMap((m) => m.functions.map((f) => f.name))
    for (const refused of ["varHeadNoRead", "varHeadRead", "varHeadMutated", "varHeadUnused", "varHeadLabelled"]) {
      expect(names).not.toContain(refused)
    }
  })
})

describe("const and let for…of heads stay modelled", () => {
  it.each(["constHead", "letHead", "letHeadMutated", "letHeadNested"])("%s is extracted as a forOf", async (name) => {
    const result = await extracted()
    expect(outcomeOf(result, name).status).toBe("extracted")
    const fn = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
    expect(JSON.stringify(fn?.body)).toContain('"k":"forOf"')
  })

  it("a closure that reads a mutated head binding is still refused by the capture rule (TSL-E302)", async () => {
    expect(outcomeOf(await extracted(), "closureThenMutate")).toEqual({ status: "refused", codes: ["TSL-E302"] })
  })
})
