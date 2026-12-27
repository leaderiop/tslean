import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { atKnownVoids } from "../src/void-values.ts"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"

/** T-BLT-12: a method call on the value of an optional chain (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`)
 * is the plain call mapped over the chain's `Option`, inside the `some` branch: the arguments are evaluated only when
 * the chain is present (ECMA-262 §13.3.9), and `undefined` from the member and from the short-circuit are the same
 * `none`. Each row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the
 * emitted Lean, through the real compiler.
 *
 * The front end selects the call form on the payload of the option receiver (T-BLT-31), so a member that has a form is
 * a `libCall` the `FACADE` row runs on (its argument layout, `slice`'s absent end, a set's key kind); a member no form
 * accepts (`toUpperCase`, `repeat`, `forEach`) stays an external, implemented here on the library's own functions
 * (the members' models, as `collection-constructors.test.ts` does for `Map#set`). Both run on the extractor's
 * own module: nothing is re-typed. `broad.ts` holds the T-BLT-12 reviewer's probes and the chain-versus-member rows. */

const DIR = "packages/translate/test/fixtures/optional-chain-calls"
const REL = `${DIR}/input.ts`
const BROAD = `${DIR}/broad.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"error"`: Lean must NOT produce `.ok` (the Node value is not compared): the model fails where Node does not. */
  readonly lean?: "error"
}

const ROWS: readonly Row[] = [
  // `o?.a.map(f)`: present and absent
  { fn: "mapped", args: [{ a: [1, 2] }] },
  { fn: "mapped", args: [{ a: [] }] },
  { fn: "mapped", args: [undefined] },
  // `o?.s.toUpperCase()`
  { fn: "upper", args: [{ s: "abc" }] },
  { fn: "upper", args: [{ s: "" }] },
  { fn: "upper", args: [undefined] },
  // `o?.m.get(k)`: the key present, the key missing (the member returns `undefined`), the chain absent (flatten)
  { fn: "lookup", args: [{ m: new Map([["k", 7]]) }, "k"] },
  { fn: "lookup", args: [{ m: new Map([["k", 7]]) }, "z"] },
  { fn: "lookup", args: [{ m: new Map() }, "k"] },
  { fn: "lookup", args: [undefined, "k"] },
  // rows whose argument layout reads the receiver or the element type
  { fn: "has", args: [{ st: new Set(["a"]) }, "a"] },
  { fn: "has", args: [{ st: new Set(["a"]) }, "b"] },
  { fn: "has", args: [undefined, "a"] },
  { fn: "hasNum", args: [{ ns: new Set([1, 2]) }, 2] },
  { fn: "hasNum", args: [{ ns: new Set([1, 2]) }, 3] },
  { fn: "hasNum", args: [undefined, 3] },
  { fn: "slice", args: [{ a: [1, 2, 3] }, 1] },
  { fn: "slice", args: [{ a: [1, 2, 3] }, 5] },
  { fn: "slice", args: [undefined, 1] },
  { fn: "sliceAll", args: [{ a: [1, 2, 3] }] },
  { fn: "sliceAll", args: [{ a: [] }] },
  { fn: "sliceAll", args: [undefined] },
  { fn: "includes", args: [{ a: [1, 2] }, 2] },
  { fn: "includes", args: [{ a: [1, 2] }, 3] },
  { fn: "includes", args: [undefined, 3] },
  { fn: "indexOf", args: [{ a: [4, 5, 6] }, 6] },
  { fn: "indexOf", args: [{ a: [4, 5, 6] }, 9] },
  { fn: "indexOf", args: [undefined, 9] },
  // `find` returns `T | undefined`: found, not found, chain absent
  { fn: "found", args: [{ a: [1, 5, 9] }, 3] },
  { fn: "found", args: [{ a: [1] }, 3] },
  { fn: "found", args: [undefined, 3] },
  { fn: "atFirst", args: [{ a: [7] }] },
  { fn: "atFirst", args: [{ a: [] }] },
  { fn: "atFirst", args: [undefined] },
  // Short-circuit. `"ab".repeat(n)` throws a RangeError for a negative count: absent, it is never called; present, the
  // failure propagates (Node throws; the model's external fails).
  { fn: "guarded", args: [undefined, -1] },
  { fn: "guarded", args: [{ a: [1] }, 0] },
  { fn: "guarded", args: [{ a: [2] }, 1] },
  { fn: "guarded", args: [{ a: [1] }, -1] },
  // The same with an argument the model fails on (`x + 0.5` is not an integer) where Node does not: absent, it never
  // runs (`some (.ok none)`); present and on a plain receiver it does run, so the absent row cannot pass vacuously.
  { fn: "lazyArg", args: [undefined, 3] },
  { fn: "lazyArg", args: [{ a: [1] }, 3], lean: "error" },
  { fn: "eagerArg", args: [{ a: [1] }, 3], lean: "error" },
  // a chain two links deep, and a chain whose continuation is a field then a call
  { fn: "deep", args: [{ a: { b: [1, 2] } }] },
  { fn: "deep", args: [{}] },
  { fn: "deep", args: [undefined] },
  { fn: "nested", args: [{ p: { q: "hi" } }] },
  { fn: "nested", args: [undefined] },
  // one link: the receiver is an optional parameter itself
  { fn: "single", args: [[1, 2]] },
  { fn: "single", args: [undefined] },
  { fn: "viaAlias", args: [[3]] },
  { fn: "viaAlias", args: [undefined] },
  // the receiver is an index read, already an option: not wrapped again
  { fn: "viaIndex", args: [["ab", "c"], 0] },
  { fn: "viaIndex", args: [["ab"], 5] },
  { fn: "viaIndex", args: [[], 0] },
  // a call on the value of a call on a chain: the inner result is the outer receiver
  { fn: "chained", args: [{ a: [1, 2] }] },
  { fn: "chained", args: [{ a: [5] }] },
  { fn: "chained", args: [undefined] },
  // regression: the plain receiver
  { fn: "plain", args: [{ a: [1, 2] }] },
]

