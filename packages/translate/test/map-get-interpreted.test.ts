import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { BIND_COST, ELEMENT_COST, FRAME_COST } from "../src/model-run.ts"
import { arrayOf, body, fails, letOf, libCall, lit, local, one, outcome, ret, undef } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { translateOne } from "./support/translate-one.ts"

/** T-P2-138: `Map#get` / `ReadonlyMap#get` is the library form `Map.get`: `TsLean.JsMap.get` over string and boolean keys,
 * the fallible `getM` over number keys (two erased `frac` keys cannot be told apart, T-P1-21), the key wrapped in the
 * `JsKey` the map's key type names. A stored `undefined` and an absent key are one JavaScript value: joined. Values that
 * may be `null` keep the opaque external. The expected values are what Node computes, by running the fixture. */

const DIR = "packages/translate/test/fixtures/map-get-interpreted"
const REL = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The module without `nullable`, whose opaque external belongs to no corpus `External.lean`. */
const interpreted = (mod: TsirModule): TsirModule => ({ ...mod, functions: mod.functions.filter((f) => f.name !== "nullable"), externals: [] })

function program(mod: TsirModule, guards: readonly string[]): string {
  return [
    HEADER([interpreted(mod)]),
    ...moduleText(interpreted(mod)),
    `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`,
    "def s (x : String) : JsString := JsString.ofUtf16 x",
    "def n (k : Int) : JsNum := JsNum.int k",
    ...guards,
  ].join("\n")
}

type Fn = (...args: unknown[]) => unknown
const S = (x: string): string => `(s ${JSON.stringify(x)})`
const N = (x: number): string => (Number.isNaN(x) ? "JsNum.nan" : x === Infinity ? "JsNum.posInf" : `(n (${Object.is(x, -0) ? 0 : x}))`)
const O = <T>(show: (x: T) => string) => (x: T | undefined): string => (x === undefined ? "none" : `(some ${show(x)})`)
const M = <K, V>(key: (k: K) => string, value: (v: V) => string) => (m: ReadonlyMap<K, V>): string => `⟨[${[...m].map(([k, v]) => `(${key(k)}, ${value(v)})`).join(", ")}]⟩`
const strKey = (k: string): string => `.str ${S(k)}`
const numKey = (k: number): string => `.num ${N(k)}`
const boolKey = (k: boolean): string => `.bool ${String(k)}`
const ok = (call: string, expected: string): string => `#guard (match (${call} : JsResult Empty _).run with | some (.ok v) => v == ${expected} | _ => false)`

