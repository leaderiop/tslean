import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractCached } from "./support/extract-cache.ts"

const REPO = join(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/closure-capture"
const REL = `${DIR}/input.ts`

/** Every way to write a function or a delayed computation that reads a local which is written later, and the code that refuses it
 * (T-P6-742). `TSL-E302` is the rule itself; another code says that the form is refused before a closure is made. */
const CODES: Readonly<Record<string, readonly string[]>> = {
  "TSL-E302": [
    // `Effect.gen`: a later `yield*`, a loop, a branch and an effect handed to a function are not in place.
    "readLate", "parameter", "loopVariable", "outsideLoop", "object", "inBranch", "nestedLater", "deep", "writes", "writesInPlace", "inPlaceMap",
    "eSync", "eMap", "eFlat", "arrowField", "shorthand", "fnExpr", "defaulted", "nestedLambda", "curriedInPlace", "mapEach", "spreadCall", "swapped",
    "nullish", "forOfHead", "withoutValue", "external",
  ],
  // No row of the Effect library: `.pipe`, a fork, `Effect.gen` with `self`, `suspend`, `promise`, `try`, `Effect.fn`.
  "TSL-E401": ["forked", "piped", "eGenThis", "eSuspend", "ePromise", "eTry", "eFn"],
  "TSL-E251": ["eFnName", "generator"],
  "TSL-E406": ["asyncArrow"],
  "TSL-E213": ["asyncIife", "fnExprNamed"],
  "TSL-E407": ["promiseThen"],
  "TSL-E214": ["method", "getter", "classExpr"],
  "TSL-E230": ["classField", "patternDefault"],
  "TSL-E232": ["hoisted"],
  "TSL-E303": ["caughtLocal"],
  // The external itself, which has no contract; `external` hands it a lambda.
  "TSL-E243": ["keep"],
}

describe("a closure that would see another value than JavaScript does (T-P6-742)", () => {
  it("is refused, in every form that the language has for it", async () => {
    const { outcomes } = await extractCached(`${DIR}/tsconfig.json`, REPO)
    const rows = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.split("#")[1], o.status, ...o.codes])
    const expected = Object.entries(CODES).flatMap(([code, names]) => names.map((name) => [name, "refused", code]))
    expect(rows.toSorted()).toEqual(expected.toSorted())
  })

  it("names the generator, the local and the line of the write", async () => {
    const { program } = await extractCached(`${DIR}/tsconfig.json`, REPO)
    const messages = program.diagnostics.filter((d) => d.code === "TSL-E302").map((d) => d.message).join("\n")
    expect(messages).toMatch(/the generator reads the captured local "n", which the enclosing function assigns again at line \d+ after the generator is created/)
    expect(messages).toMatch(/assigns again at line \d+ in a loop that also creates the generator/)
    expect(messages).toMatch(/the generator assigns the captured local "t" \(line \d+\)/)
  })

  it("is accepted where both are the same value: `generator-capture.test.ts` of packages/translate runs these in Node and in Lean", async () => {
    const { outcomes } = await extractCached("packages/translate/test/fixtures/generator-capture/tsconfig.json", REPO)
    expect(outcomes.filter((o) => o.status === "extracted").map((o) => o.decl.split("#")[1]).toSorted()).toEqual(
      ["before", "inPlace", "inPlaceArg", "inPlaceBranch", "inPlaceLoop", "inPlaceTwice", "inPlaceWhile", "ownLocal"],
    )
  })
})
