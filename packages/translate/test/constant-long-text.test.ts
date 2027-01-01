import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { KEY_COST, SORTED_UNIT_COST, WORK_BUDGET, reference, runConstant, unfolding } from "../src/model-run.ts"
import { TEXT_PIECE, TEXT_WHOLE, jsStringTerm, utf8Length } from "../src/print.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import {
  BOOL, NUM, PATH, STR, add, arrayOf, arrayT, at, call, cond, constOf, eqOf as eq, field, fnOf, forOf, global, ifOf, index, lambda, libCall, lit, local, logic, not, objectOf, option, recordT, records, ret,
  spreadItems, stmt, undef,
} from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { expectRejected } from "./support/rejected.ts"
import { moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { below } from "../../../tests/support/random.ts"

const recorded = recordings(import.meta.url)

/** T-P6-222: a module constant that reads a long text. Its proof is evaluated by Lean's kernel, which unfolds a literal byte by byte
 * (`costs.ts#unfolding`), out of the one budget of the constant, `WORK_BUDGET`: within it a constant is Node's value in Lean in every
 * form that reads a text, and past it a located refusal. One text may take the whole budget (T-P6-236). The two fixtures are one program
 * at two lengths of its texts, written by `source`, and what each says of the budget. Only two constants stand at the budget, a text and
 * a search, since each takes Lean seconds. The texts are of varied characters: the kernel evaluates equal terms once, so a repeated
 * character hides what a text costs. */

const DIR = "packages/translate/test/fixtures/constant-long-text"
const file = (name: string): string => `${DIR}/${name}.ts`

/** The bytes of the texts that every form reads. */
const LONG = 1200

/** Each form that reads a text, over the constant `A` that holds `text`. The value of every one needs a bind. */
function readers(A: string, text: string): readonly (readonly [string, string, string])[] {
  const again = JSON.stringify(text)
  return [
    ["length", "number", `${A}.length + 1`],
    ["equal", "number", `${A} === ${again} ? 1 + 1 : 0`],
    ["unequal", "number", `${A} !== ${again} ? 1 + 1 : 0`],
    ["less", "number", `${A} < ${again} ? 1 + 1 : 0`],
    ["switched", "number", `choose(${A})`],
    ["truthy", "number", `${A} ? 1 + 1 : 0`],
    ["negated", "number", `!${A} ? 1 + 1 : 0`],
    ["orElse", "number", `(${A} || "b").length + 1`],
    ["concat", "number", `(${A} + "").length + 1`],
    ["template", "number", `\`\${${A}}\`.length + 1`],
    ["split", "number", `${A}.split(",").length + 1`],
    ["splitAll", "number", `${A}.split("").length + 1`],
    ["at", "number", `(${A}.at(-1) ?? "").length + 1`],
    ["indexed", "number", `(${A}[0] ?? "").length + 1`],
    ["trimmed", "number", `${A}.trim().length + 1`],
    ["json", "number", `JSON.stringify([${A}]).length + 1`],
    ["parsed", "boolean", `Number.isNaN(Number(${A})) && 1 + 1 === 2`],
    ["flagged", "number", `Boolean(${A}) ? 1 + 1 : 0`],
    ["mapGet", "number", `(new Map<string, number>([[${A}, 7]]).get(${again}) ?? 0) + 1`],
    ["mapSize", "number", `new Map<string, number>([["y", 6], [${A}, 7]]).size + 1`],
    ["setHas", "number", `new Set<string>([${A}]).has(${again}) ? 1 + 1 : 0`],
    ["setSpread", "number", `[...new Set<string>(["y", ${A}])].length + 1`],
    ["setLoop", "number", `count(new Set<string>(["y", ${A}]))`],
    ["entries", "number", `Object.entries(Object.fromEntries([[${A}, 7]])).length + 1`],
    ["filtered", "number", `[${A}].filter((s) => s === ${again}).length + 1`],
    ["passed", "number", `measure(${A})`],
  ]
}

/** A text of `n` characters of `alphabet`, in no pattern. */
function varied(n: number, alphabet = "abcdefghijklmnopqrstuvwxyz"): string {
  const chars = [...alphabet]
  const next = below(n)
  return Array.from({ length: n }, () => chars[next(chars.length)]!).join("")
}

/** The kinds of text, by the bytes of one character. */
const KINDS: readonly (readonly [string, string, number])[] = [["ascii", "abcdefghijklmnopqrstuvwxyz", 1], ["latin", "éèàùçâêîôû", 2], ["euro", "€漢字仮名交文章", 3], ["astral", "😀😁😂🤣😃😄😅", 4]]

/** `RUN.split(<n × "a" + "b">)`, over 1200 × "a": the search compares the `n` units at each position of the text and finds nothing. */
const search = (n: number): string => `RUN.split(${JSON.stringify(`${"a".repeat(n)}b`)}).length`
const RUN = `export const RUN: string = ${JSON.stringify("a".repeat(LONG))}`

/** A template of `parts` parts and `bytes` bytes, no two the same: each part is appended to a copy of those before it. */
function template(parts: number, bytes: number): string {
  const each = varied(bytes)
  const size = bytes / parts
  return `\`${Array.from({ length: parts / 2 }, (_, i) => `${each.slice(2 * i * size, (2 * i + 2) * size - 1)}\${PART}`).join("")}\``
}

function source(sizes: readonly number[], kindSize: number, more: readonly string[]): string {
  const lines = [
    "// Generated by constant-long-text.test.ts (source): every form that reads a text, over long ones.",
    "export function measure(s: string): number {",
    "  return s.length + 1",
    "}",
    "export function count(s: ReadonlySet<string>): number {",
    "  let n = 0",
    "  for (const x of s) {",
    "    n = n + 1",
    "  }",
    "  return n",
    "}",
    "export function choose(s: string): number {",
    "  switch (s) {",
    ...sizes.flatMap((n) => [`    case ${JSON.stringify(varied(n))}:`, `      return ${n} + 1`]),
    "    default:",
    "      return 0",
    "  }",
    "}",
  ]
  for (const n of sizes) {
    lines.push(`export const TEXT${n}: string = ${JSON.stringify(varied(n))}`)
    for (const [name, type, expr] of readers(`TEXT${n}`, varied(n))) lines.push(`export const ${name}${n}: ${type} = ${expr}`)
  }
  for (const [name, alphabet, bytes] of KINDS) lines.push(`export const ${name}Length: number = ${JSON.stringify(varied(kindSize / bytes, alphabet))}.length + 1`)
  // A pure term, emitted without a run; its reader evaluates it.
  lines.push(`export const pureLength: number = TEXT${sizes.at(-1)!}.length`, "export const readsPure: number = pureLength + 1", RUN, ...more)
  return `${lines.join("\n")}\n`
}

/** The longest text whose `length` a constant can read, and the most units of a separator for {@link search}. */
const LONGEST = 6657
const SEARCHED = 53
/** The texts of the forms: one that is printed whole, and one in pieces. */
const INPUT = source([TEXT_WHOLE - 4, 200], LONG, [
  `export const longest: number = ${JSON.stringify(varied(LONGEST))}.length + 1`,
  `export const searched: number = ${search(SEARCHED)} + 1`,
  // A concatenation whose copies take more than the reading of its text, and one of as many parts as bytes.
  'export const PART: string = "-"',
  `export const joined: number = ${template(100, 600)}.length + 1`,
  `export const joinedByte: number = ${template(300, 300)}.length + 1`,
  // Two texts compared, and the digits of one.
  `export const equalLong: number = ${JSON.stringify(varied(1000))} === ${JSON.stringify(varied(1000))} ? 1 + 1 : 0`,
  `export const digitsLong: number = Number("${"0".repeat(1000)}12") + 1`,
  // Declarations and locals spelled like the words of the proof, `(by decide +kernel)`.
  "export const kernel: number = 1",
  "export function decide(by: number): number {",
  "  return by + kernel",
  "}",
  "export const proofWords: number = [3].map((decide) => decide + 2).map((kernel) => kernel + 1).length + decide(2)",
])
/** The budget that a test sets, past which each text of the second fixture is. */
const LOW = unfolding(300)
/** Past the real budget by one unit more in the separator, by one byte of one text, and by far. */
const REFUSED = source([400], 480, [
  `export const searched: number = ${search(SEARCHED + 1)} + 1`,
  `export const tooLong: number = ${JSON.stringify(varied(LONGEST + 1))}.length + 1`,
  `export const searchedFourTimes: number = ${[600, 601, 602, 603].map(search).join(" + ")} + 1`,
])

async function extracted(name: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === file(name))!
}

