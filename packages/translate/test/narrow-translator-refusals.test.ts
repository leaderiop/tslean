import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-36: what T-P2-32 refused only for lack of an emission, translated exactly. (1) A type test the static type
 * decides (`Array.isArray`, `isUndef`, `isNull`) is its constant or the option's `isNone`; (2) `for…of` iterates a
 * string by code point (ECMA-262 §22.1.5) and a `Map` by entry in insertion order (§24.1.5); (3) `let x: T;` starts
 * from a placeholder where every path writes it before any read. The expected values are what Node prints for the
 * same fixture (`node --experimental-strip-types`, recorded in the handoff). */

const REL = "packages/translate/test/fixtures/narrow-translator-refusals/input.ts"

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/narrow-translator-refusals/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The front-end lowers `x === undefined` / `x === null` to an equality; `isUndef` / `isNull` reach the translator
 * only from hand-built TSIR. `missing` and `nulled` are rewritten to return the type test on their operand, so the
 * real compiler evaluates the emission of each op. */
function withTypeTests(mod: TsirModule): TsirModule {
  const rewrite = (f: TsirFunction, op: "isUndef" | "isNull"): TsirFunction => {
    const ret = f.body[0] as Extract<TsirFunction["body"][number], { k: "return" }>
    const eq = ret.value as Extract<TsirExpr, { k: "eq" }>
    const test = { k: "typeTest", op, arg: eq.l, value: null, type: { k: "bool" }, span: eq.span } as TsirExpr
    return { ...f, body: [{ ...ret, value: test }] }
  }
  return {
    ...mod,
    functions: mod.functions.map((f) => (f.name === "missing" ? rewrite(f, "isUndef") : f.name === "nulled" ? rewrite(f, "isNull") : f)),
  }
}

const S = `def s (x : String) : JsString := JsString.ofUtf16 x
def n (k : Int) : JsNum := JsNum.int k
def u (xs : Array UInt16) : JsString := JsString.ofUnits xs
def smap (xs : List (String × Int)) : JsMap JsNum := JsMap.ofEntries (xs.map fun (k, v) => (JsKey.str (s k), n v))
def nmap (xs : List (Int × String)) : JsMap JsString := JsMap.ofEntries (xs.map fun (k, v) => (JsKey.num (n k), s v))`