describe("Map#get is a library row (T-P2-138)", () => {
  it("emits the pure row over string and boolean keys, the fallible one over number keys, joined over `V | undefined`", async () => {
    const body = moduleText(await fixture()).join("\n")
    const of = (name: string): string => body.slice(body.indexOf(`def ${name} `)).split("\ndef ")[0]!
    expect(of("getStr")).toContain("return (TsLean.JsMap.get m (TsLean.JsKey.str k))")
    expect(of("getBool")).toContain("return (TsLean.JsMap.get m (TsLean.JsKey.bool k))")
    expect(of("getColor")).toContain("return (TsLean.JsMap.get m (TsLean.JsKey.str k))")
    expect(of("getNum")).toMatch(/let (getM_\d+) ← TsLean\.JsMap\.getM m \(TsLean\.JsKey\.num k\)\n\s+return \1/)
    expect(of("maybeStr")).toContain("return _root_.Option.join (TsLean.JsMap.get m (TsLean.JsKey.str k))")
    expect(of("maybeNum")).toMatch(/let (getM_\d+) ← TsLean\.JsMap\.getM m \(TsLean\.JsKey\.num k\)\n\s+return _root_\.Option\.join \1/)
    expect(of("chainMaybe")).toMatch(/pure \(_root_\.Option\.join \(TsLean\.JsMap\.get v_\d+ \(TsLean\.JsKey\.str k\)\)\)/)
    expect(of("chainStr")).not.toContain("Option.join")
  })

  it("only the map of nullable values keeps the opaque external", async () => {
    const mod = await fixture()
    expect(collectExternalSignatures([mod]).map((sig) => sig.id)).toEqual(["x:es/ReadonlyMap#prototype.get"])
    expect(collectExternalSignatures([interpreted(mod)])).toEqual([])
    const nullable = moduleText({ ...mod, functions: mod.functions.filter((f) => f.name === "nullable") }).join("\n")
    expect(nullable).toContain("ext_es_ReadonlyMap_prototype_get_")
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards: string[] = []
    const strs = new Map([["a", 1], ["k", 2], ["", 3]])
    for (const k of ["a", "k", "", "zz"]) {
      guards.push(ok(`getStr ${M(strKey, N)(strs)} ${S(k)}`, O(N)(js["getStr"]!(strs, k) as number | undefined)))
      guards.push(ok(`orZero ${M(strKey, N)(strs)} ${S(k)}`, N(js["orZero"]!(strs, k) as number)))
      guards.push(ok(`chainStr (some ⟨${M(strKey, N)(strs)}⟩) ${S(k)}`, O(N)(js["chainStr"]!({ m: strs }, k) as number | undefined)))
      const maybe = new Map<string, number | undefined>([["a", undefined], ["k", 2]])
      guards.push(ok(`maybeStr ${M(strKey, O(N))(maybe)} ${S(k)}`, O(N)(js["maybeStr"]!(maybe, k) as number | undefined)))
      guards.push(ok(`chainMaybe (some ⟨${M(strKey, O(N))(maybe)}⟩) ${S(k)}`, O(N)(js["chainMaybe"]!({ m: maybe }, k) as number | undefined)))
      const rules = new Map([["a", { level: 7 }]])
      guards.push(ok(`level ${M(strKey, (r: { level: number }) => `⟨${N(r.level)}⟩`)(rules)} ${S(k)}`, O(N)(js["level"]!(rules, k) as number | undefined)))
    }
    guards.push(ok(`getLit ${M(strKey, N)(strs)}`, O(N)(js["getLit"]!(strs) as number | undefined)))
    guards.push(ok(`chainStr none ${S("a")}`, O(N)(js["chainStr"]!(undefined, "a") as number | undefined)))
    guards.push(ok(`chainNum none ${N(1)}`, O(N)(js["chainNum"]!(undefined, 1) as number | undefined)))
    for (const k of ["red", "blue"]) guards.push(ok(`getColor ${M(strKey, N)(new Map([["red", 5]]))} ${S(k)}`, O(N)(js["getColor"]!(new Map([["red", 5]]), k) as number | undefined)))
    for (const k of [true, false]) guards.push(ok(`getBool ${M(boolKey, N)(new Map([[true, 4]]))} ${String(k)}`, O(N)(js["getBool"]!(new Map([[true, 4]]), k) as number | undefined)))
    // SameValueZero: NaN is found, -0 is 0.
    const nums = new Map([[0, "zero"], [NaN, "nan"], [2, "two"]])
    for (const k of [0, -0, NaN, 2, 3, Infinity]) guards.push(ok(`getNum ${M(numKey, S)(nums)} ${N(k)}`, O(S)(js["getNum"]!(nums, k) as string | undefined)))
    const maybeNums = new Map<number, number | undefined>([[1, undefined], [2, 5]])
    for (const k of [1, 2, 3]) {
      guards.push(ok(`maybeNum ${M(numKey, O(N))(maybeNums)} ${N(k)}`, O(N)(js["maybeNum"]!(maybeNums, k) as number | undefined)))
      guards.push(ok(`chainNum (some ⟨${M(numKey, N)(new Map([[1, 10], [2, 20]]))}⟩) ${N(k)}`, O(N)(js["chainNum"]!({ m: new Map([[1, 10], [2, 20]]) }, k) as number | undefined)))
    }
    const words = ["b", "a", "b", "b"]
    const tally = js["tally"]!(words) as Map<string, number>
    expect([...tally]).toEqual([["b", 3], ["a", 1]])
    guards.push(ok(`tally [${words.map(S).join(", ")}]`, M(strKey, N)(tally)).replace("JsResult Empty", "JsResult TslValue"))
    // Two fractional keys cannot be told apart in the model: the call fails instead of answering; a hit before one does not.
    guards.push(`#guard (match (getNum ⟨[(.num .frac, ${S("half")})]⟩ .frac : JsResult Empty _).run with | some (.error (.model .nonIntegral)) => true | _ => false)`)
    guards.push(ok(`getNum ⟨[(.num .frac, ${S("half")})]⟩ ${N(1)}`, "none"))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBeGreaterThan(45)
  })

  it("control: a guard that contradicts Node fails (a stored `undefined` is not a present value)", { timeout: 600000 }, async () => {
    const wrong = ok(`maybeStr ⟨[(.str ${S("a")}, some ${N(1)})]⟩ ${S("a")}`, "none")
    expect((await lean(program(await fixture(), [wrong]))).status).not.toBe(0)
  })
})