const text = (mod: TsirModule, guards: readonly string[] = []): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a constant that reads a long text (T-P6-222)", () => {
  it("the fixtures are the ones this file writes", () => {
    expect(readFileSync(join(REPO, file("input")), "utf8")).toBe(INPUT)
    expect(readFileSync(join(REPO, file("refused")), "utf8")).toBe(REFUSED)
  })

  it("is Node's value in Lean up to the limit, in every form", { timeout: 1200000 }, async () => {
    const mod = await extracted("input")
    expect([...translate([mod]).declarations.values()].filter((o) => o.status !== "emitted")).toEqual([])
    const exports = (await import(pathToFileURL(join(REPO, file("input"))).href)) as Record<string, unknown>
    // Facts of Node: a text is counted in units, not in bytes.
    expect(["length200", "asciiLength", "latinLength", "euroLength", "astralLength", "setLoop200", "at200", "longest", "searched", "joined", "proofWords"].map((n) => exports[n])).toEqual([201, 1201, 601, 401, 601, 2, 2, LONGEST + 1, 2, 601, 4])
    const guards = mod.constants.map((c) => `#guard ${c.name} == ${scalarTerm(exports[c.name])}`)
    const outcome = await lean(text(mod, guards), { name: "ConstantLongText", runTimeoutMs: 1000000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
  })

  const DEAR = `TSL-E502: has an initialiser that is too dear to check: ${TOO_DEAR}; write the value, or compute it in a function`
  const refusals = (mod: TsirModule): Record<string, string> =>
    Object.fromEntries([...translate([mod]).declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))
  const PAST = ["searched", "tooLong", "searchedFourTimes"]

  it("past the budget is refused at the constant, as too dear and not as wrong; a text of 480 bytes is not, in any form", async () => {
    expect(refusals(await extracted("refused"))).toEqual(Object.fromEntries(PAST.map((name) => [name, DEAR])))
  })

  it("is counted in every form, and a text that is only passed on is not", async () => {
    const mod = await extracted("refused")
    reference.workBudget = LOW
    try {
      expect(refusals(mod)).toEqual({
        ...Object.fromEntries([...readers("", "").map(([name]) => `${name}400`), ...KINDS.map(([name]) => `${name}Length`), ...PAST].map((name) => [name, DEAR])),
        readsPure: `TSL-E502: has an initialiser that reads \`pureLength\`, which is not proven to have a value Lean computes: ${TOO_DEAR}`,
      })
    } finally {
      reference.workBudget = WORK_BUDGET
    }
  })

  it("control: Lean rejects a constant over the budget when it is emitted unchecked", { timeout: 900000 }, async () => {
    const mod = await extracted("refused")
    reference.enabled = false
    try {
      const outcome = await lean(text({ ...mod, constants: mod.constants.filter((c) => ["RUN", "searchedFourTimes"].includes(c.name)), functions: [] }), { name: "ConstantLongTextUnchecked", limit: true, runTimeoutMs: 800000 })
      expectRejected(outcome, "maximum number of heartbeats (200000) has been reached")
      expect(outcome.output).toContain("maximum number of heartbeats (200000) has been reached")
    } finally {
      reference.enabled = true
    }
  })
})

