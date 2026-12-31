import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { builtinRef, builtinRow, selectForm } from "@ts-lean/tsir/builtins"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { runConstant } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { BOOL, NUM, PATH, STR, arrayOf, constOf, fails, libCall, lit, outcome } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { numberTerm as N, stringTerm as S } from "./support/scalar-terms.ts"
import { moduleOf as moduleWith } from "./support/translate-one.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-328: `Number.parseInt` and `Number.parseFloat` are the global functions (ECMA-262 §21.1.2.12, §21.1.2.13) and take
 * their forms; `Number.isSafeInteger` is a form over a plain number; `Map#has` is the form `Map.has` over `TsLean.JsMap.has`, `hasM` over number keys. The expected values are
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
/** The Lean term of a value that Node gives `fn` as its parameter `at`. */
const given = (mod: TsirModule, fn: string, at: number, value: unknown): string => leanTerm(value, functionOf(mod, fn).params[at]!.type, mod)
const functionOf = (mod: TsirModule, name: string) => mod.functions.find((f) => f.name === name)!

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
    expect(of("safe")).toContain("return (TsLean.JsNum.isSafeInteger x)")
    expect(of("hasStr")).toContain("return (TsLean.JsMap.has m (TsLean.JsKey.str k))")
    expect(of("hasColor")).toContain("TsLean.JsMap.has m (TsLean.JsKey.str k)")
    expect(of("hasBool")).toContain("return (TsLean.JsMap.has m (TsLean.JsKey.bool k))")
    expect(of("hasNum")).toContain("TsLean.JsMap.hasM m (TsLean.JsKey.num k)")
  })

  it("answers as Node does (real Lean)", { timeout: 600000 }, async () => {
    const js = await node()
    const mod = await fixture()
    const guards: string[] = []
    for (const s of TEXTS) {
      guards.push(guard(`decimal ${S(s)}`, num(js["decimal"]!(s))))
      guards.push(guard(`hexadecimal ${S(s)}`, num(js["hexadecimal"]!(s))))
      guards.push(guard(`floating ${S(s)}`, num(js["floating"]!(s))))
      for (const r of RADIXES) guards.push(guard(`inRadix ${S(s)} ${N(r)}`, num(js["inRadix"]!(s, r))))
    }
    // A radix with a fraction has lost its value in the model: it fails.
    guards.push(guard(`inRadix ${S("11")} (.frac .oneHalf)`, "some (.error (.model .nonIntegral))"))

    // The model's own number beyond the bound is one it can hold, and `false` as in Node.
    for (const x of [2 ** 53 - 1, 2 ** 53, -(2 ** 53 - 1), -(2 ** 53), 0, -0, 7, NaN, Infinity, -Infinity, 1.5]) guards.push(guard(`safe ${x === 1.5 ? "(.frac .oneHalf)" : N(x)}`, bool(js["safe"]!(x))))

    const strs = new Map([["a", 1], ["", 2], ["__proto__", 3]])
    for (const k of ["a", "", "b", "A", "__proto__", "constructor"]) {
      guards.push(guard(`hasStr ${given(mod, "hasStr", 0, strs)} ${S(k)}`, bool(js["hasStr"]!(strs, k))))
      guards.push(guard(`chained ${given(mod, "chained", 0, { m: strs })} ${S(k)}`, `some (.ok (some ${String(js["chained"]!({ m: strs }, k))}))`))
      guards.push(guard(`setThenHas ${S(k)} ${N(1)}`, bool(js["setThenHas"]!(k, 1))))
      guards.push(guard(`copiedThenHas ${given(mod, "copiedThenHas", 0, strs)} ${S(k)} ${N(1)}`, bool(js["copiedThenHas"]!(strs, k, 1))))
    }
    expect(js["chained"]!(undefined, "a")).toBeUndefined()
    guards.push(guard(`chained ${given(mod, "chained", 0, undefined)} ${S("a")}`, "some (.ok none)"))
    for (const nums of [new Map([[0, "z"], [NaN, "n"], [2, "t"]]), new Map([[-0, "z"]]), new Map([[Infinity, "i"]]), new Map<number, string>()]) {
      for (const k of [0, -0, NaN, 2, 3, Infinity, -Infinity]) guards.push(guard(`hasNum ${given(mod, "hasNum", 0, nums)} ${N(k)}`, bool(js["hasNum"]!(nums, k))))
    }
    for (const k of [true, false]) guards.push(guard(`hasBool ${given(mod, "hasBool", 0, new Map([[true, 4]]))} ${String(k)}`, bool(js["hasBool"]!(new Map([[true, 4]]), k))))
    for (const k of ["red", "blue"]) guards.push(guard(`hasColor ${given(mod, "hasColor", 0, new Map([["red", 5]]))} ${S(k)}`, bool(js["hasColor"]!(new Map([["red", 5]]), k))))
    for (const [name, absent] of [["hasMaybe", undefined], ["hasNullable", null]] as const) {
      const m = new Map<string, number | undefined | null>([["a", absent], ["b", 2]])
      expect(js[name]!(m, "a")).toBe(true)
      for (const k of ["a", "b", "c"]) guards.push(guard(`${name} ${given(mod, name, 0, m)} ${S(k)}`, bool(js[name]!(m, k))))
    }
    const words = ["b", "a", "b"]
    guards.push(guard(`firsts ${given(mod, "firsts", 0, words)}`, `some (.ok ${leanTerm(js["firsts"]!(words), functionOf(mod, "firsts").result, mod)})`))
    // Two keys with a fraction cannot be told apart in the model: it fails. One that is compared with none answers.
    guards.push(guard(`hasNum ⟨[(.num (.frac .oneHalf), ${S("h")})]⟩ (.frac .oneHalf)`, "some (.error (.model .nonIntegral))"))
    guards.push(guard(`hasNum ⟨[(.num (.frac .oneHalf), ${S("h")})]⟩ ${N(1)}`, "some (.ok false)"))

    const result = await lean(program(mod, guards))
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

  it("a module constant is Node's value in Lean, or refused where its run leaves the model (real Lean)", { timeout: 600000 }, async () => {
    const dir = `${DIR}/constants`
    const rel = `${dir}/input.ts`
    const mod = await moduleOf(dir, "extracted")
    const js = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, unknown>
    const translated = translate([mod])
    const shown = mod.constants.filter((c) => c.name in js)
    const refused = shown.filter((c) => translated.declarations.get(`v:${rel}#${c.name}`)!.status === "refused")
    expect(refused.map((c) => c.name)).toEqual(["halfAmongHalves", "unsafe"])
    for (const c of refused) expect(translated.declarations.get(`v:${rel}#${c.name}`)).toMatchObject({ code: "TSL-E502" })
    const emitted = shown.filter((c) => !refused.includes(c))
    expect(emitted).toHaveLength(15)
    // The reference run computes Node's value, and so does Lean.
    const index = indexProgram([mod])
    const guards = emitted.map(({ name }) => (typeof js[name] === "boolean" ? `#guard (${name} == ${String(js[name])})` : `#guard decide (${name} = ${N(js[name] as number)})`))
    for (const c of emitted) expect(runConstant(c, index).value, c.name).toEqual(typeof js[c.name] === "boolean" ? js[c.name] : { k: "int", v: BigInt(js[c.name] as number) })
    const lines = translated.files[translated.modules.get(rel)!.file]!.split("\n")
    const body = lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).join("\n")
    const result = await lean(`${HEADER([mod])}\n${body}\nopen ${namespacePrefix(rel, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a key that is an object, or of two kinds, and an argument that is no number, get no model", async () => {
    const { program: { modules }, outcomes } = await recorded(`${DIR}/kept/tsconfig.json`)
    expect(JSON.stringify(modules)).not.toMatch(/"(Map.has|Number.isSafeInteger)"/)
    expect(outcomes.filter((o) => o.decl.startsWith("v:")).map((o) => o.decl.split("#")[1])).toEqual(["safeUnknown", "safeText", "hasUser", "hasEither"])
  })
})

describe("the forms and their reference rows (T-P6-328)", () => {
  /** The form a call takes, or why it takes none. */
  const judged = (id: string, receiver: TsirType | null, ...args: TsirType[]): string => {
    const answer = selectForm(builtinRow(builtinRef(`lib:es/${id}`)!), { receiver, args, result: BOOL }, { resolve: (t) => (t.k === "ref" ? NAMED : t) })
    return answer.k === "form" ? answer.form.id : answer.reason
  }
  const map = (key: TsirType, value: TsirType = NUM): TsirType => ({ k: "map", key, value }) as TsirType
  const NAMED = map(STR)
  const ref = { k: "ref", decl: "d:Named", args: [] } as unknown as TsirType

  it("a member of `Number` that is a global function takes its form", () => {
    expect(judged("NumberConstructor#parseInt", null, STR)).toBe("globalThis.parseInt")
    expect(judged("NumberConstructor#parseInt", null, STR, NUM)).toBe("globalThis.parseInt")
    expect(judged("NumberConstructor#parseInt", null, NUM)).toBe("a `parseInt` argument that is not a string")
    expect(judged("NumberConstructor#parseFloat", null, STR)).toBe("globalThis.parseFloat")
    expect(judged("NumberConstructor#parseFloat", null, NUM)).toBe("a `parseFloat` argument that is not a string")
  })

  it("`Number.isSafeInteger` takes one plain number", () => {
    expect(judged("NumberConstructor#isSafeInteger", null, NUM)).toBe("Number.isSafeInteger")
    expect(judged("NumberConstructor#isSafeInteger", null, STR)).toBe("a `Number.isSafeInteger` argument that is not a plain number")
    expect(judged("NumberConstructor#isSafeInteger", null)).toBe("Number.isSafeInteger expects 1 argument(s)")
    expect(judged("NumberConstructor#isSafeInteger", null, NUM, NUM)).toBe("Number.isSafeInteger expects 1 argument(s)")
  })

  it("`Map#has` takes a key of the kind of the map's, whatever the values are", () => {
    const other = "a `Map.prototype.has` argument of another kind than the key type"
    for (const owner of ["Map", "ReadonlyMap"]) for (const key of [STR, NUM, BOOL]) expect(judged(`${owner}#prototype.has`, map(key), key), owner).toBe("Map.has")
    expect(judged("Map#prototype.has", map(STR, { k: "option", some: NUM, none: "both" } as TsirType), STR)).toBe("Map.has")
    expect(judged("Map#prototype.has", ref, STR)).toBe("Map.has")
    expect(judged("Map#prototype.has", map({ k: "lit", value: "a" }), STR)).toBe("Map.has")
    expect(judged("Map#prototype.has", map(STR), NUM)).toBe(other)
    expect(judged("Map#prototype.has", map(STR), { k: "option", some: STR, none: "undef" } as TsirType)).toBe(other)
    expect(judged("Map#prototype.has", map(ref), ref)).toBe("a `Map.prototype.has` over a key type that is not string, number or boolean")
    expect(judged("Map#prototype.has", null, STR)).toBe("the receiver is not a map value")
    expect(judged("Map#prototype.has", { k: "set", elem: STR } as TsirType, STR)).toBe("the receiver is not a map value")
    expect(judged("Map#prototype.has", map(STR))).toBe("Map.has expects 1 argument(s)")
  })

  const bool = (e: TsirExpr): TsirExpr => ({ ...e, type: BOOL }) as TsirExpr
  const mapOf = (...keys: (string | number | boolean)[]): TsirExpr => libCall("Map.new:entries", null, arrayOf(...keys.map((k) => arrayOf(lit(k), lit(1)))))
  const setOf = (...keys: (string | number | boolean)[]): TsirExpr => libCall("Set.new:array", null, arrayOf(...keys.map((k) => lit(k))))

  it("the reference run finds a key as `JsKey` compares it", () => {
    const has = (m: TsirExpr, k: TsirExpr): string => outcome(bool(libCall("Map.has", m, k)))
    expect(has(mapOf("a", "b"), lit("b"))).toBe("true")
    expect(has(mapOf("a", "b"), lit("c"))).toBe("false")
    expect(has(mapOf(1), lit("1"))).toBe("false")
    expect(has(mapOf(NaN), lit(NaN))).toBe("true")
    expect(has(mapOf(0), lit(-0))).toBe("true")
    expect(has(mapOf(true), lit(false))).toBe("false")
    const fraction = "<a non-integral number>"
    expect(has(mapOf(0.5), lit(0.5))).toBe(fails(`\`${fraction} === ${fraction}\``, "nonIntegral", false))
    expect(has(setOf("a"), lit("a"))).toBe("undecided: `has` on a value that is not a map")
  })

  it("the reference run counts for `Map#has` what the kernel spends on the same `Set#has`", () => {
    const spent = (held: TsirExpr, form: "Map.has" | "Set.has", key: string | number | boolean): readonly [number, number] => {
      const cost = (value: TsirExpr): { work: number; depth: number } => {
        const c = constOf("C", value)
        const { verdict } = runConstant(c, indexProgram([moduleWith(PATH, { constants: [c] })]))
        if (verdict.k !== "completes") throw new Error(`${verdict.k}: ${verdict.why}`)
        return verdict
      }
      const [whole, alone] = [cost(bool(libCall(form, held, lit(key)))), cost(held)]
      return [whole.work - alone.work, whole.depth - alone.depth]
    }
    for (const keys of [["ab", "abc", "b"], [1, 2, 3], [true, false]]) {
      for (const key of keys) expect(spent(mapOf(...keys), "Map.has", key), String(key)).toEqual(spent(setOf(...keys), "Set.has", key))
    }
  })

  it("the reference run judges the bound of a safe integer", () => {
    const safe = (x: number): string => outcome(bool(libCall("Number.isSafeInteger", null, lit(x))))
    for (const x of [2 ** 53 - 1, 2 ** 53, -(2 ** 53 - 1), -(2 ** 53), 0, -0, NaN, Infinity, -Infinity, 1.5]) expect(safe(x), String(x)).toBe(String(Number.isSafeInteger(x)))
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
