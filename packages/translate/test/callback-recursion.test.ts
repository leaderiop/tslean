import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-22: the read-only array callback methods lower to the monadic facade in
 * EVERY function (the recursion gate of T-P0-29 is gone), so a function that
 * recurses ONLY through a callback (`folderSize` calls `entrySize` inside `map`
 * and never names itself) is a `partial_fixpoint` over `TsLean.Array.mapM`, whose
 * monotonicity is proven. Type-checked by the real Lean compiler and
 * `#guard`-evaluated; every expected value is what Node prints for the same
 * fixture (`node --experimental-strip-types`, recorded in the T-P2-22 handoff). */

const REL = "packages/translate/test/fixtures/callback-recursion/input.ts"

const S = `def s (x : String) : JsString := JsString.ofUtf16 x
def n (k : Int) : JsNum := JsNum.int k
def file (k : Int) : Union_Entry := Union_Entry.File ⟨n k⟩
def dir (name : String) (es : List Union_Entry) : Union_Entry := Union_Entry.Dir ⟨{ name := s name, entries := es }⟩
def inner : Record_Folder := { name := s "in", entries := [file 3, file 4] }
def outer : Record_Folder := { name := s "out", entries := [file 1, Union_Entry.Dir ⟨inner⟩, dir "empty" [], file 10] }
def empty : Record_Folder := { name := s "e", entries := [] }`

const GUARDS = `
-- Mutual recursion through map/reduce: 1 + (3 + 4) + 0 + 10 = 18; an empty folder is 0; a file is its size.
#guard (folderSize (ε := Empty) outer).run = some (.ok (n 18))
#guard (folderSize (ε := Empty) empty).run = some (.ok (n 0))
#guard (entrySize (ε := Empty) (file 7)).run = some (.ok (n 7))
-- Mutual recursion through some: strictly bigger than the limit (10 is not bigger than 10; 4 is bigger than 3).
#guard (folderHasBig (ε := Empty) outer (n 9)).run = some (.ok true)
#guard (folderHasBig (ε := Empty) outer (n 10)).run = some (.ok false)
#guard (folderHasBig (ε := Empty) inner (n 3)).run = some (.ok true)
#guard (folderHasBig (ε := Empty) empty (n 0)).run = some (.ok false)
-- Every modelled callback method in a function that does not recurse.
#guard (doubled (ε := Empty) [n 1, n 2, n 3]).run = some (.ok [n 2, n 4, n 6])
#guard (positives (ε := Empty) [n (-1), n 0, n 2, n 3]).run = some (.ok [n 2, n 3])
#guard (firstBig (ε := Empty) [n 1, n 11, n 12]).run = some (.ok (some (n 11)))
#guard (firstBig (ε := Empty) [n 1]).run = some (.ok none)
#guard (anyNegative (ε := Empty) [n 1, n (-1)]).run = some (.ok true)
#guard (anyNegative (ε := Empty) []).run = some (.ok false)
#guard (allPositive (ε := Empty) [n 1, n 2]).run = some (.ok true)
#guard (allPositive (ε := Empty) []).run = some (.ok true)
#guard (allPositive (ε := Empty) [n 1, n 0]).run = some (.ok false)
#guard (flatten (ε := Empty) [[n 1], [], [n 2, n 3]]).run = some (.ok [n 1, n 2, n 3])
#guard (total (ε := Empty) [n 1, n 2, n 3]).run = some (.ok (n 6))
#guard (total (ε := Empty) []).run = some (.ok (n 0))
`

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/callback-recursion/tsconfig.json")
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return mod
}

describe("read-only array callbacks are the facade everywhere, mutual recursion through them works (T-P2-22)", () => {
  it("extracts with no opaque external, type-checks with partial_fixpoint and evaluates to the Node results", { timeout: 400000 }, async () => {
    const mod = await fixture()
    expect(mod.externals).toEqual([])
    const body = moduleText(mod).join("\n")
    const text = `${HEADER([mod])}\n${body}\nopen ${namespacePrefix(REL)}\n${S}\n${GUARDS}`
    expect(body).toContain("partial_fixpoint")
    expect(body).toContain("TsLean.Array.mapM (fun")
    expect(body).toContain("TsLean.Array.someM (fun")
    expect(body).not.toContain("TsLeanCorpus.External")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the same mutual recursion through an opaque map external is rejected by Lean (no monotonicity through an opaque call)", { timeout: 400000 }, async () => {
    const mod = await fixture()
    const opaque = "opaque extMap {ε : Type} {α β : Type} (f : α → JsResult ε β) (xs : List α) : JsResult ε (List β)"
    const body = moduleText(mod).join("\n").replaceAll("TsLean.Array.mapM ", "extMap ")
    const result = await lean(`${HEADER([mod])}\n${opaque}\n${body}\n`)
    expectRejected(result, "to be monotone in its recursive calls")
    expect(result.output).toMatch(/monotone/)
  })

  it("control: a guard that contradicts the Node result fails (the probe checks values)", { timeout: 400000 }, async () => {
    const mod = await fixture()
    const wrong = "#guard (folderSize (ε := Empty) outer).run = some (.ok (n 17))\n"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${wrong}`)
    expectRejected(result, FALSE_GUARD)
  })
})
