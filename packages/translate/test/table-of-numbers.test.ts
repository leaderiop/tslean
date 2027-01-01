import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { below } from "../../../tests/support/random.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { NUM, PATH, add, arrayOf, arrayT, call, constOf, field, fnOf, libCall, lit, logic, option, ret } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { moduleOf } from "./support/translate-one.ts"
import { ENDS, endGuard } from "./support/value-printer.ts"

/** T-P6-818: a table whose keys are whole numbers is sorted once instead of comparing every pair, and stays the table that Node makes. A table with another
 * number in it, -0 included, is made as before, and fails as before where it compares two fractions. */

const random = below(818)
const KEYS = [0, 1, -1, 2, -2, 10, 9007199254740991, -9007199254740991, 1e21, -0, NaN, Infinity, -Infinity, 0.5]
const TABLES: readonly (readonly number[])[] = [
  [], [0], [-0], [0, -0], [-0, 0], [NaN], [NaN, NaN], [0.5], [0.5, 1], [0.5, 0.5], [0.5, 0.25], [1, 1], [2, 1], [1, 2, 1], [1, 1, 2], [-1, 1], [Infinity, -Infinity, Infinity], [1, 2, NaN, 2, NaN],
  // Whole numbers alone, and then a few of any kind.
  ...Array.from({ length: 80 }, (_, i) => Array.from({ length: 1 + (i % 12) }, () => random(24) - 12)),
  ...Array.from({ length: 80 }, (_, i) => Array.from({ length: 1 + (i % 8) }, () => KEYS[random(KEYS.length)]!)),
]
/** The index that each key had, so that a key that comes twice has two values. */
const pairsOf = (keys: readonly number[]): readonly (readonly [number, number])[] => keys.map((k, i) => [k, i])
const listOf = (items: readonly string[]): string => `[${items.join(", ")}]`
const pairsTerm = (pairs: readonly (readonly [number, number])[], of = ""): string => listOf(pairs.map(([k, v]) => `(${of}${scalarTerm(k)}, ${scalarTerm(v)})`))

const SETS = { k: "set", elem: NUM } as TsirType
const MAPS = { k: "map", key: NUM, value: NUM } as TsirType
const PAIR = { k: "tuple", elems: [NUM, NUM] } as unknown as TsirType
const as = (e: TsirExpr, type: TsirType): TsirExpr => ({ ...e, type }) as TsirExpr
const setOf = (keys: readonly number[]): TsirExpr => as(libCall("Set.new:array", null, as(arrayOf(...keys.map((k) => lit(k))), arrayT(NUM))), SETS)
const mapOf = (keys: readonly number[]): TsirExpr => as(libCall("Map.new:entries", null, as(arrayOf(...pairsOf(keys).map(([k, v]) => as(arrayOf(lit(k), lit(v)), PAIR))), arrayT(PAIR))), MAPS)
const valueAt = (keys: readonly number[], k: number): TsirExpr => add(as(logic("nullish", as(libCall("Map.get", mapOf(keys), lit(k)), option(NUM)), lit(0)), NUM), lit(1))
const sizePlusOne = (table: TsirExpr): TsirExpr => add(field(table, "size"), lit(1))
const refused = (mod: TsirModule): readonly string[] => [...translate([mod]).declarations.values()].flatMap((o) => (o.status === "refused" ? [`${o.id.split("#")[1]} ${o.code}`] : []))

