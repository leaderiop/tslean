import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P6-825, EL-COMP-011 §4.1: which uses of `Match` are read as a `switch`, and why each other one is refused. That those that are read give
 * what Node gives is in packages/translate/test/effect-match.test.ts. */

const DIR = "packages/front/test/fixtures/effect-match"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
let extracted: Promise<ExtractResult> | undefined
const program = (): Promise<ExtractResult> => (extracted ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: ROOT }))

const ARM = "an arm of a `Match` is read where it is an arrow function written in place"
const LITERAL = "is no text, boolean, `null` or integer written in place"
const SPREAD = "the patterns that a spread gives are read where"
const PLACE = "is read where its value is returned"

/** The function of refused.ts, and a part of the message. */
const REASONS: Readonly<Record<string, string>> = {
  r01: "`Match.tags` with an arm that is `undefined` fails in effect 4.0.0-rc.117 and 4.1.2, and goes on in 4.2.3",
  r02: "`Match.tag` is not read",
  r03: "`Match.orElse` is not read",
  r04: "a function as a pattern is a test of the program",
  r05: "effect 4.0.0-rc.117 and 4.1.2 compare a key of it that is not enumerable, and 4.2.3 does not",
  r06: ARM,
  r07: "the arms of `Match.tagsExhaustive` are read where they are written in place",
  r08: "the arms that a spread gives are not read",
  r09: ARM,
  r10: ARM,
  r11: ARM,
  r12: ARM,
  r13: "the parameter of an arm takes its type from the pattern",
  r14: SPREAD,
  r15: PLACE,
  r16: "is read as the value of a constant of a module",
  r17: "Function.pipe is not a row",
  r18: LITERAL,
  r19: "`Match.withReturnType` is not read here",
  r20: "`Match.option` gives an `Option`",
  r21: "`Match.result` gives a `Result`",
  r22: "`Match.not` fits every value but one",
  r23: LITERAL,
  r25: "`Match.type` is read in the `.pipe(…)`",
  r26: "a `Match` that does not end is a matcher and no value",
  r27: "`Match.orElseAbsurd` throws",
  r28: "`Match.valueTags` is read in the `.pipe(…)`",
  r30: "`Match.discriminatorsExhaustive` is not read: compare the tag `_tag`",
  r32: "the get accessor G._tag read through a value of the class type",
  r33: SPREAD,
  r34: "`Match.exhaustive` is not read here",
  r35: "one that is longer than the value fits it in effect 4.0.0-rc.117, and not in 4.1.2 and 4.2.3",
  r36: "`__proto__: f` makes no arm",
  r38: ARM,
  r39: "Pipeable.pipe is not a row",
  r40: ARM,
  r41: "is read where it is a function of one `T`",
}

describe("`Match` of effect (T-P6-825)", () => {
  it("is refused with its own reason where it is no switch that every release runs alike", async () => {
    const { outcomes, program: { diagnostics } } = await program()
    const lines = readFileSync(join(ROOT, DIR, "refused.ts"), "utf8").split("\n")
    const found = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#r`))
    expect(found.map((o) => o.decl.split("#")[1]).sort()).toEqual(Object.keys(REASONS).sort())
    for (const outcome of found) {
      const name = outcome.decl.split("#")[1]!
      expect({ name, ...outcome }).toMatchObject({ name, status: "refused", codes: [name === "r32" ? "TSL-E310" : "TSL-E401"] })
      const line = lines.findIndex((text) => text.startsWith(`export const ${name}`)) + 1
      expect(diagnostics.filter((d) => d.span.file === `${DIR}/refused.ts` && d.span.line === line).map((d) => d.message), name).toEqual([expect.stringContaining(REASONS[name]!)])
    }
  })

  it("is a function as an arrow function is, which code that the model does not run cannot change", async () => {
    const { outcomes } = await program()
    const outcomeOf = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/accepted.ts#${name}`)
    for (const name of ["numberOf", "numberOfAsArrow", "reads"]) expect(outcomeOf(name), name).toMatchObject({ status: "extracted" })
    // Control: an object that the same code has.
    expect(outcomeOf("table")).toMatchObject({ status: "refused", codes: ["TSL-E244"] })
  })
})
