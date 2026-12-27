import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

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
  /** `"fractional"`: Node truncates the index and returns a value, Lean fails `nonIntegral`. `"model fault"`: Node returns
   * a value, Lean must fail the model (an erased fraction compared, or a false type-predicate claim; T-BLT-34). */
  readonly lean?: "fractional" | "model fault"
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
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}${row.lean === "fractional" ? " (fractional index: Lean fails nonIntegral)" : row.lean === "model fault" ? " (Lean: model fault)" : ""}`
  if (row.lean === "fractional") return `${head}\n#guard (match ${call}.run with | some (.error (.model .nonIntegral)) => true | _ => false)`
  if (row.lean === "model fault") return `${head}\n#guard (match ${call}.run with | some (.error (.model _)) => true | _ => false)`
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
  const { program, outcomes } = await recorded(`${dir}/tsconfig.json`)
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
    expect(emitted).toMatch(/def firstOf [^\n]*\n\s+do\n\s+return _root_\.Option\.bind \(_root_\.Option\.join \(TsLean\.Array\.getIndex xs i\)\) \(fun present_\d+ => TsLean\.Array\.getIndex present_\d+ \(TsLean\.JsNum\.int 0\)\)/)
    // the effectful index form (the index can fail): the joined read is inside the `some` arm
    expect(emitted).toMatch(/def throughChainComputed [^\n]*\n[^]*?\| some present_\d+ => do\n[^]*?pure \(_root_\.Option\.join \(TsLean\.Array\.getIndex present_\d+ add_\d+\)\)/)
    // the control rows (a non-optional element) are NOT joined: `Option.join` over `Option T` would not elaborate
    expect(emitted).toMatch(/def plainNum [^\n]*\n\s+do\n\s+return TsLean\.Array\.getIndex xs i\n/)
    // only the immediate element option is joined: `(T | undefined)[][]` reads `xs[i]` unjoined and the inner read joined
    expect(emitted).toMatch(/def nestedLists [^\n]*\n\s+do\n\s+return _root_\.Option\.bind \(TsLean\.Array\.getIndex xs i\) \(fun present_\d+ => _root_\.Option\.join \(TsLean\.Array\.getIndex present_\d+ j\)\)/)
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
    expectRejected(await run(mod, REL, wrong), FALSE_GUARD)
    const wrongAt = `#guard (match (atPlain (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = some none | _ => false)`
    expectRejected(await run(mod, REL, wrongAt), FALSE_GUARD)
    const right = `#guard (match (isUndefDirect (ε := Empty) ${xs} ${n(1)}).run with | some (.ok v) => v = true | _ => false)`
    expect((await run(mod, REL, right)).status).toBe(0)
  })
})

/** The library models the externals the fixtures call, implemented on the members' models, flat at the TSIR result type:
 * a `findLast` over optional values returns the ONE-level option (`Option.join`). */
