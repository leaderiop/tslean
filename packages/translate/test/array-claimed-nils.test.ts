import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-197: a container a written type predicate claims holds something else (`xs: readonly (string | null)[]` as `null[]`, a
 * record, a tuple, a map or a function the same way) never gives the answer of the claim. Each row runs the fixture function in
 * Node and becomes a `#guard` on the emitted Lean, through the real compiler: a model failure exactly where what is read is not
 * what is claimed, and the value Node returns everywhere else. A constant is judged the same way by the reference run: refused
 * exactly where Lean fails, wherever a value is passed on without a read of it (T-P6-203). */

const DIR = "packages/translate/test/fixtures/array-claimed-nils"
const REL = `${DIR}/input.ts`
const CONSTANTS = `${DIR}/constants.ts`

type Args = readonly unknown[]
interface Case {
  readonly rows: readonly Args[]
  /** Is something read that is not what the predicate claims? */
  readonly fails: (...args: Args) => boolean
}

const product = (...lists: readonly (readonly unknown[])[]): readonly Args[] => lists.reduce<readonly Args[]>((rows, list) => rows.flatMap((r) => list.map((v) => [...r, v])), [[]])
/** The arrays of up to two of `values`. */
const arrays = (values: readonly unknown[]): readonly Args[] => [[], ...values.map((v) => [v]), ...product(values, values)]
const cases = (names: string, rows: readonly Args[], fails: Case["fails"]): readonly (readonly [string, Case])[] => names.split(" ").map((name) => [name, { rows, fails }])
const never = (): boolean => false

type Test = (v: unknown) => boolean
/** The claim is about every element: false when one fails `is`. No element is claimed of an empty array. */
const some = (isNot: Test) => (xs: unknown): boolean => (xs as Args | null | undefined)?.some(isNot) ?? false
const notNull: Test = (v) => v !== null
const notUndef: Test = (v) => v !== undefined
const notText: Test = (v) => typeof v !== "string"
const notNum: Test = (v) => typeof v !== "number"
const notA: Test = (v) => (v as { readonly k: string }).k !== "a"
/** `every(p)` with a `p` false of `except` alone: the claim is made when `except` is no element. */
const every = (except: Test, isNot: Test) => (xs: unknown): boolean => !(xs as Args).some(except) && (xs as Args).some(isNot)
const empty: Test = (v) => v === ""

const TEXTS = arrays([null, "q", ""])
const BOTHS = arrays([null, undefined, "q"])
const MIXED = arrays([7, "q", ""])
const VARIANTS = arrays([{ k: "a", n: 3 }, { k: "b", s: "q" }, { k: "b", s: "" }])
const NESTED = arrays([[], ["q"], [null], [null, ""]])
const SLOTS = [null, "q", ""].flatMap((v) => [0, 1].map((n) => ({ v, n })))
const PAIRS = product([null, "q", ""], [0, 1])
const slotLie: Test = (b) => (b as { n: number }).n > 0 && (b as { v: unknown }).v !== null
const slotNull: Test = (b) => (b as { v: unknown }).v !== null
const pairLie: Test = (p) => (p as Args)[1] === 1 && (p as Args)[0] !== null

