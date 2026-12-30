import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P1-21: `includes`/`indexOf` over `number` elements and `new Set` of
 * numbers must never answer from the erased payload of two finite
 * non-integers. `0.5` and `0.7` are both `frac` in the model, so a comparison
 * of two `frac` operands fails `nonIntegral` (like `JsNum.strictEq`) instead
 * of guessing "equal". Every other row is exact.
 *
 * Failing-first: before the fix the emitted Lean answered `incFrac = true`
 * (JS false), `idxFrac = int 0` (JS -1) and `setNums .frac .frac` as one
 * element (JS: two for 0.5/0.7). Node v22.22.0 results (fresh run when this
 * test was written) are in the comment next to each guard. */

const REL = "packages/translate/test/fixtures/frac-search/input.ts"

const S = `def n (k : Int) : JsNum := JsNum.int k`

const GUARDS = `
-- JS: [0.5].includes(0.7) = false, [0.5].indexOf(0.7) = -1. Both operands are frac: the model refuses.
#guard (incFrac (ε := Empty)).run = some (.error (.model .nonIntegral))
#guard (idxFrac (ε := Empty)).run = some (.error (.model .nonIntegral))
-- Same for arguments: JS answers true for ([0.5], 0.5) and false for ([0.5], 0.7); the model cannot tell them apart.
#guard (incFracArg (ε := Empty) [(.frac .oneHalf)] (.frac .oneHalf)).run = some (.error (.model .nonIntegral))
#guard (idxFracArg (ε := Empty) [(.frac .oneHalf)] (.frac .oneHalf)).run = some (.error (.model .nonIntegral))
#guard (idxFracArg (ε := Empty) [n 1, (.frac .oneHalf)] (.frac .oneHalf)).run = some (.error (.model .nonIntegral))
-- A frac against a non-frac is decided: [0.5].includes(1) = false, [1, 0.5].includes(1) = true (hit before the frac),
-- [0.5, 1].includes(1) = true, [0.5].includes(NaN) = false, [0.5].indexOf(Infinity) = -1.
#guard (incFracArg (ε := Empty) [(.frac .oneHalf)] (n 1)).run = some (.ok false)
#guard (incFracArg (ε := Empty) [n 1, (.frac .oneHalf)] (n 1)).run = some (.ok true)
#guard (incFracArg (ε := Empty) [(.frac .oneHalf), n 1] (n 1)).run = some (.ok true)
#guard (incFracArg (ε := Empty) [(.frac .oneHalf)] .nan).run = some (.ok false)
#guard (idxFracArg (ε := Empty) [(.frac .oneHalf)] .posInf).run = some (.ok (n (-1)))
-- indexOf walks left to right and stops at the first hit: [0.5, 1, 0.7].indexOf(1) = 1, [1, 0.5, 1].indexOf(1) = 0.
#guard (idxFracArg (ε := Empty) [(.frac .oneHalf), n 1, (.frac .oneHalf)] (n 1)).run = some (.ok (n 1))
#guard (idxFracArg (ε := Empty) [n 1, (.frac .oneHalf), n 1] (n 1)).run = some (.ok (n 0))
-- includes is SameValueZero (NaN found), indexOf strict (NaN never found): [NaN].includes(NaN) = true, [NaN].indexOf(NaN) = -1.
#guard (incFracArg (ε := Empty) [.nan] .nan).run = some (.ok true)
#guard (idxFracArg (ε := Empty) [.nan] .nan).run = some (.ok (n (-1)))
-- Signed zero folds: [0].includes(-0) = true, [-0].indexOf(0) = 0.
#guard (incFracArg (ε := Empty) [n 0] (n 0)).run = some (.ok true)
#guard (idxFracArg (ε := Empty) [n 0] (n 0)).run = some (.ok (n 0))
-- Infinities: [Infinity].includes(Infinity) = true, [-Infinity, Infinity].indexOf(Infinity) = 1.
#guard (incFracArg (ε := Empty) [.posInf] .posInf).run = some (.ok true)
#guard (idxFracArg (ε := Empty) [.negInf, .posInf] .posInf).run = some (.ok (n 1))
-- Safe-integer edges are exact: 2^53-1 is found, 2^53-2 is not, [-(2^53-1), 2^53-1].indexOf(2^53-1) = 1.
#guard (incFracArg (ε := Empty) [n 9007199254740991] (n 9007199254740991)).run = some (.ok true)
#guard (incFracArg (ε := Empty) [n 9007199254740991] (n 9007199254740990)).run = some (.ok false)
#guard (idxFracArg (ε := Empty) [n (-9007199254740991), n 9007199254740991] (n 9007199254740991)).run = some (.ok (n 1))
-- Set of numbers: new Set([0.5, 0.7]) has two elements in JS; two frac keys cannot be told apart, the model refuses.
-- new Set([1, 1]) = [1], new Set([NaN, NaN]) = [NaN], new Set([0, -0]) = [0], new Set([0.5, 1]) = [0.5, 1], new Set([0.5]) = [0.5].
#guard (setNums (ε := Empty) (.frac .oneHalf) (.frac .oneHalf)).run = some (.error (.model .nonIntegral))
#guard (setNums (ε := Empty) (n 1) (n 1)).run = some (.ok [n 1])
#guard (setNums (ε := Empty) .nan .nan).run = some (.ok [.nan])
#guard (setNums (ε := Empty) (n 0) (n 0)).run = some (.ok [n 0])
#guard (setNums (ε := Empty) (.frac .oneHalf) (n 1)).run = some (.ok [(.frac .oneHalf), n 1])
#guard (setOne (ε := Empty) (.frac .oneHalf)).run = some (.ok [(.frac .oneHalf)])
`

describe("number search and Set keys over erased fractional values (T-P1-21)", () => {
  it("extracts to the fallible facade rows and matches ECMAScript in the real compiler", { timeout: 400000 }, async () => {
    const { program, outcomes } = await recorded("packages/translate/test/fixtures/frac-search/tsconfig.json")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    expect(mod.externals).toEqual([])
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("TsLean.Array.includesM TsLean.Array.sameValueZeroNumM")
    expect(emitted).toContain("TsLean.Array.indexOfM TsLean.Array.strictNumM")
    expect(emitted).toContain("TsLean.JsSet.ofValuesM")
    expect(emitted).not.toMatch(/TsLean\.Array\.(includes|indexOf) /)
    expect(emitted).not.toMatch(/TsLean\.JsSet\.ofValues /)
    const text = `${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${S}\n${GUARDS}`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the pre-fix answer ([0.5].includes(0.7) = true) is rejected by the same probe", { timeout: 400000 }, async () => {
    const { program } = await recorded("packages/translate/test/fixtures/frac-search/tsconfig.json")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const wrong = `#guard (incFrac (ε := Empty)).run = some (.ok true)\n`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}`)
    expectRejected(result, FALSE_GUARD)
  })

  it("no committed corpus declaration uses a pure number equality (search rows or numeric Set keys)", () => {
    const root = join(REPO, "lean/TsLeanCorpus")
    // The declared `readdirSync` returns names only: a name with no extension is a directory.
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => (name.endsWith(".lean") ? [join(dir, name)] : name.includes(".") ? [] : files(join(dir, name))))
    const offenders = files(root).filter((f) => {
      const text = readFileSync(f, "utf8")
      return /TsLean\.Array\.(includes|indexOf|lastIndexOf) /.test(text) || /sameValueZeroNum |strictNum /.test(text) || /JsSet\.ofValues \(List\.map TsLean\.JsKey\.num/.test(text)
    })
    expect(offenders).toEqual([])
  })
})
