import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { translateOne } from "./support/translate-one.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-251: a type predicate claims that a record, `{}` or a value of a library is another kind of value (`x is string` of a
 * `{ length: number }`), and the Lean value is still the one stored. A question about its kind has the answer of the value stored, which is
 * Node's, or is refused where its type does not decide it (`{}`), and a read of the value at the kind claimed is refused, whatever it is
 * read for. Each module is elaborated by the real compiler. */

const DIR = "packages/translate/test/fixtures/record-claimed-as-text"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Args = readonly unknown[]
const rows = (names: string, ...args: readonly Args[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, args])

// 5 is the length the predicates answer `false` for, and an empty text has the length 0.
const LENS = [{ length: 0 }, { length: 2 }, { length: 5 }]
const one = (v: unknown): Args => [v]
const CASES = new Map<string, readonly Args[]>([
  ...rows("otherwise kindOf kindTest kindOther truth truthIf negated whileTest listKind listTruth functionKind functionTest eitherList eitherKind mixedLength", ...LENS.map(one)),
  ...rows("andTest", ...LENS.flatMap((x) => [[x, true], [x, false]])),
  ...rows("pathKind", ...LENS.map((l) => [{ l }])),
  ...rows("elementKind", [[]], ...LENS.map((x) => [[x]])),
  ...rows("memberKind", ...LENS.map((x) => [[x, 1]])),
  ...rows("nilTest nilTruth nilKind nilKindTest", ...[undefined, ...LENS].map(one)),
  ...rows("nullTest nullKindTest", ...[null, ...LENS].map(one)),
  ...rows("setKind setTruth", [{ size: 0 }], [{ size: 2 }]),
  ...rows("dateKind numberTruth", [{}]),
  ...rows("kindsKind kindsTest kindsTruth kindsNull kindsUndefined kindsList", ...[true, false, ...LENS].map(one)),
  ...rows("asTuple", [[]], [[1, 2]]),
  ...rows("sameText", ["a"], ["ccc"]),
  ...rows("anyNil", [undefined], [{}]),
  ...rows("anyPresent", [{}]),
  ...rows("constantKind constantTest constantTruth constantList", []),
])

const taken = (held: string, claimed: string): string => `a value stored as a \`${held}\` that a type predicate or a test takes to a type the model has no narrowing to (\`${claimed}\`) has no emission`
/** `{}`, an `Effect` and an `Option`, as a refusal names them. */
const [ANY, EFFECT, OPTION] = ["lib:ts/__type#type", "pkg:effect/Effect#Effect", "pkg:effect/Option#Option"]
const said = (names: string, text: string): readonly (readonly [string, string])[] => names.split(" ").map((name) => [name, text])
const REFUSALS = new Map<string, string>([
  ...said("length returned passed named unusedName path pathReturned chain optional optionPresent coalesced element elementRead member loop closure", taken("Len", "str")),
  ...said("compared template concat unit method inList inRecord either orElse andThen assigned iterated spreadText thrown switched asserted asserts fieldClaim", taken("Len", "str")),
  ...said("typeofNarrowed typeofNarrowedText asUnion asUnionLength constant constantText", taken("Len", "str")),
  ...said("asLiteral", taken("Len", "EnumAB")),
  ...said("asOneLiteral asOneLiteralLength", taken("Len", "lit")),
  ...said("asList", taken("Len", "array")),
  ...said("asFnPassed asFnNoArg asFnOption", taken("Len", "fn")),
  ...said("asFnKinds", taken("BooleanOrLen", "fn")),
  ...said("optText optLength", taken("Opt", "str")),
  ...said("sizedSet", taken("Sized", "set")),
  ...said("sizedMap", taken("Sized", "map")),
  ...said("emptyText", taken("Empty", "str")),
  ...said("emptyNumber", taken("Empty", "num")),
  ...said("emptyBool", taken("Empty", "bool")),
  ...said("emptyDate", taken("Empty", "es/Date")),
  ...said("kinds kindsLength kindsRest kindsRestLength kindsToKinds", taken("BooleanOrLen", "str")),
  ...said("kindsList", taken("BooleanOrLen", "array")),
  // A test of `{}` names the type held, as it does where nothing is claimed.
  ...said("anyTypeof", "the type test `typeof` on a `lib` value is not decided by its static type"),
  ...said("anyTypeofTest anyPathTest", 'the type test `typeof "string"` on a `lib` value is not decided by its static type'),
  ...said("anyIsArray", "the type test `isArray` on a `lib` value is not decided by its static type"),
  ...said("anyInstanceof", "`instanceof Date` on a `lib` value that holds no `Date` has no emission"),
  ...said("anyTruth anyDateTruth", "the truthiness of a `lib` value is not decided by its static type"),
  ...said("anyText anyPathText anyCoalesced", taken(ANY, "str")),
  ...said("anyLiteral", taken(ANY, "EnumAB")),
  ...said("anyList", taken(ANY, "array")),
  ...said("anySet", taken(ANY, "set")),
  ...said("anyField", taken(ANY, "RecordK-71ac909169b2")),
  ...said("anyVariant", taken(ANY, "UnionAB-c70c68aece4d")),
  ...said("anyKinds", taken(ANY, "StringOrNumber")),
  ...said("anyCall", taken(ANY, "fn")),
  ...said("anyDate", taken(ANY, "es/Date")),
  ...said("anyEffect", taken(ANY, EFFECT)),
  ...said("dateCall", taken("es/Date", "fn")),
  ...said("effectCall", taken(EFFECT, "fn")),
  ...said("effectArgs", "a type predicate that narrows the elements to a type the model has no narrowing to has no emission"),
  ...said("plainRecord", taken("map", "RecordA-3478c8e44367")),
])

