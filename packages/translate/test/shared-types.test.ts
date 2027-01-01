import { afterEach, describe, expect, it } from "vitest"
import { SCHEMA_VERSION, SHARED_TYPE_MIN, decodeTsirModule, sharedTypeName, toCanonicalJson, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TslValue } from "@ts-lean/tsir"
import { codecView, leanDecoder, leanEncoder } from "../src/codec.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import { TYPE_TREE_LIMIT, typeTree } from "../src/large-types.ts"
import { indexProgram } from "../src/program.ts"
import { typeText, typeTextKey } from "../src/shapes.ts"
import { PRODUCT_LIMIT, products } from "../src/tuple-forms.ts"
import { holdsVoid } from "../src/void-values.ts"
import { translate } from "../src/translation.ts"
import * as claims from "./fixtures/shared-types/claims/input.ts"
import * as input from "./fixtures/shared-types/input.ts"
import { HEADER, declaredAs, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"
import { NotOfItsType, numberTerm } from "./support/scalar-terms.ts"
import { ENDS, endGuard, leanTerm, resultGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** A tuple of so many levels is a structure (T-P6-450, `tuple-structures.test.ts`), and a type of a library is refused (T-P6-448). What this file reads of 30 levels is how the
 * text of products and of names grows. */
const withoutLimit = (): void => {
  typeTree.limit = Infinity
  products.limit = Infinity
}
afterEach(() => {
  typeTree.limit = TYPE_TREE_LIMIT
  products.limit = PRODUCT_LIMIT
})

/** T-P6-382: the Lean text of a tuple or a function type that repeats a part was written out at every mention, so it doubled with every
 * level. A large one is an `abbrev` among the shapes of the program now, and a small one is written as before. */

const DIR = "packages/translate/test/fixtures/shared-types"
const REL = `${DIR}/input.ts`
const moduleAt = async (path: string): Promise<TsirModule> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === path)!
const fixture = (): Promise<TsirModule> => moduleAt(REL)

/** The text of one emitted function. */
const textOf = (text: string, name: string): string => text.split(/^(?=def )/m).find((part) => part.startsWith(`def ${name} `))!.split(/^(?=end |--|\/--)/m)[0]!
const signatureOf = (text: string, name: string): string => textOf(text, name).split("\n")[0]!
const count = (text: string, part: string | RegExp): number => text.split(part).length - 1
const shapesOf = (...modules: readonly TsirModule[]): string => {
  const translation = translate(modules)
  return translation.files[`${translation.root}/Shapes.lean`]!
}
const paramOf = (mod: TsirModule, name: string, i = 0): TsirType => mod.functions.find((f) => f.name === name)!.params[i]!.type
const NAMED = /\b(?:Tuple|Function)_\d+_[0-9a-f]{8}\b/g

type Row = readonly [name: keyof typeof input | keyof typeof claims, ...args: readonly unknown[]]
/** The `#guard` that a function answers as Node does. Where a predicate lies, Node goes on with a value that is not of its type, and the
 * model fails: `lie`. */
function guard(mod: TsirModule, text: string, [name, ...args]: Row, lie = false): string {
  const f = mod.functions.find((x) => x.name === name)!
  const errors = /^def \w+ \{ε/.test(textOf(text, name)) ? "(ε := Empty) " : ""
  const call = `${name} ${errors}${f.params.map((p, i) => leanTerm(args[i], p.type, mod)).join(" ")}`
  const node: unknown = ({ ...input, ...claims }[name] as (...xs: readonly unknown[]) => unknown)(...args)
  try {
    if (!lie) return resultGuard(call, node, f.result, mod)
  } catch (error) {
    if (!(error instanceof NotOfItsType)) throw error
  }
  return endGuard(call, ENDS.modelFails("unsupported"))
}

/** A tree of pairs with a leaf made of its place, so each part is another value. */
const tree = (levels: number, leaf: (place: number) => unknown, place = 0): unknown => (levels === 0 ? leaf(place) : [tree(levels - 1, leaf, 2 * place), tree(levels - 1, leaf, 2 * place + 1)])
const point = (n: number) => ({ x: n, y: -1 - n })
const [eight, sixteen, other] = [tree(3, point), tree(4, point), tree(4, (n) => point(n + 100))]
const board = { name: "b", cells: sixteen }
const held = (missing?: number) => (n: number) => ({ v: n === missing ? undefined : n })
const loose = (bad?: number) => (n: number) => ({ tag: n === bad ? "bad" : "good", v: n + 1 })

const ROWS: readonly Row[] = [
  ["eight", eight, true], ["eight", eight, false], ["sixteen", sixteen, true], ["sixteen", sixteen, false], ["swapEight", eight], ["swapSixteen", sixteen],
  ["eightAndOne", [tree(2, point), tree(2, (n) => point(n + 4)), 100]], ["cornerOfEight", eight], ["cornerOfSixteen", sixteen],
  ["long", ["a", 1, true, "b", 2, false, "c", 3, true, "d", 4, false, "e", 5, true, "f", 6, false]],
  ["moved", board, other], ["cellsOf", { ...board, before: other }], ["cellsOf", board], ["cellsOf", undefined],
  ["firstNamed", [{ name: "a", cells: other }, board], "b"], ["firstNamed", [board], "c"],
  ["rowsOf", { rows: tree(5, point) }], ["lastPoint", { rows: tree(6, point) }],
  ["claimedSmall", [tree(2, held())], true], ["claimedSmall", [tree(2, held(3))], true], ["claimedSmall", [tree(2, held(3))], false],
  ["claimed", [tree(7, held()), tree(7, (n) => ({ v: n * 2 }))], true], ["claimed", [tree(7, held())], false],
  ...[0, 1, 63, 64, 127].map((missing): Row => ["claimed", [tree(7, held()), tree(7, held(missing))], true]),
  ["sizeOf", tree(4, (n) => ({ size: n, under: n === 15 ? [{ size: 1, under: [] }] : [] }))],
  ["firstTag", tree(4, loose())], ["firstTag", tree(4, (n) => ({ tag: "bad", v: -n }))],
]
/** What Node answers with a value that is not of the claimed type: one record of the sixteen has another tag. */
const LIES: readonly Row[] = [["firstTag", tree(4, loose(0))], ["firstTag", tree(4, loose(15))]]

/** The rows of `claims/input.ts`: a type of five triples, a leaf for each place. */
const five = (leaf: (place: number) => unknown): unknown => Array.from({ length: 5 }, (_, i) => [0, 1, 2].map((j) => leaf(3 * i + j)))
const tagged = (tag: string, other = tag, at = -1) => (n: number) => ({ tag: n === at ? other : tag, v: n + 1 })
const stored = { a: five((v) => ({ v })), b: five((n) => ({ v: n, w: 2 * n, e: `e${n}` })), c: five((n) => ({ v: n, w: 3 * n })) }
const wideThenBase = [five((n) => ({ v: n, w: 3 * n })), five((n) => ({ v: n + 50 }))]
const CLAIM_ROWS: readonly Row[] = [
  ["oneClaim", [five(tagged("a")), five(tagged("a"))], true], ["oneClaim", [five(tagged("a")), five(tagged("b"))], false],
  ["twoClaims", [five(tagged("a")), five(tagged("b"))], true], ["twoClaims", [five(tagged("b")), five(tagged("b"))], false],
  ["threeStored", stored, true], ["threeStored", stored, false], ["heldInAList", wideThenBase, true], ["heldInAList", wideThenBase, false],
]
/** One record of the thirty has another tag than the claim says. */
const CLAIM_LIES: readonly Row[] = [
  ["oneClaim", [five(tagged("a", "b", 0)), five(tagged("a"))], true], ["oneClaim", [five(tagged("a")), five(tagged("a", "b", 14))], true],
  ["twoClaims", [five(tagged("a")), five(tagged("a"))], true], ["twoClaims", [five(tagged("a", "b", 14)), five(tagged("b"))], true], ["twoClaims", [five(tagged("a")), five(tagged("b", "a", 0))], true],
]

/** Functions as arguments: written by hand in both languages. `h` calls its step twice, and `g` its own argument twice. */
const twice = (s: (n: number) => number) => (n: number): number => s(s(n))
const four = (t: typeof twice): typeof twice => (s) => t(t(s))
const LIFTS = `
def step (n : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum := TsLean.JsNum.add n (TsLean.JsNum.int 1)
def twice : (TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLean.JsNum) → TsLean.JsResult TsLean.TslValue (TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLean.JsNum) :=
  fun s => pure fun n => do s (← s n)
#guard (match (liftTwiceAndStep (fun g => pure g) (fun t => pure fun s => do t (← t s)) twice step (TsLean.JsNum.int 3)).run with
  | some (.ok v) => v == ${numberTerm(input.liftTwiceAndStep((g) => g, four, twice, (n) => n + 1, 3))} | _ => false)
`

/** The instances of a type with a name are those of what it stands for, and the same scripts prove the same of both sides of the edge. */
const theorems = (eightType: string, sixteenType: string): string => `
#synth BEq ${sixteenType}
#synth Repr ${sixteenType}
example [Inhabited Record_Point] : Inhabited ${sixteenType} := inferInstance
example [DecidableEq Record_Point] : DecidableEq ${sixteenType} := inferInstance
#synth BEq Record_Board
#synth Repr Record_Board
example : ${sixteenType} = (${eightType} × ${eightType}) := rfl
theorem swapEight_def {ε : Type} (t : ${eightType}) : (swapEight (ε := ε) t).run = some (.ok (t.2, t.1)) := rfl
theorem swapSixteen_def {ε : Type} (t : ${sixteenType}) : (swapSixteen (ε := ε) t).run = some (.ok (t.2, t.1)) := rfl
theorem swapEight_simp {ε : Type} (t : ${eightType}) : (swapEight (ε := ε) t).run = some (.ok (t.2, t.1)) := by
  simp [swapEight, pure, ExceptT.pure, ExceptT.mk, ExceptT.run]
theorem swapSixteen_simp {ε : Type} (t : ${sixteenType}) : (swapSixteen (ε := ε) t).run = some (.ok (t.2, t.1)) := by
  simp [swapSixteen, pure, ExceptT.pure, ExceptT.mk, ExceptT.run]
theorem eight_spec {ε : Type} (t : ${eightType}) (left : Bool) : ⦃⌜True⌝⦄ eight (ε := ε) t left ⦃⇓ r => ⌜r = if left then t.1 else t.2⌝⦄ := by
  unfold eight
  tsl_vcgen
  tsl_finish
theorem sixteen_spec {ε : Type} (t : ${sixteenType}) (left : Bool) : ⦃⌜True⌝⦄ sixteen (ε := ε) t left ⦃⇓ r => ⌜r = if left then t.1 else t.2⌝⦄ := by
  unfold sixteen
  tsl_vcgen
  tsl_finish
theorem corner_ext (a b c d : ${eightType}) (h : ((a, b) : ${sixteenType}) = (c, d)) : a = c ∧ b = d := by
  simpa using h
theorem eight_cases (t : ${eightType}) : ∃ a b, t = (a, b) := by
  rcases t with ⟨a, b⟩
  exact ⟨a, b, rfl⟩
theorem sixteen_cases (t : ${sixteenType}) : ∃ a b, t = (a, b) := by
  rcases t with ⟨a, b⟩
  exact ⟨a, b, rfl⟩
`

/** The Lean term of a tsl-value made of numbers, lists and records. */
function valueTerm(v: TslValue): string {
  switch (v.k) {
    case "int": return `(TsLean.TslValue.int (${v.digits}))`
    case "arr": return `(TsLean.TslValue.arr [${v.items.map(valueTerm).join(", ")}])`
    case "rec": return `(TsLean.TslValue.recV [${v.fields.map(([k, x]) => `(${JSON.stringify(k)}, ${valueTerm(x)})`).join(", ")}])`
    default: throw new Error(`no term for ${v.k}`)
  }
}

/** The codecs of the tree of pairs of points with `levels` levels. */
function codecAt(mod: TsirModule, levels: number) {
  const index = indexProgram([mod])
  const view = codecView(index, leanNames(index, DEFAULT_LEAN_ROOT))
  const codec = valueCodec(typeTable(mod.types))
  const pointType: TsirType = { k: "ref", decl: mod.types.find((t) => t.name === "Point")!.id }
  const type = Array.from({ length: levels }).reduce<TsirType>((t) => ({ k: "tuple", elems: [t, t], readonly: true }), pointType)
  const formed = codec.form(type)
  if ("refused" in formed) throw new Error(formed.refused)
  return { enc: leanEncoder(formed.form, view), dec: leanDecoder(formed.form, view), value: (leaf: (n: number) => unknown) => codec.encode(tree(levels, leaf), type) }
}
/** How many codecs each of the two binds at a depth. */
const codecsOf = (mod: TsirModule) => (levels: number): readonly [enc: number, dec: number] => {
  const { enc, dec } = codecAt(mod, levels)
  return [count(enc, /let enc_\d+ := /), count(dec, /let dec_\d+ := /)]
}
/** Lean reads the value and writes the same one; it refuses one whose last point has no number. */
function codecGuards(mod: TsirModule, levels: number): readonly string[] {
  const { enc, dec, value } = codecAt(mod, levels)
  const text = JSON.stringify(JSON.stringify(toJson(value(point))))
  const spoilt = valueTerm(value(point)).replace(new RegExp(`\\("y", \\(TsLean\\.TslValue\\.int \\(-${2 ** levels}\\)\\)\\)`), '("y", TsLean.TslValue.undef)')
  return [
    `#guard (match (${dec}) ${valueTerm(value(point))} with | .ok y => (TsLean.TslValue.toJson ((${enc}) y)).compress == ${text} | _ => false)`,
    `#guard (match (${dec}) ${spoilt} with | .ok _ => false | _ => true)`,
  ]
}

/** Records around the most instances Lean looks for, 128, and whether they derive. A row of 64 records is 64 instances and 63 pairs, and one more
 * for its `Repr`; `BEq` of a number is two instances, so 43 numbers are as many as fit. */
const EDGES: readonly (readonly [name: string, type: TsirType, optional: boolean, derives: boolean])[] = (() => {
  const [num, one]: readonly TsirType[] = [{ k: "num" }, { k: "ref", decl: "t:edges.ts#One" }]
  const row = (length: number, of: TsirType, ...last: readonly TsirType[]): TsirType => ({ k: "tuple", elems: [...Array.from({ length }, () => of), ...last], readonly: true })
  const maybe = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
  return [
    ["Ones64", row(64, one!), false, true], ["Ones65", row(65, one!), false, false], ["MaybeOnes64", row(64, one!), true, false], ["MaybeOnes63", row(63, one!), true, true],
    ["Nums43", row(43, num!), false, true], ["Nums44", row(44, num!), false, false], ["MaybeNums43", maybe(row(43, num!)), true, false], ["MaybeNums42", maybe(row(42, num!)), true, true],
    ["Lists32", row(32, { k: "array", elem: num!, readonly: true }), false, true], ["Lists33", row(33, { k: "array", elem: num!, readonly: true }), false, false],
    ["Letters43", row(43, { k: "ref", decl: "t:edges.ts#Letter" }), false, true], ["Letters44", row(44, { k: "ref", decl: "t:edges.ts#Letter" }), false, false],
    ["Units43", row(43, row(0, num!)), false, true], ["Units44", row(44, row(0, num!)), false, false],
    // The Lean type of a tuple that ends with a pair is that of the longer tuple, and that of a tuple of one is its member's.
    ["OnesAndPair", row(62, one!, row(2, one!)), false, true], ["OneRow", row(0, one!, row(64, one!)), false, true],
    ["OnesAndOne", row(63, one!, row(0, one!, one!)), false, true],
    ["OneRowInARow", row(62, one!, row(0, one!, row(2, one!))), false, true],
  ]
})()
const edges = (): TsirModule => ({
  path: "edges.ts", functions: [], constants: [], externals: [], assumptions: [],
  types: [
    { k: "enum", id: "t:edges.ts#Letter", name: "Letter", members: ["a", "b"] }, { k: "record", id: "t:edges.ts#One", name: "One", exact: true, fields: [{ name: "one", type: { k: "num" }, optional: false }] },
    ...EDGES.map(([name, type, optional]) => ({ k: "record", id: `t:edges.ts#${name}`, name, exact: true, fields: [{ name: `in${name}`, type, optional }] }) as const),
  ],
})

describe("a type that repeats a part, in Lean (T-P6-382)", () => {
  it("from 16 nodes on it has a name; 15 nodes and a large type without repetition keep their text", async () => {
    const mod = await fixture()
    const text = moduleText(mod).join("\n")
    expect(SHARED_TYPE_MIN).toBe(16)
    expect(["swapEight", "eightAndOne", "swapSixteen", "long"].map((f) => sharedTypeName(paramOf(mod, f)) !== undefined)).toEqual([false, true, true, false])
    for (const name of ["eight", "swapEight", "cornerOfEight", "long", "claimedSmall"]) expect(textOf(text, name)).not.toMatch(NAMED)
    expect(signatureOf(text, "swapSixteen")).toMatch(/^def swapSixteen \{ε : Type\} \(t : TsLeanCorpus\.Shapes\.(Tuple_2_\w{8})\) : TsLean\.JsResult ε TsLeanCorpus\.Shapes\.\1 :=$/)
    expect(signatureOf(text, "eightAndOne")).toMatch(/\.Tuple_3_\w{8}\)/)
    // The parts of a named type are written in it: it is their first place.
    const shapes = shapesOf(mod)
    const point = "TsLeanCorpus.Shapes.Shape_x_y_"
    expect(count(shapes.split("\n").find((line) => line.startsWith("abbrev Tuple_3_"))!, point)).toBe(8)
  })

  it("the shapes declare each name that the text of the program mentions, once, and no other", async () => {
    const mods = [await fixture(), await moduleAt(`${DIR}/deep.ts`)]
    const translation = translate(mods)
    const shapes = translation.files[`${translation.root}/Shapes.lean`]!
    const declared = [...shapes.matchAll(/^(?:abbrev|structure) ((?:Tuple|Function)_\d+_[0-9a-f]{8})/gm)].map((m) => m[1]!)
    expect(new Set(declared).size).toBe(declared.length)
    const mentioned = new Set(Object.values(translation.files).flatMap((file) => file.split("\n")).flatMap((line) => line.replace(/^(?:abbrev|structure) \w+/, "").match(NAMED) ?? []))
    expect(new Set(declared)).toEqual(mentioned)
    // Each name comes before its first use.
    for (const name of declared) expect(shapes.slice(0, shapes.indexOf(name))).toMatch(/^(?:abbrev|structure) $/m)
  })

  it("a library type with several arguments has a name too, which the shapes declare and Lean reads as what it stands for (T-P6-672)", { timeout: 300000 }, async () => {
    const mod = (await recorded(`${DIR}/library/tsconfig.json`)).program.modules[0]!
    const translation = translate([mod])
    const shapes = translation.files[`${translation.root}/Shapes.lean`]!
    const declared = [...shapes.matchAll(/^abbrev (\w+)/gm)].map((m) => m[1]!)
    // 12 levels, four of them in each name, for each of the two.
    expect(declared.filter((name) => /^Library_2_[0-9a-f]{8}$/.test(name)).length).toBe(3)
    expect(declared.filter((name) => /^Library_3_[0-9a-f]{8}$/.test(name)).length).toBe(4)
    const text = moduleText(mod).join("\n")
    const mentioned = [...`${text}\n${shapes}`.matchAll(/Shapes\.(Library_\w+)/g)].map((m) => m[1]!)
    expect(new Set(mentioned)).toEqual(new Set(declared))
    expect(textOf(text, "smallResult")).not.toContain("Library_")
    expect(signatureOf(text, "sameResult")).toMatch(/^def sameResult \{ε : Type\} \(r : TsLeanCorpus\.Shapes\.(Library_2_\w{8})\) : TsLean\.JsResult ε TsLeanCorpus\.Shapes\.\1 :=$/)
    expect(signatureOf(text, "sameEffect")).toMatch(/\.Library_3_\w{8}\) : /)
    const { status, output } = await lean(`${HEADER([mod])}
${text}
open ${namespacePrefix(`${DIR}/library/input.ts`, DEFAULT_LEAN_ROOT)}
theorem sameResult_def {ε : Type} (r : ${signatureOf(text, "sameResult").match(/r : ([\w.]+)/)![1]}) : (sameResult (ε := ε) r).run = some (.ok r) := rfl
theorem smallResult_def {ε : Type} (e : ${signatureOf(text, "smallResult").match(/^def smallResult \{ε : Type\} \(r : (.*)\) : TsLean\.JsResult/)![1]}) : (smallResult (ε := ε) e).run = some (.ok e) := rfl
`, { name: "SharedLibraryTypes" })
    expect(output).not.toContain("error")
    expect(status).toBe(0)
  })

  it("a type of a library without a model of its own is `TsLean.TslValue` at any size, and has no name (T-P6-672)", () => {
    // Four levels: the whole has 31 nodes and holds none that has a name. One further in would not be mentioned.
    const repeated = (model: string): TsirType => Array.from({ length: 4 }).reduce<TsirType>((t) => ({ k: "lib", model, args: [t, t] }) as TsirType, { k: "num" })
    const holding = (model: string): string =>
      shapesOf({ ...edges(), types: [{ k: "record", id: "t:edges.ts#Holds", name: "Holds", exact: true, fields: [{ name: "e", type: repeated(model), optional: false }] }] })
    expect(holding("pkg:effect/Result#Result")).toMatch(/^abbrev Library_2_\w{8} := /m)
    const other = holding("pkg:other/Pair#Pair")
    expect(other).toContain("TsLean.TslValue")
    expect(other).not.toMatch(/\bLibrary_/)
  })

  it("the name is a function of the type: the declarations beside it do not change it", async () => {
    const mod = await fixture()
    const alone = { ...mod, functions: mod.functions.filter((f) => f.name === "swapSixteen") }
    expect(signatureOf(moduleText(alone).join("\n"), "swapSixteen")).toBe(signatureOf(moduleText(mod).join("\n"), "swapSixteen"))
    expect(shapesOf(alone).match(/^abbrev Tuple_\w+ := .*$/m)![0]).toBe(shapesOf(mod).split("\n").find((line) => line.startsWith(shapesOf(alone).match(/^abbrev Tuple_\w+/m)![0])))
  })

  it("the name of a function type takes the error type of the declaration it stands in", async () => {
    const text = moduleText(await fixture()).join("\n")
    // `Lift3` itself has three nodes: its parts have the name.
    expect(signatureOf(text, "liftOnce")).toMatch(/ \(f : \(TsLeanCorpus\.Shapes\.(Function_1_\w{8}) ε\)\) : TsLean\.JsResult ε \(TsLeanCorpus\.Shapes\.\1 ε\) :=$/)
    expect(signatureOf(text, "liftOf")).toMatch(/\(TsLeanCorpus\.Shapes\.Function_1_\w{8} TsLean\.TslValue\)/)
    expect(shapesOf(await fixture())).toMatch(/^abbrev Function_1_\w{8} \(ε : Type\) := /m)
  })

  it("the name of a tuple takes it too, when a function is somewhere in it", async () => {
    expect(signatureOf(moduleText(await fixture()).join("\n"), "stepped")).toMatch(/\(s : \(TsLeanCorpus\.Shapes\.Tuple_2_\w{8} (?:ε|TsLean\.TslValue)\)\)/)
  })

  it("a type that holds a recursive record has a name like any other, as the record has a shape (T-P6-458)", async () => {
    const mod = await fixture()
    const [name] = signatureOf(moduleText(mod).join("\n"), "sizeOf").match(NAMED)!
    expect(shapesOf(mod).split("\n").find((line) => line.startsWith(`abbrev ${name} `))).toMatch(/Shape_size_under_\w{8}/)
  })

  it("two types have one key exactly when their Lean text, written out, is one", async () => {
    const mod = await fixture()
    const ctx = { decls: new Map(mod.types.map((t) => [t.id as string, t])), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
    const key = (type: TsirType): string => typeTextKey(type, ctx)
    const pairsOf = (levels: number, leaf: TsirType): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => ({ k: "tuple", elems: [t, t], readonly: true }), leaf)
    const [num, str]: readonly TsirType[] = [{ k: "num" }, { k: "str" }]
    // A list is a list whether it is `readonly` or not.
    expect(key(pairsOf(3, { k: "array", elem: num!, readonly: true }))).toBe(key(pairsOf(3, { k: "array", elem: num!, readonly: false })))
    expect(key(pairsOf(4, num!))).not.toBe(key(pairsOf(4, str!)))
    // Two records with the same fields are one shape and two texts.
    const [loose, good] = ["Loose", "Good"].map((name): TsirType => ({ k: "ref", decl: mod.types.find((t) => t.name === name)!.id }))
    expect(key(pairsOf(4, loose!))).not.toBe(key(pairsOf(4, good!)))
    expect(key(pairsOf(30, num!)).length).toBeLessThan(200)
  })

  it("a record derives the classes Lean finds for its fields: down to five levels of pairs, and none at six", async () => {
    const shapes = shapesOf(await fixture()).split("\n\n")
    const derives = (field: string): readonly boolean[] => shapes.filter((block) => new RegExp(`^structure Shape_${field}_`, "m").test(block)).map((block) => /^ +deriving Repr, BEq$/m.test(block))
    expect([derives("before_cells_name"), derives("rows")]).toEqual([[true, true], [true, false]])
  })

  it("128 instances are the most, counted as Lean counts them", { timeout: 300000 }, async () => {
    const mod = edges()
    const shapes = shapesOf(mod)
    const derived = EDGES.map(([name]) => shapes.split("\n\n").some((block) => block.includes(`structure Shape_in${name}_`) && block.includes("deriving Repr, BEq")))
    expect(derived).toEqual(EDGES.map(([, , , derives]) => derives))
    // What derives is accepted, and what does not would be refused.
    const refused = EDGES.filter(([, , , derives]) => !derives).map(([name]) => {
      const type = declaredAs(moduleText(mod).join("\n"), `Record_${name}`)
      return `/-- error: failed to synthesize instance -/\n#guard_msgs (substring := true, error, drop info, drop warning) in\nderiving instance Repr, BEq for ${type}`
    })
    const { status, output } = await lean(`${HEADER([mod])}\n${refused.join("\n")}\n`, { name: "SharedTypesDeriving" })
    expect(output).not.toContain("error")
    expect(status).toBe(0)
  })

  it("30 levels are a text that grows by a constant for each of them", async () => {
    withoutLimit()
    const mod = await moduleAt(`${DIR}/deep.ts`)
    const lines = moduleText(mod)
    for (const name of ["swap", "pick", "apply", "held", "updated", "guarded", "box", "generic"]) expect(textOf(lines.join("\n"), name).length).toBeLessThan(2000)
    // One function for each pair of the 30 tuples, and one for the records.
    const claimed = textOf(lines.join("\n"), "claimed")
    expect(count(claimed, /let narrowed_\d+ : /)).toBe(30)
    expect(count(claimed, ".getDM")).toBe(1)
    // The same fields under another name: one Lean type, so nothing is converted.
    expect(textOf(lines.join("\n"), "claimedSame").length).toBeLessThan(2000)
    expect(shapesOf(mod).length).toBeLessThan(300_000)
    // Each codec of a record is about 41,000 characters: `Holder` has the structural one as well, for its string-keyed `rec` (T-P6-430).
    expect(count(lines.join("\n"), "def encS_Record_Holder ")).toBe(1)
    expect(lines.join("\n").length).toBeLessThan(480_000)
  })

  it("a recursive declaration that holds a library type of many levels is compared with the others by its parts, not by its whole text (T-P6-672, T-P6-458)", () => {
    withoutLimit()
    let reads = 0
    const holding = (levels: number): string => {
      reads = 0
      const point: TsirType = { k: "ref", decl: "t:edges.ts#Point" }
      const never: TsirType = { k: "lib", model: "lib:ts/never#type", args: [] }
      // Each level is one object, and who reads its two arguments is counted.
      const deep = Array.from({ length: levels }).reduce<TsirType>((t) => ({ k: "lib", model: "pkg:effect/Effect#Effect", get args() { reads++; return [t, t, never] } }) as TsirType, point)
      return moduleText({
        ...edges(),
        types: [
          { k: "record", id: "t:edges.ts#Point", name: "Point", exact: true, fields: [{ name: "x", type: { k: "num" }, optional: false }] },
          { k: "record", id: "t:edges.ts#Holds", name: "Holds", exact: true, fields: [{ name: "e", type: deep, optional: false }, { name: "next", type: { k: "option", some: { k: "ref", decl: "t:edges.ts#Holds" }, none: "null" }, optional: false }] },
        ],
      }).join("\n")
    }
    expect(holding(6)).toMatch(/Shapes\.Shape_e_next_\w{8}/)
    const small = reads
    holding(12)
    // Twice the levels: a walk over each level once reads twice as much, one along each path 64 times.
    expect(reads).toBeLessThan(4 * small)
    expect(holding(30).length).toBeLessThan(5_000)
  })

  it("an alias in the group of a recursive record is read once, whatever its type repeats, and one that holds itself is not followed", () => {
    withoutLimit()
    const num: TsirType = { k: "num" }
    const deep = Array.from({ length: 30 }).reduce<TsirType>((t) => ({ k: "tuple", elems: [t, t], readonly: true }), num)
    const [node, held]: readonly TsirType[] = [{ k: "ref", decl: "t:edges.ts#Node" }, { k: "ref", decl: "t:edges.ts#Held" }]
    const text = moduleText({
      path: "edges.ts", functions: [], constants: [], externals: [], assumptions: [],
      types: [
        { k: "record", id: "t:edges.ts#Node", name: "Node", exact: true, fields: [{ name: "held", type: { k: "array", elem: held!, readonly: true }, optional: false }] },
        { k: "alias", id: "t:edges.ts#Held", name: "Held", target: { k: "tuple", elems: [deep, { k: "array", elem: node!, readonly: true }], readonly: true } },
      ],
    }).join("\n")
    expect(text).toMatch(/^abbrev Record_Node := /m)
    expect(text).toMatch(/Shapes\.Tuple_2_\w{8}/)
    expect(text.length).toBeLessThan(40_000)
    const loop: TsirModule = { ...edges(), types: [{ k: "alias", id: "t:edges.ts#Loop", name: "Loop", target: { k: "tuple", elems: [num, { k: "option", some: { k: "ref", decl: "t:edges.ts#Loop" }, none: "undef" }], readonly: true } }] }
    const program = new Map(loop.types.map((t) => [t.id as string, t]))
    const twice: TsirType = { k: "tuple", elems: Array.from({ length: 9 }, () => ({ k: "tuple", elems: [{ k: "ref", decl: "t:edges.ts#Loop" }, num], readonly: true })), readonly: true }
    expect(count(typeText(twice, { program, names: leanNames(indexProgram([loop]), DEFAULT_LEAN_ROOT) }), "Loop × TsLean.JsNum")).toBe(9)
  })

  it("whether a thrown value holds a `void` is asked once of each part of its type", () => {
    let asked = 0
    const pair = (elem: TsirType): TsirType => ({ k: "tuple", readonly: true, get elems() { asked++; return [elem, elem] } })
    const holds = (leaf: TsirType): boolean => holdsVoid(Array.from({ length: 24 }).reduce<TsirType>(pair, leaf), new Map())
    expect([holds({ k: "num" }), holds({ k: "void" })]).toEqual([false, true])
    expect(asked).toBeLessThan(500)
  })

  it("a module as it is written is not translated: its names are no declarations of the program", async () => {
    const module = await fixture()
    const raw = JSON.parse(toCanonicalJson(module)) as TsirModule
    expect(() => translate([raw])).toThrow(`${REL} is as it is written: decodeTsirModule makes the module of it`)
    expect(translate([decodeTsirModule(SCHEMA_VERSION, raw)]).files).toEqual(translate([module]).files)
  })

  it("a refusal says no more of a large type than that it is there", async () => {
    withoutLimit()
    const outcomes = [...translate((await recorded(`${DIR}/tsconfig.json`)).program.modules).declarations.values()].filter((d) => d.status === "refused")
    const details = outcomes.map((d) => ("detail" in d ? String(d.detail) : ""))
    expect(details).toHaveLength(3)
    for (const detail of details) expect(detail.length).toBeLessThan(300)
    expect(details.find((detail) => detail.includes("has no conversion"))).toContain("[[…, …], […, …]]")
  })

  it("an external call names the type, and its signature has a variable for it", async () => {
    const translation = translate([await moduleAt(`${DIR}/deep.ts`)])
    const constants = translation.files[`${translation.root}/External.lean`]!.split("\n").filter((line) => line.startsWith("opaque "))
    expect(constants.map((line) => line.match(/^opaque ext_es_\w+?_(from|findLastIndex|flatMap|flat)_/)?.[1]).sort()).toEqual(["findLastIndex", "flat", "flatMap", "from"])
    for (const line of constants) {
      expect(line.length).toBeLessThan(1400)
      // A pair of two such types is a structure, which has a variable of its own (T-P6-450).
      expect(line).toMatch(/\{α0(?: α1)?(?: α2)? : Type\}/)
      expect(line).toMatch(/"(?:Tuple|Function)-[0-9a-f]{64}"/)
    }
  })

  it("the codec of such a type binds the codec of the part that is there twice", async () => {
    const codecs = codecsOf(await fixture())
    expect(codecs(3)).toEqual([0, 0])
    // A type with a name whose parts have none is written out once.
    expect(codecs(4)).toEqual([0, 0])
    expect(codecs(5)).toEqual([1, 1])
    // From a name to the next one are four levels.
    expect([codecs(8), codecs(9), codecs(13)]).toEqual([[1, 1], [2, 2], [3, 3]])
  })

  it("the narrowing of a tuple is a function where several paths lead to it, and a small one is written out", async () => {
    const text = moduleText(await fixture()).join("\n")
    const shape = (name: string): readonly [functions: number, records: number] => [count(textOf(text, name), /let narrowed_\d+ : /), count(textOf(text, name), /fun record_|let record_/)]
    // Seven levels: a function for each pair of tuples below the first, and one for the records.
    expect(shape("claimed")).toEqual([7, 1])
    expect(shape("claimedSmall")).toEqual([0, 4])
    expect(shape("firstTag")).toEqual([4, 1])
  })

  it("a claim inside types with one name is checked where they differ, and a read is at what each place stores", { timeout: 300000 }, async () => {
    const path = `${DIR}/claims/input.ts`
    const { program } = await recorded(`${DIR}/claims/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === path)!
    const text = moduleText(mod).join("\n")
    // The two halves of the parameter are one type, and the claims of them are two.
    expect(signatureOf(text, "twoClaims")).toMatch(/\(x : \((\S+\.Shapes\.Tuple_5_\w+) × \1\)\)/)
    const guards = [...CLAIM_ROWS.map((row) => guard(mod, text, row)), ...CLAIM_LIES.map((row) => guard(mod, text, row, true))]
    const { status, output } = await lean(`${HEADER([mod])}\n${text}\nopen ${namespacePrefix(path, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "SharedTypesClaims" })
    expect(output).not.toContain("error")
    expect(status).toBe(0)
  })

  it("such a type has its name before the types of modules that import each other, and each function agrees with Node", { timeout: 600000 }, async () => {
    const modules = (await recorded(`${DIR}/cycle/tsconfig.json`)).program.modules
    const shapes = shapesOf(...modules)
    // The types of `a.ts` are in the file of the shapes, since `b.ts` names them (T-P6-413), and the name of a tuple stands before the ones
    // that mention it. `W2` holds the recursive `A`, which has a shape, so it has a name after that one (T-P6-458).
    const [first, second] = [...shapes.matchAll(/^abbrev (Tuple_\S+)/gm)].map((m) => m[1]!)
    const record = shapes.indexOf("structure Shape_deep_n_next_")
    expect(shapes.indexOf(`abbrev ${first} `)).toBeLessThan(record)
    expect(shapes.indexOf(`abbrev ${second} `)).toBeGreaterThan(record)
    expect(shapes.slice(record).split("\n").find((line) => line.startsWith("  deep : "))).toContain(`Shapes.${first} × `)
    const { ran, agrees, wrong } = await runsAsNode(modules, `${DIR}/cycle`, ["b", "a", "c"], { c: ["walk", "called", "other", "tail"], b: ["twice"] })
    expect(ran).toHaveLength(5)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })

  it("answers as Node does on both sides of the edge, with the instances found through the name, and the same scripts prove both", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const text = moduleText(mod).join("\n")
    const typeIn = (name: string): string => signatureOf(text, name).match(/\(t : (.*)\) : TsLean\.JsResult/)![1]!
    const guards = [...ROWS.map((row) => guard(mod, text, row)), ...LIES.map((row) => guard(mod, text, row, true)), ...[3, 4, 5].flatMap((levels) => codecGuards(mod, levels))]
    expect(guards.filter((g) => g.includes(".error (.model .unsupported)"))).toHaveLength(1 + 5 + LIES.length)
    const head = `${HEADER([mod])}\n${text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\nopen Std.Do`
    const { status, output } = await lean(`${head}\nsection\n-- Two values of seven levels of pairs are compared: more instances than Lean looks for by default.\nset_option synthInstance.maxSize 1024\n${guards.join("\n")}\nend\n${LIFTS}\n${theorems(typeIn("swapEight"), typeIn("swapSixteen"))}\n`, { name: "SharedTypes", runTimeoutMs: 600000 })
    expect(output).not.toContain("error")
    expect(status).toBe(0)
  })
})
