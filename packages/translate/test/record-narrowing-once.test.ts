import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import * as input from "./fixtures/record-narrowing-once/input.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-400: the step that takes a record to the type a predicate claims of it was written out on every path to the record. In a large
 * narrowing each pair of records that several paths lead to is a function with a name now, written once; in a small one the text stays. */

const DIR = "packages/translate/test/fixtures/record-narrowing-once"
const REL = `${DIR}/input.ts`
const fixture = async (): Promise<TsirModule> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === REL)!

/** The text of one emitted function. */
const textOf = (text: string, name: string): string => text.split(/^(?=def )/m).find((part) => part.startsWith(`def ${name} `))!.split(/^(?=end |--|\/--)/m)[0]!
const count = (text: string, part: string | RegExp): number => text.split(part).length - 1

const CLAIM_FAILS = Symbol("the claim is false")
/** The Lean term of a value at a TSIR type; a value that is not of the type makes the claim false. */
function term(v: unknown, type: TsirType, mod: TsirModule, names: LeanNames): string {
  const at = (x: unknown, t: TsirType): string => term(x, t, mod, names)
  if (type.k === "option") return v === undefined || v === null ? "none" : `(some ${at(v, type.some)})`
  if (type.k === "array") return `[${(v as readonly unknown[]).map((x) => at(x, type.elem)).join(", ")}]`
  if (type.k === "tuple") return `(${type.elems.map((t, i) => at((v as readonly unknown[])[i], t)).join(", ")})`
  const decl = type.k === "ref" ? mod.types.find((t) => t.id === type.decl) : undefined
  // The tag of a variant is claimed, and is no field of its Lean record.
  if (decl?.k === "record" && decl.name === "KeptLeaf" && (v as { readonly kind: string }).kind !== "a") throw CLAIM_FAILS
  if (decl?.k === "record") return `({ ${decl.fields.map((f) => `${f.name === "from" ? "«from»" : f.name} := ${at((v as Record<string, unknown>)[f.name], f.type)}`).join(", ")} } : ${names.ref(decl.id, "record")})`
  if (type.k === "num" && typeof v !== "number") throw CLAIM_FAILS
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return String(v)
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

type Row = readonly [name: keyof typeof input, ...args: readonly unknown[]]
/** The `#guard` that a function answers as Node does. Where a predicate lies, Node goes on with a value that is not of its type, and the
 * model fails. */
function guard(mod: TsirModule, text: string, [name, ...args]: Row): string {
  const names = leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT)
  const f = mod.functions.find((x) => x.name === name)!
  const errors = /^def \w+ \{ε/.test(textOf(text, name)) ? "(ε := Empty) " : ""
  const run = `(${name} ${errors}${f.params.map((p, i) => term(args[i], p.type, mod, names)).join(" ")}).run`
  const node: unknown = (input[name] as (...xs: readonly unknown[]) => unknown)(...args)
  let arm: string
  try {
    arm = `| some (.ok v) => v == ${term(node, f.result, mod, names)}`
  } catch (error) {
    if (error !== CLAIM_FAILS) throw error
    arm = "| some (.error (.model .unsupported)) => true"
  }
  return `#guard (match ${run} with ${arm} | _ => false)`
}

const eightOf = (n: number, last: number | undefined): unknown => Object.fromEntries([..."abcdefgh"].map((k, i) => [k, { x: k === "h" ? last : n + i }]))
const sevenOf = (n: number | undefined, last: number | undefined): unknown => Object.fromEntries([..."abcdefg"].map((k) => [k, { x: k === "g" ? last : n }]))
const pairOf = (a?: number, b?: number, c?: number, d?: number): unknown => ({ left: { from: { x: a }, to: { x: b } }, right: { from: { x: c }, to: { x: d } } })
const pointsOf = (last: number | undefined): unknown => [...[1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x })), { x: last }]
const lineOf = (v: number | undefined): unknown => [0, 1, 2, 3, 4, 5, 6, 7].reduce<unknown>((next) => ({ next }), { v })
const spot = (x: number | undefined, y: number | undefined): unknown => ({ x, y })
/** Each value is another number, and each number that may be absent is. */
const MIXED = { a: spot(1, undefined), b: spot(undefined, 2), c: spot(3, 4), d: spot(5, 6), e: spot(7, 8), f: spot(9, 10), g: spot(11, 12), h: spot(13, 14) }
const leaf = (n: number | null, kind = "a"): unknown => ({ kind, n, name: `leaf ${n}` })
const middle = (n: number | null, list: readonly unknown[], perhaps?: unknown): unknown => ({ one: leaf(n), list, pair: [leaf(n === null ? null : n + 1), 7, leaf(5)], perhaps, other: "o" })
const top = (first: unknown, rest: readonly unknown[], last: unknown = leaf(9)): unknown => ({ first, rest, last })
const TOPS = [
  top(middle(1, []), []),
  top(middle(2, [leaf(20), leaf(21)], leaf(22)), [middle(3, [leaf(30)]), middle(4, [], leaf(40))]),
  // Not kept.
  top(middle(null, [leaf(null)]), []),
]
// Kept by the predicate, and not what it claims: the last record, one in a list, in a list of a list, in an option, in a tuple, and a tag.
const LIES = [
  top(middle(1, []), [], leaf(null)),
  top(middle(1, [leaf(2), leaf(null)]), []),
  top(middle(1, []), [middle(3, [leaf(null)])]),
  top(middle(1, [], leaf(null)), []),
  top(middle(1, []), [middle(null, [])]),
  top(middle(1, [], leaf(2, "b")), []),
]
const ROWS: readonly Row[] = [
  ["nine", [eightOf(1, 8), eightOf(-4, 0)]], ["nine", [eightOf(1, 8), eightOf(1, undefined)]], ["nine", []],
  ["eight", [sevenOf(3, 4), sevenOf(undefined, 4)]], ["eight", [sevenOf(3, undefined)]],
  ["tuples", [pointsOf(4)], true], ["tuples", [pointsOf(4), pointsOf(undefined)], true], ["tuples", [pointsOf(undefined)], false],
  ["line", [lineOf(3)], true], ["line", [lineOf(undefined)], true],
  ["mixed", [MIXED], true], ["mixed", [{ ...MIXED, c: spot(undefined, 4) }], true], ["mixed", [{ ...MIXED, d: spot(5, undefined) }], true], ["mixed", [{ ...MIXED, h: spot(13, undefined) }], true],
  ["pairs", [pairOf(1, 2, 3, 4), pairOf(undefined, 2)]], ["pairs", [pairOf(1, 2, 3)]],
  ["sumOfPairs", [pairOf(1, 2, 3, 4), pairOf(5, 6, 7, 8)]],
  ["whole", eightOf(5, 6)], ["whole", eightOf(5, undefined)], ["wholePair", pairOf(1, 2, 3, 4)], ["wholePair", pairOf(1, 2, undefined, 4)], ["wholePair", pairOf()],
  ["kept", TOPS], ["caught", TOPS], ["caught", [TOPS[0]]], ["caught", []], ["foundInALoop", TOPS, 3], ["foundInALoop", [TOPS[2]], 1], ["foundInALoop", [LIES[4]], 0],
  ...TOPS.flatMap((t): Row[] => [["wholeTop", t], ["found", [TOPS[2], t]], ["claimed", t]]),
  ...LIES.flatMap((t): Row[] => [["kept", [TOPS[0], t]], ["wholeTop", t], ["found", [t]]]),
]