describe("a table of numbers (T-P6-818)", () => {
  it("is the table that Node makes, and fails where two fractions are compared", { timeout: 600_000 }, async () => {
    const guards = TABLES.flatMap((keys) => {
      const pairs = pairsOf(keys)
      const fractions = keys.filter((k) => Number.isFinite(k) && !Number.isInteger(k))
      const made = (form: string, entries: string): string => endGuard(form, fractions.length > 1 ? ENDS.modelFails("nonIntegral") : ENDS.value(`v.entries == ${entries}`))
      return [
        made(`JsSet.ofNumbersM (ε := Empty) ${listOf(keys.map(scalarTerm))}`, listOf([...new Set(keys)].map((k) => `.num ${scalarTerm(k)}`))),
        made(`JsMap.ofNumbersM (ε := Empty) (α := JsNum) ${pairsTerm(pairs)}`, pairsTerm([...new Map(pairs)], ".num ")),
      ]
    })
    const axioms = ["#print axioms JsSet.ofNumbersM_eq", "#print axioms JsMap.ofNumbersM_eq", "#print axioms JsSet.addM_eq"]
    // T-P6-820: by `rfl` alone, so only the step that decides first is it. An undecided set gives the same values, and takes the square of its length for them.
    const decides = "example (s : JsSet) (k : JsKey) : s.addM (ε := Empty) k = (do let present ← s.hasM k; if present then pure s else pure ⟨s.entries ++ [k.canonical]⟩) := rfl"
    const outcome = await lean(["import TsLean", "open TsLean", ...guards, decides, ...axioms].join("\n"), { name: "TablesOfNumbers" })
    expect(outcome.output.split("\n").filter((line) => line.includes("error")).slice(0, 5)).toEqual([])
    expect(outcome.status).toBe(0)
    expect([...outcome.output.matchAll(/'TsLean\.(\w+\.\w+)' depends on axioms: \[([^\]]*)\]/g)].map(([, name, used]) => [name, used])).toEqual([["JsSet.ofNumbersM_eq", "propext, Quot.sound"], ["JsMap.ofNumbersM_eq", "propext, Quot.sound"], ["JsSet.addM_eq", "propext, Quot.sound"]])
  })

  it("of 1000 whole numbers is accepted by the budget and by Lean; with another number among 200, or one twice, it is as dear as before", { timeout: 600_000 }, async () => {
    const numbers = [...new Set(Array.from({ length: 1100 }, () => random(2_000_000) - 1_000_000))].slice(0, 1000)
    const some = numbers.slice(0, 200)
    const mod = moduleOf(PATH, {
      constants: [
        constOf("SET", sizePlusOne(setOf(numbers))), constOf("SORTED", sizePlusOne(setOf(numbers.toSorted((a, b) => a - b)))), constOf("LAST", valueAt(numbers.slice(0, 500), numbers[499]!)),
        constOf("SMALL_TWICE", valueAt([...some.slice(0, 60), some[7]!], some[7]!)), constOf("SMALL_ZERO", sizePlusOne(setOf([0, ...some.slice(0, 60), -0]))),
        // One number again and again: a set that is decided before the next number, or this takes the square of their count (T-P6-820).
        constOf("SAME", sizePlusOne(setOf(Array.from({ length: 2000 }, () => 1000)))),
        ...[some[0]!, -0, NaN, Infinity, 0.5].map((k, i) => constOf(`OTHER${i}`, sizePlusOne(setOf([...some, k])))),
      ],
    })
    expect(refused(mod)).toEqual([0, 1, 2, 3, 4].map((i) => `OTHER${i} TSL-E502`))
    const values: Readonly<Record<string, number>> = { SET: 1001, SORTED: 1001, LAST: 500, SAME: 2, SMALL_TWICE: 61, SMALL_ZERO: new Set([0, ...some.slice(0, 60)]).size + 1 }
    const guards = Object.entries(values).map(([name, value]) => `#guard ${name} == ${scalarTerm(value)}`)
    const outcome = await lean([HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name: "TableOf1000", limit: true })
    expect(outcome.output.split("\n").filter((line) => line.includes("error")).slice(0, 5)).toEqual([])
    expect(outcome.status).toBe(0)
  })

  it("has its form in a constant alone: a function keeps the one that its proofs speak of, and its count", () => {
    const numbers = Array.from({ length: 200 }, (_, i) => i)
    const text = (parts: Parameters<typeof moduleOf>[1]): string => Object.values(translate([moduleOf(PATH, parts)]).files).join("\n")
    const made = (keys: readonly number[], table = setOf) => ({ functions: [fnOf("made", [ret(field(table(keys), "size"))])], constants: [constOf("CALLED", add(call("made"), lit(1)))] })
    for (const [table, plain, form] of [[setOf, "JsSet.ofValuesM", "JsSet.ofNumbersM"], [mapOf, "JsMap.ofEntriesM", "JsMap.ofNumbersM"]] as const) {
      expect(text(made([1, 2], table))).toContain(`TsLean.${plain} `)
      expect(text(made([1, 2], table))).not.toContain("ofNumbersM")
      expect(text({ constants: [constOf("OWN", sizePlusOne(table([1, 2])))] })).toContain(`TsLean.${form} `)
      expect(refused(moduleOf(PATH, made(numbers, table)))).toEqual(["CALLED TSL-E502"])
      expect(refused(moduleOf(PATH, { constants: [constOf("OWN", sizePlusOne(table(numbers)))] }))).toEqual([])
    }
  })
})
