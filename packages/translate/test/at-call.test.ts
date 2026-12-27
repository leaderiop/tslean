import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { encodeFunction } from "../../smt/src/encode.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-BLT-14: `xs.at(i)` and `s.at(i)` are their own construct (ECMA-262 §23.1.3.1, §22.1.3.2) with their own catalogue
 * row and `FACADE` entry (`Array.at`, `String.at`): a negative integer counts from the end, an index out of range is
 * `undefined`, `NaN` reads the first element, an infinity is out of range. The bracket read `xs[i]` (T-BLT-13) is a
 * property lookup and never counts from the end; the pair rows put both on the same input.
 *
 * Each row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted
 * Lean, through the real compiler. The one place the two intentionally differ is a FRACTIONAL index: JavaScript
 * truncates it, the Lean model erased its value and fails `nonIntegral` (EL-COMP-014 §3, EL-COMP-012 §3; the same
 * boundary as `GridArray.lean`'s `atIndex` rows). Those rows are labelled `fractional` and assert the failure. */

const DIR = "packages/translate/test/fixtures/at-call"
const REL = `${DIR}/input.ts`
const CHAIN_REL = `${DIR}/chain/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"fractional"`: Node truncates the index and returns a value, Lean fails `nonIntegral` (the documented difference).
   * `"error"`: Lean must NOT produce `.ok` (the model fails where Node does not). */
  readonly lean?: "fractional" | "error"
}

const INDEXES = [0, 1, 2, 3, -1, -3, -4, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2 ** 53, -(2 ** 53)]
const FRACTIONAL = [1.5, -0.5, 0.5]
const ARRAYS: readonly (readonly number[])[] = [[10, 20, 30], [], [7]]
const STRINGS = ["abc", "", "a\u{1F600}b", "\u{1F600}"]

const over = <T>(values: readonly T[], indexes: readonly number[], fn: string, lean?: Row["lean"]): Row[] =>
  values.flatMap((v) => indexes.map((i) => ({ fn, args: [v, i], ...(lean === undefined ? {} : { lean }) })))

const ROWS: Row[] = [
  // `xs.at(i)`, `ReadonlyArray`, and the bracket read beside it
  ...["arrAt", "roAt", "bothAt", "orZero", "narrowed"].flatMap((fn) => [...over(ARRAYS, INDEXES, fn), ...over(ARRAYS, FRACTIONAL, fn, "fractional")]),
  // the literal `-1`: the headline row
  ...ARRAYS.flatMap((xs) => ["last", "roLast", "bothArr"].map((fn) => ({ fn, args: [xs] }))),
  // `s.at(i)` over code units
  ...[...over(STRINGS, INDEXES, "strAt"), ...over(STRINGS, FRACTIONAL, "strAt", "fractional")],
  ...STRINGS.flatMap((s) => ["strLast", "bothStr", "lastLength"].map((fn) => ({ fn, args: [s] }))),
  // a computed index (an operand with its own bindings): `xs.at(-1 - k)`
  ...over(ARRAYS, [0, 1, 2, 3, -1, Number.NaN, Number.POSITIVE_INFINITY], "fromEnd"),
  ...over(ARRAYS, [0.5], "fromEnd", "fractional"),
  // a call result as the receiver
  ...over(ARRAYS, [0, 1, 2, 5, -1, -2], "sliceLast"),
  ...["a,b,c", "", "a,", "x"].map((s) => ({ fn: "lastField", args: [s] })),
]

type Fn = (...args: unknown[]) => unknown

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
    // Code units, so a lone surrogate half (an astral character indexed by unit) is exact.
    case "str":
      return `(TsLean.JsString.ofUnits #[${Array.from({ length: (v as string).length }, (_, k) => (v as string).charCodeAt(k)).join(", ")}])`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${(v as unknown[]).map((x, k) => term(x, type.elems[k]!, mod)).join(", ")})`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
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

const shown = (v: unknown): string => (typeof v === "number" && !Number.isFinite(v) ? String(v) : (JSON.stringify(v) ?? "undefined"))

function guardFor(row: Row, node: unknown, mod: TsirModule, generic: ReadonlySet<string>): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const params = fn.params.map((p, i) => term(row.args[i], p.type, mod))
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${params.join(" ")})`
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}${row.lean === "fractional" ? " (fractional index: Lean fails nonIntegral)" : ""}`
  if (row.lean === "fractional") return `${head}\n#guard (match ${call}.run with | some (.error (.model .nonIntegral)) => true | _ => false)`
  if (row.lean === "error") return `${head} (Lean must not be .ok)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node, fn.result, mod)}) | _ => false)`
}