describe("the literal of a long text", () => {
  const pieces = (s: string): readonly string[] => [...jsStringTerm(s).matchAll(/"([^"]*)"/g)].map((m) => m[1]!)
  it("is one literal up to `TEXT_WHOLE` bytes, and pieces of `TEXT_PIECE` past it", () => {
    const whole = varied(TEXT_WHOLE)
    const eights = Array.from({ length: TEXT_WHOLE / TEXT_PIECE }, (_, i) => `"${whole.slice(TEXT_PIECE * i, TEXT_PIECE * (i + 1))}"`).join(", ")
    expect(jsStringTerm("")).toBe('(TsLean.JsString.ofUtf16 "")')
    expect(jsStringTerm(whole)).toBe(`(TsLean.JsString.ofUtf16 "${whole}")`)
    expect(jsStringTerm(`${whole}é`)).toBe(`(TsLean.JsString.ofUtf16 [${eights}, "é"])`)
    expect(jsStringTerm(`${whole}\n`)).toBe(`(TsLean.JsString.ofUtf16 [${eights}, "\\n"])`)
  })
  it.each(KINDS)("%s: each piece holds whole characters and as many bytes as fit", (_name, alphabet, bytes) => {
    const s = `a${varied(200, alphabet)}`
    const found = pieces(s)
    expect(found.join("")).toBe(s)
    const size = (piece: string): number => utf8Length(piece)
    for (const [i, piece] of found.entries()) {
      expect(size(piece)).toBeLessThanOrEqual(TEXT_PIECE)
      if (i < found.length - 1) expect(size(piece)).toBeGreaterThan(TEXT_PIECE - bytes)
      expect(piece).not.toContain("\ufffd")
      expect(piece.isWellFormed()).toBe(true)
    }
  })
})