async function fixture(rel: string = REL): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === rel) as TsirModule
}

/** The Lean term of a JavaScript value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int ${(v as number) < 0 ? `(${v})` : v})`
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "bool":
      return v ? "true" : "false"
    case "void":
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "map":
      return [...(v as Map<string, unknown>)].reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${term(k, { k: "str" }, mod)}) ${term(x, type.value, mod)})`, "TsLean.JsMap.empty")
    case "set": {
      const key = type.elem.k === "num" ? "num" : "str"
      return [...(v as Set<unknown>)].reduce<string>((s, k) => `(TsLean.JsSet.add ${s} (TsLean.JsKey.${key} ${term(k, type.elem, mod)}))`, "TsLean.JsSet.empty")
    }
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record") throw new Error(`not a record: ${type.decl}`)
      const record = v as Record<string, unknown>
      const fields = decl.fields.map((f) => `${f.name} := ${f.optional && f.type.k !== "option" ? term(record[f.name], { k: "option", some: f.type, none: "undef" }, mod) : term(record[f.name], f.type, mod)}`)
      return `({ ${fields.join(", ")} } : ${declName(type.decl, "record")})`
    }
    default:
      throw new Error(`no Lean term at ${type.k}`)
  }
}

function resultTerm(row: Row, v: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  return term(v, fn.result, mod)
}

function guardFor(row: Row, node: { readonly value?: unknown; readonly threw: boolean }, mod: TsirModule, generic: ReadonlySet<string>): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const params = fn.params.map((p, i) => term(row.args[i], p.type, mod))
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${params.join(" ")})`
  const head = `-- ${row.fn}(${row.args.map((a) => (a instanceof Map || a instanceof Set ? `${a.constructor.name}(${JSON.stringify([...a])})` : (JSON.stringify(a) ?? "undefined"))).join(", ")}) — Node: ${node.threw ? "throws" : (JSON.stringify(node.value) ?? "undefined")}`
  if (row.lean === "error") return `${head} (Lean must not be .ok)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  if (node.threw) return `${head}\n#guard (match ${call}.run with | some (.error _) => true | _ => false)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${resultTerm(row, node.value, mod)}) | _ => false)`
}

/** The functions whose error type is generic (`{ε : Type}`): called at `Empty`. A function that calls an external, or
 * throws, has the opaque carrier instead. */
function genericFunctions(mod: TsirModule): ReadonlySet<string> {
  const translation = translate([mod])
  return new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
}

async function guardsOf(mod: TsirModule, rows: readonly Row[] = ROWS, rel: string = REL): Promise<string[]> {
  const exports = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, (...xs: unknown[]) => unknown>
  const generic = genericFunctions(mod)
  return rows.map((row) => {
    try {
      return guardFor(row, { value: exports[row.fn]!(...row.args), threw: false }, mod, generic)
    } catch {
      return guardFor(row, { threw: true }, mod, generic)
    }
  })
}

