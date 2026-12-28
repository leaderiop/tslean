import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-407: a cast or a type predicate gives a value a literal type, and nothing compares the two. Where the front end needs the value
 * (the depth of `flat`, the name of a member that runs while the module loads) it takes what the program writes. */
const DIR = "packages/front/test/fixtures/value-of-a-claimed-literal"
const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

let result!: Extraction
beforeEach(async () => {
  result = await extractCached(`${DIR}/tsconfig.json`, repoRoot)
})

/** What became of `file#name`, and the first diagnostic inside it. */
const outcomeOf = (file: string, name: string) => {
  const outcome = result.outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`)
  if (outcome === undefined) throw new Error(`no outcome for ${name}`)
  const { span } = outcome
  const message = result.program.diagnostics.find((d) => span !== undefined && d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end)?.message
  return { status: outcome.status, codes: outcome.codes.map(String), message }
}

describe("the depth of `flat` is the one the program writes", () => {
  it.each(["cast", "constant", "local", "predicate", "parameter", "side", "field", "variable", "letField", "orClaimed"])("%s: only the type says it, refused", (name) => {
    expect(outcomeOf("depths.ts", name)).toEqual({
      status: "refused",
      codes: ["TSL-E214"],
      message: expect.stringContaining("`ReadonlyArray#flat`: the declared result counts the depth `1` that the type of the argument says, and the program does not fix its value: "),
    })
  })

  it("a refused depth says what to write", () => {
    expect(outcomeOf("depths.ts", "parameter").message).toContain(": write the depth as a number")
  })

  it.each([["other", "is"], ["otherSide", "may be"]])("%s: another depth is written, refused", (name, may) => {
    expect(outcomeOf("depths.ts", name)).toEqual({ status: "refused", codes: ["TSL-E214"], message: expect.stringContaining(`the declared result counts the depth \`1\`, and the depth given ${may} \`2\``) })
  })

  it.each(["written", "named", "casts", "sides", "member", "memberByKey", "or", "and", "nullish", "notAsked", "negated", "unwritten", "flatList"])("%s stays", (name) => {
    expect(outcomeOf("depths.ts", name)).toMatchObject({ status: "extracted", codes: [] })
  })
})

describe("the name of a member that runs while the module loads is the one the program writes", () => {
  it.each(["noCast", "noInline", "noSide", "noWritten", "noNamed", "noKind", "noMember", "noEnum", "noMemberByKey", "noLet"])("%s may have been written, refused", (name) => {
    expect(outcomeOf("names.ts", name)).toEqual({ status: "refused", codes: ["TSL-E244"], message: expect.stringContaining(`${name} holds module state that the initializer of a`) })
  })

  // `const AT = "at"`: the name is known, but the called member is looked up only where its name is written in the brackets (T-P6-468).
  it.each([["okWritten", "b1"], ["okSides", "b2"]])("%s is called by the name of a constant, refused until T-P6-468", (name, writer) => {
    expect(outcomeOf("names.ts", name)).toEqual({ status: "refused", codes: ["TSL-E244"], message: expect.stringContaining(`${name} holds module state that the initializer of ${writer},`) })
  })

  it.each(["okIndex", "okCast"])("%s stays", (name) => {
    expect(outcomeOf("names.ts", name)).toMatchObject({ status: "extracted", codes: [] })
  })
})
