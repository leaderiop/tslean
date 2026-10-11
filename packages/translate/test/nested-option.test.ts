import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-BLT-15: no nested option in emitted Lean. JavaScript has ONE `undefined`: an element `undefined` of `(W | undefined)[]`
 * and an index out of range are the same value, so `xs[i]`, `xs.at(i)` and `xs.find(f)` over such an array are `Option W`
 * in Lean, never `Option (Option W)` (joined at the one flatten point, `flattenOption`).
 *
 * Over `(number | undefined)[]` the nested option was NOT only a loud elaboration error: `const x = xs[i]; x === undefined`
 * and `xs[i] === undefined` elaborated and were silently wrong for an element `undefined` (`isNone` of the OUTER option:
 * `[1, undefined][1] === undefined` is `true` in Node, `false` in Lean); the same held for `xs.at(i) === undefined`
 * (T-BLT-14's review). Every such shape has a row here.
 *
 * Each row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean,
 * through the real compiler. The one intentional difference is a FRACTIONAL `.at()` index (labelled `fractional`). */

const DIR = "packages/translate/test/fixtures/nested-option"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"fractional"`: Node truncates the index and returns a value, Lean fails `nonIntegral`. */
  readonly lean?: "fractional"
}

type Fn = (...args: unknown[]) => unknown

const INDEXES = [0, 1, 2, 3, -1, -2, -4, 5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
// the bracket read truncates nothing: a fractional index is `undefined` (T-BLT-13), Lean's `getIndex` agrees
const BRACKET_INDEXES = [...INDEXES, 1.5, -0.5]
const FRACTIONAL = [1.5, -0.5, 0.5]

const NUMS: readonly (readonly (number | undefined)[])[] = [[1, undefined, 3], [], [undefined], [5, 6], [undefined, undefined, 7]]
const RECS: readonly (readonly ({ readonly a: number } | undefined)[])[] = [[{ a: 1 }, undefined, { a: 3 }], [], [undefined]]
const LISTS: readonly (readonly (readonly number[] | undefined)[])[] = [[[1, 2], undefined, []], [], [undefined], [[7]]]
const STRS: readonly (readonly (string | undefined)[])[] = [["a", undefined, "b"], [], [undefined], ["b"], [undefined, "c"]]
const PLAIN: readonly (readonly number[])[] = [[1, 2, 3], []]

const over = <T>(values: readonly T[], indexes: readonly number[], fn: string, lean?: Row["lean"]): Row[] =>
  values.flatMap((v) => indexes.map((i) => ({ fn, args: [v, i], ...(lean === undefined ? {} : { lean }) })))
const each = <T>(values: readonly T[], fn: string): Row[] => values.map((v) => ({ fn, args: [v] }))

const ROWS: Row[] = [
  // the bracket read over an array of optionals: the headline (`pick` = `xs[i]?.a`), the plain read, `?? d`
  ...over(RECS, BRACKET_INDEXES, "pick"),
  ...over(NUMS, BRACKET_INDEXES, "plain"),
  ...over(NUMS, BRACKET_INDEXES, "orZero"),
  // the control: a non-optional element, one level, unchanged
  ...over(PLAIN, BRACKET_INDEXES, "plainNum"),
  ...over(PLAIN, BRACKET_INDEXES, "orZeroNum"),
  // SILENT-WRONG before this task: the read compared with `undefined`, directly or through a `const`
  ...over(NUMS, BRACKET_INDEXES, "isUndef"),
  ...over(NUMS, BRACKET_INDEXES, "isUndefDirect"),
  ...over(NUMS, BRACKET_INDEXES, "isDefDirect"),
  // narrowing `x !== undefined`, and the narrowed literal-index read
  ...over(NUMS, BRACKET_INDEXES, "narrowed"),
  ...each(NUMS, "narrowedDirect"),
  // pair returns
  ...over(NUMS, BRACKET_INDEXES, "pair"),
  ...over(NUMS, BRACKET_INDEXES, "pairIsUndef"),
  ...over(STRS, BRACKET_INDEXES, "strings"),
  // only the IMMEDIATE element option is joined: `(number | undefined)[][]` is one option level for `xs[i]`
  ...[[[1, undefined], [], [3]], [], [[]]].flatMap((xs) => [0, 1, 2, -1].flatMap((i) => [0, 1, -1].map((j) => ({ fn: "nestedLists", args: [xs, i, j] })))),
  ...[[[1, undefined], [], [3]], [], [[]]].flatMap((xs) => [0, 1, 2, -1].map((i) => ({ fn: "nestedListsLen", args: [xs, i] }))),
  // the chain whose receiver is an element read (T-BLT-12's helper receives an Option and does not re-wrap it); `firstOf` is
  // `xs[i]?.[0]`, the index-on-chain-receiver spelling that Lean rejected on `main`
  ...over(LISTS, BRACKET_INDEXES, "firstOf"),
  ...over(LISTS, BRACKET_INDEXES, "chainLen"),
  ...over(LISTS, BRACKET_INDEXES, "chainLenRaw"),
  // `o?.a[i]`: an index read through a chain over an array of optionals
  ...NUMS.flatMap((a) => BRACKET_INDEXES.flatMap((i) => [{ fn: "throughChain", args: [{ a }, i] }, { fn: "throughChainIsUndef", args: [{ a }, i] }])),
  ...BRACKET_INDEXES.flatMap((i) => [{ fn: "throughChain", args: [undefined, i] }, { fn: "throughChainIsUndef", args: [undefined, i] }]),
  // the same with a computed index (own bindings: matched inside the `some` branch)
  ...[...NUMS.map((a) => ({ a })), undefined].flatMap((o) => INDEXES.flatMap((i) => ["throughChainComputed", "throughChainComputedIsUndef"].map((fn) => ({ fn, args: [o, i] })))),

  // `.at()` over an array of optionals (the T-BLT-14 refusal is lifted)
  ...[...over(NUMS, INDEXES, "atPlain"), ...over(NUMS, FRACTIONAL, "atPlain", "fractional")],
  ...each(NUMS, "atLast"),
  ...over(NUMS, INDEXES, "atOr"),
  ...over(NUMS, INDEXES, "atIsUndef"),
  ...over(NUMS, INDEXES, "atConstIsUndef"),
  ...over(NUMS, INDEXES, "atNarrowed"),
  ...over(NUMS, INDEXES, "atPair"),
  ...over(RECS, INDEXES, "atRecord"),
  ...over(STRS, INDEXES, "atStrings"),
  ...over(PLAIN, INDEXES, "atPlainNum"),

  // a READONLY array of optionals is joined like an array
  ...over(NUMS, BRACKET_INDEXES, "roRead"),
  ...over(NUMS, INDEXES, "roAt"),
  ...each(STRS, "roFind"),

  // `find` over an array of optionals
  ...each(STRS, "foundUndef"),
  ...each(STRS, "foundB"),
  ...each(STRS, "foundIsUndef"),
  ...each(STRS, "foundOr"),
  ...each(STRS, "foundIdx"),
  ...each(STRS, "foundDefined"),
  ...each(STRS, "foundDefinedIsUndef"),
  ...each(RECS, "foundRecord"),
  ...each(PLAIN, "foundNum"),
]

/** The Lean term of a JavaScript value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num": {
      const n = v as number
      if (Number.isNaN(n)) return "TsLean.JsNum.nan"
      if (n === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
      if (n === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
      if (!Number.isInteger(n)) return "TsLean.JsNum.frac"
      return `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
    }
    case "str":
      return `(TsLean.JsString.ofUnits #[${Array.from({ length: (v as string).length }, (_, k) => (v as string).charCodeAt(k)).join(", ")}])`
    case "bool":
      return v ? "true" : "false"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${(v as unknown[]).map((x, k) => term(x, type.elems[k]!, mod)).join(", ")})`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
    case "map":
      return [...(v as Map<string, unknown>)].reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${term(k, { k: "str" }, mod)}) ${term(x, type.value, mod)})`, "TsLean.JsMap.empty")
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record") throw new Error(`not a record: ${type.decl}`)
      const record = v as Record<string, unknown>
      return `({ ${decl.fields.map((f) => `${f.name} := ${term(record[f.name], f.type, mod)}`).join(", ")} } : ${declName(type.decl, "record")})`
    }
    default:
      throw new Error(`no Lean term at ${type.k}`)
  }
}

