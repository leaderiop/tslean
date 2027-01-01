import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { FLAT_CHAIN_MIN, JOIN_RUN, someHolds, flatChains } from "../src/expr.ts"
import { elaboration } from "../src/funs.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { BOOL, C, COUNTER, NUM, REL, STR, TYPES, call, counterOf, e, field, fn, let_, lit, local, num, object, rec, ret, strictEq, tid } from "./support/backward-module.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm, optionTerm, scalarTerm, stringTerm } from "./support/scalar-terms.ts"
import { ENDS, thrownTest } from "./support/value-printer.ts"
import { defectMet } from "./support/no-defects.ts"

const recorded = recordings(import.meta.url)

/** T-P6-234: a form TypeScript writes on one level (the parts of a template, the labels of one `switch` clause, the spreads of an
 * object) or as a chain (`a + b + …`, `a ? x : b ? y : …`) was a Lean term nested once per part, and Lean rejects the module at 100 to
 * 300 of them (`maximum recursion depth has been reached`). The depth of each no longer grows with its parts. Every function of the
 * fixture, which this file writes, returns in Lean what it returns in Node; the control is the nested emission, which Lean rejects. */

const DIR = "packages/translate/test/fixtures/concatenation-of-many-parts"
const PATH = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

const range = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => from + i)
const list = (n: number, sep: string, f: (i: number) => string): string => range(n).map(f).join(sep)

type Shape = "flat" | "nested"
interface Row {
  readonly name: string
  readonly result: "number" | "string" | "boolean" | "string | undefined"
  /** The body of `function <name>(x: number): <result>`. */
  readonly body: string
  readonly inputs: readonly number[]
  /** `flat`: another term than the nested emission. `nested`: the same. */
  readonly shape: Shape
  /** Lean rejects the nested emission. */
  readonly deep: boolean
}

const row = (name: string, result: Row["result"], body: string, inputs: readonly number[], shape: Shape, deep: boolean): Row => ({ name, result, body, inputs, shape, deep })

/** A template of `parts` parts: `S`, a text, after each index, so that their order shows. */
const template = (parts: number, S: string): string => `\`${list(Math.floor(parts / 2), "", (i) => `${i}\${${S}}`)}${parts % 2 === 1 ? "." : ""}\``
/** `test(k) ? value(k) : …`, `rungs` times, then `last`. */
const chain = (rungs: number, test: (k: number) => string, value: (k: number) => string, last: string): string => `${list(rungs, "", (k) => `${test(k)} ? ${value(k)} : `)}${last}`
const is = (k: number): string => `t === "a${k}"`
const TEXT = "  const t = named(x)\n"
/** Each rung, the last value, and one more. */
const ends = (rungs: number): readonly number[] => [-1, 0, 1, 2, rungs - 2, rungs - 1, rungs]
/** `labels` labels of one clause, from `from`. */
const clause = (labels: number, from: number, label: (k: number) => string): string => range(labels, from).map((k) => `    case ${label(k)}:\n`).join("")

const OBJECTS = "  const some: Slot = x > 0 ? { b: x } : {}\n  const none: Slot = x > 1 ? { b: -x } : {}\n"
/** `n` spreads that give `b` or not: `some` is the first and `none` the last. */
const spreads = (n: number): string => `...some, ${list(n - 2, ", ", (i) => (i % 2 === 0 ? "...empty" : "...some"))}, ...none`

