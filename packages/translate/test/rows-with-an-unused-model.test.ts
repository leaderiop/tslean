import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { numberTerm as N, stringTerm as S } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P6-328: `Number.parseInt` and `Number.parseFloat` are the global functions (ECMA-262 §21.1.2.12, §21.1.2.13) and take
 * their forms; `Map#has` is the form `Map.has` over `TsLean.JsMap.has`, `hasM` over number keys. The expected values are
 * what Node computes, by running the fixture. */

const DIR = "packages/translate/test/fixtures/rows-with-an-unused-model"
const REL = `${DIR}/input.ts`

async function moduleOf(dir: string, status: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${dir}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${dir}/input.ts#`)).map((o) => o.status)).toSatisfy((all: string[]) => all.length > 0 && all.every((s) => s === status))
  return program.modules.find((m) => m.path === `${dir}/input.ts`) as TsirModule
}
const fixture = (): Promise<TsirModule> => moduleOf(DIR, "extracted")

const program = (mod: TsirModule, lines: readonly string[]): string => [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...lines].join("\n")

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

/** What the model answers for a number of Node: a whole number that is not safe fails it, and so says nothing false. */
const num = (v: unknown): string => (Number.isInteger(v) && !Number.isSafeInteger(v) ? "some (.error (.model .unsafeNumber))" : `some (.ok ${N(v as number)})`)
const bool = (v: unknown): string => `some (.ok ${String(v)})`
const guard = (call: string, expected: string): string => `#guard (${call.replace(" ", " (ε := Empty) ")}).run = ${expected}`
const map = <K, V>(key: (k: K) => string, value: (v: V) => string) => (m: ReadonlyMap<K, V>): string => `⟨[${[...m].map(([k, v]) => `(${key(k)}, ${value(v)})`).join(", ")}]⟩`
const strKey = (k: string): string => `.str ${S(k)}`
const numKey = (k: number): string => `.num ${N(k)}`
const boolKey = (k: boolean): string => `.bool ${String(k)}`
const option = (v: number | undefined | null): string => (v == null ? "none" : `(some ${N(v)})`)

const TEXTS = ["", " ", "42", "  12abc", "\t\n7", "\u00a08", "0x", "0x1f", "0X1F", "-0x1f", "-0", "+5", "-", "+-3", "1e3", "Infinity", "-Infinity", "NaN", "1.5", ".5", "-.5", "1_000", "010", "0b11", "zz", "9007199254740991", "9007199254740993", "\u{1F600}"]
const RADIXES = [0, -0, 1, 2, 10, 16, 36, 37, -16, NaN, Infinity, -Infinity, 4294967312]

