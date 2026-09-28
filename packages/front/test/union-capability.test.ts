import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const UNION_TSCONFIG = "packages/front/test/fixtures/union-capability/tsconfig.json"

/** Capability battery for T-P1-15 (recursive and Schema-derived
 * discriminated unions map to TSIR).
 *
 *  - recursive discriminated unions: a `_tag`-tagged union whose members'
 *    fields reference the union itself maps with the self-reference as the
 *    union's own ref (previously TSL-E103).
 *  - Schema-derived unions: `typeof X.Type` where
 *    `const X = Schema.Union([...Schema.Struct({_tag: …})])` maps from the
 *    initializer's syntax (previously TSL-E103 — the schema wrapper hides
 *    the carried type from every checker relation).
 *  - non-discriminated unions keep refusing (08 D-10). */

describe("discriminated union capability (T-P1-15)", () => {
  it("a recursive discriminated union maps with self-referencing member fields as refs", async () => {
    const { program } = await extractProgram(UNION_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("recursive.ts"))
    const union = module?.types.find((t) => t.k === "union" && t.name === "Matcher") as
      | { k: "union"; name: string; tagField: string; variants: readonly { tag: string; record: string }[] }
      | undefined
    expect(union).toBeDefined()
    expect(union?.variants.map((v) => v.tag)).toEqual(["Eq", "Exists", "FieldMatch", "SomeMatch"])
    // The recursive member records' self-referencing fields are refs to the
    // union's member records (FieldMatch.matcher → MatcherSomeMatch).
    const fieldMatch = module?.types.find((t) => t.k === "record" && t.name === "MatcherFieldMatch") as
      | { name: string; fields: readonly { name: string; type: unknown }[] }
      | undefined
    expect(fieldMatch?.fields.map((f) => f.name)).toEqual(["field", "matcher"])
    // The self-referencing field is the union's own type ref.
    expect(JSON.stringify(fieldMatch?.fields[1]?.type)).toContain("#Matcher")
  })

  it("a Schema.Union-derived alias maps from the initializer syntax", async () => {
    const { program } = await extractProgram(UNION_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("schema.ts"))
    const union = module?.types.find((t) => t.k === "union" && t.name === "ValueRef") as
      | { k: "union"; variants: readonly { tag: string }[] }
      | undefined
    expect(union?.variants.map((v) => v.tag)).toEqual(["SubjectRef", "ActionRef"])
  })

  it("Schema.* module consts lower as wiring (typeOnly), not TSL-E213 (T-P1-16)", async () => {
    const { outcomes } = await extractProgram(UNION_TSCONFIG, { repoRoot: repositoryRoot() })
    const wiring = outcomes.filter((o) => o.decl.endsWith("SubjectRef") || o.decl.endsWith("ActionRef"))
    expect(wiring.length).toBeGreaterThanOrEqual(2)
    expect(wiring.every((o) => o.status === "typeOnly" && o.codes.length === 0)).toBe(true)
    const e213 = outcomes.flatMap((o) => o.codes).filter((c) => c === "TSL-E213")
    expect(e213).toHaveLength(0)
  })

  it("Schema.Union members that are sibling const identifiers resolve to their records (T-P1-16)", async () => {
    const { program } = await extractProgram(UNION_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("schema.ts"))
    const union = module?.types.find((t) => t.k === "union" && t.name === "ValueRef") as
      | { k: "union"; variants: readonly { tag: string }[] }
      | undefined
    expect(union?.variants.map((v) => v.tag)).toEqual(["SubjectRef", "ActionRef"])
    const records = module?.types.filter((t) => t.k === "record" && t.name.startsWith("ValueRef")).map((t) => t.name)
    expect(records).toEqual(["ValueRefSubjectRef", "ValueRefActionRef"])
  })

  it("a non-discriminated union keeps refusing with TSL-E103", async () => {
    const { outcomes } = await extractProgram(UNION_TSCONFIG, { repoRoot: repositoryRoot() })
    // badUse references the non-discriminated union: the refusal surfaces
    // at the declaration that uses it (registered code, honest decline).
    const codes = outcomes.filter((o) => o.decl.includes("badUse")).flatMap((o) => o.codes)
    expect(codes).toContain("TSL-E103")
  })
})
