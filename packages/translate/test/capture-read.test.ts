import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P0-34: the closures the read half of R-Capture still ACCEPTS, type-checked
 * by the real Lean compiler and `#guard`-evaluated. Each expected value is what
 * Node prints for the fixture (checked when the test was written): a closure
 * over a const, a never-reassigned parameter, a local assigned only before the
 * closure exists, and a callback consumed in place before a later reassignment.
 * (Loop shapes are front-end tests: this harness emits functions without their
 * loop helpers.) The refused shapes (`let k = 1; const f =
 * (x) => x + k; k = n; f(1)` is 1 + n in JS and 2 in the emitted model) are
 * front-end tests: they never reach Lean. */

const REL = "packages/translate/test/fixtures/capture-read/input.ts"

const S = `def n (k : Int) : JsNum := JsNum.int k`

const GUARDS = `
-- Captured const: the value the closure reads is the value it captured.
#guard (constCapture (ε := Empty) (n 4)).run = some (.ok (n 6))
-- Captured parameter that is never reassigned.
#guard (paramCapture (ε := Empty) (n 4)).run = some (.ok (n 5))
-- A local assigned on every path BEFORE the closure exists (JS reads that same value).
#guard (assignedOnceBefore (ε := Empty) (n 5)).run = some (.ok (n 6))
#guard (assignedOnceBefore (ε := Empty) (n 0)).run = some (.ok (n 1))
#guard (reassignedBeforeOnly (ε := Empty) (n 7)).run = some (.ok (n 10))
-- Callbacks consumed in place: they have run before \`k = n\`, so the later assignment is invisible to them.
#guard (inPlaceMap (ε := Empty) [n 1, n 2, n 3] (n 9)).run = some (.ok (n 12))
#guard (inPlaceBlockFilter (ε := Empty) [n 1, n 2, n 3] (n 9)).run = some (.ok (n 11))
#guard (inPlaceReduce (ε := Empty) [n 1, n 2, n 3] (n 9)).run = some (.ok (n 15))
#guard (nestedParam (ε := Empty) [n 1, n 2] [n 5, n 6, n 7]).run = some (.ok [n 3, n 3])
#guard (noCapture (ε := Empty) (n 3)).run = some (.ok (n 8))
`

describe("accepted captures, in the real compiler (T-P0-34)", () => {
  it("extract, translate, type-check and evaluate to the ECMAScript results", { timeout: 400000 }, async () => {
    const { program, outcomes } = await recorded("packages/translate/test/fixtures/capture-read/tsconfig.json")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${GUARDS}`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts ECMAScript fails", { timeout: 400000 }, async () => {
    const { program } = await recorded("packages/translate/test/fixtures/capture-read/tsconfig.json")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const wrong = `#guard (inPlaceMap (ε := Empty) [n 1, n 2, n 3] (n 9)).run = some (.ok (n 15))\n`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${wrong}`)
    expectRejected(result, FALSE_GUARD)
  })
})
