import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-401: `isK1(x)` with `x is { k: 1 }` of `x: { n?: number; k: number }` leaves out `n`, which the value may have; `isE(x)` with `x is { n?: number }` of `x: { n?: number | undefined }` says that the key `n` is never a present `undefined`.
 * The model has one absent value, so it cannot check that. A spread of the value overrides the earlier key in Node and did not in Lean. */
const DIR = "packages/front/test/fixtures/predicate-over-a-present-undefined"
const CLAIM = "the type it is read at says that `n` is absent or has a value, where the type it is declared at admits a present `undefined`, and nothing checks the claim"

const REPO = resolve(import.meta.dirname, "../../..")
const SOURCE = readFileSync(join(REPO, DIR, "input.ts"), "utf8").split("\n")
/** Each function is on one line. */
const lineOf = (name: string): number => SOURCE.findIndex((line) => line.startsWith(`export function ${name}(`)) + 1

describe("a predicate over a key that may be `undefined` (T-P6-401)", () => {
  let program: TsirProgram
  beforeEach(async () => {
    program = (await extractCached(`${DIR}/tsconfig.json`, REPO)).program
  })
  const found = (name: string): readonly { readonly code: string; readonly message: string }[] => program.diagnostics.filter((d) => d.span.line === lineOf(name))

  it.each("boundary maybe local asserted chosen whens captured unknownKey tagged kinds keysOfKinds keysOfUnion keysOfSecond secondArm keysOfChoice".split(" "))("%s: the spread of the narrowed name is refused, and the message says why", (name) => {
    const [diagnostic] = found(name).filter((d) => d.code === "TSL-E305")
    expect(diagnostic?.message).toContain(CLAIM)
  })

  it.each("outSpread outName outGeneric outClosure outChoice outTwice outAsserted outTagged outBoundary outKeys outValues outText outTextInside outTextOfList outTextOfTuple".split(" "))(
    "%s: a type that leaves the key out does not say that the value has none, and the message says so",
    (name) => {
      const [diagnostic] = found(name).filter((d) => d.code === "TSL-E305")
      expect(diagnostic?.message).toContain("the type it is read at leaves out `n`, which the type it is declared at has, and nothing checks that the value has no such key")
    },
  )

  it.each("landsInside landsInsideByName landsInsideChosen".split(" "))("%s: a record inside a value lands without the key", (name) => {
    expect(found(name).map((d) => d.message).join()).toMatch(/widening of (l:[hg]|a cond expression) to \w+ reads `o\.n`/)
  })

  it.each(["landsUnknown", "landsAssigned", "landsRetyped", "landsMixed", "landsHalf", "landsMixedInPlace", "landsHalfInPlace", "landsUnknownName"])("%s: a name that may hold something else lands without the key", (name) => {
    expect(found(name).map((d) => d.message).join()).toMatch(/widening of (l:y|a cond expression) to [\w-]+ reads `n`/)
  })

  it("what is accepted has no finding", async () => {
    const accepted = await extractCached("packages/translate/test/fixtures/predicate-over-a-present-undefined/tsconfig.json", REPO)
    expect(accepted.program.diagnostics).toEqual([])
    expect(accepted.outcomes.filter((o) => o.status === "refused")).toEqual([])
  })

  it.each("renamed result nested filtered found".split(" "))("%s: the value that the claim reached is not exact", (name) => {
    expect(found(name).map((d) => d.code)).toContain("TSL-E305")
  })

  it("a use that does not read which keys there are is not touched", () => {
    expect(program.modules.flatMap((m) => m.functions.map((f) => f.name))).toContain("made")
    // `JSON.stringify` leaves out a key with `undefined` as it does an absent one; the call is refused for a reason of its own.
    for (const name of ["text", "textOfGiven"]) expect(found(name).map((d) => d.code), name).toEqual(["TSL-E214"])
  })
})