/** The functions whose error type is generic (`{ε : Type}`): called at `Empty`. A function that calls an external has
 * the opaque carrier instead. */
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

async function fixture(rel: string): Promise<TsirModule> {
  const dir = rel.replace(/\/input\.ts$/, "")
  const { program, outcomes } = await recorded(`${dir}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === rel) as TsirModule
}

async function guardsOf(rel: string, mod: TsirModule, rows: readonly Row[]): Promise<string[]> {
  const exports = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, Fn>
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

describe("`xs.at(i)` / `s.at(i)` are their own row, in the real Lean compiler against fresh Node runs (T-BLT-14)", () => {
  it("the front end records the `at` rows' forms (array, readonly array, string); a tuple receiver and a non-number index stay opaque", async () => {
    const mod = await fixture(REL)
    const form = (fn: string): unknown => callsOf(mod, fn).map((c) => (c.k === "libCall" ? [c.model, c.form] : [c.k]))[0]
    expect(form("last")).toEqual(["lib:es/Array#prototype.at", "Array.at"])
    expect(form("roLast")).toEqual(["lib:es/ReadonlyArray#prototype.at", "Array.at"])
    expect(form("strLast")).toEqual(["lib:es/String#prototype.at", "String.at"])
    // the bracket read is an `index` node: no call at all
    expect(callsOf(mod, "bothArr").map((c) => (c.k === "libCall" ? c.model : c.k))).toEqual(["lib:es/Array#prototype.at"])
    expect(callsOf(mod, "bothStr").map((c) => (c.k === "libCall" ? c.model : c.k))).toEqual(["lib:es/String#prototype.at"])
    expect(JSON.stringify(mod.functions.find((f) => f.name === "bothArr")!.body)).toContain('"k":"index"')
  })

  it("an array whose elements may be undefined is the `Array.at` form too (T-BLT-15 joins the nested option; its rows are in nested-option.test.ts)", async () => {
    const mod = await fixture(`${DIR}/optional/input.ts`)
    expect(callsOf(mod, "optionalElements").map((c) => (c.k === "libCall" ? c.form : c.k))).toEqual(["Array.at"])
    expect(callsOf(mod, "plainElements").map((c) => (c.k === "libCall" ? c.form : c.k))).toEqual(["Array.at"])
  })

  it("every plain row agrees with Node (the fractional rows fail nonIntegral, labelled)", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The headline rows are real: Node counts from the end for `.at()` and not for `[]`.
    expect(exports.last!([1, 2, 3])).toBe(3)
    expect(exports.strLast!("abc")).toBe("c")
    expect(exports.bothArr!([1, 2, 3])).toEqual([undefined, 3])
    expect(exports.bothStr!("abc")).toEqual([undefined, "c"])
    expect(exports.last!([])).toBeUndefined()
    // The labelled difference is real: Node truncates a fractional index and returns a value.
    expect(exports.arrAt!([10, 20, 30], 1.5)).toBe(20)
    expect(exports.strAt!("abc", 1.5)).toBe("b")
    expect(exports.arrAt!([10, 20, 30], -0.5)).toBe(10)
    expect(exports.arrAt!([10, 20, 30], 0.5)).toBe(10)

    const mod = await fixture(REL)
    const guards = await guardsOf(REL, mod, ROWS)
    const emitted = moduleText(mod).join("\n")
    // The pair rows, spelled out beside the generated ones: `[xs[-1], xs.at(-1)]` is `[undefined, last]` in Node and
    // `(none, some last)` in Lean, for arrays and strings.
    const pairs = [
      `#guard (match (bothArr (ε := Empty) [TsLean.JsNum.int 10, TsLean.JsNum.int 20, TsLean.JsNum.int 30]).run with | some (.ok v) => decide (v = (none, some (TsLean.JsNum.int 30))) | _ => false)`,
      `#guard (match (bothArr (ε := Empty) []).run with | some (.ok v) => decide (v = (none, none)) | _ => false)`,
      `#guard (match (bothStr (ε := Empty) (TsLean.JsString.ofUnits #[97, 98, 99])).run with | some (.ok v) => decide (v = (none, some (TsLean.JsString.ofUnits #[99]))) | _ => false)`,
    ]
    const text = `${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${[...guards, ...pairs].join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)

    // The `.at()` rows, and only they, reach `atIndex` / `atIdx`; the bracket reads stay `getIndex` / `JsString.get`.
    expect(emitted).toMatch(/let atIndex_\d+ ← TsLean\.Array\.atIndex xs i\n\s+return atIndex_\d+/)
    expect(emitted).toMatch(/let atIdx_\d+ ← TsLean\.JsString\.atIdx s i\n\s+return atIdx_\d+/)
    expect(emitted).toMatch(/let atIndex_(\d+) ← TsLean\.Array\.atIndex xs neg_\d+\n\s+return \(TsLean\.Array\.getIndex xs neg_\d+, atIndex_\1\)/)
    expect(emitted).toMatch(/let atIdx_(\d+) ← TsLean\.JsString\.atIdx s neg_\d+\n\s+return \(TsLean\.JsString\.get s neg_\d+, atIdx_\1\)/)
    // No opaque external is left for a call that has a row.
    expect(emitted).not.toMatch(/External\.ext_es_(?:Readonly)?(?:Array|String)_prototype_at_/)
    // A pure-error function: `.at()` cannot throw, so the error type is the generic one.
    expect(emitted).toMatch(/def last \{ε : Type\} /)
    expect(emitted).toMatch(/def strLast \{ε : Type\} /)
  })

  it("control: a guard that gives `none` for `xs.at(-1)` (the bracket's value) is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const emitted = moduleText(mod).join("\n")
    const run = (guard: string) => lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guard}\n`)
    const wrongLast = "#guard (match (last (ε := Empty) [TsLean.JsNum.int 1, TsLean.JsNum.int 2, TsLean.JsNum.int 3]).run with | some (.ok v) => decide (v = none) | _ => false)"
    expectRejected(await run(wrongLast), FALSE_GUARD)
    // and a pair that says both constructs agree
    const wrongPair = "#guard (match (bothArr (ε := Empty) [TsLean.JsNum.int 1, TsLean.JsNum.int 2, TsLean.JsNum.int 3]).run with | some (.ok v) => decide (v = (some (TsLean.JsNum.int 3), some (TsLean.JsNum.int 3))) | _ => false)"
    expectRejected(await run(wrongPair), FALSE_GUARD)
    // the right values pass the same probe
    const rightLast = "#guard (match (last (ε := Empty) [TsLean.JsNum.int 1, TsLean.JsNum.int 2, TsLean.JsNum.int 3]).run with | some (.ok v) => decide (v = some (TsLean.JsNum.int 3)) | _ => false)"
    expect((await run(rightLast)).status).toBe(0)
  })

  it("the SMT encoder reports a `.at()` call as unsupported, like every library call without a numeric row (the choice is recorded)", async () => {
    const mod = await fixture(REL)
    for (const [fn, model] of [["last", "lib:es/Array#prototype.at"], ["roLast", "lib:es/ReadonlyArray#prototype.at"], ["strLast", "lib:es/String#prototype.at"]] as const) {
      expect(encodeFunction(mod, fn, 3).unsupported, fn).toContain(`library call ${model}`)
    }
  })
})