/** The library models the externals the extractor's module calls (implemented on the same functions the `FACADE` rows
 * and the library tests use). A member that returns an option already (`get`, `find`, `at`) is the model as it is; any
 * other is `some` of it when the external is declared for a chain (its result is `T | undefined`). */
function standIn(sig: { readonly name: string; readonly decl: string }): string {
  const arity = (sig.decl.match(/\(p\d+ :/g) ?? []).length
  const chain = / : TsLean\.JsResult ε \(Option /.test(sig.decl)
  const some = (call: string): string => (chain ? `do let r ← ${call}; pure (some r)` : call)
  const body = (() => {
    if (sig.name.startsWith("ext_es_Array_prototype_map_")) return some("TsLean.Array.mapM p1 p0")
    if (sig.name.startsWith("ext_es_String_prototype_toUpperCase_")) return some("TsLean.JsString.toUpperCase p0")
    if (sig.name.startsWith("ext_es_String_prototype_toLowerCase_")) return some("TsLean.JsString.toLowerCase p0")
    if (sig.name.startsWith("ext_es_Array_prototype_forEach_")) return `do let _ ← TsLean.Array.mapM p1 p0; pure ${chain ? "none" : "()"}` // \`forEach\` returns \`undefined\`
    if (sig.name.startsWith("ext_es_Set_prototype_has_")) {
      if (sig.decl.includes("(p1 : TsLean.JsNum)")) return some("TsLean.JsSet.hasM p0 (TsLean.JsKey.num p1)")
      return chain ? "pure (some (p0.has (.str p1)))" : "pure (p0.has (.str p1))"
    }
    if (sig.name.startsWith("ext_es_Array_prototype_slice_")) return some(arity === 1 ? "TsLean.Array.slice p0 (TsLean.JsNum.int 0) (TsLean.Array.length p0)" : "TsLean.Array.slice p0 p1 (TsLean.Array.length p0)")
    if (sig.name.startsWith("ext_es_Array_prototype_includes_")) return some("TsLean.Array.includesM TsLean.Array.sameValueZeroNumM p0 p1")
    if (sig.name.startsWith("ext_es_Array_prototype_indexOf_")) return some("TsLean.Array.indexOfM TsLean.Array.strictNumM p0 p1")
    if (sig.name.startsWith("ext_es_Array_prototype_find_")) return "TsLean.Array.findM p1 p0"
    if (sig.name.startsWith("ext_es_Array_prototype_at_")) return "TsLean.Array.atIndex p0 p1"
    // `s.repeat(n)`: a negative count is a RangeError (the model's external fails; `repeatStr` needs the error value).
    if (sig.name.startsWith("ext_es_String_prototype_repeat_")) return `match p1 with | .int n => if n < 0 then TsLean.failModel .unsupported else pure ${chain ? "(some " : "("}(⟨(List.replicate n.toNat p0.units.toList).flatten.toArray⟩ : TsLean.JsString)) | _ => TsLean.failModel .unsupported`
    throw new Error(`no stand-in for the external ${sig.name}`)
  })()
  return `${sig.decl.replace(/^opaque /, "def ")} := ${body}`
}

/** The header with the corpus externals' `opaque`s removed (the probe declares the ones the module calls itself). */
const withoutOpaques = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

describe("method calls on an optional chain, in the real Lean compiler against fresh Node runs (T-BLT-12)", () => {
  it("every extractor-recorded call agrees with Node (extCall rows, the members' models as externals)", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const guards = await guardsOf(mod)
    const externals = collectExternalSignatures(atKnownVoids([mod])).map(standIn)
    const emitted = moduleText(mod).join("\n")
    const text = [
      withoutOpaques(mod),
      `namespace TsLeanCorpus.External`,
      ...externals,
      `end TsLeanCorpus.External`,
      emitted,
      `open ${namespacePrefix(REL)}`,
      ...guards,
    ].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
    // The call is inside the `some` branch, with the receiver unwrapped; nothing applies an external to the `Option`.
    expect(emitted).toMatch(/\| some v_\d+ => do\n\s+let res_\d+ ← TsLeanCorpus\.External\.ext_es_\w+_[0-9a-f]{8} v_\d+/)
    // `Map#get` is a library row whose own option is the chain's (T-P2-138): flattened, never wrapped.
    expect(emitted).toMatch(/\| some v_\d+ => do\n\s+pure \(TsLean\.JsMap\.get v_\d+ \(TsLean\.JsKey\.str k\)\)/)
    // The argument's own binding (`repeat`) is inside the `some` branch too, after the unwrapping.
    expect(emitted).toMatch(/\| some v_\d+ => do\n\s+let operand_\d+ ← TsLean\.External\.kept [^\n]* TsLean\.External\.whole\n\s+let es_String_prototype_repeat_\d+ ← TsLeanCorpus\.External\.ext_es_String_prototype_repeat_[0-9a-f]{8} /)
    expect(emitted).not.toMatch(/External\.ext_\w+ \(_root_\.Option/)
  })

  it("every call that has a form is the extractor's own libCall, and its FACADE row runs on the payload (T-BLT-31)", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const text = JSON.stringify(mod)
    // The front selected the forms; no member that has one is an external any more.
    for (const ext of ["map", "find", "slice", "includes", "indexOf"]) expect(text).not.toContain(`"ext":"x:es/Array#prototype.${ext}"`)
    expect(text).not.toContain(`"ext":"x:es/Set#prototype.has"`)
    expect(text).toContain('"form":"Array.map"')
    const emitted = moduleText(mod).join("\n")
    expect(translate([mod]).projectRefusals).toEqual([])
    // The rows run on the payload `v`, never on the `Option`: `slice`'s absent end reads the payload's length.
    expect(emitted).toMatch(/TsLean\.Array\.slice v_\d+ \(TsLean\.JsNum\.int 0\) \(TsLean\.Array\.length v_\d+\)/)
    // A pure row with pure arguments is the `Option` combinator.
    expect(emitted).toMatch(/_root_\.Option\.map \(fun v_\d+ => \(TsLean\.JsSet\.has v_\d+ \(TsLean\.JsKey\.str k\)\)\)/)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const externals = collectExternalSignatures(atKnownVoids([mod])).map(standIn)
    const mapped = mod.functions.find((f) => f.name === "mapped")!
    // `mapped({a: [1]})` is `some [2]`, not `none`.
    const wrong = `#guard (match (mapped (ε := Empty) ${term({ a: [1] }, mapped.params[0]!.type, mod)}).run with | some (.ok v) => decide (v = none) | _ => false)`
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, wrong].join("\n")
    const result = await lean(text)
    expectRejected(result, FALSE_GUARD)
  })

  it("a void member on a chain is unit-valued; what stays refused is named (hand-built TSIR)", () => {
    const unit = translate([chainModule("each", "ext", "forEach", OPT_ARR, UNDEF, [UNIT_FN])])
    expect(unit.declarations.get("v:t.ts#each")).toMatchObject({ status: "emitted" })
    const emitted = unit.files[unit.modules.get("t.ts")!.file]!
    expect(emitted).toMatch(/\| none => pure \(\)\n\s+\| some v_(\d+) => do\n\s+let callback_\d+ ← TsLean\.External\.called v_\1 [\s\S]*?\n\s+let _ ← TsLeanCorpus\.External\.ext_es_Array_prototype_forEach_[0-9a-f]{8} v_\1 /)
    const refusal = (name: string, detail: string, mod: TsirModule): void => {
      expect(translate([mod]).declarations.get(`v:t.ts#${name}`)).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining(detail) })
    }
    // a tuple is a product, not a list: neither node kind applies the array members to it
    refusal("pairExt", "tuple receiver", chainModule("pairExt", "ext", "slice", OPT_TUPLE, OPT_TUPLE, []))
    refusal("pairLib", "tuple receiver", chainModule("pairLib", "lib", "slice", OPT_TUPLE, OPT_TUPLE, [], "Array.slice"))
    // the chain's value is `T | undefined`: a plain number cannot be it
    refusal("badExt", "optional-chain receiver", chainModule("badExt", "ext", "indexOf", OPT_ARR, NUM, [ONE]))
    refusal("badLib", "optional-chain receiver", chainModule("badLib", "lib", "indexOf", OPT_ARR, NUM, [ONE], "Array.indexOf:num"))
  })

  it("the receiver's option is found through an alias (hand-built: the front inlines aliases of unions today)", () => {
    const alias = { k: "alias", id: "t:t.ts#MaybeNums", name: "MaybeNums", target: OPT_ARR } as unknown as TsirModule["types"][number]
    const viaAlias = { k: "ref", decl: "t:t.ts#MaybeNums" } as unknown as TsirType
    const mod = { ...chainModule("aliased", "ext", "indexOf", viaAlias, OPT_NUM, [ONE]), types: [alias] } as TsirModule
    const t = translate([mod])
    expect(t.declarations.get("v:t.ts#aliased")).toMatchObject({ status: "emitted" })
    expect(t.files[t.modules.get("t.ts")!.file]!).toMatch(/\| none => pure none\n\s+\| some v_\d+ => do/)
  })
})