const ROWS: readonly Row[] = [
  // Concatenations: at the bound and past it, of texts and of numbers, within others, and as a chain of `+`.
  row("template32", "string", `${TEXT}  return ${template(JOIN_RUN, "t")}\n`, [0, 1], "nested", false),
  row("template33", "string", `${TEXT}  return ${template(JOIN_RUN + 1, "t")}\n`, [0, 1], "flat", false),
  row("template301", "string", `${TEXT}  return ${template(301, "t")}\n`, [0, 1], "flat", true),
  row("template3000", "number", `${TEXT}  return ${template(3000, "t")}.length\n`, [0, 1], "flat", true),
  row("templateNumbers", "string", `  return ${template(300, "x")}\n`, [0, -7], "flat", true),
  row("templateInside", "string", `${TEXT}  return \`<\${${template(300, "t")}}|\${x}|\${${template(300, "x")}}>\`\n`, [0, 1], "flat", true),
  row("plus", "string", `${TEXT}  return ${list(240, " + ", (i) => (i % 3 === 0 ? "t" : i % 3 === 1 ? `"${i}"` : "x"))}\n`, [0, 1], "flat", true),
  // Each operand is a template, and all of their parts are one list.
  row("plusTemplates", "string", `${TEXT}  return ${template(300, "t")} + ${template(10, "t")} + x\n`, [0, 1], "flat", true),
  row("plusRight", "string", `${TEXT}  return t + (${template(20, "t")} + (${template(20, "t")} + "!"))\n`, [0, 1], "nested", false),
  // The labels of one clause: few, many, those of a ladder of clauses, of texts, and those a constant evaluates.
  row("labels32", "number", `  switch (x) {\n${clause(JOIN_RUN, 0, String)}      return 1\n    default:\n      return 0\n  }\n`, [-1, 0, 31, 32], "nested", false),
  row("labels33", "number", `  switch (x) {\n${clause(JOIN_RUN + 1, 0, String)}      return 1\n    default:\n      return 0\n  }\n`, [-1, 0, 16, 17, 32, 33], "flat", false),
  row("labels600", "number", `  switch (x) {\n${clause(300, 0, String)}      return 1\n${clause(300, 300, String)}      return 2\n    default:\n      return 0\n  }\n`, [-1, 0, 150, 299, 300, 450, 599, 600], "flat", true),
  row("labelsLadder", "number", `  let r = 0\n  switch (x) {\n${list(9, "", (c) => `${clause(260, 260 * c, String)}      r = ${c + 1}\n      break\n`)}  }\n  return r\n`, [-1, 0, 259, 260, 2339, 2340], "flat", true),
  row("labelsText", "boolean", `${TEXT}  switch (t) {\n${clause(300, 0, (k) => `"a${k}"`)}      return true\n    default:\n      return false\n  }\n`, [-1, 0, 299, 300], "flat", true),
  // Spreads that may give a field or not: the last one present, over nothing, over a value, at a required field, converted.
  row("spread8", "number", `${OBJECTS}  const r: Slot = { ...some, ...empty, ...empty, ...empty, ...some, ...empty, ...empty, ...none }\n  return r.b ?? 7\n`, [0, 1, 2], "flat", false),
  row("spread7", "number", `${OBJECTS}  const r: Slot = { ...some, ...empty, ...empty, ...empty, ...some, ...empty, ...none }\n  return r.b ?? 7\n`, [0, 1, 2], "nested", false),
  row("spreadOptional", "number", `${OBJECTS}  const r: Slot = { ${spreads(300)} }\n  return r.b ?? 7\n`, [0, 1, 2], "flat", true),
  row("spreadMany", "number", `${OBJECTS}  const r: Slot = { ${spreads(1200)} }\n  return r.b ?? 7\n`, [0, 1, 2], "flat", true),
  row("spreadOverValue", "number", `${OBJECTS}  const r: Slot = { b: 5, ${spreads(300)} }\n  return r.b ?? 7\n`, [0, 1, 2], "flat", true),
  row("spreadRequired", "number", `${OBJECTS}  const r: Full = { b: 5, ${spreads(300)} }\n  return r.b\n`, [0, 1, 2], "flat", true),
  row("spreadConverted", "number", `${OBJECTS}  const r: Wide = { ${spreads(300)} }\n  return typeof r.b === "number" ? r.b : 7\n`, [0, 1, 2], "flat", true),
  row("spreadConvertedRequired", "number", `${OBJECTS}  const r: WideFull = { b: "five", ${spreads(300)} }\n  return typeof r.b === "number" ? r.b : 7\n`, [0, 1, 2], "flat", true),
  // Conditionals whose terms are pure: at the bound, of one type or of unions of tags, absent values, functions, records.
  row("chain7", "string", `${TEXT}  return ${chain(FLAT_CHAIN_MIN - 1, is, (k) => `"${k}"`, "t")}\n`, ends(7), "nested", false),
  row("chain8", "string", `${TEXT}  return ${chain(FLAT_CHAIN_MIN, is, (k) => `"${k}"`, "t")}\n`, ends(8), "flat", false),
  row("chain240", "string", `${TEXT}  return ${chain(240, is, (k) => `"${k}"`, "t")}\n`, ends(240), "flat", true),
  // Two true tests: the first one decides.
  row("chainFirst", "number", `${TEXT}  return ${chain(120, (k) => (k % 2 === 0 ? is(k) : is(k - 1)), String, "-1")}\n`, ends(120), "flat", true),
  row("chainAbsent", "string | undefined", `${TEXT}  return ${chain(120, is, (k) => (k % 2 === 0 ? `"${k}"` : "undefined"), '"z"')}\n`, ends(120), "flat", true),
  row("chainFunctions", "number", `${TEXT}  const f: (y: number) => number = ${chain(20, is, (k) => `(y) => {\n    const z = y + ${k}\n    return z * 2\n  }`, "(y) => y")}\n  return f(x)\n`, ends(20), "flat", false),
  row("chainVariants", "number", `${TEXT}  const v: Variant = ${chain(120, is, (k) => (k % 2 === 0 ? `{ k: "n", n: ${k} }` : `{ k: "s", s: "${"s".repeat(k % 5)}" }`), '{ k: "n", n: -1 }')}\n  return v.k === "n" ? v.n : v.s.length\n`, ends(120), "flat", true),
  row("chainCondition", "number", `${TEXT}  const even = x % 2 === 0\n  if (${chain(120, is, (k) => (k % 3 === 0 ? "even" : "!even"), "even")}) return 1\n  return 0\n`, ends(120), "flat", true),
  // Values that need a conversion where they land (they end the chain), a record a predicate claims has more fields, and a read of an
  // `unknown` value at the kind its test says.
  row("chainWidened", "number", `${TEXT}  const v: number | string | null = ${chain(30, is, (k) => (k < 27 ? "t" : k === 27 ? "x" : "null"), "t")}\n  return v === null ? -1 : typeof v === "string" ? v.length : v\n`, [...ends(30), 27], "flat", false),
  row("chainClaimed", "number", `${TEXT}  const b: Full = { b: x }\n  const d: Full = { b: -x }\n  if (!isMore(b) || !isMore(d)) return 100\n  const c = ${chain(120, is, (k) => (k % 2 === 0 ? "b" : "d"), "b")}\n  return c.b\n`, [...ends(120), 5], "flat", true),
  row("chainClaimedFallible", "number", `  const b: Full = { b: x }\n  if (!isMore(b)) return 100\n  const c = ${chain(20, (k) => `x < ${k}`, (k) => (k % 2 === 0 ? "null" : "b"), "b")}\n  return c?.b ?? 7\n`, ends(20), "flat", false),
  row("chainUnknown", "string", `  return \`\${described(x)}|\${described(\`\${x}\`)}|\${described(null)}|\${described(x === 0)}\`\n`, [0, 1], "nested", false),
  // Fallible terms: the tests, the values, both, and only the first test. `hit` throws past 1000, where an earlier test decides.
  row("chainNumbers", "number", `  return ${chain(240, (k) => `x < ${k * 10}`, String, "-1")}\n`, [-1, 0, 9, 10, 2389, 2390], "flat", true),
  row("chainValues", "number", `${TEXT}  return ${chain(120, is, (k) => `x * ${k + 2}`, "x - 1")}\n`, ends(120), "flat", true),
  row("chainThrows", "number", `  return ${chain(20, (k) => `hit(x, ${k})`, (k) => (k % 2 === 0 ? String(k) : `fail(x, ${k})`), "fail(x, 1000)")}\n`, [...range(21), ...range(22, 1000)], "flat", false),
  row("chainFirstFallible", "string", `${TEXT}  return x < 0 ? "minus" : ${chain(120, is, (k) => `"${k}"`, "t")}\n`, ends(120), "flat", true),
  row("chainAllAbsentFallible", "string | undefined", `  return ${chain(20, (k) => `x < ${k}`, () => "undefined", "undefined")}\n`, [0, 1], "flat", false),
  row("chainInside", "number", `  return [1, 2, 300].map((y) => ${chain(60, (k) => `y * x < ${k}`, (k) => `y - ${k}`, "y")}).reduce((a, b) => a + b, 0) + (x > 5 ? (${chain(60, (k) => `x < ${k}`, String, "0")}) : 9)\n`, [0, 1, 7, 70], "flat", true),
]

