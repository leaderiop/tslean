import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { REGEXP_NO_CODEC } from "../src/codec.ts"
import { mentionsRegExp } from "../src/regex-term.ts"
import { translate } from "../src/translation.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-07: regular-expression literals run the modelled engine (`lean/TsLean/Regex.lean`, EL-COMP-012 §6.1). Each
 * fixture function (`fixtures/regex-literal/input.ts`: the generality corpus's patterns and the engine's features) runs
 * in Node (this process imports the fixture) on generated inputs, astral characters, lone surrogates and line
 * terminators included, and each answer becomes a `#guard` on the emitted Lean, through the real compiler. The two
 * documented differences are labelled rows: a `split` whose capture is undefined (a `string[]` holds no `undefined`;
 * the model fails `unsupported`), and a fractional `split` limit (the model erased its value and fails `nonIntegral`). */

const DIR = "packages/translate/test/fixtures/regex-literal"
const REL = `${DIR}/input.ts`

const ALPHABET = ["a", "b", "x", "-", ",", " ", "\n", "\u{1F600}", "\uD83D", "A"]
const GENERATED = ["", ...ALPHABET, ...ALPHABET.flatMap((p) => ALPHABET.map((q) => p + q))]
const SAMPLES = [
  "abc", "aab", "abcd", "abcdd", "abce", "aaab", "aaaa", "abab", "a1", "abc1", "ab c1", "a\nb", "a\rb", "a b", "b\n", "a\nb\nc",
  "AbC", "abcXYZ", "ſ", "K", "éÉ", "a\u{1F600}b", "\uDE00", "\uD83Dx\uDE00", "x\u{1F600}\u{1F600}", "\u{1F64F}",
  // astral characters next to non-word characters and lone surrogates (the u back-reference and mid-pair rows)
  "\uD83D\u{1F400}", "-\u{1F600}-", "\u{1F600}\u{1F600}b", "a\u{1F600}\u{1F600}a", "\u{1F600}b\u{1F600}", " \u{1F600}\uD83D\uD83D", "\uDE00\u{1F600}\uD83D",
  // a u back-reference ending after a lone lead that a non-trail unit or another lead follows
  "x\uD83D\uD83Dx", "\uD83D\uD83D\u{1F600}",
  "a,b , c", " , ", "a-b--c", "-", " x　y﻿", "hello world foo", "ab-ab abx", "xaxxbx", "baaac", "abba",
  "+05:32", "+05:32:11", "-0532", "+05:3", "cabcdefgh", "cjld2cjxh0000qzrmn831i7rn", "C-abcdefgh", "Cabc",
  "01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAI", "123e4567-e89b-12d3-a456-426614174000", "123E4567-E89B-12D3-A456-42661417400",
  "P1Y2M", "P", "PT1H", "PT", "-P1.5Y", "P1.5Y2M", "a.b@example.com", ".a@x.io", "a..b@x.io", "A@B.CD", "a@b.c",
  "192.168.0.1", "256.1.1.1", "1.2.3", "0.0.0.0", "SGVsbG8=", "SGk=", "SGVsbG8", "====",
  "2024-01", "2024-01-15", "2024-01-15T10:20:30.5Z", "2024-13-99T99", "2024-01-15 10:20+05:30", "2024-01-15T10:20:30+0530",
]
const INPUTS = [...new Set([...GENERATED, ...SAMPLES])]
const LIMITS = [0, 1, 2, 3, -1, 4294967297, Number.NaN, Number.POSITIVE_INFINITY]
const FRACTIONAL_LIMITS = [1.5]