const nullText = some(notNull)
const CASES = new Map<string, Case>([
  // A loop over the array, however it is written.
  ...cases("forAll forUnused forLet forReturn forTry forTypeof forLocal alias closure spread spreadBack returnedNull passed mapped someNull filtered lengthOf", product(TEXTS), nullText),
  ...cases("forEvery", product(TEXTS), every(empty, notNull)),
  ...cases("forLabel forBreak", product(TEXTS, [0, 1, 2]), nullText),
  ...cases("forNullOf", product(BOTHS), nullText),
  ...cases("forUndefOf", product(BOTHS), some(notUndef)),
  ...cases("everyNullOf", product(BOTHS), every((v) => v === undefined, notNull)),
  ...cases("everyUndefOf", product(BOTHS), every((v) => v === null, notUndef)),
  ...cases("forNullable", product(BOTHS), some((v) => v === undefined)),
  ...cases("forWritten forText forTextTest someText at0Text firstText returnedText", product(TEXTS), some(notText)),
  ...cases("everyText", product(TEXTS), every(empty, notText)),
  // Proved by the checker, so never false.
  ...cases("provenText", product(TEXTS), never),
  ...cases("forNum", product(MIXED), some(notNum)),
  ...cases("everyNum", product(MIXED), every(empty, notNum)),
  ...cases("forA forTag", product(VARIANTS), some(notA)),
  ...cases("everyA", product(VARIANTS), every((u) => (u as { s?: string }).s === "", notA)),
  ...cases("forDeep", product(NESTED), some(nullText)),
  ...cases("forOpt", product([null, ...TEXTS]), nullText),
  // `null` is claimed to be an array: the option is empty.
  ...cases("forOptNow", product([null, ...TEXTS]), (xs) => xs === null || nullText(xs)),
  ...cases("optionBoth optionPassed optionNow", product([null, undefined, ...TEXTS]), nullText),
  ...cases("optionTest", product([null, ...TEXTS]), never),
  ...cases("forField", product(TEXTS.map((xs) => ({ xs, n: 1 }))), (b) => nullText((b as { xs: unknown }).xs)),
  ...cases("fieldEvery", product(TEXTS.map((xs) => ({ xs, n: 1 }))), (b) => every(empty, notNull)((b as { xs: unknown }).xs)),
  ...cases("recXs", product(TEXTS.map((xs) => ({ xs }))), (b) => nullText((b as { xs: unknown }).xs)),
  ...cases("forElement elementLocal", product(NESTED), (xs) => nullText((xs as Args)[0])),
  // The value lands at the type its place is declared at: it is passed on as it is.
  ...cases("back backText passedBack countAll", product(TEXTS), never),
  ...cases("orElse", product([undefined, [], ["q"], [null, ""]], [[], [null], ["q"]]), never),
  ...cases("countNull", product([[], [null], [null, null]]), never),
  ...cases("unknownDeep unkLoop", product([null, "q", ""]), notNull),
  ...cases("unkTest", product([null, "q", ""]), (v) => v === null),
  ...cases("undefEl", product(arrays([undefined, "q", ""])), some(notUndef)),
  // A claim to a literal, and to no value at all, is not checked: the elements are the ones the list holds.
  ...cases("litArr emptyArr neverArr", product(arrays(["a", "q", ""])), never),
  // A record: only the field read is checked, and the whole record where it is read whole.
  ...cases("recField recIs recAnd recDestr recUpdate wideV wideNamed wideGiven", product(SLOTS), slotLie),
  ...cases("recAndN recN recBack wideN wideBack wideWhole", product(SLOTS), never),
  ...cases("recText recTest", product(SLOTS), (b) => (b as { n: number }).n > 0 && (b as { v: unknown }).v === null),
  ...cases("recordOpt", product([null, ...SLOTS]), (b) => b !== null && slotNull(b)),
  ...cases("recordChain", product([undefined, ...SLOTS]), (b) => b !== undefined && slotNull(b)),
  ...cases("recordChainText recordChainIs", product([undefined, ...SLOTS]), (b) => b !== undefined && (b as { v: unknown }).v === null),
  ...cases("gen", product([null, "q", ""].map((v) => ({ v }))), (b) => (b as { v: unknown }).v === "q"),
  ...cases("deep heldField", product(SLOTS.map((b) => ({ b }))), (d) => slotLie((d as { b: unknown }).b)),
  ...cases("boxes", product(arrays(SLOTS.slice(0, 4))), some(slotNull)),
  ...cases("boxElem", product(arrays(SLOTS.slice(0, 4))), some(slotLie)),
  ...cases("findSlot", product(arrays(SLOTS.slice(0, 4))), (xs) => slotNull((xs as Args).find((b) => (b as { n: number }).n > 0) ?? { v: null })),
  ...cases("memberField", product([{ k: "a", n: 3 }, { k: "b", s: "q" }].flatMap((u) => [null, "q", ""].map((v) => ({ u, v })))), never),
  // A tuple, a map, a function.
  ...cases("pair0 pair1 pairDestr", product(PAIRS), pairLie),
  ...cases("pairBack", product(PAIRS), never),
  ...cases("pairsOf", product(arrays(SLOTS.slice(1, 4).map((b) => [b, 2]))), some((p) => slotNull((p as Args)[0]))),
  ...cases("single", product([[null], ["q"], [""]]), (p) => notNull((p as Args)[0])),
  ...cases("mapLoopE mapSize", product([null, "q", ""]), notNull),
  ...cases("mapText", product([null, "q", ""]), (a) => a === null),
  // The predicate calls the function: it answers `false` for the empty text.
  ...cases("fnRes", product([null, "q", ""]), (s) => s === "q"),
  ...cases("fnOption", product([null, "q", ""], [true, false]), (s, c) => c === true && s === "q"),
  ...cases("literalField", product(arrays([{ k: "a", n: 3 }, { k: "b", n: 4 }])), never),
  ...cases("member memberFound", product(arrays([["q", "r"], ["q", 7]])), never),
  ...cases("filterDeep", product(NESTED), some(nullText)),
])