/** The same script proves the same of a record narrowed in place (`wholePair`, seven steps) and by functions with a name (`whole`, nine). */
const THEOREMS = `
theorem whole_all {ε : Type} (a b c d e f g h : TsLean.JsNum) :
    (whole (ε := ε) ⟨⟨some a⟩, ⟨some b⟩, ⟨some c⟩, ⟨some d⟩, ⟨some e⟩, ⟨some f⟩, ⟨some g⟩, ⟨some h⟩⟩).run =
      some (.ok (some ⟨⟨a⟩, ⟨b⟩, ⟨c⟩, ⟨d⟩, ⟨e⟩, ⟨f⟩, ⟨g⟩, ⟨h⟩⟩)) := rfl
theorem wholePair_all {ε : Type} (a b c d : TsLean.JsNum) :
    (wholePair (ε := ε) ⟨⟨⟨some a⟩, ⟨some b⟩⟩, ⟨⟨some c⟩, ⟨some d⟩⟩⟩).run = some (.ok (some ⟨⟨⟨a⟩, ⟨b⟩⟩, ⟨⟨c⟩, ⟨d⟩⟩⟩)) := rfl
theorem whole_lie {ε : Type} (a b : TsLean.JsNum) (p : Record_HeldPoint) (hp : p.x = none) :
    (whole (ε := ε) ⟨⟨some a⟩, ⟨some b⟩, ⟨some a⟩, ⟨some b⟩, ⟨some a⟩, ⟨some b⟩, ⟨some a⟩, p⟩).run = some (.error (.model .unsupported)) := by
  simp [whole, isEight, hp, bind, pure, ExceptT.bind, ExceptT.pure, ExceptT.mk, ExceptT.run, ExceptT.bindCont, Option.getDM, TsLean.failModel]
theorem wholePair_lie {ε : Type} (a b : TsLean.JsNum) (p : Record_HeldPoint) (hp : p.x = none) :
    (wholePair (ε := ε) ⟨⟨⟨some a⟩, ⟨some b⟩⟩, ⟨⟨some a⟩, p⟩⟩).run = some (.error (.model .unsupported)) := by
  simp [wholePair, isPair, hp, bind, pure, ExceptT.bind, ExceptT.pure, ExceptT.mk, ExceptT.run, ExceptT.bindCont, Option.getDM, TsLean.failModel]
theorem whole_spec {ε : Type} (x : Record_HeldEight) (ha : x.a.x = some a) (hb : x.b.x = some b) (hc : x.c.x = some c) (hd : x.d.x = some d)
    (he : x.e.x = some e) (hf : x.f.x = some f) (hg : x.g.x = some g) (hh : x.h.x = some h) :
    ⦃⌜True⌝⦄ whole (ε := ε) x ⦃⇓ r => ⌜r.map (·.h.x) = some h⌝⦄ := by
  unfold whole isEight
  tsl_vcgen
  tsl_finish
theorem wholePair_spec {ε : Type} (x : Record_HeldPair) (h1 : x.left.from.x = some a) (h2 : x.left.to.x = some b) (h3 : x.right.from.x = some c)
    (h4 : x.right.to.x = some d) : ⦃⌜True⌝⦄ wholePair (ε := ε) x ⦃⇓ r => ⌜r.map (·.right.to.x) = some d⌝⦄ := by
  unfold wholePair isPair
  tsl_vcgen
  tsl_finish
`

