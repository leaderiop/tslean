import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-253: a type predicate claims that a place `T | undefined` is `T & { … }`, which has no TSIR shape. The read keeps the type the
 * place is declared at, without each nil the claimed type leaves out: a true claim gives Node's value, and a false one is a model
 * failure, never the nil. Each module is elaborated by the real compiler. */

const DIR = "packages/translate/test/fixtures/present-by-claimed-intersection"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
const TEXTS = ["", "a", "bcd"]
const undef = [undefined, ...TEXTS]
const nul = [null, ...TEXTS]
const nils = [undefined, null, ...TEXTS]
const each = (names: string, values: Args): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, values.map((v) => [v])])

/** The arguments of every function of the fixture. */
const CASES = new Map<string, readonly Args[]>([
  ...each("length element returned returnedWide passed template shorthand listed negated andLength closure asserted optional bang tested bothLength keepsInferred genericBound genericBoundClaim never unresolvedIndex unresolvedConditional voidKept", undef),
  ...each("nullLength nullReturned nullElement neverNull", nul),
  ...each("nilsLength nilsReturned nilsElement keepsUndefined keepsUndefinedLength keepsNull keepsNils", nils),
  ...each("loop callback", [[], TEXTS, ["a", undefined]]),
  ["fieldOfKeys", undef.flatMap((a) => ["a", "b"].map((k) => [a, k]))],
  ["fieldOfKeysChain", TEXTS.flatMap((a) => ["a", "b"].map((k) => [a, k]))],
  ["reassigned", undef.flatMap((p) => undef.map((r) => [p, r]))],
  ...each("litLength litReturned", [undefined, "a", "bcd"]),
  ...each("levelReturned levelLength", [null, "low", "high"]),
  ...each("added", [undefined, 0, 4]),
  ...each("listLength listElement listReturned", [undefined, [], [4, 5]]),
  ...each("listNils", [undefined, null, [], [4, 5]]),
  ...each("setSize setHas", [undefined, new Set(), new Set(["a", "b"])]),
  ...each("mapSize", [null, new Map(), new Map([["a", 4]])]),
  ...each("dateTime", [undefined, new Date(0), new Date(7)]),
  ...each("dateNils", [undefined, null, new Date(0), new Date(7)]),
  ...each("kindsReturned", [undefined, "", "a", 4]),
  ...each("field fieldReturned fieldKey genericField", undef.map((f) => ({ f }))),
  ...each("fieldOptional fieldOptionalKept", [{}, ...TEXTS.map((f) => ({ f }))]),
  ...each("fieldNested", undef.map((f) => ({ h: { f } }))),
  ...each("fieldChain", [undefined, ...undef.map((f) => ({ f }))]),
  ...each("fieldChainKept", [undefined, ...TEXTS.map((f) => ({ f }))]),
  ...each("item itemKept genericItem", [[], ...TEXTS.map((x) => [x])]),
  ...each("itemUnit itemUnitKept", TEXTS),
  ...each("neverField", TEXTS.map((f) => ({ f }))),
  ...each("itemHeld", [[], ...undef.map((x) => [x])]),
  ...each("itemChain", [undefined, [], ...TEXTS.map((x) => [x])]),
  ...each("member", undef.map((x) => [x, 1])),
  ...each("neverMember", TEXTS.map((x) => [x, 1])),
  ...each("memberNull", nul.map((x) => [x, 1])),
  ...each("memberChain", [undefined, ...TEXTS.map((x) => [x, 1])]),
  ...each("genericText genericPresent genericClaim", undef),
  ...each("genericNull", nul),
  ...each("genericNils genericOnlyNull genericPresentNils genericBoundNull genericInferred", nils),
])

/** The rows where the claim is false of the value read: a model failure. Every other row is Node's value. */
const absent = (x: unknown): boolean => x === undefined || x === null
const no = (): boolean => false
const at = (read: (arg: any) => unknown) => ([arg]: Args): boolean => absent(read(arg))
const FAILS = new Map<string, (args: Args) => boolean>([
  // The nil is asked of the value, or the claim keeps it, or a test of the program decides.
  ...["tested", "keepsNils", "fieldChainKept", "memberChain", "genericText", "genericNull", "genericNils", "genericOnlyNull", "genericField", "genericItem", "never", "neverNull", "neverField", "neverMember", "genericBound", "genericBoundNull", "fieldOfKeysChain", "keepsInferred", "fieldOptionalKept", "itemKept", "itemHeld", "itemUnitKept", "unresolvedIndex", "unresolvedConditional", "voidKept"].map((name) => [name, no] as const),
  ...["keepsUndefined", "keepsUndefinedLength", "genericInferred"].map((name) => [name, ([e]: Args) => e === null] as const),
  ["keepsNull", ([e]) => e === undefined],
  ...["loop", "callback"].map((name) => [name, ([xs]: Args) => (xs as Args).some(absent)] as const),
  ["reassigned", ([p, r]) => absent(p) || (p !== "" && absent(r))],
  ...["field", "fieldReturned", "fieldKey", "fieldOptional", "fieldChain"].map((name) => [name, at((o) => o?.f)] as const),
  ["fieldOfKeys", ([a, k]) => k === "a" && absent(a)],
  ["fieldNested", at((o) => o.h.f)],
  ...["item", "itemUnit", "itemChain", "member", "memberNull"].map((name) => [name, at((xs) => xs?.[0])] as const),
])