describe("rows that had a model and no form (T-P6-328)", () => {
  it("emits the library's definitions and no external", async () => {
    const mod = await fixture()
    expect(collectExternalSignatures([mod])).toEqual([])
    const text = moduleText(mod).join("\n")
    const of = (name: string): string => text.slice(text.indexOf(`def ${name} `)).split("\ndef ")[0]!
    expect(of("decimal")).toContain("TsLean.JsNum.parseInt s none")
    expect(of("inRadix")).toContain("TsLean.JsNum.parseInt s (some radix)")
    expect(of("floating")).toContain("TsLean.JsNum.parseFloat s")
    expect(of("hasStr")).toContain("return (TsLean.JsMap.has m (TsLean.JsKey.str k))")
    expect(of("hasColor")).toContain("TsLean.JsMap.has m (TsLean.JsKey.str k)")
    expect(of("hasBool")).toContain("return (TsLean.JsMap.has m (TsLean.JsKey.bool k))")
    expect(of("hasNum")).toContain("TsLean.JsMap.hasM m (TsLean.JsKey.num k)")
  })

  it("answers as Node does (real Lean)", { timeout: 600000 }, async () => {
    const js = await node()
    const guards: string[] = []
    for (const s of TEXTS) {
      guards.push(guard(`decimal ${S(s)}`, num(js["decimal"]!(s))))
      guards.push(guard(`hexadecimal ${S(s)}`, num(js["hexadecimal"]!(s))))
      guards.push(guard(`floating ${S(s)}`, num(js["floating"]!(s))))
      for (const r of RADIXES) guards.push(guard(`inRadix ${S(s)} ${N(r)}`, num(js["inRadix"]!(s, r))))
    }
    // A radix with a fraction has lost its value in the model: it fails.
    guards.push(guard(`inRadix ${S("11")} (.frac .oneHalf)`, "some (.error (.model .nonIntegral))"))

    const strs = new Map([["a", 1], ["", 2], ["__proto__", 3]])
    for (const k of ["a", "", "b", "A", "__proto__", "constructor"]) {
      guards.push(guard(`hasStr ${map(strKey, N)(strs)} ${S(k)}`, bool(js["hasStr"]!(strs, k))))
      guards.push(guard(`chained (some ⟨${map(strKey, N)(strs)}⟩) ${S(k)}`, `some (.ok (some ${String(js["chained"]!({ m: strs }, k))}))`))
      guards.push(guard(`setThenHas ${S(k)} ${N(1)}`, bool(js["setThenHas"]!(k, 1))))
      guards.push(guard(`copiedThenHas ${map(strKey, N)(strs)} ${S(k)} ${N(1)}`, bool(js["copiedThenHas"]!(strs, k, 1))))
    }
    expect(js["chained"]!(undefined, "a")).toBeUndefined()
    guards.push(guard(`chained none ${S("a")}`, "some (.ok none)"))
    for (const nums of [new Map([[0, "z"], [NaN, "n"], [2, "t"]]), new Map([[-0, "z"]]), new Map([[Infinity, "i"]]), new Map<number, string>()]) {
      for (const k of [0, -0, NaN, 2, 3, Infinity, -Infinity]) guards.push(guard(`hasNum ${map(numKey, S)(nums)} ${N(k)}`, bool(js["hasNum"]!(nums, k))))
    }
    for (const k of [true, false]) guards.push(guard(`hasBool ${map(boolKey, N)(new Map([[true, 4]]))} ${String(k)}`, bool(js["hasBool"]!(new Map([[true, 4]]), k))))
    for (const k of ["red", "blue"]) guards.push(guard(`hasColor ${map(strKey, N)(new Map([["red", 5]]))} ${S(k)}`, bool(js["hasColor"]!(new Map([["red", 5]]), k))))
    for (const [name, absent] of [["hasMaybe", undefined], ["hasNullable", null]] as const) {
      const m = new Map<string, number | undefined | null>([["a", absent], ["b", 2]])
      expect(js[name]!(m, "a")).toBe(true)
      for (const k of ["a", "b", "c"]) guards.push(guard(`${name} ${map(strKey, option)(m)} ${S(k)}`, bool(js[name]!(m, k))))
    }
    const words = ["b", "a", "b"]
    guards.push(guard(`firsts [${words.map(S).join(", ")}]`, `some (.ok ${map(strKey, N)(js["firsts"]!(words) as Map<string, number>)})`))
    // Two keys with a fraction cannot be told apart in the model: it fails. One that is compared with none answers.
    guards.push(guard(`hasNum ⟨[(.num (.frac .oneHalf), ${S("h")})]⟩ (.frac .oneHalf)`, "some (.error (.model .nonIntegral))"))
    guards.push(guard(`hasNum ⟨[(.num (.frac .oneHalf), ${S("h")})]⟩ ${N(1)}`, "some (.ok false)"))

    const result = await lean(program(await fixture(), guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a key that was set is there, proved for every key, value and map (real Lean)", { timeout: 600000 }, async () => {
    const result = await lean(program(await fixture(), THEOREMS))
    expect(result.output).not.toMatch(/error|sorry/)
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node fails", { timeout: 600000 }, async () => {
    expectRejected(await lean(program(await fixture(), [guard(`hasMaybe ⟨[(.str ${S("a")}, none)]⟩ ${S("a")}`, "some (.ok false)")])), FALSE_GUARD)
  })

  it("a key that is an object, or of two kinds, gets no model", async () => {
    const { program: { modules }, outcomes } = await recorded(`${DIR}/kept/tsconfig.json`)
    expect(JSON.stringify(modules)).not.toContain('"Map.has"')
    expect(outcomes.filter((o) => o.decl.startsWith("v:")).map((o) => o.decl.split("#")[1])).toEqual(["hasUser", "hasEither"])
  })
})

const THEOREMS = [
  "theorem has_set {α : Type} (m : JsMap α) (k : JsString) (v : α) : (m.set (.str k) v).has (.str k) = true := by",
  "  unfold JsMap.set",
  "  split",
  "  next h =>",
  "    obtain ⟨p, hp, hk⟩ := List.any_eq_true.mp h",
  "    exact List.any_eq_true.mpr ⟨(p.1, v), List.mem_map.mpr ⟨p, hp, by simp [hk]⟩, hk⟩",
  "  next => simp [JsMap.has, JsKey.canonical, JsKey.sameValueZero]",
  "theorem set_then_has {ε : Type} (k : JsString) (v : JsNum) : (setThenHas (ε := ε) k v).run = some (.ok true) := by",
  "  simp [setThenHas, has_set]",
  "theorem copied_then_has {ε : Type} (m : JsMap JsNum) (k : JsString) (v : JsNum) : (copiedThenHas (ε := ε) m k v).run = some (.ok true) := by",
  "  simp [copiedThenHas, has_set]",
]