describe("the narrowing of a record that several paths lead to (T-P6-400)", () => {
  it("16 levels that mention the next one twice are 16 functions, each written once", async () => {
    const deep = textOf(moduleText(await fixture()).join("\n"), "deep")
    // The last value is read once; each of the levels 1 to 16 has a function, and each of the levels 0 to 15 applies the next one twice.
    expect(count(deep, ".getDM")).toBe(1)
    expect(count(deep, /let narrowed_\d+ : /)).toBe(16)
    expect(count(deep, / ← narrowed_\d+ /)).toBe(32)
    expect(count(deep, "let record_")).toBe(1)
    expect(deep.split("\n").length).toBeLessThan(84)
  })

  it("from nine records written out a pair met again is a function; eight keep their text", async () => {
    const text = moduleText(await fixture()).join("\n")
    const shape = (name: string): readonly [functions: number, records: number] => [count(textOf(text, name), /let narrowed_\d+ : /), count(textOf(text, name), "let record_")]
    expect(shape("eight")).toEqual([0, 8])
    expect(shape("nine")).toEqual([1, 1])
    expect(shape("pairs")).toEqual([0, 7])
    expect(shape("whole")).toEqual([1, 1])
    expect(shape("tuples")).toEqual([1, 0])
    // A pair is what it takes and what it gives: neither alone says which function.
    expect(shape("mixed")).toEqual([4, 1])
    // Large, and no pair is met again: the text stays.
    expect(shape("line")).toEqual([0, 9])
    expect(textOf(text, "line")).not.toMatch(/ do\n +do\n/)
    // The leaf and the middle record, each reached through a field, a list, a tuple and an option.
    expect(shape("wholeTop")).toEqual([2, 1])
  })

  it("answers as Node does, a false claim is a model failure, and the same scripts prove both forms", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const text = moduleText(mod).join("\n")
    const guards = ROWS.map((row) => guard(mod, text, row))
    expect(guards.filter((g) => g.includes(".error (.model .unsupported)"))).toHaveLength(10 + 3 * LIES.length)
    const open = `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\nopen Std.Do`
    const head = `${HEADER([mod])}\n${text}\n${open}`
    const { status, output } = await lean(`${head}\n${guards.join("\n")}\n${THEOREMS}\n`, { name: "RecordNarrowingOnce", runTimeoutMs: 600000 })
    expect(output).not.toContain("error")
    expect(status).toBe(0)
  })
})