/** The library models the externals the chain fixture's calls read, implemented on the members' models (the way
 * `optional-chain-calls.test.ts` does): the chain call is applied to the unwrapped payload. */
function standIn(sig: { readonly name: string; readonly decl: string }): string {
  const body = sig.name.startsWith("ext_es_String_prototype_at_")
    ? "TsLean.JsString.atIdx p0 p1"
    : sig.name.startsWith("ext_es_Array_prototype_at_")
      ? "TsLean.Array.atIndex p0 p1"
      : (() => {
          throw new Error(`no stand-in for the external ${sig.name}`)
        })()
  return `${sig.decl.replace(/^opaque /, "def ")} := ${body}`
}

/** The header with the corpus externals' `opaque`s removed (the probe declares the ones the module calls itself). */
const withoutOpaques = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const FORMS: Readonly<Record<string, readonly [string, string]>> = {
  "x:es/Array#prototype.at": ["lib:es/Array#prototype.at", "Array.at"],
  "x:es/String#prototype.at": ["lib:es/String#prototype.at", "String.at"],
}

/** The module with every `extCall` of a member that has a form turned into the `libCall` of that form: the node a front
 * end that selects the form on the chain's payload would record (receiver, arguments and type untouched). */
function withForms(mod: TsirModule): TsirModule {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (typeof node !== "object" || node === null) return node
    const entries = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v)]))
    const e = entries as { k?: string; ext?: string }
    if (e.k === "extCall" && e.ext !== undefined && FORMS[e.ext] !== undefined) {
      const { ext, ...rest } = entries as Record<string, unknown>
      const [model, form] = FORMS[ext as string]!
      return { ...rest, k: "libCall", model, form }
    }
    return entries
  }
  return walk(mod) as TsirModule
}