const fixture = async (path: string): Promise<TsirModule> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === path) as TsirModule
}

const exportsOf = async (path: string): Promise<Readonly<Record<string, unknown>>> => (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, unknown>

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "null":
      return "()"
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "lit":
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as Args)[i], t, mod)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "enum") return term(v, { k: "str" }, mod)
      if (decl?.k === "typeofUnion") return `(.${typeof v} ${term(v, { k: typeof v === "string" ? "str" : "num" }, mod)})`
      if (decl?.k === "union") {
        const tag = (v as Record<string, string>)[decl.tagField]!
        return `(.${tag} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType, mod)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const functionOf = (mod: TsirModule, name: string): TsirModule["functions"][number] => mod.functions.find((f) => f.name === name)!

/** A guard that the call gives the Lean `value`, or fails in the model when there is none. */
function guard(name: string, args: Args, value: string | undefined, mod: TsirModule): string {
  const call = `(${name} (ε := Empty) ${functionOf(mod, name).params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  const arm = value === undefined ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == (${value} : type_of% v)`
  return `#guard (match ${call}.run with | ${arm} | _ => false)`
}

const probe = (path: string, mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a container claimed to hold something else (T-P6-197)", () => {
  afterEach(() => {
    reference.enabled = true
  })

  it("gives Node's answer, or fails the model where a false claim is read, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const node = (await exportsOf(REL)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    const guards = [...CASES].flatMap(([name, { rows, fails }]) => rows.map((args) => guard(name, args, fails(...args) ? undefined : term(node[name]!(...args), functionOf(mod, name).result, mod), mod)))
    const outcome = await lean(probe(REL, mod, moduleText(mod).join("\n"), guards), { name: "ArrayClaimedNils", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with the answer of the false claim and one with a failure of a true claim are rejected", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const outcome = await lean(probe(REL, mod, moduleText(mod).join("\n"), [guard("forAll", [["q"]], "(TsLean.JsNum.int 1)", mod), guard("forAll", [[null]], undefined, mod)]), { name: "ArrayClaimedNilsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("a claim the model has no narrowing to is refused where the container is read whole", { timeout: 900000 }, async () => {
    const { declarations } = translate([await fixture(`${DIR}/refused.ts`)])
    const refused = [...declarations].filter(([, d]) => d.status !== "emitted")
    expect(refused.map(([id]) => id.split("#")[1]).sort()).toEqual(["functionPassed", "recursive", "recursiveMore", "tupleOfArray"])
    for (const [id, d] of refused) expect(d, id).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining("to a type the model has no narrowing to") })
  })

  it("a constant is refused where such a claim is false, and Lean rejects exactly those without the reference run", { timeout: 900000 }, async () => {
    const mod = await fixture(CONSTANTS)
    const node = await exportsOf(CONSTANTS)
    const [lied, kept] = ["lied", "true"].map((prefix) => Object.keys(node).filter((n) => n.startsWith(prefix)))
    const refused = [...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")
    expect(refused.map(([id]) => id.split("#")[1]).sort()).toEqual(lied!.sort())
    for (const [id, d] of refused) expect(d, id).toMatchObject({ code: "TSL-E502", detail: expect.stringMatching(/\((a value narrowed to a type|a result of a type) it does not have\)/) })
    reference.enabled = false
    const guards = kept!.map((n) => `#guard ${n} == (${term(node[n], mod.constants.find((c) => c.name === n)!.type, mod)} : type_of% ${n})`)
    const text = probe(CONSTANTS, mod, moduleText(mod).join("\n"), guards)
    const lines = text.split("\n")
    const { output } = await lean(text, { name: "ArrayClaimedNilsConstants" })
    // The `def` or the guard each error is in.
    const rejected = [...output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => lines.slice(0, Number(m[1])).findLast((l) => /^(def|#guard) /.test(l))!.split(" ")[1])
    expect([...new Set(rejected)].sort()).toEqual(lied!.sort())
  })
})