describe("a map of options read by a hand-written Map.get (the form never selects it): refused, never a wrong value", () => {
  const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
  const opt = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none })
  const refusal = (value: TsirType): unknown => {
    const m = { k: "map", key: { k: "str" }, value } as TsirType
    const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span }) as unknown as TsirExpr
    const expr = { k: "libCall", model: "lib:es/Map#prototype.get", form: "Map.get", receiver: v("m", m), args: [v("k", { k: "str" })], type: opt({ k: "num" }), span } as unknown as TsirExpr
    return translateOne({ expr }, { params: { m, k: { k: "str" } } }).outcome
  }
  it.each([
    [opt({ k: "num" }, "null"), "over a map whose values are `T | null` has no emission"],
    [opt({ k: "num" }, "both"), "over a map whose values are `T | null | undefined` has no emission"],
    [opt(opt({ k: "num" })), "over a map whose values are options of options has a nested option type"],
  ])("%j", (value, detail) => {
    expect(refusal(value)).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining(detail) })
  })
})

describe("Map.get in the reference run (T-P2-138)", () => {
  const entries = (...pairs: (readonly [TsirExpr, TsirExpr])[]) => libCall("Map.new:entries", null, arrayOf(...pairs.map(([k, v]) => arrayOf(k, v))))
  const get = (map: TsirExpr, key: TsirExpr): string => outcome(libCall("Map.get", map, key))
  const map = entries([lit("a"), lit(1)], [lit("b"), undef()], [lit("c"), lit(3)])

  it("the value at the key, `undefined` for a stored `undefined` and an absent key", () => {
    expect(get(map, lit("a"))).toMatch(/ 1$/)
    expect(get(map, lit("b"))).toMatch(/ undefined$/)
    expect(get(map, lit("c"))).toMatch(/ 3$/)
    expect(get(map, lit("zz"))).toMatch(/ undefined$/)
    expect(get(entries([lit(NaN), lit(1)]), lit(NaN))).toMatch(/ 1$/)
    expect(get(entries([lit(1), lit(5)]), lit("1"))).toMatch(/ undefined$/)
  })

  it("two non-integral keys leave the model; a value that is not a map is undecided", () => {
    const NF = "<a non-integral number>"
    expect(get(entries([lit(0.5), lit(1)]), lit(0.5))).toBe(fails(`\`${NF} === ${NF}\``, "nonIntegral", false))
    expect(get(arrayOf(lit(1)), lit(1))).toBe("undecided: `get` on a value that is not a map")
  })

  it("charges ELEMENT_COST per entry it compares, up to the hit", () => {
    const number = { k: "num" } as const
    const lets = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => letOf(`p${i}`, one()))
    const read = (key: number): string =>
      body([letOf("m", entries([lit(1), lit(10)], [lit(2), lit(20)], [lit(3), lit(30)])), ...lets, ret(libCall("Map.get", local("m", { k: "map", key: number, value: number } as never), lit(key)))], number)
    const base = FRAME_COST + 10 * BIND_COST
    expect([1, 2, 3].map(read)).toEqual([`${base + ELEMENT_COST} 10`, `${base + 2 * ELEMENT_COST} 20`, `${base + 3 * ELEMENT_COST} 30`])
  })
})
