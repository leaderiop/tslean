import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { declaredIndexKeepsOption } from "../src/convert.ts"
import { isMonadic } from "../src/expr.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { readsCarrierElement } from "../src/types.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-100: `const x = xs[i]` over `xs: unknown[]`. `undefined` is a value of the `unknown` carrier, so an element that is
 * not there is that value: the name is the carrier, tested and narrowed as a parameter typed `unknown` is, and so is an
 * element read in place and a property of a narrowed object. With `noUncheckedIndexedAccess` off (`unchecked/`) the names are
 * refused (T-P6-90) and the reads in place are the carrier all the same. Every row runs the fixture function in Node (this process
 * imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/unknown-element-names"
const REL = `${DIR}/input.ts`
const UNCHECKED = `${DIR}/unchecked`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const VALUES = ["", "ab", 0, 3, Number.NaN, true, false, null, undefined, [], ["a"], { a: 1 }, new Date(5)]
const INDEXES = [...VALUES.keys(), VALUES.length, -1, 1.5, Number.NaN, Infinity]
/** One element per list, so a pattern reads each kind at its first member, then the empty list. */
const LISTS = [[], ...VALUES.map((v) => [v]), ...VALUES.map((v) => ["ab", v]), [null, null], [2, 3]]
const each = (fns: readonly string[], args: readonly (readonly unknown[])[]): Row[] => fns.flatMap((fn) => args.map((a) => ({ fn, args: a })))
const at = INDEXES.map((i) => [VALUES, i])

const ROWS: readonly Row[] = [
  ...each(["str", "num", "bool", "isNull", "isUndef", "notUndef", "typeofUndef", "nullOf", "undefOf", "tag", "array", "negated", "both", "ternary", "kinds"], at),
  ...each(["whole", "annotated", "argument", "readonly", "direct", "directArgument", "directString", "undefThenTag", "aliased", "letName", "eitherNil", "lambda"], at),
  // `i + 1` of a non-integral `i` is outside the number model (a model failure), so that index is not a row.
  ...each(["fallible"], at.filter(([, i]) => i !== 1.5)),
  ...each(["first", "pattern", "loop", "literal", "literalName", "literalNull", "directNumbers", "directUndef"], LISTS.map((xs) => [xs])),
  ...each(["closure"], INDEXES.map((i) => [VALUES, i, ["p", ""]])),
  ...each(["includes"], INDEXES.flatMap((i) => [[VALUES.slice(0, 9), i, [undefined, "ab", 3]], [VALUES.slice(0, 9), i, []]])),
  ...each(["held"], INDEXES.map((i) => [{ items: VALUES }, i])),
  ...each(["inner"], [0, 1, 2, 3].map((i) => [[[], ["ab"], [undefined]], i])),
  ...each(["parameterPattern"], [[LISTS]]),
  ...each(["property", "directProperty"], VALUES.map((v) => [{ k: v }, "k"])),
  ...each(["property", "directProperty"], [["ab", "k"], [null, "k"], [["a"], "0"]]),
]

/** The function whose element is read whole at a type that is no kind of the carrier. */
const REFUSED = ["refusedName"]

const UNCHECKED_ROWS: readonly Row[] = [
  ...each(["argument", "lambda", "optionalParameter", "readonly", "aliased", "generic"], at),
  ...each(["isUndef", "notUndef", "isNull", "notNull", "tag", "isString", "typeofUndef", "kind", "array"], at),
  ...each(["loop", "pastEnd", "undefinedArgument"], LISTS.map((xs) => [xs])),
  ...each(["arrow"], [[VALUES, INDEXES]]),
  ...each(["inner"], [0, 1, 2, 3].map((i) => [[[], ["ab"], [undefined]], i])),
  ...each(["includes"], INDEXES.flatMap((i) => [[VALUES.slice(0, 9), i, [undefined, "ab", 3]], [VALUES.slice(0, 9), i, []]])),
  ...each(["property", "propertyTag", "propertyUndef", "propertyNull"], VALUES.map((v) => [{ k: v }, "k"])),
  ...each(["property", "propertyTag", "propertyUndef", "propertyNull"], [["ab", "k"], [null, "k"], [["a"], "0"]]),
]

/** The functions the front end refuses with the flag off, and the one the translator does. */
const UNCHECKED_FRONT_REFUSED = ["refusedName", "refusedPattern", "refusedNarrowed"]
const UNCHECKED_REFUSED = ["refusedKind"]

/** The carrier of a value (`TsLean.Unknown`). */
function carrier(v: unknown): string {
  if (v === null) return "TsLean.Unknown.null"
  if (v === undefined) return "TsLean.Unknown.undef"
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(carrier).join(", ")}])`
  if (v instanceof Date) return "(TsLean.Unknown.other .object)"
  if (typeof v === "object") return `(TsLean.Unknown.obj [${Object.entries(v).map(([k, x]) => `(${term(k, { k: "str" })}, ${carrier(x)})`).join(", ")}])`
  return `(TsLean.Unknown.${{ string: "str", number: "num", boolean: "bool" }[typeof v as "string"]} ${term(v, { k: { string: "str", number: "num", boolean: "bool" }[typeof v as "string"] } as TsirType)})`
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType): string {
  if (isUnknownType(type)) return carrier(v)
  switch (type.k) {
    case "num":
      if (v === Infinity) return "TsLean.JsNum.posInf"
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int (${v as number}))` : "TsLean.JsNum.frac"
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem)).join(", ")}]`
    case "option":
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some)})`
    case "ref":
      return `{ items := ${term((v as { items: unknown[] }).items, { k: "array", elem: UNKNOWN_TYPE, readonly: true })} }`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