const HELPERS = `
interface Slot {
  readonly b?: number
}
interface Full {
  readonly b: number
}
interface Wide {
  readonly b?: number | string
}
interface WideFull {
  readonly b: number | string
}
type Variant = { readonly k: "n"; readonly n: number } | { readonly k: "s"; readonly s: string }
const empty: Slot = {}
function named(x: number): string {
  return \`a\${x}\`
}
const isMore = (r: Full): r is Full & { readonly more: number } => r.b !== 5
function described(u: unknown): string {
  return ${chain(240, (k) => `typeof u === "${k === 239 ? "number" : k % 2 === 0 ? "boolean" : "string"}"`, (k) => (k === 239 ? "`${u + 1}`" : k % 2 === 0 ? `(u ? "yes${k}" : "no${k}")` : `\`${k}<\${u}>\``), '"other"')}
}
function hit(x: number, k: number): boolean {
  if (x === 1000 + k) throw "boom"
  return x === k || x === 1001 + k
}
function fail(x: number, k: number): number {
  if (x === k || x === 1001 + k) throw "boom"
  return x
}
`

/** Module constants, evaluated by Lean's kernel or left as pure terms. */
const CONSTANTS = `
const S: string = "ab"
export const templateConstant: string = ${template(300, "S")}
export const templateLength: number = ${template(300, "S")}.length + 1
export const chainConstant: number = ${chain(120, (k) => `S === "${k === 5 ? "ab" : `a${k}`}"`, String, "-1")}
export const chainFallible: number = (${chain(20, (k) => `S.length < ${k < 4 ? 0 : k}`, String, "-1")}) + 1
export const labelled: number = labelsText(299) ? 1 + 1 : 0
`

const source = (): string => [
  "// Generated by concatenation-of-many-parts.test.ts (source): the functions of ROWS, and constants.",
  HELPERS,
  ...ROWS.map((r) => `export function ${r.name}(x: number): ${r.result} {\n${r.body}}\n`),
].join("\n") + CONSTANTS

/** A chain whose values are more code than Lean compiles in one declaration, and one it does. */
const refusedSource = (): string => [
  "// Generated by concatenation-of-many-parts.test.ts (refusedSource): a chain of conditionals with much code, and one with less.",
  ...[["long", 220], ["short", 60]].map(([name, rungs]) => `export function ${name}(x: number): number {\n  return ${chain(Number(rungs), (k) => `x === ${k}`, (k) => list(9, " * ", (i) => `(x + ${k + i})`), "0")}\n}`),
].join("\n") + "\n"

/* ------------------------------------------------------------------ */

let mod: TsirModule
let refused: TsirModule
let exports: Record<string, unknown>

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  mod = program.modules.find((m) => m.path === PATH)!
  refused = program.modules.find((m) => m.path === REFUSED)!
  exports = (await import(pathToFileURL(join(REPO, PATH)).href)) as Record<string, unknown>
}, 300_000)

/** The translation; `flat` off is the emission before this task, with no estimate of its depth. */
function translated(flat: boolean): Translation {
  flatChains.enabled = flat
  elaboration.enabled = flat
  // The copies of a nested concatenation are more than a constant may take: it would be refused, and Lean not asked.
  reference.enabled = flat
  try {
    return translate([mod])
  } finally {
    flatChains.enabled = true
    elaboration.enabled = true
    reference.enabled = true
  }
}

/** The Lean text of the module, and of each of its functions. */
function textOf(translation: Translation): { readonly module: string; readonly functions: ReadonlyMap<string, string> } {
  const lines = translation.files[translation.modules.get(mod.path)!.file]!.split("\n")
  const body = lines.slice(lines.findIndex((l) => l.startsWith("namespace ")))
  const functions = new Map<string, string>()
  let name = ""
  for (const line of body) {
    name = /^(?:partial )?def (\S+)/.exec(line)?.[1] ?? (/^(end|namespace|--|\/--)/.test(line) ? "" : name)
    if (name !== "") functions.set(name, `${functions.get(name) ?? ""}${line}\n`)
  }
  return { module: body.join("\n"), functions }
}

/** Lean's outcome on each input is Node's: the value, or a throw. */
function guards(translation: Translation, rows: readonly Row[]): readonly string[] {
  return rows.map((r) => {
    const outcome = translation.declarations.get(mod.functions.find((f) => f.name === r.name)!.id as string)!
    if (outcome.status !== "emitted") throw new Error(`${r.name}: ${outcome.status}`)
    const cases = r.inputs.map((x) => {
      const call = `(${outcome.lean}${outcome.errorType === "generic" ? " (ε := TsLean.TslValue)" : ""} ${numberTerm(x)}).run`
      let value: unknown
      try {
        value = (exports[r.name] as (x: number) => unknown)(x)
      } catch (thrown) {
        return `(match ${call} with | ${ENDS.throws(thrownTest(thrown, mod.functions.find((f) => f.name === r.name)!.throws, mod))} | _ => false)`
      }
      return `(match ${call} with | some (.ok r) => r == ${r.result === "string | undefined" ? optionTerm(value) : scalarTerm(value)} | _ => false)`
    })
    return `#guard [${cases.join(",\n  ")}].all id -- ${r.name}`
  })
}