const GUARDS = `
-- 1. Type tests decided by the static type.
#guard (isArrNums (ε := Empty) []).run = some (.ok true)
#guard (isArrNums (ε := Empty) [n 1]).run = some (.ok true)
#guard (isArrTuple (ε := Empty) (n 1, s "a")).run = some (.ok true)
#guard (isArrStr (ε := Empty) (s "x")).run = some (.ok false)
#guard (isArrOpt (ε := Empty) none).run = some (.ok false)
#guard (isArrOpt (ε := Empty) (some [])).run = some (.ok true)
#guard (isArrOpt (ε := Empty) (some [n 2])).run = some (.ok true)
#guard (missing (ε := Empty) none).run = some (.ok true)
#guard (missing (ε := Empty) (some (n 0))).run = some (.ok false)
#guard (nulled (ε := Empty) none).run = some (.ok true)
#guard (nulled (ε := Empty) (some (s ""))).run = some (.ok false)
-- 2. for…of over a string (code points: a surrogate pair is one, a lone surrogate is one) and over a Map.
#guard (countCodePoints (ε := Empty) (s "")).run = some (.ok (n 0))
#guard (countCodePoints (ε := Empty) (s "abc")).run = some (.ok (n 3))
#guard (countCodePoints (ε := Empty) (s "a😀b")).run = some (.ok (n 12))
#guard (countCodePoints (ε := Empty) (u #[0xD800])).run = some (.ok (n 1))
#guard (countCodePoints (ε := Empty) (u #[0xDC00, 0xD800])).run = some (.ok (n 2))
#guard (countCodePoints (ε := Empty) (u #[0xD83D, 0xD83D, 0xDE00])).run = some (.ok (n 11))
#guard (countCodePoints (ε := Empty) (s "😀😀")).run = some (.ok (n 20))
-- a high surrogate pairs only with a low one after it, a low one only with a high one before it
#guard (countCodePoints (ε := Empty) (u #[0xD800, 0xD800])).run = some (.ok (n 2))
#guard (countCodePoints (ε := Empty) (u #[0x61, 0xDC00])).run = some (.ok (n 2))
-- the surrogate range bounds: D800 and DBFF are high, DC00 and DFFF low; D7FF is not high, E000 not low
#guard (countCodePoints (ε := Empty) (u #[0xD800, 0xDC00])).run = some (.ok (n 10))
#guard (countCodePoints (ε := Empty) (u #[0xDBFF, 0xDFFF])).run = some (.ok (n 10))
#guard (countCodePoints (ε := Empty) (u #[0xD7FF, 0xDC00])).run = some (.ok (n 2))
#guard (countCodePoints (ε := Empty) (u #[0xDBFF, 0xE000])).run = some (.ok (n 2))
#guard (joinCodePoints (ε := Empty) (s "")).run = some (.ok (s ""))
#guard (joinCodePoints (ε := Empty) (s "ab")).run = some (.ok (s "[a][b]"))
#guard (joinCodePoints (ε := Empty) (s "a😀")).run = some (.ok (s "[a][😀]"))
#guard (sumMap (ε := Empty) (smap [])).run = some (.ok (n 0))
#guard (sumMap (ε := Empty) (smap [("a", 1), ("bc", 2)])).run = some (.ok (n 6))
#guard (sumMap (ε := Empty) (smap [("a", 1), ("a", 5)])).run = some (.ok (n 6))
#guard (valuesInOrder (ε := Empty) (nmap [(2, "x"), (1, "y"), (3, "z")])).run = some (.ok (s "xyz"))
#guard (valuesInOrder (ε := Empty) (nmap [(1, "a"), (-1, "b"), (2, "c")])).run = some (.ok (s "a"))
#guard (valuesInOrder (ε := Empty) (nmap [(1, "a"), (2, "b"), (1, "c")])).run = some (.ok (s "cb"))
-- 3. let x: T; written on every path before any read.
#guard (pick (ε := Empty) true).run = some (.ok (n 1))
#guard (pick (ε := Empty) false).run = some (.ok (n 2))
#guard (sign (ε := Empty) (n 3)).run = some (.ok (s "pos"))
#guard (sign (ε := Empty) (n (-2))).run = some (.ok (s "neg"))
#guard (sign (ε := Empty) (n 0)).run = some (.ok (s "zero"))
#guard (lateWrite (ε := Empty) []).run = some (.ok (n 0))
#guard (lateWrite (ε := Empty) [n 2, n 3]).run = some (.ok (n 6))
#guard (pickBig (ε := Empty) true 1 2).run = some (.ok 1)
#guard (pickBig (ε := Empty) false 1 2).run = some (.ok 2)
#guard (litWrite (ε := Empty) true).run = some (.ok (s "a"))
#guard (litWrite (ε := Empty) false).run = some (.ok (s "b"))
`

const probe = (mod: TsirModule, guards: string): string => `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${guards}`

describe("narrowed translator refusals (T-P2-36)", () => {
  it("emits each construct the fixture uses, with no refusal", async () => {
    const mod = withTypeTests(await fixture())
    const body = moduleText(mod).join("\n")
    expect(body).not.toContain("TSL-E")
    expect(body).toMatch(/def isArrStr [^\n]*\n\s*do\n\s*return false/)
    expect(body).toMatch(/def isArrOpt [^\n]*\n\s*do\n\s*return \(!\(xs\)\.isNone\)/)
    expect(body).toMatch(/def missing [^\n]*\n\s*do\n\s*return \(x\)\.isNone/)
    expect(body).toContain("_root_.List.foldr")
    expect(body).toContain("(TsLean.JsMap.entriesOf m)")
    expect(body).toContain("let mut n : TsLean.JsNum := (TsLean.JsNum.int 0)")
    expect(body).toContain("let mut n : Int := (0 : Int)")
    expect(body).toMatch(/def litWrite [^\n]*\n\s*do\n\s*let mut r : [^\n]* := /)
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 400000 }, async () => {
    const mod = withTypeTests(await fixture())
    const result = await lean(probe(mod, GUARDS))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node fails (the probe checks values)", { timeout: 400000 }, async () => {
    const mod = withTypeTests(await fixture())
    const wrong = `#guard (countCodePoints (ε := Empty) (s "a😀b")).run = some (.ok (n 4))\n`
    const result = await lean(probe(mod, wrong))
    expectRejected(result, FALSE_GUARD)
  })
})
