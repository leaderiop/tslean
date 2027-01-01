import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { below } from "../../../tests/support/random.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { NUM, PATH, STR, add, arrayOf, arrayT, call, constOf, field, fnOf, index, libCall, lit, logic, option, ret } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { scalarTerm, stringTerm } from "./support/scalar-terms.ts"
import { moduleOf } from "./support/translate-one.ts"

/** T-P6-814: a table whose keys are texts is sorted once instead of comparing every pair, and stays the table that Node makes: the order of insertion,
 * the first place of a key that comes twice, and its last value. */

const random = below(814)
/** Letters of one unit, of two, halves of a pair alone, and the ends of the range: the sort is by code units. */
const LETTERS = ["a", "b", "ab", "\u0000", "\uffff", "\ud800", "\udc00", "😀", "é", "1", "01"]
const key = (): string => Array.from({ length: random(4) }, () => LETTERS[random(LETTERS.length)]).join("")
const TABLES: readonly (readonly string[])[] = [
  [], ["a"], [""], ["a", "a"], ["", ""], ["b", "a"], ["a", "b", "a"], ["a", "a", "b"], ["b", "a", "a"], ["a", "ab"], ["ab", "a"], ["\uffff", "😀"], ["\ud800", "\udc00", "\ud800"], ["10", "9", "01", "1", "a", "9"],
  ...Array.from({ length: 150 }, (_, i) => Array.from({ length: 1 + (i % 12) }, key)),
]
/** The index that each key had, so that a key that comes twice has two values. */
const pairsOf = (keys: readonly string[]): readonly (readonly [string, number])[] => keys.map((k, i) => [k, i])
const listOf = (items: readonly string[]): string => `[${items.join(", ")}]`
const pairsTerm = (pairs: readonly (readonly [string, number])[], of = ""): string => listOf(pairs.map(([k, v]) => `(${of}${stringTerm(k)}, ${scalarTerm(v)})`))

const SETS = { k: "set", elem: STR } as TsirType
const MAPS = { k: "map", key: STR, value: NUM } as TsirType
const PAIR = { k: "tuple", elems: [STR, NUM] } as unknown as TsirType
const as = (e: TsirExpr, type: TsirType): TsirExpr => ({ ...e, type }) as TsirExpr
const setOf = (keys: readonly string[]): TsirExpr => as(libCall("Set.new:array", null, as(arrayOf(...keys.map((k) => lit(k))), arrayT(STR))), SETS)
const mapOf = (keys: readonly string[]): TsirExpr => as(libCall("Map.new:entries", null, as(arrayOf(...pairsOf(keys).map(([k, v]) => as(arrayOf(lit(k), lit(v)), PAIR))), arrayT(PAIR))), MAPS)
const PLAIN = { k: "map", key: STR, value: NUM, plain: true } as TsirType
/** `({ [key]: index, … })[k] ?? 0) + 1`. */
const fieldAt = (keys: readonly string[], k: string): TsirExpr => add(as(logic("nullish", index(as(libCall("Object.fromEntries:record", null, as(arrayOf(...pairsOf(keys).map(([key, v]) => as(arrayOf(lit(key), lit(v)), PAIR))), arrayT(PAIR))), PLAIN), lit(k), option(NUM)), lit(0)), NUM), lit(1))
const valueAt = (keys: readonly string[], k: string): TsirExpr => add(as(logic("nullish", as(libCall("Map.get", mapOf(keys), lit(k)), option(NUM)), lit(0)), NUM), lit(1))
const sizePlusOne = (table: TsirExpr): TsirExpr => add(field(table, "size"), lit(1))
const refused = (mod: TsirModule): readonly string[] => [...translate([mod]).declarations.values()].flatMap((o) => (o.status === "refused" ? [`${o.id.split("#")[1]} ${o.code}`] : []))