const program = (module: string, more: readonly string[] = []): string => [HEADER([mod]), module, `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...more].join("\n")

/** The text without the numbers of its invented names, which the declarations before it move. */
const renumbered = (term: string): string => term.replaceAll(/_\d+/g, "_N")

/** How deep the parentheses and brackets of `term` nest. */
function nesting(term: string): number {
  let depth = 0
  let deepest = 0
  for (const c of term) {
    if (c === "(" || c === "[") deepest = Math.max(deepest, ++depth)
    else if (c === ")" || c === "]") depth--
  }
  return deepest
}

describe("a form of many parts is a term whose depth does not grow with them (T-P6-234)", () => {
  it("the fixtures are the ones this file writes", () => {
    expect(readFileSync(join(REPO, PATH), "utf8")).toBe(source())
    expect(readFileSync(join(REPO, REFUSED), "utf8")).toBe(refusedSource())
  })

  it("only a form past its bound changes, and none nests more than one within the bound", () => {
    expect([JOIN_RUN, FLAT_CHAIN_MIN]).toEqual([32, 8])
    const [flat, nested] = [textOf(translated(true)).functions, textOf(translated(false)).functions]
    for (const r of ROWS) {
      expect(renumbered(flat.get(r.name)!) === renumbered(nested.get(r.name)!) ? "nested" : "flat", r.name).toBe(r.shape)
      expect(nesting(flat.get(r.name)!), r.name).toBeLessThan(JOIN_RUN + 20)
      if (r.deep) expect(Math.max(nesting(nested.get(r.name)!), nested.get(r.name)!.split("\n").length, nested.get(r.name)!.split(" || ").length), r.name).toBeGreaterThan(100)
    }
  })

  it("is Node's value in Lean, for each function and constant", { timeout: 1200000 }, async () => {
    const translation = translated(true)
    expect([...translation.declarations.values()].filter((o) => o.status === "refused")).toEqual([])
    // Facts of Node.
    expect(["templateLength", "chainConstant", "chainFallible", "labelled"].map((n) => exports[n])).toEqual([641, 5, 5, 2])
    const constants = mod.constants.filter((c) => c.name in exports).map((c) => `#guard ${c.name} == ${scalarTerm(exports[c.name])}`)
    expect(constants).toHaveLength(5)
    const outcome = await lean(program(textOf(translation).module, [...guards(translation, ROWS), ...constants]), { name: "ConcatenationOfManyParts", runTimeoutMs: 1000000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 3000)).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects each deep one when it is nested", { timeout: 1200000 }, async () => {
    const translation = translated(false)
    const module = textOf(translation).module
    const source = program(module)
    const outcome = await lean(source, { name: "ConcatenationNested", limit: true, runTimeoutMs: 1000000 })
    const lines = source.split("\n")
    const rejected = new Set<string>()
    for (const m of outcome.output.matchAll(/:(\d+):\d+: error: maximum recursion depth/g)) {
      for (let i = Number(m[1]) - 1; i >= 0; i--) {
        const def = /^def (\S+)/.exec(lines[i]!)
        if (def === null) continue
        rejected.add(def[1]!)
        break
      }
    }
    expect([...rejected].filter((name) => ROWS.some((r) => r.name === name)).sort()).toEqual(ROWS.filter((r) => r.deep).map((r) => r.name).sort())
    expect([...rejected]).toEqual(expect.arrayContaining(["templateConstant", "templateLength"]))
  })
})