interface Emitted {
  readonly rel: string
  readonly mod: TsirModule
  readonly text: string
}

async function fixture(dir = DIR, refused: Readonly<Record<string, string>> = {}): Promise<Emitted> {
  const rel = `${dir}/input.ts`
  const { program, outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
  const failed = outcomes.flatMap((o) => (o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted" ? [[o.decl.slice(`v:${rel}#`.length), o.codes.join()]] : []))
  expect(Object.fromEntries(failed)).toEqual(refused)
  const mod = program.modules.find((m) => m.path === rel) as TsirModule
  return { rel, mod, text: moduleText(mod).join("\n") }
}

const unchecked = (): Promise<Emitted> => fixture(UNCHECKED, Object.fromEntries(UNCHECKED_FRONT_REFUSED.map((name) => [name, "TSL-E246"])))

const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : typeof x === "number" && !Number.isFinite(x) ? String(x) : x))

const callOf = (row: Row, e: Emitted): string => {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  return `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")}).run`
}

const guardFor = (row: Row, node: unknown, e: Emitted): string =>
  `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${callOf(row, e)} with | some (.ok v) => v == ${term(node, e.mod.functions.find((f) => f.name === row.fn)!.result)} | _ => false)`

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(e.rel, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("a name bound to an element of `unknown[]` (T-P6-100)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set([...ROWS.map((r) => r.fn), ...REFUSED])).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node: an element that is not there is `undefined`, as one that holds it is.
    expect([exports["isUndef"]!(VALUES, 8), exports["isUndef"]!(VALUES, 99), exports["isUndef"]!(VALUES, -1), exports["isUndef"]!(VALUES, 7), exports["str"]!(VALUES, 1)]).toEqual([1, 1, 1, 0, 2])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    // A property the object does not own may be inherited: `getProp` is a model failure, never `undefined`.
    guards.push(`#guard (match ${callOf({ fn: "property", args: [{ k: 1 }, "toString"] }, e)} with | some (.error (.model _)) => true | _ => false)`)
    const outcome = await lean(probe(e, guards), { name: "UnknownElementNamesProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming an out-of-range element is not `undefined` is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "isUndef", args: [VALUES, 99] }, 0, e)]), { name: "UnknownElementNamesControl" })
    expect(outcome.status).not.toBe(0)
  })

  it("the name is the carrier, matched on its constructor; a read in place is narrowed through its kind", async () => {
    const { text } = await fixture()
    expect(defOf(text, "str")).toMatch(/let x := \(\(TsLean\.Array\.getIndex xs i\)\.getD TsLean\.Unknown\.undef\)\n +match x with\n +\| \.str x_kind_\d+ =>/)
    expect(defOf(text, "directString")).toMatch(/\(TsLean\.Unknown\.asStr \(\(TsLean\.Array\.getIndex xs i\)\.getD TsLean\.Unknown\.undef\)\)\.getDM/)
    for (const name of REFUSED) expect(text).toContain(`-- TSL-E500: function ${name}: an \`unknown\` element read at \`option\` has no narrowing of the carrier`)
  })

  it("the rule reads through aliases and an optional-chain receiver, and only an `unknown` element is the carrier", () => {
    const NUM: TsirType = { k: "num" }
    const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
    const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
    const alias = (name: string, target: TsirType) => ({ k: "alias", id: `t:${name}`, name, target }) as unknown as TsirTypeDecl
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${name}` }) as unknown as TsirType
    const decls = new Map([alias("Any", UNKNOWN_TYPE), alias("List", array(ref("Any")))].map((d) => [String(d.id), d] as const))
    const read = (arr: TsirType, type: TsirType) =>
      ({ k: "index", arr: { k: "var", ref: "l:xs", type: arr }, index: { k: "lit", value: 0, type: NUM }, type }) as unknown as Extract<TsirExpr, { readonly k: "index" }>
    for (const receiver of [array(UNKNOWN_TYPE), array(ref("Any")), ref("List"), option(ref("List")), option(array(UNKNOWN_TYPE)), UNKNOWN_TYPE]) {
      const shape = JSON.stringify(receiver)
      for (const type of [UNKNOWN_TYPE, { k: "str" } as TsirType]) {
        expect(readsCarrierElement(read(receiver, type), decls), shape).toBe(true)
        expect(declaredIndexKeepsOption(read(receiver, type), decls), shape).toBe(false)
      }
    }
    for (const receiver of [array(NUM), array(array(UNKNOWN_TYPE)), option(array(NUM)), { k: "str" } as TsirType]) {
      expect(readsCarrierElement(read(receiver, NUM), decls), JSON.stringify(receiver)).toBe(false)
      expect(declaredIndexKeepsOption(read(receiver, NUM), decls)).toBe(true)
    }
    // The fallibility table: the carrier is read purely, a kind of it (`undefined` included) is an extraction that can fail.
    expect(isMonadic(read(ref("List"), UNKNOWN_TYPE), decls)).toBe(false)
    expect(isMonadic(read(ref("List"), { k: "str" }), decls)).toBe(true)
    expect(isMonadic(read(ref("List"), { k: "undef" }), decls)).toBe(true)
    expect(isMonadic(read(UNKNOWN_TYPE, UNKNOWN_TYPE), decls)).toBe(true)
    // Either operand alone binds.
    const fallible = (type: TsirType) => ({ k: "call", callee: "v:m#f", args: [], type }) as unknown as TsirExpr
    expect(isMonadic({ ...read(ref("List"), UNKNOWN_TYPE), arr: fallible(ref("List")) }, decls)).toBe(true)
    expect(isMonadic({ ...read(ref("List"), UNKNOWN_TYPE), index: fallible(NUM) }, decls)).toBe(true)
  })

  it("an element read through an optional chain: an absent receiver is the carrier's `undefined` too", { timeout: 900000 }, async () => {
    // The front refuses `xs?.[i]` over `unknown[] | undefined` today (TSL-E101): the module is `direct` with its receiver made optional.
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "direct")!
    const optional: TsirType = { k: "option", some: fn.params[0]!.type, none: "undef" }
    const widened = JSON.parse(JSON.stringify(fn), (_, v: unknown) => {
      const node = v as { readonly k?: string; readonly ref?: string; readonly type?: TsirType } | null
      return node?.k === "var" && node.type?.k === "array" ? { ...node, type: optional } : v
    }) as typeof fn
    const only = { ...mod, functions: [{ ...widened, params: [{ ...fn.params[0]!, type: optional }, fn.params[1]!] }], constants: [] }
    const e: Emitted = { rel: REL, mod: only, text: moduleText(only).join("\n") }
    const rows: readonly (readonly [Row, unknown])[] = [[{ fn: "direct", args: [undefined, 0] }, undefined], [{ fn: "direct", args: [["a"], 0] }, "a"], [{ fn: "direct", args: [["a"], 1] }, undefined]]
    const outcome = await lean(probe(e, rows.map(([row, node]) => guardFor(row, node, e))), { name: "UnknownElementNamesChain" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
  it("with `noUncheckedIndexedAccess` off, an element read in place agrees with Node on every row", { timeout: 900000 }, async () => {
    const e = await unchecked()
    const exports = (await import(pathToFileURL(join(REPO, e.rel)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set([...UNCHECKED_ROWS.map((r) => r.fn), ...UNCHECKED_REFUSED, ...UNCHECKED_FRONT_REFUSED])).toEqual(new Set(Object.keys(exports)))
    // The rows an option of the element got wrong: an element that is `undefined`, and one that is `null`.
    expect([exports["isUndef"]!(VALUES, 8), exports["isUndef"]!(VALUES, 99), exports["isNull"]!(VALUES, 7), exports["isNull"]!(VALUES, 99)]).toEqual([true, true, true, false])
    const guards = UNCHECKED_ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    const outcome = await lean(probe(e, guards), { name: "UnknownElementNamesUnchecked" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("with the flag off, the read in place is the carrier, never its option; a read narrowed to a kind is refused", async () => {
    const { text } = await unchecked()
    for (const name of ["argument", "lambda", "loop", "isUndef", "isNull", "tag"]) expect(defOf(text, name)).toMatch(/\(\(TsLean\.Array\.getIndex xs i\)\.getD TsLean\.Unknown\.undef\)/)
    for (const name of UNCHECKED_REFUSED) expect(text).toContain(`-- TSL-E500: function ${name}: an \`unknown\` element read at \`option\` has no narrowing of the carrier`)
  })
})