const shown = (v: unknown): string =>
  v instanceof Map ? `Map(${JSON.stringify([...v])})` : typeof v === "number" && !Number.isFinite(v) ? String(v) : (JSON.stringify(v) ?? "undefined")

function guardFor(row: Row, node: unknown, mod: TsirModule, generic: ReadonlySet<string>): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const params = fn.params.map((p, i) => term(row.args[i], p.type, mod))
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${params.join(" ")})`
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}${row.lean === "fractional" ? " (fractional index: Lean fails nonIntegral)" : ""}`
  if (row.lean === "fractional") return `${head}\n#guard (match ${call}.run with | some (.error (.model .nonIntegral)) => true | _ => false)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node, fn.result, mod)}) | _ => false)`
}

/** The functions whose error type is generic (`{ε : Type}`): called at `Empty`. */
function genericFunctions(mod: TsirModule): ReadonlySet<string> {
  const translation = translate([mod])
  return new Set(
    mod.functions
      .filter((f) => {
        const o = translation.declarations.get(f.id as string)
        return o?.status === "emitted" && o.errorType === "generic"
      })
      .map((f) => f.name),
  )
}

async function fixture(dir: string): Promise<TsirModule> {
  const rel = `${dir}/input.ts`
  const { program, outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === rel) as TsirModule
}