const fixture = async (path: string): Promise<TsirModule> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === path) as TsirModule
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
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${(v as Args).map((x, i) => term(x, type.elems[i]!, mod)).join(", ")})`
    case "lib":
      // `{}`, which holds an empty object here.
      return "(TsLean.TslValue.recV [])"
    case "option":
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "typeofUnion") return typeof v === "boolean" ? `(.boolean ${v})` : `(.record ${term(v, decl.members.find((m) => m.k === "ref")!, mod)})`
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** A row as a `#guard`: `answer` is Node's. */
function guard(name: string, args: Args, answer: unknown, mod: TsirModule): string {
  const constant = mod.constants.find((c) => c.name === name)
  if (constant !== undefined) return `#guard ${name} == ${term(answer, constant.type, mod)}`
  const fn = mod.functions.find((f) => f.name === name)!
  const call = `(${name} (ε := TsLean.TslValue) ${fn.params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  return `#guard (match ${call}.run with | some (.ok v) => v == ${term(answer, fn.result, mod)} | _ => false)`
}

describe("a record that a type predicate claims is another kind of value (T-P6-251)", () => {
  it("answers a question about its kind as the record it is: Node's value, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const answer = (name: string, args: Args): unknown => (typeof node[name] === "function" ? (node[name] as (...a: Args) => unknown)(...args) : node[name])
    const guards = [...CASES].flatMap(([name, list]) => list.map((args) => guard(name, args, answer(name, args), mod)))
    const text = [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...text, ...guards].join("\n"), { name: "RecordClaimed", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the kind the claim names is not the answer.
    const rejected = await lean([...text, guard("kindOf", [{ length: 2 }], "string", mod)].join("\n"), { name: "RecordClaimedControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at the function that reads it as that kind, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = await fixture(REFUSED)
    const refused = [...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")
    expect(refused.map(([id]) => id.split("#")[1]).sort()).toEqual([...REFUSALS.keys()].sort())
    for (const [id, d] of refused) expect(d, id).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining(REFUSALS.get(id.split("#")[1]!)!) })
    const outcome = await lean([HEADER([mod]), moduleText(mod).join("\n")].join("\n"), { name: "RecordClaimedRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  // No type of the source has a function that is assignable to it and is a record, and the front end writes a nil test as an equality, so
  // these are TSIR.
  it("is the function that is stored where it is claimed to be a record, and a union of kinds is no nil", () => {
    const [span, num, str] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const, { k: "str" } as const]
    const claimed = { k: "ref", decl: "t:input.ts#R" } as TsirType
    const types = [{ k: "record", id: "t:input.ts#R", name: "R", exact: true, fields: [{ name: "length", type: num, optional: false }] }, { k: "typeofUnion", id: "t:input.ts#Kinds", name: "Kinds", members: [{ k: "bool" }, claimed] }] as unknown as readonly TsirTypeDecl[]
    const f = { k: "var", ref: "l:f", type: claimed, span }
    const emit = (expr: unknown): string => {
      const { outcome, bodyLines } = translateOne({ expr: expr as TsirExpr }, { params: { f: { k: "fn", params: [num], result: num, throws: null }, x: { k: "ref", decl: "t:input.ts#Kinds" } as TsirType }, types })
      return outcome.status === "emitted" ? bodyLines.join("\n") : outcome.detail
    }
    expect(emit({ k: "typeTest", op: "typeof", arg: f, value: null, type: str, span })).toContain('(TsLean.JsString.ofUtf16 "function")')
    expect(emit({ k: "field", obj: f, name: "length", optionalChain: false, type: num, span })).toContain(taken("fn", "R"))
    for (const op of ["isNull", "isUndef"]) expect(emit({ k: "typeTest", op, arg: { k: "var", ref: "l:x", type: str, span }, value: null, type: { k: "bool" }, span })).toBe("return false")
  })

  // Of these the source has no claim that TypeScript accepts, or none that shows the kind by itself, so they are TSIR.
  const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
  const read = (held: unknown, claimed: unknown, test?: string, result?: unknown): string => {
    const x = { k: "var", ref: "l:x", type: claimed, span }
    const expr = test === undefined ? x : { k: "typeTest", op: test, arg: x, value: null, type: { k: test === "typeof" ? "str" : "bool" }, span }
    const { outcome, bodyLines } = translateOne({ expr: expr as TsirExpr }, { params: { x: held as TsirType }, ...(result === undefined ? {} : { result: result as TsirType }) })
    return outcome.status === "emitted" ? bodyLines.join("\n") : outcome.detail
  }
  const fn = { k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null }
  const lib = (model: string, ...args: readonly unknown[]): unknown => ({ k: "lib", model, args })
  const es = (name: string): unknown => ({ k: "opaque", origin: { k: "lib", name } })

  it("is the container that is stored where it is claimed to be a function", () => {
    const num = { k: "num" }
    for (const held of [{ k: "set", elem: num }, { k: "map", key: { k: "str" }, value: num }, { k: "array", elem: num, readonly: true }, { k: "tuple", elems: [num, num], readonly: true }]) {
      const name = held.k
      expect(read(held, fn), name).toContain(taken(name, "fn"))
      expect(read(held, fn, "typeof"), name).toContain('(TsLean.JsString.ofUtf16 "object")')
    }
  })

  it("is as it is where it is claimed to be another value the model does not see into, and refused where that one has a carrier of its own", () => {
    const [any, error, date, regExp, option] = [lib("lib:ts/__type#type"), es("es/Error"), es("es/Date"), es("es/RegExp"), lib(OPTION, { k: "num" })]
    for (const [held, claimed] of [[any, lib("lib:ts/Handle#type")], [any, error], [error, es("es/TypeError")], [lib("pkg:a/M#A"), lib("pkg:a/M#B")]]) expect(read(held, claimed), JSON.stringify(claimed)).toBe("return x")
    const handle = lib("lib:ts/Handle#type")
    expect(read(any, handle, undefined, { k: "option", some: handle, none: "undef" })).toBe("return (some x)")
    expect(read(any, option)).toContain(taken(ANY, OPTION))
    expect(read(option, any)).toContain(taken(OPTION, ANY))
    expect(read(error, date)).toContain(taken("es/Error", "es/Date"))
    expect(read(any, regExp)).toContain(taken(ANY, "es/RegExp"))
    expect(read(date, regExp)).toContain(taken("es/Date", "es/RegExp"))
    expect(read(option, lib(EFFECT, { k: "num" }, { k: "num" }, { k: "num" }))).toContain(taken(OPTION, EFFECT))
  })
})