describe("a chain of conditionals with more code than Lean compiles", () => {
  it("is refused at its function, and Lean rejects it when it is emitted unchecked", { timeout: 900000 }, async () => {
    const outcomes = [...translate([refused]).declarations.values()]
    expect(outcomes.map((o) => o.status)).toEqual(["refused", "emitted"])
    const [long] = outcomes
    expect(long).toMatchObject({ code: "TSL-E500", span: refused.functions[0]!.span })
    expect(long).toHaveProperty("detail", expect.stringContaining("has a body too deep for Lean to elaborate"))
    elaboration.enabled = false
    try {
      const only = { ...refused, functions: refused.functions.slice(0, 1) }
      const outcome = await lean([HEADER([only]), ...moduleText(only)].join("\n"), { name: "ManyPartsRefused", limit: true, runTimeoutMs: 800000 })
      expect(outcome.output).toContain("maximum number of heartbeats (200000) has been reached")
    } finally {
      elaboration.enabled = true
    }
  })
})

describe("a form the front end does not write", () => {
  const OPT = { k: "option", some: NUM, none: "undef" } as TsirType
  const undef = e("libConst", { k: "undef" } as TsirType, { model: "lib:es/undefined#value" })
  const x = local("x", NUM)
  const fnOf = (name: string, result: TsirType, value: TsirExpr) => fn(name, [["x", NUM]], result, [ret(value)])
  const cond = (type: TsirType, test: TsirExpr, then: TsirExpr, other: TsirExpr): TsirExpr => e("cond", type, { test, then, else: other })
  /** Nine conditionals whose values are all `undefined`, compared with `undefined`: only the type says what is absent. */
  const absent = (test: (k: number) => TsirExpr): TsirExpr => strictEq(range(9).reduceRight((rest, k) => cond(OPT, test(k), undef, rest), undef), undef)
  const text = (...parts: readonly TsirExpr[]): TsirExpr => e("strConcat", STR, { parts })
  const slot = (value: number | undefined): TsirExpr => object("Slot", value === undefined ? [] : [["b", lit(value)]])
  const merged = (...values: readonly (number | undefined)[]): TsirExpr =>
    field(e("spreadMerge", rec("Slot"), { sources: [{ k: "props", fields: [{ name: "b", value: x }] }, ...values.map((v) => ({ k: "spread", value: slot(v) }))] }), "b", OPT)
  const none = Array.from({ length: 8 }, () => undefined)
  const MOD = moduleOf(REL, {
    types: [{ k: "record", id: tid("Slot"), name: "Slot", fields: [{ name: "b", type: NUM, optional: true }], exact: true } as TsirTypeDecl],
    functions: [
      fnOf("absentPure", BOOL, absent((k) => lit(k % 2 === 0))),
      fnOf("absentFallible", BOOL, absent((k) => num("lt", x, lit(k)))),
      fnOf("absentOne", BOOL, strictEq(cond(OPT, lit(true), undef, undef), undef)),
      fnOf("noParts", STR, text()),
      fnOf("noFirstParts", STR, text(text(), text(text(), lit("a")), lit("b"))),
      fnOf("overOptional", OPT, merged(...none)),
      fnOf("overOptionalPresent", OPT, merged(3, ...none.slice(1), 4, undefined)),
    ],
  })
  it("is JavaScript's value in Lean", { timeout: 600000 }, async () => {
    const lines = moduleText(MOD)
    expect(lines.join("\n")).toContain("_root_.List.findSome?")
    const space = lines.find((l) => l.startsWith("namespace "))!.slice("namespace ".length)
    const guard = (name: string, value: string): string => `#guard match (${space}.${name} (ε := TsLean.TslValue) (TsLean.JsNum.int 2)).run with | some (.ok r) => r == ${value} | _ => false`
    const guards = [guard("absentPure", "true"), guard("absentOne", "true"), guard("absentFallible", "true"), guard("noParts", stringTerm("")), guard("noFirstParts", stringTerm("ab")), guard("overOptional", "some (TsLean.JsNum.int 2)"), guard("overOptionalPresent", "some (TsLean.JsNum.int 4)")]
    const run = await lean(`${HEADER([MOD])}\n${lines.join("\n")}\n${guards.join("\n")}\n`, { name: "ManyPartsHandBuilt" })
    expect(run.output).not.toContain(": error:")
    expect(run.status).toBe(0)
  })
  it("emits every part of a concatenation in order, also when they are more than the arguments of a call", { timeout: 120000 }, () => {
    // A plain Node process, as the workers of vitest are, fails at about 126000 arguments; a thread has four times its stack.
    const MANY = 600000
    expect(() => Math.max(...range(MANY))).toThrow(RangeError)
    const many = (parts: readonly TsirExpr[]): TsirExpr => e("strConcat", STR, { parts })
    const from = (start: number): readonly TsirExpr[] => range(MANY, start).map((i) => lit(`<${i}>`))
    const order = (value: TsirExpr): readonly number[] =>
      [...moduleText(moduleOf(REL, { functions: [fnOf("f", STR, value)] })).join("\n").matchAll(/<(\d+)>/g)].map((m) => Number(m[1]))
    // One template, and one that starts with another: the parts of both are one list.
    // Not `toEqual`, which would print them.
    const inOrder = (found: readonly number[], n: number): boolean => found.length === n && found.every((k, i) => k === i)
    expect(inOrder(order(many(from(0))), MANY)).toBe(true)
    expect(inOrder(order(many([many(from(0).slice(0, 5)), ...from(5)])), MANY + 5)).toBe(true)
    // A chain of several links: each gives its parts after those of the one it starts with.
    const few = (start: number): readonly TsirExpr[] => range(3, start).map((i) => lit(`<${i}>`))
    expect(order(many([many([many([many(few(0)), ...few(3)]), ...few(6)]), ...few(9)]))).toEqual(range(12))
  })
})