const BOOL_FNS = ["semverIdentifier", "offset", "cuid", "ulid", "uuid", "duration", "email", "ipv4", "base64", "iso8601", "backtrack", "nestedStar", "backref", "lookahead", "multiline", "dotAll", "codePoint", "codeUnit", "astralClass", "caseless", "wordEdge", "freshGlobal", "unicodeBackref", "unicodeNotEdgeThenB"]
const STRING_FNS = ["spaces", "firstPair", "everyPair", "emptyMatches", "lazyEmpty", "astralGlobal", "unitGlobal", "upperWords", "unicodeEdges", "unicodeBeforeNonA", "unicodeNotAstral", "unicodePairs"]
const LIST_FNS = ["onCommas", "onEmpty", "onEmptyUnicode", "keepSeparators", "optionalCapture", "unicodeOnEdges", "unicodeBeforeNonWord"]

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const ROWS: readonly Row[] = [
  ...[...BOOL_FNS, ...STRING_FNS, ...LIST_FNS].flatMap((fn) => INPUTS.map((s) => ({ fn, args: [s] }))),
  ...["", "abc", "abcb", "bb", "a\u{1F600}bb"].flatMap((s) => [...LIMITS, ...FRACTIONAL_LIMITS].map((n) => ({ fn: "limited", args: [s, n] }))),
]

const units = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`

function term(v: unknown, type: TsirType): string {
  if (type.k === "str") return units(v as string)
  if (type.k === "num") {
    const n = v as number
    if (Number.isNaN(n)) return "TsLean.JsNum.nan"
    if (n === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
    if (!Number.isInteger(n)) return "TsLean.JsNum.frac"
    return `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
  }
  throw new Error(`no Lean term at ${type.k}`)
}

function expected(value: unknown): string {
  if (typeof value === "boolean") return String(value)
  if (typeof value === "string") return units(value)
  return `[${(value as string[]).map(units).join(", ")}]`
}

const shown = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x === undefined ? "<undefined>" : x))

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** Every `libCall` / `extCall` node of a function or a constant's initializer, in order. */
function callsOf(node: unknown): TsirExpr[] {
  const found: TsirExpr[] = []
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return void n.forEach(walk)
    if (typeof n !== "object" || n === null) return
    const k = (n as { k?: unknown }).k
    if (k === "libCall" || k === "extCall") found.push(n as TsirExpr)
    Object.values(n).forEach(walk)
  }
  walk(node)
  return found
}

