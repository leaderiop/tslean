import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { REBINDINGS } from "../src/builders.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-139: `out.splice(start, deleteCount, ...items)` as a STATEMENT on an owned, non-escaping local builder (spec 007
 * §4a) is the rebinding `out ← TsLean.Array.splice out start deleteCount items` (fallible: a fractional bound the model
 * erased fails `nonIntegral`), whose clamping of a negative, NaN, infinite or out-of-range `start` and `deleteCount`
 * (ECMA-262 §23.1.3.31) is Node's. A kept result, a `deleteCount` that may be `undefined`, a parameter receiver and an
 * aliased builder stay `TSL-E313`. The expected values are what Node computes, by running the fixture. */

const DIR = "packages/translate/test/fixtures/splice-rebinding"
const REL = `${DIR}/input.ts`

const EXTRACTED = ["removeAt", "insertAt", "replaceRun", "truncateFrom", "dropEveryOther", "keepFirst"]
const REFUSED_E313 = ["keptResult", "maybeCount", "onParameter", "aliased"]

type Outcome = { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }
type Fn = (...args: unknown[]) => unknown

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly Outcome[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

/** A JS number as the `JsNum` the model reads (the fixture's bounds are integers, NaN or infinite). */
const num = (k: number): string =>
  Number.isNaN(k) ? "TsLean.JsNum.nan" : k === Infinity ? "TsLean.JsNum.posInf" : k === -Infinity ? "TsLean.JsNum.negInf" : `(TsLean.JsNum.int (${Object.is(k, -0) ? 0 : k}))`
const nums = (xs: readonly number[]): string => `[${xs.map(num).join(", ")}]`
const strs = (xs: readonly string[]): string => `[${xs.map((x) => `(TsLean.JsString.ofUtf16 ${JSON.stringify(x)})`).join(", ")}]`
const ok = (call: string, expected: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`

function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
}

/** The bounds the guards sweep: every clamping edge of ECMA-262 §23.1.3.31 (negative, before the start, past the end,
 * NaN, ±Infinity), for an array of 5. */
const BOUNDS = [0, 1, 2, 4, 5, 9, -1, -2, -9, NaN, Infinity, -Infinity]
const XS = [10, 20, 30, 40, 50]

describe("Array#splice on an owned local builder is a rebinding (T-P2-139)", () => {
  it("the statement form extracts; a kept result, a maybe-undefined count, a parameter and an alias stay TSL-E313", async () => {
    const { outcomes } = await fixture()
    const mine = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o]))
    for (const name of EXTRACTED) expect([name, mine.get(name)?.status, mine.get(name)?.codes]).toEqual([name, "extracted", []])
    for (const name of REFUSED_E313) expect([name, mine.get(name)?.status, mine.get(name)?.codes]).toEqual([name, "refused", ["TSL-E313"]])
    expect(mine.size).toBe(EXTRACTED.length + REFUSED_E313.length)
  })

  it("each splice is a fallible rebinding of a `let mut` local, never a library call whose result is dropped", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toMatch(/let (splice_\d+) ← TsLean\.Array\.splice out i \(TsLean\.JsNum\.int 1\) \(TsLean\.List\.ofArray \[\]\)\n\s+out := \1\n/)
    expect(body).toMatch(/← TsLean\.Array\.splice out i \(TsLean\.JsNum\.int 0\) \(TsLean\.List\.ofArray \[x\]\)/)
    expect(body).toMatch(/← TsLean\.Array\.splice out start n \(TsLean\.List\.ofArray \[a, b\]\)/)
    // The omitted delete count deletes to the end (ECMA-262 §23.1.3.31 step 9).
    expect(body).toMatch(/← TsLean\.Array\.splice out start TsLean\.JsNum\.posInf \(TsLean\.List\.ofArray \[\]\)/)
    // The loop carries the builder in its state; the count is computed before the update.
    expect(body).toMatch(/let (sub_\d+) ← TsLean\.JsNum\.sub \(TsLean\.Array\.length out\) k\n\s+let splice_\d+ ← TsLean\.Array\.splice out k \1 /)
    expect(body).toContain("let mut out := loop_")
    expect(body).not.toMatch(/ext_es_Array_prototype_splice_/)
  })

  it("type-checks with the real compiler and evaluates to the Node results on every clamping edge", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    for (const i of BOUNDS) {
      guards.push(ok(`removeAt (ε := Empty) ${nums(XS)} ${num(i)}`, nums(js.removeAt!(XS, i) as number[])))
      guards.push(ok(`insertAt (ε := Empty) ${strs(["a", "b", "c"])} ${num(i)} (TsLean.JsString.ofUtf16 "z")`, strs(js.insertAt!(["a", "b", "c"], i, "z") as string[])))
      guards.push(ok(`truncateFrom (ε := Empty) ${nums(XS)} ${num(i)}`, nums(js.truncateFrom!(XS, i) as number[])))
      guards.push(ok(`keepFirst (ε := Empty) ${nums(XS)} ${num(i)}`, num(js.keepFirst!(XS, i) as number)))
      for (const n of BOUNDS) guards.push(ok(`replaceRun (ε := Empty) ${nums(XS)} ${num(i)} ${num(n)} (TsLean.JsNum.int 7) (TsLean.JsNum.int 8)`, nums(js.replaceRun!(XS, i, n, 7, 8) as number[])))
    }
    for (const xs of [[], [1], XS, [1, 2, 3, 4, 5, 6]]) guards.push(ok(`dropEveryOther (ε := Empty) ${nums(xs)}`, nums(js.dropEveryOther!(xs) as number[])))
    // A fractional bound, which Node truncates, is a model failure (`nonIntegral`), never a wrong value.
    guards.push(`#guard (match (removeAt (ε := Empty) ${nums(XS)} TsLean.JsNum.frac).run with | some (.error (.model .nonIntegral)) => true | _ => false)`)
    guards.push(`#guard (match (replaceRun (ε := Empty) ${nums(XS)} (TsLean.JsNum.int 1) TsLean.JsNum.frac (TsLean.JsNum.int 7) (TsLean.JsNum.int 8)).run with | some (.error (.model .nonIntegral)) => true | _ => false)`)
    // Node's values for the edges the guards pin.
    expect(js.removeAt!(XS, -1)).toEqual([10, 20, 30, 40])
    expect(js.removeAt!(XS, -9)).toEqual([20, 30, 40, 50])
    expect(js.removeAt!(XS, NaN)).toEqual([20, 30, 40, 50])
    expect(js.removeAt!(XS, Infinity)).toEqual(XS)
    expect(js.replaceRun!(XS, 1, -Infinity, 7, 8)).toEqual([10, 7, 8, 20, 30, 40, 50])
    expect(js.replaceRun!(XS, -2, Infinity, 7, 8)).toEqual([10, 20, 30, 7, 8])
    expect(js.truncateFrom!(XS, -2)).toEqual([10, 20, 30])
    expect(js.keepFirst!(XS, -Infinity)).toBe(0)
    expect(js.dropEveryOther!([1, 2, 3, 4, 5, 6])).toEqual([2, 4, 6])
    const result = await lean(program(mod, guards), { name: "SpliceRebinding" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(BOUNDS.length * (4 + BOUNDS.length) + 4 + 2)
  })

  it("control: a guard that contradicts Node fails (an unclamped negative start would remove nothing)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [ok(`removeAt (ε := Empty) ${nums(XS)} ${num(-1)}`, nums(XS))]), { name: "SpliceRebindingControl" })
    expectRejected(result, FALSE_GUARD)
  })

  it("the row: the omitted count deletes to the end, the items are a list, a missing start is +0 with nothing deleted", () => {
    const row = REBINDINGS.Array!.splice!
    const call = (args: readonly string[]) => row({ receiver: "out", args, bareArgs: args, type: { k: "array", elem: { k: "num" } } as never, leanType: "(List TsLean.JsNum)" })
    expect(call(["s", "d", "a", "b"])).toEqual({ fn: "TsLean.Array.splice", monadic: true, args: ["out", "s", "d", "(TsLean.List.ofArray [a, b])"] })
    expect(call(["s", "d"])).toEqual({ fn: "TsLean.Array.splice", monadic: true, args: ["out", "s", "d", "(TsLean.List.ofArray [])"] })
    expect(call(["s"])).toEqual({ fn: "TsLean.Array.splice", monadic: true, args: ["out", "s", "TsLean.JsNum.posInf", "(TsLean.List.ofArray [])"] })
    expect(call([])).toEqual({ fn: "TsLean.Array.splice", monadic: true, args: ["out", "(TsLean.JsNum.int 0)", "(TsLean.JsNum.int 0)", "(TsLean.List.ofArray [])"] })
  })
})