const SPAN = { file: "t.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as const
const UNDEF = { k: "undef" } as const
const OPT_ARR = { k: "option", some: { k: "array", elem: NUM, readonly: false }, none: "undef" } as const
const OPT_NUM = { k: "option", some: NUM, none: "undef" } as const
const OPT_TUPLE = { k: "option", some: { k: "tuple", elems: [NUM, NUM], readonly: false }, none: "undef" } as const
const ONE = { k: "lit", value: 1, type: { k: "lit", value: 1 }, span: SPAN } as unknown as TsirExpr
const UNIT_FN = { k: "lambda", params: [{ id: "l:x", name: "x", type: NUM }], body: { k: "var", ref: "l:x", type: NUM }, captures: [], type: { k: "fn", params: [NUM], result: NUM, throws: null }, span: SPAN } as unknown as TsirExpr

/** `function name(a: T | undefined) { return a?.member(...args) }` as TSIR: an `extCall`, or a `libCall` of `form`. */
function chainModule(name: string, kind: "ext" | "lib", member: string, receiver: TsirType, result: TsirType, args: readonly TsirExpr[], form?: string): TsirModule {
  const a = { k: "var", ref: "l:a", type: receiver }
  const call =
    kind === "ext"
      ? { k: "extCall", ext: `x:es/Array#prototype.${member}`, receiver: a, args, type: result, span: SPAN }
      : { k: "libCall", model: `lib:es/Array#prototype.${member}`, form, receiver: a, args, type: result, span: SPAN }
  return {
    path: "t.ts",
    types: [],
    functions: [
      {
        id: `v:t.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: [{ id: "l:a", name: "a", type: receiver }],
        result,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body: [{ k: "return", value: call, span: SPAN }],
        span: SPAN,
        specs: null,
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

// Review (T-BLT-12 reviewer): cases the implementer's rows left open (each pinned a surviving mutant of
// `emitOptionalChainCall`): the pure `Option.map` form must still bind the receiver's own bindings and refuse to drop an
// argument's, a payload alias is followed before the row reads it, and the some-arm of the unit result is exactly `pure ()`.
describe("review pins: the pure Option.map form and the unit result", () => {
  const STR = { k: "str" } as const
  const OPT_STR_SET = { k: "option", some: { k: "set", elem: STR }, none: "undef" } as const
  const OPT_NUM_SET = { k: "option", some: { k: "set", elem: NUM }, none: "undef" } as const
  const OPT_BOOL = { k: "option", some: { k: "bool" }, none: "undef" } as const
  const key = { k: "var", ref: "l:k", type: STR } as unknown as TsirExpr
  const numKey = { k: "var", ref: "l:k", type: NUM } as unknown as TsirExpr
  const fallible = (type: TsirType): TsirExpr => ({ k: "extCall", ext: "x:t/fallible", args: [], type, span: SPAN }) as unknown as TsirExpr

  /** `function f(a: <param>, k: <kType>) { return <call> }` where `receiver` is the call's receiver expression. */
  function setHas(param: TsirType, kType: TsirType, receiver: TsirExpr, arg: TsirExpr, types: TsirModule["types"] = []): TsirModule {
    const call = { k: "libCall", model: "lib:es/Set#prototype.has", form: "Set.has", receiver, args: [arg], type: OPT_BOOL, span: SPAN } as unknown as TsirExpr
    const base = chainModule("f", "lib", "has", param, OPT_BOOL, [], "Set.has")
    const fn = base.functions[0]!
    return {
      ...base,
      types,
      functions: [{ ...fn, params: [...fn.params, { id: "l:k", name: "k", type: kType }], body: [{ k: "return", value: call, span: SPAN }] }],
    } as unknown as TsirModule
  }
  const emittedText = (mod: TsirModule): string => {
    const t = translate([mod])
    expect(t.declarations.get("v:t.ts#f")).toMatchObject({ status: "emitted" })
    return t.files[t.modules.get("t.ts")!.file]!
  }
  const a = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:a", type }) as unknown as TsirExpr

  it("a pure row with pure arguments is Option.map; the receiver's own bindings stay before it", () => {
    const text = emittedText(setHas(OPT_STR_SET, STR, fallible(OPT_STR_SET), key))
    expect(text).toMatch(/let \w+ ← TsLeanCorpus\.External\.ext_t_fallible_[0-9a-f]{8}\n\s+return \(_root_\.Option\.map \(fun v_\d+ => \(TsLean\.JsSet\.has v_\d+ \(TsLean\.JsKey\.str k\)\)\) \w+\)/)
  })

  it("a pure row with a fallible argument binds inside the some branch (never Option.map, never before the test)", () => {
    const text = emittedText(setHas(OPT_STR_SET, STR, a(OPT_STR_SET), fallible(STR)))
    expect(text).not.toContain("_root_.Option.map (fun v")
    expect(text).toMatch(/\| none => pure none\n\s+\| some v_\d+ => do\n\s+let \w+ ← TsLeanCorpus\.External\.ext_t_fallible_[0-9a-f]{8}\n\s+pure \(some \(TsLean\.JsSet\.has v_\d+ /)
  })

  it("the row reads the payload with aliases followed (a set alias keeps its key kind)", () => {
    const alias = { k: "alias", id: "t:t.ts#NumSet", name: "NumSet", target: { k: "set", elem: NUM } } as unknown as TsirModule["types"][number]
    const viaAlias = { k: "option", some: { k: "ref", decl: "t:t.ts#NumSet" }, none: "undef" } as unknown as TsirType
    const text = emittedText(setHas(viaAlias, NUM, a(viaAlias), numKey, [alias]))
    expect(text).toMatch(/TsLean\.JsSet\.hasM v_\d+ \(TsLean\.JsKey\.num k\)/)
    expect(emittedText(setHas(OPT_NUM_SET, NUM, a(OPT_NUM_SET), numKey))).toMatch(/TsLean\.JsSet\.hasM v_\d+ \(TsLean\.JsKey\.num k\)/)
  })

  it("the unit result: both arms are the unit, the some arm runs the external and discards its value", () => {
    const mod = chainModule("each", "ext", "forEach", OPT_ARR, UNDEF, [UNIT_FN])
    const t = translate([mod])
    const text = t.files[t.modules.get("t.ts")!.file]!
    expect(text).toMatch(/\| none => pure \(\)\n\s+\| some v_(\d+) => do\n\s+let callback_\d+ ← [\s\S]*?\n\s+let _ ← TsLeanCorpus\.External\.ext_es_Array_prototype_forEach_[0-9a-f]{8} v_\1 [^\n]*\n(?:[^\n]*\n)*?\s+pure \(\)\n/)
    expect(text).not.toMatch(/pure \(some \(\)\)/)
  })
})

/** T-BLT-31: the T-BLT-12 reviewer's probes (`broad.ts`), every one on the extractor's own module, with fresh Node values.
 * `lean: "error"` rows are model failures where Node answers (a fractional search value, a fractional callback result,
 * the `!` of a miss, a negative `repeat` count). */
const A1 = { a: [1, 2, 3] }
const BROAD_ROWS: readonly Row[] = [
  { fn: "argFault", args: [undefined, 1] },
  { fn: "argFault", args: [A1, 1], lean: "error" },
  { fn: "argIdx", args: [undefined, [1], 5] },
  { fn: "argIdx", args: [A1, [1, 2], 1] },
  { fn: "argIdx", args: [A1, [1, 2], 5], lean: "error" },
  { fn: "three", args: [undefined, 1] },
  { fn: "three", args: [{}, 1] },
  { fn: "three", args: [{ a: {} }, 1] },
  { fn: "three", args: [{ a: { b: { c: [1] } } }, 1] },
  { fn: "three", args: [{ a: { b: { c: [1] } } }, 2] },
  { fn: "mixed", args: [undefined] },
  { fn: "mixed", args: [{ a: {} }] },
  { fn: "mixed", args: [{ a: { b: { c: "x" } } }] },
  { fn: "nullRecv", args: [null, 1] },
  { fn: "nullRecv", args: [A1, 1] },
  { fn: "nullRecv", args: [A1, 9] },
  { fn: "capture", args: [undefined, 1] },
  { fn: "capture", args: [A1, 10] },
  { fn: "cbFault", args: [undefined] },
  { fn: "cbFault", args: [{ a: [] }] },
  { fn: "cbFault", args: [A1], lean: "error" },
  { fn: "eachUnit", args: [undefined, 1] },
  { fn: "eachUnit", args: [A1, 1] },
  { fn: "eachVal", args: [undefined] },
  { fn: "eachVal", args: [A1] },
  { fn: "lookupOpt", args: [undefined, "k"] },
  { fn: "lookupOpt", args: [{ m: new Map() }, "k"] },
  { fn: "lookupOpt", args: [{ m: new Map([["k", undefined]]) }, "k"] },
  { fn: "lookupOpt", args: [{ m: new Map([["k", 3]]) }, "k"] },
  { fn: "lookupOpt", args: [{ m: new Map([["k", 3]]) }, "z"] },
  { fn: "findNonPred", args: [undefined] },
  { fn: "findNonPred", args: [{ a: [undefined, 1, 5, 9] }] },
  { fn: "findNonPred", args: [{ a: [undefined] }] },
  { fn: "coalesce", args: [undefined, 1] },
  { fn: "coalesce", args: [A1, 2] },
  { fn: "coalesce", args: [A1, 9] },
  { fn: "cond", args: [undefined, 1] },
  { fn: "cond", args: [A1, 1] },
  { fn: "cond", args: [A1, 9] },
  { fn: "tern", args: [undefined, true, 1] },
  { fn: "tern", args: [A1, false, 1] },
  { fn: "tern", args: [A1, true, 1], lean: "error" },
  { fn: "andShort", args: [undefined, true, 1] },
  { fn: "andShort", args: [A1, false, 1] },
  { fn: "andShort", args: [A1, true, 1], lean: "error" },
  { fn: "orShort", args: [undefined, true, 1] },
  { fn: "orShort", args: [A1, true, 1] },
  { fn: "orShort", args: [undefined, false, 1] },
  { fn: "orShort", args: [A1, false, 1], lean: "error" },
  { fn: "inLambda", args: [[undefined, A1, { a: [] }], 2] },
  { fn: "inLambdaFault", args: [[undefined, undefined], 2] },
  { fn: "inLambdaFault", args: [[undefined, A1], 2], lean: "error" },
  { fn: "viaIdx", args: [[A1], 0] },
  { fn: "viaIdx", args: [[A1], 3] },
  { fn: "viaFn", args: [undefined, 1] },
  { fn: "viaFn", args: [A1, 1] },
  { fn: "stmt", args: [undefined, 1] },
  { fn: "stmt", args: [A1, 2] },
  { fn: "stmt", args: [A1, 9] },
  { fn: "chain2", args: [undefined] },
  { fn: "chain2", args: [{ a: [1, 2] }] },
  { fn: "chain2", args: [{ a: [1] }] },
  { fn: "bang", args: [A1, 2] },
  { fn: "bang", args: [A1, 9] },
  { fn: "bang", args: [undefined, 1], lean: "error" },
  { fn: "two", args: [undefined, undefined, 1, 1] },
  { fn: "two", args: [A1, undefined, 1, 1] },
  { fn: "two", args: [undefined, A1, 1, 1], lean: "error" },
  { fn: "nestedArg", args: [undefined, undefined, 1] },
  { fn: "nestedArg", args: [undefined, A1, 1] },
  { fn: "nestedArg", args: [A1, undefined, 1] },
  { fn: "nestedArg", args: [A1, A1, 1], lean: "error" },
  { fn: "lenOf", args: [undefined, -1] },
  { fn: "lenOf", args: [{ s: "ab" }, 2] },
  { fn: "lenOf", args: [{ s: "ab" }, -1], lean: "error" },
  { fn: "collide", args: [undefined, 1, 2, 3] },
  { fn: "collide", args: [{ a: [6] }, 1, 2, 3] },
  { fn: "loopy", args: [[undefined, A1, A1, { a: [] }], 2] },
  { fn: "strs", args: [undefined] },
  { fn: "strs", args: [{ s: "aBc" }] },
  { fn: "reduceOpt", args: [undefined] },
  { fn: "reduceOpt", args: [{ a: [] }] },
  { fn: "reduceOpt", args: [A1] },
  { fn: "reduceNum", args: [undefined] },
  { fn: "reduceNum", args: [{ a: [] }] },
  { fn: "reduceNum", args: [A1] },
  { fn: "findOpt", args: [undefined] },
  { fn: "findOpt", args: [{ a: [1] }] },
  { fn: "findOpt", args: [{ a: [undefined] }] },
  { fn: "viaMember", args: [{}, 1] },
  { fn: "viaMember", args: [{ a: [1] }, 1] },
  { fn: "viaMember", args: [{ a: [1] }, 2] },
  { fn: "viaParam", args: [undefined, 1] },
  { fn: "viaParam", args: [[1, 2], 10] },
  { fn: "setHas", args: [undefined, "a"] },
  { fn: "setHas", args: [{ st: new Set(["a"]) }, "a"] },
  { fn: "setHas", args: [{ st: new Set(["a"]) }, "b"] },
  { fn: "splitIt", args: [undefined] },
  { fn: "splitIt", args: [{ s: "a,b" }] },
]

/** The forms the front records for `broad.ts`, by function (T-BLT-31): every call that has a form is a `libCall`. */
function callsOf(mod: TsirModule): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, string[]>()
  for (const f of mod.functions) {
    const calls: string[] = []
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(walk)
      if (typeof n !== "object" || n === null) return
      const e = n as { k?: string; form?: string | null; ext?: string }
      if (e.k === "libCall") calls.push(`lib ${e.form}`)
      if (e.k === "extCall") calls.push(`ext ${e.ext}`)
      Object.values(n).forEach(walk)
    }
    walk(f.body)
    out.set(f.name, calls)
  }
  return out
}

describe("calls on an optional chain's payload are libCalls with rows, in the real Lean compiler against Node (T-BLT-31)", () => {
  it("the extractor records the row's form for every call that has one; the rest stay externals", async () => {
    const calls = callsOf(await fixture(BROAD))
    expect(calls.get("viaMember")).toEqual(["lib Array.includes:num"])
    expect(calls.get("viaParam")).toEqual(["lib Array.map"])
    expect(calls.get("setHas")).toEqual(["lib Set.has"])
    expect(calls.get("splitIt")).toEqual(["lib String.split"])
    expect(calls.get("findOpt")).toEqual(["lib Array.find"])
    expect(calls.get("reduceOpt")).toEqual(["lib Array.reduce"])
    expect(calls.get("three")).toEqual(["lib Array.includes:num"])
    expect(calls.get("nullRecv")).toEqual(["lib Array.includes:num"])
    expect(calls.get("lookupOpt")).toEqual(["lib Map.get"])
    // no form for this member on any receiver: the opaque external stays
    expect(calls.get("eachUnit")).toEqual(["ext x:es/Array#prototype.forEach"])
  })

  it("every row agrees with Node, the `lean: error` rows included; no nested option is emitted", { timeout: 900000 }, async () => {
    const mod = await fixture(BROAD)
    const guards = await guardsOf(mod, BROAD_ROWS, BROAD)
    const externals = collectExternalSignatures(atKnownVoids([mod])).map(standIn)
    const emitted = moduleText(mod).join("\n")
    const translation = translate([mod])
    expect(translation.projectRefusals).toEqual([])
    expect(mod.functions.filter((f) => translation.declarations.get(f.id as string)?.status !== "emitted").map((f) => f.name)).toEqual([])
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, emitted, `open ${namespacePrefix(BROAD)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(BROAD_ROWS.length)
    // `reduce` with an option accumulator and `find` over `(T | undefined)[]` flatten into the chain's one `Option`.
    expect(emitted).not.toMatch(/Option \(Option/)
  })

  it("control: a guard that contradicts Node on a libCall row is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture(BROAD)
    const externals = collectExternalSignatures(atKnownVoids([mod])).map(standIn)
    const fn = mod.functions.find((f) => f.name === "reduceOpt")!
    // `reduceOpt({a: [1, 2, 3]})` is `some 6`, not `none`.
    const wrong = `#guard (match (reduceOpt (ε := Empty) ${term(A1, fn.params[0]!.type, mod)}).run with | some (.ok v) => decide (v = none) | _ => false)`
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, moduleText(mod).join("\n"), `open ${namespacePrefix(BROAD)}`, wrong].join("\n")
    const result = await lean(text)
    expectRejected(result, FALSE_GUARD)
  })
})