type Fn = (...args: unknown[]) => unknown

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")})`
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}`
  if (Array.isArray(node) && node.includes(undefined)) {
    return `${head} (an undefined capture: Lean fails unsupported)\n#guard (match ${call}.run with | some (.error (.model .unsupported)) => true | _ => false)`
  }
  if (typeof row.args[1] === "number" && Number.isFinite(row.args[1]) && !Number.isInteger(row.args[1])) {
    return `${head} (fractional limit: Lean fails nonIntegral)\n#guard (match ${call}.run with | some (.error (.model .nonIntegral)) => true | _ => false)`
  }
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => v == ${expected(node)} | _ => false)`
}

describe("regular-expression literals run the modelled engine, in the real Lean compiler against fresh Node runs (T-P6-07)", () => {
  it("the front end records the literal and member forms; no call stays an external", async () => {
    const mod = await fixture()
    const forms = (node: unknown) => callsOf(node).map((c) => (c.k === "libCall" ? c.form : c.k))
    for (const fn of BOOL_FNS) expect(forms(mod.functions.find((f) => f.name === fn)!.body), fn).toContain("RegExp.test")
    for (const fn of STRING_FNS) expect(forms(mod.functions.find((f) => f.name === fn)!.body), fn).toEqual(["String.replace:regexp", "RegExp.literal"])
    for (const fn of [...LIST_FNS, "limited"]) expect(forms(mod.functions.find((f) => f.name === fn)!.body), fn).toEqual(["String.split:regexp", "RegExp.literal"])
    expect(forms(mod.functions.find((f) => f.name === "semverIdentifier")!.body)).toEqual(["RegExp.test", "RegExp.literal"])
    expect(forms(mod.functions.find((f) => f.name === "offset")!.body)).toEqual(["RegExp.test"])
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toMatch(/def CUID : TsLean\.RegExp := \(TsLean\.RegExp\.mk \(TsLean\.JsString\.ofUtf16 "\^c\[\^\\\\s-\]\{8,\}\$"\) \(TsLean\.JsString\.ofUtf16 "i"\) /)
    expect(emitted).toMatch(/let test_\d+ ← TsLean\.RegExp\.test [\w.]+\.OFFSET s\n/)
    expect(emitted).not.toContain("ext_es_")
    expect(emitted).toContain(`-- TSL-E509: function throwsRegex: ${REGEXP_NO_CODEC}`)
    // a match never throws: the error type stays generic
    expect(emitted).toMatch(/def offset \{ε : Type\} /)
  })

  it("every row agrees with Node (the undefined-capture and fractional-limit rows fail the model, labelled)", { timeout: 1800000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The headline rows are real in Node.
    expect(exports.codePoint!("\u{1F600}")).toBe(true)
    expect(exports.codeUnit!("\u{1F600}")).toBe(false)
    expect(exports.caseless!("ſ")).toBe(false)
    expect(exports.everyPair!("abxa")).toBe("<|xa|$0a$3a0>x<abx||$0a$3a0>")
    expect(exports.optionalCapture!("xay")).toEqual(["x", undefined, "y"])
    const mod = await fixture()
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "RegexLiteralProbe", runTimeoutMs: 1500000 })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming a lone surrogate is one code point under u is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (codePoint (ε := Empty) ${units("\uD83D\uD83D")}).run with | some (.ok v) => v == true | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "RegexLiteralControl" })
    expectRejected(result, FALSE_GUARD)
  })
})

describe("the regex value has no tsl-value/0 codec (T-P6-07)", () => {
  const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
  const NUM: TsirType = { k: "num" }
  const id = (name: string): `t:${string}#${string}` => `t:p.ts#${name}`
  const record = (name: string, fields: readonly { readonly name: string; readonly type: TsirType }[]) =>
    ({ k: "record", id: id(name), name, exact: true, fields: fields.map((f) => ({ name: f.name, type: f.type, optional: false, readonly: false })) }) as never
  const one = (name: string, params: Record<string, TsirType>) => functionOf("p.ts", name, { params, result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span: SPAN } }] as never })

  it("mentionsRegExp sees the value inside elements, options, tuples, maps, functions and library arguments, and nothing else", () => {
    expect(mentionsRegExp(REGEXP_VALUE_TYPE)).toBe(true)
    expect(mentionsRegExp({ k: "array", elem: REGEXP_VALUE_TYPE, readonly: true })).toBe(true)
    expect(mentionsRegExp({ k: "option", some: REGEXP_VALUE_TYPE } as never)).toBe(true)
    expect(mentionsRegExp({ k: "tuple", elems: [NUM, REGEXP_VALUE_TYPE] } as never)).toBe(true)
    expect(mentionsRegExp({ k: "map", key: { k: "str" }, value: REGEXP_VALUE_TYPE } as never)).toBe(true)
    expect(mentionsRegExp({ k: "fn", params: [], result: REGEXP_VALUE_TYPE, throws: null } as never)).toBe(true)
    expect(mentionsRegExp({ k: "opaque", origin: { k: "lib", name: "es/Error" } } as never)).toBe(false)
    expect(mentionsRegExp({ k: "array", elem: NUM, readonly: true })).toBe(false)
  })

  it("a record holding one is a codec comment with the reason, as is its holder; an oracle position of that type is refused", () => {
    const types = [record("Rule", [{ name: "pattern", type: REGEXP_VALUE_TYPE }]), record("Holder", [{ name: "rule", type: { k: "ref", decl: id("Rule") } as never }]), record("Ok", [{ name: "n", type: NUM }])]
    const translation = translate([moduleOf("p.ts", { types, functions: [one("takesRegex", { re: REGEXP_VALUE_TYPE }), one("takesHolder", { h: { k: "ref", decl: id("Holder") } as never }), one("takesNum", { n: NUM })] })])
    const file = translation.files[translation.modules.get("p.ts")!.file]!
    expect(file).toContain(`-- no codec for Rule: the field \`pattern\` holds ${REGEXP_NO_CODEC}`)
    expect(file).toMatch(/-- no codec for Holder: /)
    expect(file).toContain("def enc_Record_Ok ")
    expect(file).not.toMatch(/def (enc|dec)_Record_(Rule|Holder) /)
    const refused = new Map(translation.oracle.map((e) => [e.key.replace(/.*#/, ""), e.refused]))
    expect(refused.get("takesRegex")).toBe(REGEXP_NO_CODEC)
    expect(refused.get("takesHolder")).not.toBeNull()
    expect(refused.get("takesNum")).toBeNull()
  })
})