describe("a required field that only optional spreads give", () => {
  it("is an internal error, as with few spreads: the checker rejects the literal", () => {
    const wide = { k: "record", id: tid("Need"), name: "Need", fields: [{ name: "b", type: NUM, optional: false }], exact: true } as TsirTypeDecl
    const slot = { ...wide, id: tid("Slot"), name: "Slot", fields: [{ name: "b", type: NUM, optional: true }] } as TsirTypeDecl
    const merged = (n: number): TsirExpr => field(e("spreadMerge", rec("Need"), { sources: range(n).map(() => ({ k: "spread", value: object("Slot", []) })) }), "b", NUM)
    for (const n of [2, 9]) expect(defectMet(() => translate([moduleOf(REL, { types: [wide, slot], functions: [fn("f", [], NUM, [ret(merged(n))])] })])), String(n)).toContain("has only optional sources")
  })
})

describe("a conditional that writes a local (T-P6-234)", () => {
  // Hand-built: the front end refuses a call that writes its argument. `bump(c)` adds 1 to `c.n` and returns it.
  const x = local("x", NUM)
  const count = field(local("c", COUNTER), "n", NUM)
  const bumped = call("bump", [local("c", COUNTER)], NUM)
  const cond = (test: TsirExpr, then: TsirExpr, other: TsirExpr): TsirExpr => e("cond", NUM, { test, then, else: other })
  const rungs = (n: number, test: (k: number) => TsirExpr, value: (k: number) => TsirExpr, last: TsirExpr): TsirExpr => range(n).reduceRight((rest, k) => cond(test(k), value(k), rest), last)
  const isX = (k: number): TsirExpr => strictEq(x, lit(k))
  /** `const r = <value>; return r * 1000 + c.n` */
  const over = (name: string, value: TsirExpr) => fn(name, [["x", NUM]], NUM, [let_("c", COUNTER, counterOf(0)), let_("r", NUM, value), ret(num("add", num("mul", local("r", NUM), lit(1000)), count))])
  const MOD = moduleOf(REL, {
    types: TYPES,
    functions: [
      fn("bump", C, NUM, [{ k: "assign", target: { k: "field", base: { k: "local", local: "l:c" }, name: "n" }, value: num("add", count, lit(1)) } as TsirStmt, ret(count)], { mutates: ["c"] }),
      over("values", rungs(9, isX, () => bumped, num("add", bumped, lit(50)))),
      over("firstTest", rungs(9, (k) => (k === 0 ? strictEq(bumped, x) : isX(k)), (k) => num("mul", lit(k), lit(1)), lit(99))),
      over("tests", rungs(9, (k) => strictEq(bumped, k % 2 === 0 ? x : lit(100)), (k) => lit(k), lit(99))),
    ],
  })
  it("is flat when a value or the first test writes, nested when a later test does, and is JavaScript's value", { timeout: 600000 }, async () => {
    const lines = moduleText(MOD)
    const body = lines.join("\n")
    const of = (name: string): string => body.slice(body.indexOf(`def ${name} `)).split("\ndef ")[0]!
    expect(["values", "firstTest", "tests"].map((name) => of(name).includes("_root_.List.findSomeM?"))).toEqual([true, true, false])
    const space = lines.find((l) => l.startsWith("namespace "))!.slice("namespace ".length)
    const guard = (name: string, input: number, value: number): string => `#guard match (${space}.${name} (ε := TsLean.TslValue) ${numberTerm(input)}).run with | some (.ok r) => decide (r = ${numberTerm(value)}) | _ => false`
    const guards = [
      // One call, of the value selected.
      guard("values", 0, 1001), guard("values", 8, 1001), guard("values", 9, 51001),
      guard("firstTest", 1, 1), guard("firstTest", 2, 2001), guard("firstTest", 9, 99001),
      // The tests up to the true one: the k-th is `k + 1 === x` for an even k.
      guard("tests", 1, 1), guard("tests", 3, 2003), guard("tests", 9, 8009), guard("tests", 2, 99009),
    ]
    const run = await lean(`${HEADER([MOD])}\n${body}\n${guards.join("\n")}\n`, { name: "ConditionalWriteBack" })
    expect(run.output).not.toContain(": error:")
    expect(run.status).toBe(0)
  })
})

describe("the test of a clause", () => {
  const tests = (n: number): readonly string[] => range(n).map((k) => `t${k}`)
  it("is written as before up to 32 labels, and past them as halves of lists", () => {
    expect(someHolds(tests(1))).toBe("t0")
    expect(someHolds(tests(32))).toBe(tests(32).join(" || "))
    expect(someHolds(tests(33))).toBe(`((_root_.List.or [${tests(17).join(", ")}]) || (_root_.List.or [${tests(33).slice(17).join(", ")}]))`)
  })
})
