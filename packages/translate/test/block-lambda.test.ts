import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P0-30: block-bodied lambdas in expression position, the `reduce` row and
 * the `slice`/`concat`/`includes`/`indexOf` rows, type-checked by the real Lean
 * compiler and `#guard`-evaluated. Each expected value is what ECMAScript
 * computes (also confirmed by running the fixture under Node when the test was
 * written); the reasoning behind each row is next to its guards. */

const REL = "packages/translate/test/fixtures/lambda/input.ts"

const S = `def s (x : String) : JsString := JsString.ofUtf16 x
def n (k : Int) : JsNum := JsNum.int k
def okOf {ε α : Type} (r : Option (Except (JsFault ε) α)) : Option α :=
  match r with
  | some (Except.ok v) => some v
  | _ => none
def thrown {ε α : Type} (r : Option (Except (JsFault ε) α)) : Bool :=
  match r with
  | some (Except.error (JsFault.thrown _)) => true
  | _ => false
def mk (name : String) (p : List String) (i : List Record_Role) : Record_Role := ⟨s name, p.map s, i⟩
def walk {ε : Type} (r : Option (Except (JsFault ε) Record_WalkState)) : Option (List JsString × List JsString) :=
  (okOf r).map fun st => (st.seen, st.grants)`

/** The guards, one comment per ECMAScript rule they pin. */
const GUARDS = `
-- Block lambda in \`map\`: a local declared in the body, then the returned value (§10.2 function body).
#guard (blockMap (ε := Empty) [n 1, n 2, n 3]).run = some (.ok [n 4, n 6, n 8])
-- A \`return\` inside the lambda returns from the LAMBDA only; the map continues with the next element.
#guard (blockEarly (ε := Empty) [n 1, n 5, n 3, n 4]).run = some (.ok [n 1, n 0, n 3, n 0])
-- The lambda reads a captured parameter of the enclosing function.
#guard (blockCapture (ε := Empty) [n 1, n 2] (n 10)).run = some (.ok [n 11, n 12])
-- reduce (§23.1.3.24): a LEFT fold whose callback is (accumulator, element), the initial value first; the
-- accumulator is threaded through every call: 1,2,3 gives ((0*10+1)*10+2)*10+3 = 123, and 3,2,1 gives 321.
#guard (digits (ε := Empty) [n 1, n 2, n 3]).run = some (.ok (n 123))
#guard (digits (ε := Empty) [n 3, n 2, n 1]).run = some (.ok (n 321))
-- reduce over an empty array with an initial value returns the initial value; the callback never runs.
#guard (digits (ε := Empty) []).run = some (.ok (n 0))
-- A loop and a mutable local live inside the lambda's own scope; each row starts from a fresh s = 0.
#guard (sumSquares (ε := Empty) [[n 1, n 2], [], [n 3]]).run = some (.ok [n 5, n 0, n 9])
-- A throw inside the callback propagates out of reduce and stops the fold (the element after -1 is not visited).
#guard thrown (guardedSum [n 1, n (-1), n 2]).run = true
#guard okOf (guardedSum [n 1, n 2, n 3]).run = some (n 6)
-- A lambda nested in a lambda sees the outer accumulator: rows [1,2],[3],[] sum to 6.
#guard (nested (ε := Empty) [[n 1, n 2], [n 3], []]).run = some (.ok (n 6))

-- slice (§23.1.3.28): absent start is 0, absent end is the length, negative bounds count from the end,
-- bounds clamp to [0, length], and end <= start is the empty array.
#guard (sliceTwo (ε := Empty) [n 10, n 20, n 30, n 40]).run = some (.ok [n 20, n 30])
#guard (sliceOne (ε := Empty) [n 10, n 20, n 30, n 40]).run = some (.ok [n 20, n 30, n 40])
#guard (sliceNone (ε := Empty) [n 10, n 20, n 30, n 40]).run = some (.ok [n 10, n 20, n 30, n 40])
#guard (sliceNeg (ε := Empty) [n 10, n 20, n 30, n 40]).run = some (.ok [n 30, n 40])
#guard (sliceBoth (ε := Empty) [n 10, n 20, n 30, n 40]).run = some (.ok [n 20, n 30])
#guard (sliceFar (ε := Empty) [n 10, n 20, n 30, n 40]).run = some (.ok [])
-- concat (§23.1.3.2): the receiver's elements, then the argument array's (spread), neither mutated.
#guard (concatArrays (ε := Empty) [n 1, n 2] [n 3]).run = some (.ok [n 1, n 2, n 3])
-- includes uses SameValueZero (NaN is found) and indexOf strict equality (NaN is never found): two rows, two predicates.
#guard (includesNum (ε := Empty) [n 1, .nan] .nan).run = some (.ok true)
#guard (indexOfNum (ε := Empty) [n 1, .nan] .nan).run = some (.ok (n (-1)))
#guard (includesNum (ε := Empty) [n 1, n 2] (n 2)).run = some (.ok true)
#guard (indexOfNum (ε := Empty) [n 1, n 2, n 2] (n 2)).run = some (.ok (n 1))
#guard (indexOfNum (ε := Empty) [] (n 2)).run = some (.ok (n (-1)))

-- The recursive visit: a block lambda INSIDE reduce whose body recurses (partial_fixpoint over
-- \`monotone_reduceM\`), over a diamond a -> {b, c} -> d. \`d\` is reached twice; its permission is granted once,
-- through the first path (b), because the second visit finds \`d\` in \`seen\`: grants a, b, d, c in that order.
#guard (let d := mk "d" ["dp"] []
        let b := mk "b" ["bp"] [d]
        let c := mk "c" ["cp"] [d]
        let a := mk "a" ["ap"] [b, c]
        (okOf (provenance (ε := Empty) a).run)) = some [s "a:ap", s "b:bp", s "d:dp", s "c:cp"]
#guard (walk (visit (ε := Empty) (mk "d" ["dp"] []) []).run) = some ([s "d"], [s "d:dp"])
#guard (walk (visit (ε := Empty) (mk "d" ["dp"] []) [s "d"]).run) = some ([s "d"], [])
`

describe("block-bodied lambdas and the Array rows, in the real compiler (T-P0-30)", () => {
  it("extract, translate, type-check and evaluate to the ECMAScript results", { timeout: 400000 }, async () => {
    const { program, outcomes } = await recorded("packages/translate/test/fixtures/lambda/tsconfig.json")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    expect(mod.externals).toEqual([])
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${GUARDS}`
    expect(text).toContain("partial_fixpoint")
    expect(text).toContain("TsLean.Array.reduceM (fun")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts ECMAScript fails (the probe checks values, not just types)", { timeout: 400000 }, async () => {
    const { program } = await recorded("packages/translate/test/fixtures/lambda/tsconfig.json")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const wrong = `#guard (digits (ε := Empty) [n 1, n 2, n 3]).run = some (.ok (n 321))\n`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${wrong}`)
    expectRejected(result, FALSE_GUARD)
  })
})