/* ------------------------------------------------------------------ *
 * What the run counts
 * ------------------------------------------------------------------ */

const TOO_DEAR = "Lean's kernel would take longer to compute it than the translator allows for one constant. This says nothing against its value"
const x = (n: number): TsirExpr => lit("x".repeat(n))
/** The count of texts of `bytes` bytes read, each on its own, and of `steps` more. */
const b = (bytes: number | readonly number[], steps = 0): number => [bytes].flat().reduce((sum, n) => sum + unfolding(n), 0) + steps
/** The count of a concatenation of `bytes` read, which takes its `copied` units more, and no less than one literal of them. */
const j = (bytes: readonly number[], copied: number): number => Math.max(b(bytes, copied), unfolding(bytes.reduce((sum, n) => sum + n, 0)))
/** As many texts of one byte. */
const ones = (n: number): readonly number[] => Array.from({ length: n }, () => 1)

/** The steps the run of `value` takes over texts, or why it does not complete. */
function reads(value: TsirExpr, constants: readonly TsirConst[] = [], functions: readonly ReturnType<typeof fnOf>[] = []): number | string {
  const target = constOf("C", value)
  const { verdict } = runConstant(target, indexProgram([moduleOf(PATH, { types: records(), constants: [...constants, target], functions: [...functions] })]))
  return verdict.k === "completes" ? verdict.text : `${verdict.k}: ${verdict.why}`
}

const rel = (l: TsirExpr, r: TsirExpr): TsirExpr => at({ k: "rel", op: "lt", l, r }, BOOL)
const concat = (...parts: readonly TsirExpr[]): TsirExpr => at({ k: "strConcat", parts }, STR)
const MAP = { k: "map", key: STR, value: NUM } as TsirType
const SET = { k: "set", elem: STR } as TsirType
const PLAIN = { ...MAP, plain: true } as TsirType
const pairs = (keys: readonly string[]): TsirExpr => arrayOf(...keys.map((k, i) => arrayOf(lit(k), lit(i))))
const mapOf = (...keys: readonly string[]): TsirExpr => ({ ...libCall("Map.new:entries", null, pairs(keys)), type: MAP }) as TsirExpr
const setOf = (...keys: readonly string[]): TsirExpr => ({ ...libCall("Set.new:array", null, arrayOf(...keys.map((k) => lit(k)))), type: SET }) as TsirExpr
const objectFrom = (...keys: readonly string[]): TsirExpr => ({ ...libCall("Object.fromEntries:record", null, pairs(keys)), type: PLAIN }) as TsirExpr
const keep = (test: TsirExpr): TsirExpr => lambda(["s"], test, BOOL)