const CHAIN_ROWS: Row[] = [
  // `o?.a.at(-1)`: present, empty, absent
  ...[[10, 20, 30], [], [7]].map((a) => ({ fn: "chainLast", args: [{ a }] })),
  { fn: "chainLast", args: [undefined] },
  // `o?.a.at(i)` over the index set
  ...[[10, 20, 30], []].flatMap((a) => INDEXES.map((i) => ({ fn: "chainAt", args: [{ a }, i] }))),
  ...INDEXES.map((i) => ({ fn: "chainAt", args: [undefined, i] })),
  { fn: "chainAt", args: [{ a: [10, 20, 30] }, 1.5], lean: "fractional" as const },
  // strings
  ...["abc", "", "a\u{1F600}b"].map((s) => ({ fn: "chainStr", args: [{ s }] })),
  { fn: "chainStr", args: [undefined] },
  ...["abc", ""].flatMap((s) => INDEXES.map((i) => ({ fn: "chainStrAt", args: [{ s }, i] }))),
  ...INDEXES.map((i) => ({ fn: "chainStrAt", args: [undefined, i] })),
  { fn: "chainStrAt", args: [{ s: "abc" }, 1.5], lean: "fractional" as const },
  // one link: the receiver is an optional parameter
  { fn: "optArr", args: [[1, 2, 3]] },
  { fn: "optArr", args: [[]] },
  { fn: "optArr", args: [undefined] },
  // the receiver is an element read, already an option
  { fn: "headLast", args: [["ab", "c"]] },
  { fn: "headLast", args: [["", "c"]] },
  { fn: "headLast", args: [[]] },
  // the argument is evaluated only when the chain is present: `i + 0.5` fails the model, absent it never runs
  { fn: "lazyIdx", args: [undefined, 3] },
  { fn: "lazyIdx", args: [{ a: [1, 2, 3, 4, 5] }, 3], lean: "error" },
]

describe("`.at()` on the value of an optional chain (T-BLT-12's helper), in the real Lean compiler against fresh Node runs", () => {
  it("every extractor-recorded call agrees with Node (extCall rows, the members' models as externals)", { timeout: 900000 }, async () => {
    const mod = await fixture(CHAIN_REL)
    const guards = await guardsOf(CHAIN_REL, mod, CHAIN_ROWS)
    const externals = collectExternalSignatures([mod]).map(standIn)
    const emitted = moduleText(mod).join("\n")
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, emitted, `open ${namespacePrefix(CHAIN_REL)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The call is inside the `some` branch, on the unwrapped payload; nothing applies the external to the `Option`. The
    // front selects `Array.at` on the chain's payload (T-BLT-31), so the extractor's own call is the row's.
    expect(emitted).toMatch(/\| some v_\d+ => do\n(?:\s+let neg_\d+ ← TsLean\.JsNum\.neg \(TsLean\.JsNum\.int 1\)\n)?\s+let res_\d+ ← TsLean\.Array\.atIndex v_\d+ /)
    expect(emitted).not.toMatch(/External\.ext_\w+ \(_root_\.Option/)
  })

  it("every call agrees with Node through the FACADE rows on the payload (libCall rows, flattened: the row already returns an option)", { timeout: 900000 }, async () => {
    const mod = withForms(await fixture(CHAIN_REL))
    expect(JSON.stringify(mod)).toContain('"k":"libCall"')
    expect(JSON.stringify(mod)).not.toContain('"k":"extCall"')
    const guards = await guardsOf(CHAIN_REL, mod, CHAIN_ROWS)
    const emitted = moduleText(mod).join("\n")
    const text = [withoutOpaques(mod), emitted, `open ${namespacePrefix(CHAIN_REL)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(translate([mod]).projectRefusals).toEqual([])
    // The rows run on the payload `v`, never on the `Option`, and the chain is `none` or the row's own option (one level).
    expect(emitted).toMatch(/let res_\d+ ← TsLean\.Array\.atIndex v_\d+ /)
    expect(emitted).toMatch(/let res_\d+ ← TsLean\.JsString\.atIdx v_\d+ /)
    expect(emitted).not.toMatch(/Option \(Option/)
  })

  it("control: a chain guard that gives `some` for an absent chain is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture(CHAIN_REL)
    const externals = collectExternalSignatures([mod]).map(standIn)
    const wrong = `#guard (match (chainLast (ε := Empty) none).run with | some (.ok v) => decide (v = some (TsLean.JsNum.int 1)) | _ => false)`
    const text = [withoutOpaques(mod), `namespace TsLeanCorpus.External`, ...externals, `end TsLeanCorpus.External`, moduleText(mod).join("\n"), `open ${namespacePrefix(CHAIN_REL)}`, wrong].join("\n")
    expectRejected(await lean(text), FALSE_GUARD)
  })
})