const fixture = async (path: string): Promise<{ readonly mod: TsirModule; readonly refused: ReadonlyMap<string, string> }> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const refused = outcomes.filter((o) => o.decl.startsWith(`v:${path}#`) && o.status !== "extracted").map((o) => [o.decl.split("#")[1]!, o.codes.join()] as const)
  return { mod: program.modules.find((m) => m.path === path) as TsirModule, refused: new Map(refused) }
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "lit":
      return term(v, { k: "str" }, mod)
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${(v as Args).map((x, i) => term(x, type.elems[i]!, mod)).join(", ")})`
    case "set":
      return `(TsLean.JsSet.mk [${[...(v as ReadonlySet<unknown>)].map((x) => `TsLean.JsKey.str ${term(x, type.elem, mod)}`).join(", ")}])`
    case "map":
      return `(TsLean.JsMap.mk [${[...(v as ReadonlyMap<string, unknown>)].map(([k, x]) => `(TsLean.JsKey.str ${term(k, type.key, mod)}, ${term(x, type.value, mod)})`).join(", ")}])`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      return absent(v) ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "typeofUnion") return typeof v === "string" ? `(.string ${term(v, { k: "str" }, mod)})` : `(.number ${term(v, { k: "num" }, mod)})`
      if (decl?.k === "enum") return term(v, { k: "str" }, mod)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  if (v instanceof Date) return `(TsLean.JsDate.cellOfInt ${v.getTime()})`
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** A row as a `#guard`: Node's value, or the model failure of a false claim. */
function guard(name: string, args: Args, node: () => unknown, mod: TsirModule, text: string): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const fails = (FAILS.get(name) ?? (([e]: Args) => absent(e)))(args)
  // A function that throws has a fixed error type.
  const call = `(${name}${text.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${fn.params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  const run = `${call}.run`
  if (fails) return `#guard (match ${run} with | some (.error (.model .unsupported)) => true | _ => false)`
  let expected: string
  try {
    expected = `some (.ok v) => v == (${term(node(), fn.result, mod)} : type_of% v)`
  } catch (error) {
    if ((error as Error).message !== "empty") throw error
    expected = "some (.error (.thrown _)) => true"
  }
  return `#guard (match ${run} with | ${expected} | _ => false)`
}

describe("a place that a type predicate claims present by an intersection (T-P6-253)", () => {
  it("is read as the present value: Node's where the claim is true, a model failure where it is false, in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod, refused } = await fixture(REL)
    expect([...refused]).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guard(name, args, () => node[name]!(...args), mod, emitted)))
    const text = [HEADER([mod]), emitted, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...text, ...guards].join("\n"), { name: "PresentByClaim", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the nil is not the answer of a false claim.
    const control = await lean([...text, "#guard (match (element (ε := TsLean.TslValue) none).run with | some (.ok none) => true | _ => false)"].join("\n"), { name: "PresentByClaimControl", runTimeoutMs: 600000 })
    expect(control.output).toContain("did not evaluate to `true`")
  })

  it("is refused where the place has no one declared type to keep, or one with no emission", async () => {
    const { mod, refused } = await fixture(`${DIR}/refused.ts`)
    expect([...refused].sort()).toEqual([["keys", "TSL-E108"], ["unknownBang", "TSL-E108"], ["variants", "TSL-E108"]])
    // A member that holds `null`, read through a chain, may be either nil.
    expect(mod.functions.find((f) => f.name === "chainedNull")!.body[0]).toMatchObject({ value: { then: { type: { k: "option", some: { k: "str" }, none: "both" } } } })
    const untranslated = [...translate([mod]).declarations].flatMap(([id, d]) => (d.status === "emitted" ? [] : [[id.split("#")[1], d]] as const))
    // An element of a list of `unknown` values is the carrier, as a name declared `unknown` is (T-P6-215): no conversion to the claimed type.
    expect(untranslated).toEqual([["chainedNull", expect.objectContaining({ code: "TSL-E500" })], ["nested", expect.objectContaining({ code: "TSL-E507" })], ["orElse__opt(str,undef)", expect.objectContaining({ code: "TSL-E500", detail: expect.stringContaining("nested option type") })], ["unknownItem", expect.objectContaining({ code: "TSL-E512" })]])
  })
})