describe("the text a run goes through", () => {
  it.each([
    ["length", field(x(5), "length"), b(5)],
    ["length of a list", field(arrayOf(x(5)), "length"), 0],
    ["an index", index(x(5), lit(0), option(STR)), b(5)],
    ["===", eq(x(5), x(3)), b([5, 3])],
    ["=== of maps", eq(mapOf("ab"), mapOf("abc")), b([2, 3])],
    ["=== of sets", eq(setOf("ab"), setOf("abc")), b([2, 3])],
    ["=== with a nil", eq(x(5), undef()), 0],
    ["=== of a nil", eq(undef(), x(5)), 0],
    ["=== of records", eq(objectOf({ a: x(5), b: arrayOf(x(2)) }), objectOf({ a: x(5), b: arrayOf(x(1)) })), b([5, 2, 5, 1])],
    ["=== of numbers", eq(lit(1), lit(2)), 0],
    ["<", rel(x(5), x(3)), b([5, 3])],
    ["!", not(x(5)), b(5)],
    ["&&", logic("and", x(5), lit(1)), b(5)],
    ["||", logic("or", x(5), lit(1)), b(5)],
    ["??", logic("nullish", x(5), x(1)), 0],
    ["? :", cond(x(5), lit(1), lit(2)), b(5)],
    ["...(c ? a : b)", at({ k: "spreadMerge", sources: [{ k: "when", test: x(5), then: [], else: [] }] }, recordT({})), b(5)],
    ["+", concat(x(5), x(3)), 0],
    ["(a + b).length", field(concat(x(5), x(3)), "length"), j([5, 3], 5)],
    ["split", libCall("String.split", x(5), lit(",")), b([5, 1], 5)],
    // The units compared at each position, and one for the position: `xxy` at the five of `xxxxx`.
    ["split by a separator that matches in part", libCall("String.split", x(5), lit("xxy")), b([5, 3], 3 + 3 + 3 + 3 + 2)],
    // Whole at 0 and 2, in part at 4.
    ["split by a separator that matches", libCall("String.split", x(5), lit("xx")), b([5, 2], 3 + 3 + 2)],
    ["split up to a limit", libCall("String.split", x(5), lit("xx"), lit(1)), b([5, 2], 3)],
    ["split up to a limit it does not reach", libCall("String.split", x(5), lit("xx"), lit(3)), b([5, 2], 3 + 3 + 2)],
    ["split into units", libCall("String.split", x(5), lit("")), b(5)],
    // Each part after the first is appended to a copy of those before it.
    ["`${a}${b}${c}`.length", field(concat(x(5), x(3), x(2)), "length"), j([5, 3, 2], 5 + 8)],
    ["(a + (b + c)).length", field(concat(x(5), concat(x(3), x(1))), "length"), j([5, 3, 1], 3 + 5)],
    ["((a + b) + c).length", field(concat(concat(x(5), x(3)), x(2)), "length"), j([5, 3, 2], 5 + 8)],
    // 33 parts are two terms, of 17 and of 16 parts, and the first is copied before the second.
    ["a concatenation of 32 parts", field(concat(...Array.from({ length: 32 }, () => x(1))), "length"), j(ones(32), (31 * 32) / 2)],
    ["a concatenation of 33 parts", field(concat(...Array.from({ length: 33 }, () => x(1))), "length"), j(ones(33), (16 * 17) / 2 + (15 * 16) / 2 + 17)],
    // One that starts with a concatenation has the same term.
    ["a concatenation of 16 parts and 17 more", field(concat(concat(...Array.from({ length: 16 }, () => x(1))), ...Array.from({ length: 17 }, () => x(1))), "length"), j(ones(33), (16 * 17) / 2 + (15 * 16) / 2 + 17)],
    ["a concatenation of none", field(concat(), "length"), 0],
    ["a concatenation of one part", field(concat(x(5)), "length"), b(5)],
    ["a concatenation of a number and nils", field(concat(lit(10), lit(true), undef(), { k: "lit", type: { k: "null" }, value: null } as unknown as TsirExpr), "length"), j([2, 4, 9, 4], 2 + 6 + 15)],
    ["a concatenation compared", eq(concat(x(5), x(3)), x(8)), j([5, 3], 5) + b(8)],
    ["split()", libCall("String.split", x(5)), 0],
    ["at", libCall("String.at", x(5), lit(0)), b(5)],
    ["trim", libCall("String.trim", x(5)), b(5)],
    ["trimStart", libCall("String.trimStart", x(5)), b(5)],
    ["trimEnd", libCall("String.trimEnd", x(5)), b(5)],
    ["parseInt", libCall("globalThis.parseInt", null, lit("12345")), b(5)],
    ["parseFloat", libCall("globalThis.parseFloat", null, lit("12345")), b(5)],
    ["Number", libCall("globalThis.Number", null, lit("12345")), b(5)],
    ["Boolean", libCall("globalThis.Boolean", null, x(5)), b(5)],
    ["String", libCall("globalThis.String", null, x(5)), 0],
    ["JSON.stringify", libCall("JSON.stringify", null, arrayOf(x(5), x(2), lit(1))), b([5, 2])],
    ["find", { ...libCall("Array.find", arrayOf(x(5), x(3)), keep(local("s", STR))), type: option(STR) }, b(5)],
    ["filter", libCall("Array.filter", arrayOf(x(5), x(3)), keep(local("s", STR))), b([5, 3])],
    ["some", libCall("Array.some", arrayOf(x(5), x(3)), keep(local("s", STR))), b(5)],
    ["every", libCall("Array.every", arrayOf(x(5), x(3)), keep(local("s", STR))), b([5, 3])],
    ["a record, a list, a map and a set of texts", arrayOf(objectOf({ a: x(5) }), arrayOf(x(5)), mapOf("abc"), setOf("abc")), 0],
    // The keys, then what each shares with those before it: `ab` / `abc` 2, `b` nothing.
    ["size of a map", field(mapOf("ab", "abc", "b"), "size"), b([2, 3, 1], 4 * SORTED_UNIT_COST)],
    ["size of a set", field(setOf("ab", "abc", "b"), "size"), b([2, 3, 1], 4 * SORTED_UNIT_COST)],
    ["size of a map of one key", field(mapOf("abc"), "size"), 0],
    ["Map#get of one key", libCall("Map.get", mapOf("abc"), lit("abd")), b([3, 3], 2 * KEY_COST)],
    ["Map#get of none", libCall("Map.get", mapOf(), lit("abd")), 0],
    ["Object.entries of one key", libCall("Object.entries:record", null, objectFrom("abc")), b(3)],
    ["Object.fromEntries", objectFrom("ab", "abc"), 0],
    // Then the key sought, and what it shares with each: 2 and 2.
    ["Map#get", libCall("Map.get", mapOf("ab", "abc", "b"), lit("abd")), b([2, 3, 1, 3], 4 * SORTED_UNIT_COST + 4 * KEY_COST)],
    ["Set#has", libCall("Set.has", setOf("ab", "abc", "b"), lit("abd")), b([2, 3, 1, 3], 4 * SORTED_UNIT_COST + 4 * KEY_COST)],
    ["Object.entries", libCall("Object.entries:record", null, objectFrom("ab", "abc", "b")), b([2, 3, 1], 4 * SORTED_UNIT_COST)],
    ["a spread of a set", spreadItems({ spread: setOf("ab", "abc", "b") }), b([2, 3, 1], 4 * SORTED_UNIT_COST)],
  ] as const)("%s", (_name, e, expected) => {
    expect(reads(e as TsirExpr)).toBe(expected)
  })
  it("a plain object: its keys, and the key read", () => {
    const o = constOf("O", objectFrom("ab", "abc", "b"), PLAIN)
    expect(reads(index(global("O", PLAIN), lit("abd"), option(NUM)), [o])).toBe(b([2, 3, 1, 3], 4 * SORTED_UNIT_COST + 4 * KEY_COST))
    expect(reads(field(global("O", PLAIN), "b", option(NUM)), [o])).toBe(b([2, 3, 1, 1], 4 * SORTED_UNIT_COST + KEY_COST))
  })
  it("a statement: `if`, `switch`, `for…of` over a set", () => {
    const run = (stmts: Parameters<typeof fnOf>[1]): number | string => reads(call("f"), [], [fnOf("f", stmts, {}, NUM)])
    expect(run([ifOf(x(5), [ret(lit(1))]), ret(lit(0))])).toBe(b(5))
    const clause = (value: string) => ({ match: { k: "labels", values: [value] }, body: [ret(lit(1))] })
    expect(run([stmt({ k: "switch", scrutinee: x(5), cases: [clause("abc"), clause("xxxxx"), clause("zz")], default: null }), ret(lit(0))])).toBe(b([5, 3, 5, 5]))
    // In a function the table keeps the form that compares every pair.
    expect(run([forOf("s", setOf("ab", "abc"), []), ret(lit(0))])).toBe(b([2, 3], 2 * KEY_COST))
  })
  it("a map or a set is read once, a text each time", () => {
    const M = constOf("M", mapOf("ab", "abc"), MAP)
    const get = libCall("Map.get", global("M", MAP), lit("z"))
    expect(reads(arrayOf(get, get, get), [M])).toBe(b([2, 3, 1, 1, 1], 4 * SORTED_UNIT_COST))
    const one = constOf("M", mapOf("abc"), MAP)
    expect(reads(arrayOf(field(global("M", MAP), "size"), get, get), [one])).toBe(b([3, 1, 1]))
    expect(reads(arrayOf(field(x(5), "length"), field(x(5), "length")))).toBe(b([5, 5]))
  })
  it("a constant is read with the text of its own run, once, whichever run comes first", () => {
    const N = constOf("N", field(x(7), "length"))
    const M = constOf("M", add(global("N"), global("N")))
    const target = constOf("C", arrayOf(global("M"), global("N"), global("M"), field(x(1), "length")), arrayT(NUM))
    const mod = moduleOf(PATH, { constants: [N, M, target] })
    // `N` within `M`, and `N`.
    const expected = { k: "completes", text: b([7, 7, 1]) }
    expect(runConstant(target, indexProgram([mod])).verdict).toMatchObject(expected)
    const program = indexProgram([mod])
    for (const c of [N, M]) runConstant(c, program)
    expect(runConstant(target, program).verdict).toMatchObject(expected)
  })
  it("a concatenation is copied each time it is read, whichever constant it is read through", () => {
    const J = constOf("J", concat(x(5), x(3)), STR)
    const length = field(global("J", STR), "length")
    const all = arrayOf(length, length, field(concat(global("J", STR), x(1)), "length"))
    const counted = 2 * j([5, 3], 5) + Math.max(j([5, 3], 5) + b(1, 8), unfolding(9))
    expect(reads(all, [J])).toBe(counted)
    const target = constOf("C", all, arrayT(NUM))
    const program = indexProgram([moduleOf(PATH, { constants: [J, target] })])
    runConstant(J, program)
    expect(runConstant(target, program).verdict).toMatchObject({ text: counted })
  })
  it("a text built in two ways takes the longer, of those its own run builds", () => {
    const [short, long] = [concat(x(1), x(2)), concat(x(2), x(1))]
    const length = (e: TsirExpr): TsirExpr => field(e, "length")
    expect(reads(arrayOf(length(short), length(long), length(short)))).toBe(j([1, 2], 1) + 2 * j([1, 2], 2))
    // `N` is run within the run of its reader, and before it: the texts of the one are not those of the other.
    const N = constOf("N", length(short))
    const S = constOf("S", x(4), STR)
    for (const first of [[], [N, S]]) {
      const target = constOf("C", arrayOf(length(long), global("N"), eq(long, global("S", STR))))
      const program = indexProgram([moduleOf(PATH, { constants: [N, S, target] })])
      for (const c of first) runConstant(c, program)
      expect(runConstant(target, program).verdict).toMatchObject({ text: 2 * j([1, 2], 2) + j([1, 2], 1) + b(4) })
    }
  })
  it("the bytes of a text are those of its UTF-8 encoding, a lone surrogate two", () => {
    const length = (s: string): number | string => reads(field(lit(s), "length"))
    expect(["\u007f", "\u0080", "߿", "ࠀ", "퟿", "", "￿", "😀", "􏿿", ""].map(length)).toEqual([1, 2, 2, 3, 3, 3, 3, 4, 4, 0].map((n) => b(n)))
    expect(length("\ud800")).toBe(b(2))
  })
  it("a text printed whole costs half the square of its bytes and 8 a byte, one in pieces of 8 twelve a byte", () => {
    expect([0, 1, 2, 8, TEXT_WHOLE, TEXT_WHOLE + 1, 1000].map(unfolding)).toEqual([0, 8.5, 18, 96, 2560, 780, 12000])
  })
  it("the budget: one text may take it whole, or many together", () => {
    const within = (e: TsirExpr): string => String(reads(e)).replace(/^\d.*/, "completes")
    expect([LONGEST, LONGEST + 1].map((n) => within(add(field(x(n), "length"), lit(1))))).toEqual(["completes", `dear: ${TOO_DEAR}`])
    const lengths = (n: number): TsirExpr => arrayOf(...Array.from({ length: n }, () => field(x(1000), "length")))
    expect([6, 7].map((n) => within(lengths(n)))).toEqual(["completes", `dear: ${TOO_DEAR}`])
  })
  it("a constant that fits alone keeps its value when its reader does not fit", () => {
    const N = constOf("N", field(x(1000), "length"))
    const target = constOf("C", add(arrayLength(Array.from({ length: 6 }, () => x(1000))), global("N")))
    const program = indexProgram([moduleOf(PATH, { constants: [N, target] })])
    expect(runConstant(target, program).verdict.k).toBe("dear")
    const other = constOf("D", add(global("N"), lit(1)))
    expect(runConstant(other, program).verdict).toMatchObject({ k: "completes", text: b(1000) })
  })
})

/** The sum of the lengths of `texts`. */
function arrayLength(texts: readonly TsirExpr[]): TsirExpr {
  return texts.map((t) => field(t, "length")).reduce((a, b) => add(a, b))
}
