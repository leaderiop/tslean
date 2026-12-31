import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { moduleInitRefusals } from "../src/lower/module-init.ts"
import { withProject } from "../src/project.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-87: a `const` bound to a regular-expression literal without `g` and `y` is no module state (`TSL-E244`) for a
 * refused function that can only match with it or read a primitive out of it (tempo's `iso8601Match`, reached by `add`);
 * it stays state under those flags, and for code that can write the expression itself or hand it to code that can. */

const DIR = "packages/front/test/fixtures/regexp-constants"
const INPUT = `${DIR}/input.ts`
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: root })
  const codes = new Map(outcomes.map((o) => [o.decl.slice(`v:${DIR}/`.length), o.codes] as const))
  return { program, outcomes, codes }
})
const codesOf = async (name: string): Promise<readonly string[] | undefined> => (await extracted()).codes.get(name.includes("#") ? name : `input.ts#${name}`)

describe("regular-expression constants are not writable state (T-P6-87)", () => {
  it("every function of the fixture that reads a kept constant is refused and reaches a write", async () => {
    // Without this the constants below would be kept for another reason: no unmodelled code would reach them.
    expect(await codesOf("STATE")).toEqual(["TSL-E244"])
    for (const name of ["Match", "Optional", "Search", "Replace", "Split", "MatchAll", "Test", "Exec", "Read", "Letters", "Imported", "Indirect"]) {
      const codes = await codesOf(`refused${name}`)
      expect(codes?.length, name).toBe(1)
    }
  })

  it.each(["MATCHED", "OPTIONAL", "SEARCHED", "REPLACED", "SPLIT", "MATCHED_ALL", "TESTED", "EXECUTED", "DESCRIBED", "LETTERS", "INDIRECT", "TABLE", "isK", "patterns.ts#IMPORTED"])(
    "%s, only matched with or read, is extracted",
    async (name) => {
      expect(await codesOf(name)).toEqual([])
    },
  )

  it.each([
    ["GLOBAL", "a match writes `lastIndex`"],
    ["GLOBAL_READ", "state whatever this reach does with it"],
    ["COMPILED", "compile"],
    ["COMPILED_BY_KEY", "compile, by a literal key"],
    ["LAST_INDEX", "an assignment to lastIndex"],
    ["OWN_EXEC", "an own exec"],
    ["OWN_PROPERTY", "Object.assign"],
    ["DEFINED", "Object.defineProperty"],
    ["ALIASED", "a local alias that is written"],
    ["HANDED", "an argument of a function that writes it"],
    ["HELD", "a field of an object"],
    ["RETURNED", "returned by an extracted function"],
    ["OWN_MATCH", "a `match` that is not the built-in one"],
    ["ANY_MATCH", "a receiver typed `any`"],
    ["AUGMENTED", "a member the program adds to String"],
    ["SECOND_NAME", "a constant bound to another one"],
    ["LIST", "an array of regular expressions"],
  ])("%s is refused TSL-E244: %s", async (name) => {
    expect(await codesOf(name)).toEqual(["TSL-E244"])
  })

  it("DETACHED is extracted (T-P6-321): `test` read as a value and not called on it does not hand it on", async () => {
    expect(await codesOf("DETACHED")).toEqual([])
  })

  it("a constant refused before this analysis is state in it: `y`, a `let`, an argument of a user `[Symbol.replace]`", async () => {
    expect(await codesOf("STICKY")).toEqual(["TSL-E247"])
    expect(await codesOf("rebound")).toEqual(["TSL-E244"]) // nothing writes it (T-P6-325), and only a `const` is shown to hold no state
    expect(await codesOf("REPLACEMENT")).toEqual(["TSL-E100"])
    // Their outcome holds the earlier refusal only, so the verdict of the analysis is read here directly.
    const { outcomes, program } = await extracted()
    withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, program: ts, sourceFiles }) => {
      const lowered = new Set(program.modules.map((m) => m.path))
      const names = ["STICKY", "rebound", "REPLACEMENT", "TESTED"].map((name) => `v:${INPUT}#${name}`)
      const { refusals } = moduleInitRefusals({ adapter, program: ts, sourceFiles, repoRoot: root, lowered, absent: new Set(), outcomes }, new Set(names))
      expect(new Map(refusals.map((r) => [r.decl, r.code]))).toEqual(new Map(names.slice(0, 3).map((name) => [name, "TSL-E244"])))
    })
  })

  it("code built at run time (`eval`) can write any of them", async () => {
    const { outcomes } = await extractTypeValid(`${DIR}/built/tsconfig.json`, { repoRoot: root })
    expect(outcomes.map((o) => [o.decl.split("#")[1], o.codes])).toEqual([["ISO", ["TSL-E244"]], ["build", ["TSL-E253"]]]) // `eval` can write the name `build` too (T-P6-682)
  })
})