async function guardsOf(dir: string, mod: TsirModule, rows: readonly Row[]): Promise<string[]> {
  const exports = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, Fn>
  const generic = genericFunctions(mod)
  return rows.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod, generic))
}

/** Every `libCall` / `extCall` node of a function, in order. */
function callsOf(mod: TsirModule, name: string): TsirExpr[] {
  const found: TsirExpr[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const k = (node as { k?: unknown }).k
    if (k === "libCall" || k === "extCall") found.push(node as TsirExpr)
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

const emittedOf = (mod: TsirModule): string => moduleText(mod).join("\n")
const run = (mod: TsirModule, rel: string, extra: string) => lean(`${HEADER([mod])}\n${emittedOf(mod)}\nopen ${namespacePrefix(rel)}\n${extra}\n`)

describe("an array of optionals never reaches Lean as a nested option (T-BLT-15), in the real Lean compiler against fresh Node runs", () => {
  it("the Node facts the rows rely on are real (an element `undefined` and an absent index are one value; the old Lean read was silently wrong)", async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(exports.isUndefDirect!([1, undefined], 1)).toBe(true)
    expect(exports.isUndefDirect!([1, undefined], 5)).toBe(true)
    expect(exports.isDefDirect!([1, undefined], 0)).toBe(true)
    expect(exports.atIsUndef!([1, undefined], 1)).toBe(true)
    expect(exports.pick!([{ a: 1 }, undefined], 1)).toBeUndefined()
    expect(exports.foundUndef!(["a", undefined])).toBeUndefined()
    expect(exports.foundDefined!([undefined, "x"])).toBe("x")
  })

  it("the front records `.at()` over an array of optionals as the `Array.at` form (the T-BLT-14 refusal is lifted); a `T | null` element stays opaque", async () => {
    const mod = await fixture(DIR)
    for (const fn of ["atPlain", "atOr", "atIsUndef", "atConstIsUndef", "atNarrowed", "atPair", "atRecord", "atStrings", "atLast"]) {
      expect(callsOf(mod, fn).map((c) => (c.k === "libCall" ? c.form : c.k)), fn).toEqual(["Array.at"])
    }
    for (const fn of ["foundB", "foundOr", "foundDefined", "foundRecord"]) {
      expect(callsOf(mod, fn).map((c) => (c.k === "libCall" ? c.form : c.k)), fn).toEqual(["Array.find"])
    }
    expect(callsOf(mod, "foundIdx").map((c) => (c.k === "libCall" ? c.form : c.k))).toEqual(["Array.find:idx"])
  })

  it("every row agrees with Node: the bracket read, `?? d`, `=== undefined`, `!== undefined`, pairs, `.at()`, `find`, chains", { timeout: 1800000 }, async () => {
    const mod = await fixture(DIR)
    const guards = await guardsOf(DIR, mod, ROWS)
    const emitted = emittedOf(mod)
    const result = await run(mod, REL, guards.join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
    // No nested option anywhere in the emitted module: every read of an element of an array of optionals is joined once.
    expect(emitted).not.toMatch(/Option \(Option/)
    expect(emitted).toContain("_root_.Option.join (TsLean.Array.getIndex xs i)")
    expect(emitted).toMatch(/_root_\.Option\.join atIndex_\d+/)
    expect(emitted).toMatch(/_root_\.Option\.join findM_\d+/)
    // the chain whose receiver is an element read binds over the JOINED read (`firstOf`)
    expect(emitted).toMatch(/def firstOf [^\n]*\n\s+do\n\s+return Option\.bind \(_root_\.Option\.join \(TsLean\.Array\.getIndex xs i\)\) \(fun present_\d+ => TsLean\.Array\.getIndex present_\d+ \(TsLean\.JsNum\.int 0\)\)/)
    // the effectful index form (the index can fail): the joined read is inside the `some` arm
    expect(emitted).toMatch(/def throughChainComputed [^\n]*\n[^]*?\| some present_\d+ => do\n[^]*?pure \(_root_\.Option\.join \(TsLean\.Array\.getIndex present_\d+ add_\d+\)\)/)
    // the control rows (a non-optional element) are NOT joined: `Option.join` over `Option T` would not elaborate
    expect(emitted).toMatch(/def plainNum [^\n]*\n\s+do\n\s+return TsLean\.Array\.getIndex xs i\n/)
    // only the immediate element option is joined: `(T | undefined)[][]` reads `xs[i]` unjoined and the inner read joined
    expect(emitted).toMatch(/def nestedLists [^\n]*\n\s+do\n\s+return Option\.bind \(TsLean\.Array\.getIndex xs i\) \(fun present_\d+ => _root_\.Option\.join \(TsLean\.Array\.getIndex present_\d+ j\)\)/)
  })

  it("the silent-wrong shapes are spelled out as hand-written guards too (an element `undefined` is `none`, never `some none`)", { timeout: 900000 }, async () => {
    const mod = await fixture(DIR)
    const n = (k: number): string => `(TsLean.JsNum.int ${k})`
    const xs = `[some ${n(1)}, none]`
    const guards = [
      `#guard (match (isUndef (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = true | _ => false)`,
      `#guard (match (isUndefDirect (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = true | _ => false)`,
      `#guard (match (isUndefDirect (ε := Empty) ${xs} ${n(7)}).run with | some (.ok v) => v = true | _ => false)`,
      `#guard (match (isDefDirect (ε := Empty) ${xs} ${n(0)}).run with | some (.ok v) => v = true | _ => false)`,
      `#guard (match (atIsUndef (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = true | _ => false)`,
      `#guard (match (atConstIsUndef (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = true | _ => false)`,
      `#guard (match (plain (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = none | _ => false)`,
      `#guard (match (atPlain (ε := Empty) ${xs} ${n(0)}).run with | some (.ok v) => v = some ${n(1)} | _ => false)`,
    ]
    const result = await run(mod, REL, guards.join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that treats an element `undefined` as present (`some none`) is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture(DIR)
    const n = (k: number): string => `(TsLean.JsNum.int ${k})`
    const xs = `[some ${n(1)}, none]`
    const wrong = `#guard (match (isUndefDirect (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = false | _ => false)`
    expect((await run(mod, REL, wrong)).status).not.toBe(0)
    const wrongAt = `#guard (match (atPlain (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = some none | _ => false)`
    expect((await run(mod, REL, wrongAt)).status).not.toBe(0)
    const right = `#guard (match (isUndefDirect (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = true | _ => false)`
    expect((await run(mod, REL, right)).status).toBe(0)
  })
})

/** The library models the externals the fixtures call, implemented on the members' models, flat at the TSIR result type:
 * a `Map#get` / `findLast` over optional values returns the ONE-level option (`Option.join`). */
function standIn(sig: { readonly name: string; readonly decl: string }): string {
  // `xs.findLast(x => x === undefined)`: TypeScript infers the predicate `x is undefined`, so the call's type is `undefined`
  const unit = / : TsLean\.JsResult ε Unit$/.test(sig.decl)
  const body = (() => {
    if (sig.name.startsWith("ext_es_Map_prototype_get_")) return "pure (Option.join (p0.get (.str p1)))"
    if (sig.name.startsWith("ext_es_Array_prototype_findLast_")) return unit ? "do let _ ← TsLean.Array.findM p1 p0.reverse; pure ()" : "do let r ← TsLean.Array.findM p1 p0.reverse; pure r.join"
    if (sig.name.startsWith("ext_es_Array_prototype_includes_")) return "TsLean.Array.includesM TsLean.Array.sameValueZeroNumM p0 p1"
    if (sig.name.startsWith("ext_es_Array_prototype_map_")) return "TsLean.Array.mapM p1 p0"
    // an element reader on the payload: the chain's value is the ONE-level option, so over `List (Option W)` the model is joined
    const optionalElements = sig.decl.includes("(p0 : (List (Option")
    if (sig.name.startsWith("ext_es_Array_prototype_at_")) return optionalElements ? "do let r ← TsLean.Array.atIndex p0 p1; pure r.join" : "TsLean.Array.atIndex p0 p1"
    if (sig.name.startsWith("ext_es_Array_prototype_find_")) return optionalElements ? "do let r ← TsLean.Array.findM p1 p0; pure r.join" : "TsLean.Array.findM p1 p0"
    throw new Error(`no stand-in for the external ${sig.name}`)
  })()
  const chain = / : TsLean\.JsResult ε \(Option /.test(sig.decl) && (sig.name.includes("_includes_") || sig.name.includes("_map_"))
  return `${sig.decl.replace(/^opaque /, "def ")} := ${chain ? `do let r ← ${body}; pure (some r)` : body}`
}

const withoutOpaques = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const EXT_ROWS: Row[] = [
  ...STRS.flatMap((xs) => ["lastUndef", "lastIsUndef", "lastDefined"].map((fn) => ({ fn, args: [xs] }))),
  ...[new Map<string, number | undefined>([["a", 1], ["b", undefined]]), new Map<string, number | undefined>()].flatMap((m) =>
    ["a", "b", "c"].flatMap((k) => ["lookupOr", "lookupIsUndef"].map((fn) => ({ fn, args: [m, k] }))),
  ),
  ...[new Map<string, { readonly a: number } | undefined>([["a", { a: 1 }], ["b", undefined]]), new Map<string, { readonly a: number } | undefined>()].flatMap((m) =>
    ["a", "b", "c"].map((k) => ({ fn: "lookupRecord", args: [m, k] })),
  ),
]

describe("the element readers that stay opaque externals are typed by the TSIR result, one option level (T-BLT-15 audit)", () => {
  it("`findLast` and `Map#get` over optional values: the external is declared at `Option W`, never `Option (Option W)`, and agrees with Node", { timeout: 900000 }, async () => {
    const dir = `${DIR}/externals`
    const rel = `${dir}/input.ts`
    const mod = await fixture(dir)
    for (const fn of ["lastUndef", "lastIsUndef", "lastDefined", "lookupOr", "lookupIsUndef", "lookupRecord"]) {
      expect(callsOf(mod, fn).map((c) => c.k), fn).toEqual(["extCall"])
    }
    const guards = await guardsOf(dir, mod, EXT_ROWS)
    const signatures = collectExternalSignatures([mod])
    expect(signatures.map((s) => s.decl).join("\n")).not.toMatch(/Option \(Option/)
    const emitted = emittedOf(mod)
    expect(emitted).not.toMatch(/Option \(Option/)
    const externals = signatures.map(standIn)
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, emitted, `open ${namespacePrefix(rel)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("`pop` and `shift` mutate the receiver: the front refuses them (TSL-E313), so no nested option can come from them", async () => {
    const dir = `${DIR}/refused`
    const { outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${dir}/input.ts#`))
    expect(mine.map((o) => [o.decl.split("#")[1], o.status, o.codes])).toEqual([
      ["popped", "refused", ["TSL-E313"]],
      ["shifted", "refused", ["TSL-E313"]],
    ])
  })
})

const CHAIN_ROWS: Row[] = [
  ...over(LISTS, [0, 1, 2, -1, 5], "chainMap"),
  ...LISTS.flatMap((xs) => [0, 1, 2, -1, 5].flatMap((i) => [1, 2].map((v) => ({ fn: "chainIncludes", args: [xs, i, v] })))),
  // the flatten-mode rows: `xs[i]?.at(-1)` (a receiver that is an element read), and a chain over an array of OPTIONALS
  ...over(LISTS, [0, 1, 2, -1, 5], "chainAtLast"),
  ...[...NUMS.map((a) => ({ a })), undefined].flatMap((o) => [...INDEXES.flatMap((i) => ["chainAtOpt", "chainAtOptIsUndef"].map((fn) => ({ fn, args: [o, i] }))), { fn: "chainFindOpt", args: [o] }]),
]

const FORMS: Readonly<Record<string, readonly [string, string]>> = {
  "x:es/Array#prototype.includes": ["lib:es/Array#prototype.includes", "Array.includes:num"],
  "x:es/Array#prototype.map": ["lib:es/Array#prototype.map", "Array.map"],
  "x:es/Array#prototype.at": ["lib:es/Array#prototype.at", "Array.at"],
  "x:es/Array#prototype.find": ["lib:es/Array#prototype.find", "Array.find"],
}

/** The module with every `extCall` of a member that has a form turned into the `libCall` a payload-selecting front end would
 * record (receiver, arguments and type untouched), as `optional-chain-calls.test.ts` does. */
function withForms(mod: TsirModule): TsirModule {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (typeof node !== "object" || node === null) return node
    const entries = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v)]))
    const e = entries as { k?: string; ext?: string }
    if (e.k === "extCall" && e.ext !== undefined) {
      const hit = Object.entries(FORMS).find(([prefix]) => e.ext!.startsWith(prefix))
      if (hit !== undefined) {
        const { ext: _ext, ...rest } = entries as Record<string, unknown>
        return { ...rest, k: "libCall", model: hit[1][0], form: hit[1][1] }
      }
    }
    return entries
  }
  return walk(mod) as TsirModule
}