describe("a table of texts (T-P6-814)", () => {
  it("is the table that Node makes, whatever its keys are and however often one comes", { timeout: 600_000 }, async () => {
    const guards = TABLES.flatMap((keys) => {
      const pairs = pairsOf(keys)
      return [
        `#guard (JsSet.ofTexts ${listOf(keys.map(stringTerm))}).entries == ${listOf([...new Set(keys)].map((k) => `.str ${stringTerm(k)}`))}`,
        `#guard (JsMap.ofTexts (α := JsNum) ${pairsTerm(pairs)}).entries == ${pairsTerm([...new Map(pairs)], ".str ")}`,
        `#guard (JsMap.ownEntries (JsMap.fromEntries (α := JsNum) ${pairsTerm(pairs)})) == ${pairsTerm(Object.entries(Object.fromEntries(pairs)))}`,
        `#guard JsMap.fromTexts (α := JsNum) ${pairsTerm(pairs)} == JsMap.fromEntries ${pairsTerm(pairs)}`,
        `#guard DistinctKeys.allDifferent DistinctKeys.unitsBefore (${listOf(keys.map(stringTerm))}.map fun (k : JsString) => k.units.toList) == ${new Set(keys).size === keys.length}`,
      ]
    })
    const axioms = ["#print axioms JsSet.ofTexts_eq", "#print axioms JsMap.ofTexts_eq", "#print axioms JsMap.fromTexts_eq"]
    const outcome = await lean(["import TsLean", "open TsLean", ...guards, ...axioms].join("\n"), { name: "TablesOfTexts" })
    expect(outcome.output.split("\n").filter((line) => line.includes("error")).slice(0, 5)).toEqual([])
    expect(outcome.status).toBe(0)
    expect([...outcome.output.matchAll(/'TsLean\.(\w+\.\w+)' depends on axioms: \[([^\]]*)\]/g)].map(([, name, used]) => [name, used])).toEqual([["JsSet.ofTexts_eq", "propext, Quot.sound"], ["JsMap.ofTexts_eq", "propext, Quot.sound"], ["JsMap.fromTexts_eq", "propext, Quot.sound"]])
  })

  it("of 300 words is accepted by the budget and by Lean, in no order and in order; with a word twice it is as dear as before", { timeout: 600_000 }, async () => {
    const words = [...new Set(Array.from({ length: 310 }, () => Array.from({ length: 6 }, () => String.fromCharCode(97 + random(26))).join("")))].slice(0, 300)
    const mod = moduleOf(PATH, {
      constants: [
        constOf("SET", sizePlusOne(setOf(words))), constOf("SORTED", sizePlusOne(setOf(words.toSorted()))), constOf("REVERSED", sizePlusOne(setOf(words.toSorted().toReversed()))),
        constOf("LAST", valueAt(words, words[299]!)), constOf("OBJECT", fieldAt(words, words[299]!)), constOf("SMALL_TWICE", valueAt([...words.slice(0, 60), words[7]!], words[7]!)),
        constOf("TWICE", sizePlusOne(setOf([...words.slice(0, 299), words[0]!]))),
      ],
    })
    expect(refused(mod)).toEqual(["TWICE TSL-E502"])
    const values: Readonly<Record<string, number>> = { SET: 301, SORTED: 301, REVERSED: 301, LAST: 300, OBJECT: 300, SMALL_TWICE: 61 }
    const guards = Object.entries(values).map(([name, value]) => `#guard ${name} == ${scalarTerm(value)}`)
    const outcome = await lean([HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name: "TableOf300", limit: true })
    expect(outcome.output.split("\n").filter((line) => line.includes("error")).slice(0, 5)).toEqual([])
    expect(outcome.status).toBe(0)
  })

  it("in a function keeps the form that its proofs speak of, and its count: a constant that calls one compares every pair", () => {
    const words = Array.from({ length: 200 }, (_, i) => `w${i}`)
    const made = (keys: readonly string[], table = setOf) => ({ functions: [fnOf("made", [ret(field(table(keys), "size"))])], constants: [constOf("CALLED", add(call("made"), lit(1)))] })
    const text = (keys: readonly string[]): string => Object.values(translate([moduleOf(PATH, made(keys))]).files).join("\n")
    expect(text(["a", "b"])).toContain("TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str ")
    expect(text(["a", "b"])).not.toContain("ofTexts")
    const own = Object.values(translate([moduleOf(PATH, { constants: [constOf("SET", sizePlusOne(setOf(["a", "b"]))), constOf("MAP", sizePlusOne(mapOf(["a", "b"]))), constOf("OBJECT", fieldAt(["a", "b"], "b"))] })]).files).join("\n")
    for (const form of ["JsSet.ofTexts", "JsMap.ofTexts", "JsMap.fromTexts"]) expect(own).toContain(`TsLean.${form} `)
    for (const table of [setOf, mapOf]) expect(refused(moduleOf(PATH, made(words, table)))).toEqual(["CALLED TSL-E502"])
    expect(refused(moduleOf(PATH, { constants: [constOf("OWN", sizePlusOne(setOf(words)))] }))).toEqual([])
  })
})