function standIn(sig: { readonly name: string; readonly decl: string }): string {
  // `xs.findLast(x => x === undefined)`: TypeScript infers the predicate `x is undefined`, so the call's type is `undefined`
  const unit = / : TsLean\.JsResult ε Unit$/.test(sig.decl)
  const body = (() => {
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
  it("`findLast` over optional values: the external is declared at `Option W`, never `Option (Option W)`; `Map#get` is the joined library row (T-P2-138); both agree with Node", { timeout: 900000 }, async () => {
    const dir = `${DIR}/externals`
    const rel = `${dir}/input.ts`
    const mod = await fixture(dir)
    for (const fn of ["lastUndef", "lastIsUndef", "lastDefined"]) expect(callsOf(mod, fn).map((c) => c.k), fn).toEqual(["extCall"])
    for (const fn of ["lookupOr", "lookupIsUndef", "lookupRecord"]) expect(callsOf(mod, fn).map((c) => c.k), fn).toEqual(["libCall"])
    const guards = await guardsOf(dir, mod, EXT_ROWS)
    const signatures = collectExternalSignatures([mod])
    expect(signatures.map((s) => s.decl).join("\n")).not.toMatch(/Option \(Option/)
    const emitted = emittedOf(mod)
    expect(emitted).not.toMatch(/Option \(Option/)
    expect(emitted.match(/_root_\.Option\.join \(TsLean\.JsMap\.get m \(TsLean\.JsKey\.str k\)\)/g)).toHaveLength(3)
    const externals = signatures.map(standIn)
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, emitted, `open ${namespacePrefix(rel)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("`pop` and `shift` mutate the receiver: the front refuses them (TSL-E313), so no nested option can come from them", async () => {
    const dir = `${DIR}/refused`
    const { outcomes } = await recorded(`${dir}/tsconfig.json`)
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

/** T-BLT-34 (C03.41): valid TypeScript over options that translated but Lean rejected (a type mismatch, or `TSL-E512`):
 * `xs[i] ?? d` with an option `d`, `reduce<number | undefined>((a, x) => x ?? a, …)` and `ys.filter(x => x !== undefined)`
 * (a type predicate). Each row runs in Node and is a `#guard` on the emitted Lean. */
const GAPS = `${DIR}/gaps`
const GAPS_REL = `${GAPS}/input.ts`
const u = undefined
const GAP_INDEXES = [0, 1, 2, 3, -1, -4, Number.NaN, 1.5]
const GAP_XS: readonly (readonly number[])[] = [[], [1], [1, 2, 3]]
const GAP_YS: readonly (readonly (number | undefined)[])[] = [[], [u], [1, u, 2], [u, u], [3, 1]]
const present = (xs: readonly unknown[], i: number): boolean => Number.isInteger(i) && i >= 0 && i < xs.length && xs[i] !== undefined

const GAP_ROWS: Row[] = [
  ...GAP_XS.flatMap((xs) => GAP_INDEXES.flatMap((i) => [u, 0, 7].map((d) => ({ fn: "nullishUndef", args: [xs, i, d] })))),
  ...[u, { xs: [1, 2] }, { xs: [] }].flatMap((o) => GAP_INDEXES.flatMap((i) => [u, 7].map((d) => ({ fn: "nullishChain", args: [o, i, d] })))),
  ...NUMS.flatMap((ys) => GAP_INDEXES.flatMap((i) => [u, 7].map((d) => ({ fn: "nullishOpt", args: [ys, i, d] })))),
  ...GAP_XS.flatMap((xs) => GAP_INDEXES.flatMap((i) => [0, 7].map((d) => ({ fn: "nullishNum", args: [xs, i, d] })))),
  // the right operand is lazy: evaluated (a model fault in Lean) only when the left is absent
  ...GAP_XS.flatMap((xs) => GAP_INDEXES.map((i): Row => ({ fn: "nullishLazy", args: [xs, i, 1], ...(present(xs, i) ? {} : { lean: "model fault" as const }) }))),
  ...[[], [1], [1, 2], [3, 1], [2, 0, 5]].flatMap((xs) => [
    { fn: "reduceOpt", args: [xs] },
    { fn: "reduceOptInit", args: [xs, 5] },
    { fn: "reduceNum", args: [xs] },
    { fn: "reduceKeep", args: [xs] },
  ]),
  ...GAP_YS.flatMap((ys) => ["filterDefined", "filterExplicit", "filterPlain"].map((fn) => ({ fn, args: [ys] }))),
  // the lying explicit predicate (`x is number` for `x !== 3`): an absent element it keeps is a model fault, never a list
  ...GAP_YS.map((ys): Row => ({ fn: "filterLie", args: [ys], ...(ys.some((y) => y === undefined) ? { lean: "model fault" as const } : {}) })),
  // the callback runs on every element: an element `1` anywhere faults the model
  ...[[], [2, u, 3], [2, 1], [1], [u, 4, 1]].map((ys): Row => ({ fn: "filterOrder", args: [ys], ...(ys.includes(1) ? { lean: "model fault" as const } : {}) })),
  // the VALUE of a right operand with bindings: an absent left with x = 2 is `some 2`, with x = 0 `none` (F1, R13)
  ...GAP_XS.flatMap((xs) => GAP_INDEXES.flatMap((i) => [0, 2].map((x) => ({ fn: "nullishBound", args: [xs, i, x] })))),
  // the index form of a type predicate (`filter:idx`, F2, R14)
  ...GAP_YS.map((ys) => ({ fn: "filterIdx", args: [ys] })),
  // a never-nullish left that is a narrowed option local: a parameter, a `const` read (F3, R1)
  ...[u, 0, 4].flatMap((a) => [u, 7].map((d) => ({ fn: "nullishNarrow", args: [a, d] }))),
  ...GAP_XS.flatMap((xs) => GAP_INDEXES.flatMap((i) => [u, 7].map((d) => ({ fn: "nullishNarrowRead", args: [xs, i, d] })))),
  // a type-predicate `filter` under an optional chain (F4)
  ...[u, { ys: [] }, { ys: [u] }, { ys: [1, u, 2] }, { ys: [u, u] }, { ys: [3, 1] }].map((o) => ({ fn: "chainFilter", args: [o] })),
  // a never-nullish left with a pure right operand at the left's type is the left (T-BLT-37): `0`, `""`, `NaN` are kept
  ...[0, -3, 5, Number.NaN, 1.5].flatMap((x) => [0, 9].map((d) => ({ fn: "numNullish", args: [x, d] }))),
  ...["", "ab"].flatMap((s) => ["", "z"].map((d) => ({ fn: "strNullish", args: [s, d] }))),
  ...[{ a: 0 }, { a: 4 }].flatMap((p) => [{ a: 7 }].map((d) => ({ fn: "recNullish", args: [p, d] }))),
]

/** The text of one emitted `def`, its fresh-name counters erased (they move with every other function of the module). */
const defOf = (emitted: string, fn: string): string => {
  const m = new RegExp(`^def ${fn} [^]*?(?=^def |^end |^-- )`, "m").exec(emitted)
  if (m === null) throw new Error(`no def ${fn}`)
  return m[0].replaceAll(/_\d+\b/g, "_N")
}

describe("the option shapes Lean rejected translate with the JavaScript semantics (T-BLT-34), in the real Lean compiler against fresh Node runs", () => {
  it("the Node facts the rows rely on are real", async () => {
    const exports = (await import(pathToFileURL(join(REPO, GAPS_REL)).href)) as Record<string, Fn>
    expect(exports.nullishUndef!([1], 5, u)).toBeUndefined()
    expect(exports.nullishUndef!([1], 0, u)).toBe(1)
    expect(exports.nullishOpt!([u], 0, 7)).toBe(7)
    expect(exports.reduceOpt!([])).toBeUndefined()
    expect(exports.reduceOpt!([1, 2])).toBe(2)
    expect(exports.filterDefined!([1, u, 2])).toEqual([1, 2])
    expect(exports.filterLie!([u])).toEqual([u])
    expect(exports.nullishLazy!([], 0, 1)).toBe(1)
    expect(exports.numNullish!(0, 9)).toBe(0)
    expect(exports.strNullish!("", "z")).toBe("")
    expect(exports.recNullish!({ a: 0 }, { a: 7 })).toBe(0)
  })

  it("every row agrees with Node: `??` with an option right operand, `reduce` over an option accumulator, `filter` by a type predicate", { timeout: 1800000 }, async () => {
    const mod = await fixture(GAPS)
    const guards = await guardsOf(GAPS, mod, GAP_ROWS)
    const emitted = emittedOf(mod)
    const result = await run(mod, GAPS_REL, guards.join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    const translation = translate([mod])
    for (const f of mod.functions) expect(translation.declarations.get(f.id as string)?.status, f.name).toBe("emitted")
    expect(emitted).not.toContain("TSL-E512")
    expect(emitted).not.toMatch(/Option \(Option/)
    expect(guards.length).toBe(GAP_ROWS.length)
    // `??` with an option right operand is one `match`, the right operand only in the `none` arm
    expect(defOf(emitted, "nullishUndef")).toContain("return (match TsLean.Array.getIndex xs i with | some present_N => some present_N | none => d : (Option TsLean.JsNum))")
    expect(defOf(emitted, "nullishOpt")).toContain("return (match _root_.Option.join (TsLean.Array.getIndex ys i) with | some present_N => some present_N | none => d : (Option TsLean.JsNum))")
    expect(defOf(emitted, "nullishLazy")).toMatch(/let nullish_N ← match TsLean\.Array\.getIndex xs i with\n\s+\| some present_N => pure \(some present_N\)\n\s+\| none => do\n\s+let add_N ← /)
    // the `none` arm returns the right operand's value, its bindings first
    expect(defOf(emitted, "nullishBound")).toMatch(/let nullish_N ← match TsLean\.Array\.getIndex xs i with\n\s+\| some present_N => pure \(some present_N\)\n\s+\| none => do\n\s+let gt_N ← TsLean\.JsNum\.gt x \(TsLean\.JsNum\.int 1\)\n\s+pure \(if gt_N then \(some x\) else none\)\n/)
    // a narrowed option local `a ?? d` is `a` (its payload, re-wrapped at the return)
    expect(defOf(emitted, "nullishNarrow")).toMatch(/let a_some_N ← a\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+return \(some a_some_N\)\n/)
    expect(defOf(emitted, "nullishNarrowRead")).not.toMatch(/Logic\.nullish|TSL-E/)
    // the index form and the chain form unwrap the kept payloads too
    expect(defOf(emitted, "filterIdx")).toMatch(/TsLean\.Array\.filterIdxM [^]*?TsLean\.Array\.mapM \(fun kept_N => kept_N\.getDM /)
    expect(defOf(emitted, "chainFilter")).toMatch(/\| some v_N => do\n[^]*?TsLean\.Array\.filterM [^]*?TsLean\.Array\.mapM \(fun kept_N => kept_N\.getDM [^]*?pure \(some /)
    // the `reduce` callback `x ?? a` over number elements is `x` (the right operand is unreachable), lifted to the accumulator
    expect(defOf(emitted, "reduceOpt")).toMatch(/TsLean\.Array\.reduceM \(fun p_N p_N => \(fun \(a : \(Option TsLean\.JsNum\)\) \(x : TsLean\.JsNum\) => do\n\s+pure x\) p_N p_N >>= fun r_N => pure \(some r_N\)\) none xs/)
    // the type-predicate filter keeps the present payloads of `filterM`, in order
    // a never-nullish left with a pure right operand at the left's type is the left alone: no `Logic.nullish`, no `d` (T-BLT-37)
    expect(defOf(emitted, "numNullish")).toBe("def numNullish {ε : Type} (x : TsLean.JsNum) (d : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=\n  do\n    return x\n")
    for (const fn of ["numNullish", "strNullish", "recNullish"]) {
      expect(defOf(emitted, fn), fn).toMatch(/\n {4}return (x|s|p|p\.a)\n$/)
      expect(defOf(emitted, fn), fn).not.toContain("Logic.nullish")
    }
    expect(defOf(emitted, "filterDefined")).toMatch(/let filterM_N ← TsLean\.Array\.filterM [^]*?let present_N ← TsLean\.Array\.mapM \(fun kept_N => kept_N\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\) filterM_N\n\s+return present_N/)
  })

  it("the controls are byte-identical to `main` (fresh-name counters aside): a non-option `d`, `reduce<number>`, `filter` without a predicate", async () => {
    const emitted = emittedOf(await fixture(GAPS))
    expect(defOf(emitted, "nullishNum")).toBe(
      "def nullishNum {ε : Type} (xs : (List TsLean.JsNum)) (i : TsLean.JsNum) (d : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=\n  do\n    return (TsLean.Logic.nullish (TsLean.Array.getIndex xs i) (fun () => d))\n",
    )
    expect(defOf(emitted, "reduceNum")).toBe(
      "def reduceNum {ε : Type} (xs : (List TsLean.JsNum)) : TsLean.JsResult ε TsLean.JsNum :=\n  do\n    let reduceM_N ← TsLean.Array.reduceM (fun (a : TsLean.JsNum) (x : TsLean.JsNum) => do\n        let add_N ← TsLean.JsNum.add a x\n        pure add_N) (TsLean.JsNum.int 0) xs\n    return reduceM_N\n",
    )
    expect(defOf(emitted, "reduceKeep")).toBe(
      "def reduceKeep {ε : Type} (xs : (List TsLean.JsNum)) : TsLean.JsResult ε (Option TsLean.JsNum) :=\n  do\n    let reduceM_N ← TsLean.Array.reduceM (fun (a : (Option TsLean.JsNum)) (x : TsLean.JsNum) => do\n        let gt_N ← TsLean.JsNum.gt x (TsLean.JsNum.int 1)\n        pure (if gt_N then (some x) else a)) none xs\n    return reduceM_N\n",
    )
    expect(defOf(emitted, "filterPlain")).toBe(
      "def filterPlain {ε : Type} (ys : (List (Option TsLean.JsNum))) : TsLean.JsResult ε (List (Option TsLean.JsNum)) :=\n  do\n    let filterM_N ← TsLean.Array.filterM (fun (x : (Option TsLean.JsNum)) => do\n        let eq_N ← match x, (some (TsLean.JsNum.int 3)) with\n          | some eqx_N, some eqy_N => TsLean.JsNum.strictEq eqx_N eqy_N\n          | none, none => pure true\n          | _, _ => pure false\n        pure (!eq_N)) ys\n    return filterM_N\n",
    )
  })

  it("control: a guard that contradicts Node (an element `undefined` taken as present, a lie kept as a list) is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture(GAPS)
    const n = (k: number): string => `(TsLean.JsNum.int ${k})`
    const wrong = [
      `#guard (match (nullishOpt (ε := Empty) [none] ${n(0)} (some ${n(7)})).run with | some (.ok v) => v = none | _ => false)`,
      `#guard (match (filterLie (ε := Empty) [none]).run with | some (.ok _) => true | _ => false)`,
      `#guard (match (nullishLazy (ε := Empty) [] ${n(0)} ${n(1)}).run with | some (.ok _) => true | _ => false)`,
    ]
    for (const guard of wrong) expectRejected(await run(mod, GAPS_REL, guard), FALSE_GUARD, { about: guard })
    const right = `#guard (match (nullishOpt (ε := Empty) [none] ${n(0)} (some ${n(7)})).run with | some (.ok v) => v = some ${n(7)} | _ => false)`
    expect((await run(mod, GAPS_REL, right)).status).toBe(0)
  })
})

/** T-BLT-34 (C03.43): an optional chain whose receiver is the literal `undefined` / `null` (cast to an option type) used to
 * map over a bare `none` Lean could not type. Each function returns `undefined` in Node: the `#guard` is `.ok none`. */
const LITERAL = `${GAPS}/literal`
const LITERAL_REL = `${LITERAL}/input.ts`

async function literalFixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${LITERAL}/tsconfig.json`)
  // the chain-CALL form on a literal receiver is refused by the front (a method call through `?.` on a cast), so it never
  // reaches the translator: recorded, not lowered
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${LITERAL_REL}#`) && o.status !== "extracted").map((o) => [o.decl.split("#")[1], o.status, o.codes])).toEqual([
    ["litCall", "refused", ["TSL-E213"]],
  ])
  return program.modules.find((m) => m.path === LITERAL_REL) as TsirModule
}

describe("an optional chain over a literal `undefined` / `null` receiver elaborates (T-BLT-34, C03.43)", () => {
  it("`optLit`, `litNone`, `litNull`, `litNum` and the typed-receiver control `optProp` agree with Node", { timeout: 900000 }, async () => {
    const mod = await literalFixture()
    const rows: Row[] = [...["optLit", "litNone", "litNull", "litNum"].map((fn) => ({ fn, args: [] })), ...[u, { n: 1 }].map((o) => ({ fn: "optProp", args: [o] }))]
    const guards = await guardsOf(LITERAL, mod, rows)
    const emitted = emittedOf(mod)
    const result = await run(mod, LITERAL_REL, guards.join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).not.toMatch(/Option \(Option/)
    // no `Option.map` / `Option.bind` argument is a bare `none`
    expect(emitted).not.toMatch(/Option\.(map|bind) [^)]*\) none\b/)
    expect(emitted).not.toMatch(/Option\.(map|bind) \S+ none\b/)
    // the ascription is the RECEIVER's type (the cast's), never the chain's result type
    expect(defOf(emitted, "optLit")).toMatch(/return \(_root_\.Option\.map \(fun o => o\.n\) \(none : \(Option TsLeanCorpus\.[^)]*\.Record_RecordN[^)]*\)\)\)/)
    expect(defOf(emitted, "litNum")).toContain("return (_root_.Option.map TsLean.Array.length (none : (Option (List TsLean.JsNum))))")
    // the control is byte-identical to `main`: a typed receiver is not ascribed
    expect(defOf(emitted, "optProp")).toMatch(/^def optProp [^\n]*\n  do\n    return \(_root_\.Option\.map \(fun o => o\.n\) o\)\n$/)
  })
})