describe("a chain whose receiver is an element read does not re-wrap or double-map it (T-BLT-15 x T-BLT-12)", () => {
  it("`xs[i]?.map(f)` and `xs[i]?.includes(v)` agree with Node: the extractor's own module (externals), and the same module through the FACADE rows on the payload", { timeout: 900000 }, async () => {
    const dir = `${DIR}/chain`
    const rel = `${dir}/input.ts`
    const mod = await fixture(dir)
    const guards = await guardsOf(dir, mod, CHAIN_ROWS)
    const externals = collectExternalSignatures([mod]).map(standIn)
    const emitted = emittedOf(mod)
    expect(emitted).not.toMatch(/Option \(Option/)
    // the receiver is the joined read, matched once
    expect(emitted).toMatch(/match _root_\.Option\.join \(TsLean\.Array\.getIndex xs i\) with\n\s+\| none => pure none\n\s+\| some v_\d+ => do/)
    const first = await lean([withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, emitted, `open ${namespacePrefix(rel)}`, ...guards].join("\n"))
    expect(first.output).not.toContain("error")
    expect(first.status).toBe(0)

    const formed = withForms(mod)
    expect(JSON.stringify(formed)).toContain('"k":"libCall"')
    const formedText = moduleText(formed).join("\n")
    expect(formedText).not.toMatch(/Option \(Option/)
    // a chain over an array of optionals joins the row's own `Option (Option W)` into the chain's value, once; a receiver that
    // is an element read of non-optional elements is not joined again
    expect(formedText).toMatch(/def chainAtOpt [^\n]*\n\s+do\n[^]*?pure \(_root_\.Option\.join res_\d+\)/)
    expect(formedText).toMatch(/def chainFindOpt [^\n]*\n\s+do\n[^]*?pure \(_root_\.Option\.join res_\d+\)/)
    expect(formedText).toMatch(/def chainAtLast [^\n]*\n\s+do\n[^]*?let res_\d+ ← TsLean\.Array\.atIndex v_\d+ [^\n]*\n\s+pure res_\d+/)
    const second = await lean([withoutOpaques(formed), formedText, `open ${namespacePrefix(rel)}`, ...(await guardsOf(dir, formed, CHAIN_ROWS))].join("\n"))
    expect(second.output).not.toContain("error")
    expect(second.status).toBe(0)
  })
})

describe("the structural guard: a nested option is refused loudly, never emitted (T-BLT-15)", () => {
  const optionOf = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none })
  const num: TsirType = { k: "num" }

  /** The module with `plain`'s parameter and read retyped by `retype` (a hand-built TSIR no front end records). */
  function retyped(mod: TsirModule, fn: string, from: string, to: TsirType): TsirModule {
    const target = JSON.parse(JSON.stringify(mod.functions.find((f) => f.name === fn))) as TsirModule["functions"][number]
    const walk = (node: unknown): unknown => {
      if (Array.isArray(node)) return node.map(walk)
      if (typeof node !== "object" || node === null) return node
      const entries = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v)]))
      return JSON.stringify(entries) === from ? to : entries
    }
    return { ...mod, functions: [walk(target) as TsirModule["functions"][number]] }
  }

  const refusalOf = (mod: TsirModule, fn: string): string => {
    const translation = translate([mod])
    const outcome = translation.declarations.get(mod.functions.find((f) => f.name === fn)!.id as string)
    return JSON.stringify(outcome)
  }

  it("an expression typed `(T | undefined) | undefined`, an element `T | null` and an element option of an option are TSL-E500 naming the construct", async () => {
    const mod = await fixture(DIR)
    const plain = mod.functions.find((f) => f.name === "plain")!
    expect(JSON.stringify(plain.params[0]!.type)).toContain('"k":"option"')
    // (1) the read's own TSIR type is a nested option
    const nestedRead = retyped(mod, "plain", JSON.stringify(plain.result), optionOf(optionOf(num)))
    const a = refusalOf(nestedRead, "plain")
    expect(a).toContain("TSL-E500")
    expect(a).toContain("nested option")
    // (1b) the same over a NON-optional array: only the expression-level guard sees it (the elements are plain numbers)
    const plainNum = mod.functions.find((f) => f.name === "plainNum")!
    const nestedPlain = retyped(mod, "plainNum", JSON.stringify(plainNum.result), optionOf(optionOf(num)))
    const a2 = refusalOf(nestedPlain, "plainNum")
    expect(a2).toContain("TSL-E500")
    expect(a2).toContain("the `index` expression has a nested option type")
    // (2) the array's elements are `number | null`: `null` is not the missing index, so the read has no join
    const nullElems = retyped(mod, "plain", JSON.stringify(plain.params[0]!.type), { k: "array", elem: optionOf(num, "null"), readonly: false })
    const b = refusalOf(nullElems, "plain")
    expect(b).toContain("TSL-E500")
    expect(b).toContain("null")
    // (3) the elements are an option of an option
    const doubly = retyped(mod, "plain", JSON.stringify(plain.params[0]!.type), { k: "array", elem: optionOf(optionOf(num)), readonly: false })
    const c = refusalOf(doubly, "plain")
    expect(c).toContain("TSL-E500")
    expect(c).toContain("nested option")
    // and the unmodified function is emitted
    expect(refusalOf({ ...mod, functions: [plain] }, "plain")).toContain("emitted")
  })
})
