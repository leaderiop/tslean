import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/** T-P6-427: a test that compares Lean with Node writes Node's value with `support/value-printer.ts`. A printer of its own can
 * write two values as one word (`null` and `undefined` as `none`, NaN as a fraction, a throw as any failure), and then it is green
 * where the two differ. The files that had one before are listed below: the list only gets shorter. */

const DIR = import.meta.dirname
/** The printer, and the two tests about it. */
const OWN = ["support/value-printer.ts", "value-printer.test.ts", "value-printer-guard.test.ts"]

/** What a printer writes: a Lean number or string out of a value, a word for a nil or a number that is no integer, or a pattern
 * that takes every failure for one. A word in a table (`lean: "none"` beside `js: null`) is left out on purpose: a person wrote
 * it for that one value. */
const PRINTS = [
  // `JsNum.int ${v}`, `.int ${v}` and `"JsNum.int (" + v`. A `TslValue.int` is written of a value that the codec has encoded, digits and all.
  /(?<!TslValue)\.int \(?\$\{|JsNum\.int \(?["'`] ?\+/,
  /(?:JsNum)?\.(?:nan|frac|posInf|negInf)["`]/,
  /(?:ofUtf16|ofString) \(?\$\{|ofUnits \(?#\[\$\{|(?:ofUtf16|ofString) \(?["'`] ?\+/,
  // `none` as an answer, in a ternary before or after the colon, or in an object that is returned.
  /(?:\?|return|=>|["'`)\]}\w] :) ["'`]\(?none\b|(?:return |\? |=> \(|: )\{ (?!k:)\w+: ["'`]\(?none\b/,
  /Nilable\.(?:undef|null)["'`]/,
  /(?:\?|return|=>| :) ["'`]\(?(?:TsLean\.)?Unknown\.(?:undef|null)["'`]/,
  // A failure taken for any other of its kind, whether the pattern drops it or names it and does not read it.
  /\(\.error (?:\w+|\(\.(?:thrown|model) \w+\))\) => true|\(\.ok \w+\) => false \| _ => true|ENDS\.(?:throws\(\)|noValue\b)/,
]
const withoutComments = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
const prints = (source: string): boolean => PRINTS.some((each) => each.test(withoutComments(source)))

const filesIn = (dir: string): string[] => readdirSync(join(DIR, dir)).filter((name) => name.endsWith(".ts")).map((name) => join(dir, name))
const FILES = [...filesIn("."), ...filesIn("support")].filter((name) => !OWN.includes(name)).sort()

/** What is wrong: a printer that is not listed, and an entry whose file has none (any more). */
const wrong = (sources: ReadonlyMap<string, string>, listed: readonly string[]): readonly string[] => [
  ...[...sources].filter(([name, source]) => prints(source) && !listed.includes(name)).map(([name]) => `${name} writes Lean values itself: use support/value-printer.ts`),
  ...listed.filter((name) => !prints(sources.get(name) ?? "")).map((name) => `${name} has no printer of its own any more: take it off the list`),
]

/** The listed test files, without `.test.ts`, and files of `support/`. */
const HAND_WRITTEN_BY_WHAT_IT_HIDES: Readonly<Record<string, string>> = {
  // Null with undefined, NaN with a fraction, or a throw with a failure of the model. Other tasks change these files now.
  "a difference": `
    callee-option-unwrap external-lossy-arguments field-added-by-predicate name-capture narrowed-constant
    narrowed-to-some-variants narrowing-filters nilable-operand-of-or predicate-over-a-present-undefined
    primitive-or-record-union uncalled-local-function
  `,
  // One word for each value of a type: a value of another type is an error there. They may still move to the one printer.
  // `null-and-undefined-option` and `flow-conversions` write by hand on purpose: the first compares the words of the two
  // nils, the second a record without the key that Lean does not hold. `mutation-expr-s06` compares the emitted text.
  "nothing": `
    array-index-callbacks array-of-nils-into-unknown array-sort array-to-sorted claimed-module-function
    claimed-rest-parameter clock-reads codec-block collection-constructors-annotated collection-constructors
    constant-alias-name constant-calls-function constant-false-tag-cast constant-held-function-call constant-initialiser-16
    constant-kernel-budget constant-long-text constant-undefined-field constants-of-a-type es-global-functions
    expression-chain-depth false-theorems flatmap-result flow-conversions fresh-shapes gen-type-arguments generic-nil-alias
    index-eval-order json-parse-of-a-tag lambda-builders lambda-result-exactness lean-reserved-names libconst-rows
    library-callback-flows literal-alias-text literal-keyed-collections literal-keyed-lookups literal-tag-unions
    local-types-scope lone-surrogate-literals loops loose-equality-same-type map-get-interpreted map-size-write-back
    model-run mutation-emit-print mutation-expr-s02 mutation-expr-s06 mutation-expr mutation-model-run-library
    name-collision named-unknown-list nested-option nilable-externals null-and-undefined-option number-literal-unions
    optional-chain-calls optional-chain-tag optional-element-both-nils optional-list-of-unknown optional-tag-is-no-variant
    oracle-post-state port-operation-argument predicate-intersection-narrowing reads-of-an-absent-tuple record-member-codec
    record-plain-map-reads reflection-on-const-object-literals regex-match-all regex-match set-spread-beside-a-nil shadowing
    shapes shared-member-variants splice-rebinding spread-merge string-or-array-unions string-or-date-union string-trim
    support/false-theorems.ts support/runs-as-node.ts support/unsound-programs.ts text-cast-to-a-tag tuples unary-plus
    unchecked-index-names unchecked-index-uses undefined-initialised-local union-helper-names union-keyed-maps
    union-narrowing-paths unknown-constructor-match unknown-element-after-nil-test unknown-element-nil-test
    unknown-inspection unknown-passthrough-params unknown-record-entries unknown-tuple-member-narrowing
    variant-shape-collision
  `,
}
const namesOf = (group: string): readonly string[] => group.trim().split(/\s+/).map((name) => (name.startsWith("support/") ? name : `${name}.test.ts`))
const HAND_WRITTEN = Object.values(HAND_WRITTEN_BY_WHAT_IT_HIDES).flatMap(namesOf)

/** The rows marked `standInFails`: Node throws, and Lean fails in the model only because the test's stand-in for an external does
 * (it has no error value to throw). They do not show that Lean throws, so there are no new ones: the list only gets shorter. */
const STAND_IN_FAILS = [
  'nilable-chain-calls.test.ts: lazyExternal ["a", "a"]',
  "nilable-externals.test.ts: each [LIST]",
  "nilable-externals.test.ts: replaced [[], null]",
  "nilable-externals.test.ts: replaced [[], undefined]",
  "nilable-externals.test.ts: replaced [[], 5]",
  "optional-chain-calls.test.ts: guarded [{ a: [1] }, -1]",
  'optional-chain-calls.test.ts: lenOf [{ s: "ab" }, -1]',
]
/** The marked rows of a file. A mark written in another way than on a literal row is an entry of its own, which no list has. */
const standInRows = (name: string, source: string): readonly string[] => {
  const text = withoutComments(source)
  const rows = [...text.matchAll(/\{ fn: "(\w+)", args: ([^\n]*?), standInFails: true \}/g)].map(([, fn, args]) => `${name}: ${fn} ${args}`)
  const marks = [...text.matchAll(/(?<!\.)\bstandInFails\b(?!\?)/g)].length
  return marks === rows.length ? rows : [...rows, `${name}: a mark that is not on a literal row`]
}

describe("no test of the translator writes a printer of its own (T-P6-427)", () => {
  it("only the listed files have one, and each of them has", () => {
    expect(wrong(new Map(FILES.map((name) => [name, readFileSync(join(DIR, name), "utf8")])), HAND_WRITTEN)).toEqual([])
  })

  it("each group is sorted, and no file is listed twice", () => {
    for (const group of Object.values(HAND_WRITTEN_BY_WHAT_IT_HIDES)) expect(namesOf(group)).toEqual([...namesOf(group)].sort())
    expect(new Set(HAND_WRITTEN).size).toBe(HAND_WRITTEN.length)
  })

  it("only the listed rows have a stand-in that fails where Node throws, and each of them has", () => {
    expect(FILES.flatMap((name) => standInRows(name, readFileSync(join(DIR, name), "utf8")))).toEqual(STAND_IN_FAILS)
  })

  it("sees a mark however it is written", () => {
    expect(standInRows("t", '{ fn: "f", args: [1], standInFails: true },')).toEqual(["t: f [1]"])
    for (const mark of ["{ ...row, standInFails: true }", '{ fn, args, standInFails: true }', "{ fn, args, standInFails }", 'row["standInFails"] = true']) expect(standInRows("t", mark)).toEqual(["t: a mark that is not on a literal row"])
    expect(standInRows("t", "readonly standInFails?: true\nif (row.standInFails === true) stop()")).toEqual([])
  })

  it.each([
    ["a number", "const num = (v: number) => `(TsLean.JsNum.int ${v})`"],
    ["NaN as a word", 'const num = (v: number) => (Number.isInteger(v) ? word(v) : "TsLean.JsNum.frac")'],
    ["a string", "const str = (v: string) => `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`"],
    ["one word for both nils", 'const term = (v: unknown) => (v === undefined || v === null ? "none" : some(v))'],
    ["a nil of both", 'if (v === null) return "TsLean.Nilable.null"'],
    ["a number without the name of its type", "const num = (v: number) => `(.int (${v}))`"],
    ["a number put together with a plus", 'const num = (v: number) => "(TsLean.JsNum.int " + String(v) + ")"'],
    ["a string in brackets", "const str = (v: string) => `(TsLean.JsString.ofUtf16 (${JSON.stringify(v)}))`"],
    ["the nils after a colon", 'const term = (v: unknown) => (v !== undefined && v !== null ? some(v) : "none")'],
    ["the nils in an object that is returned", 'if (v === undefined || v === null) return { term: "none" }'],
    ["a nil of the carrier", 'if (v === null) return "TsLean.Unknown.null"'],
    ["any throw, named and not read", "const guard = `#guard (match ${call}.run with | some (.error (.thrown e)) => true | _ => false)`"],
    ["any failure, named and not read", "const guard = `#guard (match ${call}.run with | some (.error e) => true | _ => false)`"],
    ["any failure of the model", "const guard = `#guard (match ${call}.run with | some (.error (.model _)) => true | _ => false)`"],
    ["any failure for a throw", "const guard = `#guard (match ${call}.run with | some (.error _) => true | _ => false)`"],
    ["any throw for the one of Node", "const guard = `#guard (match ${call}.run with | some (.error (.thrown _)) => true | _ => false)`"],
    ["any throw, in the printer's word", "endGuard(call, ENDS.throws())"],
    ["anything but a value", "const guard = `#guard (match ${call}.run with | some (.ok _) => false | _ => true)`"],
  ])("is red for a planted printer: %s", (_, source) => {
    expect(wrong(new Map([["planted.test.ts", source]]), [])).toEqual(["planted.test.ts writes Lean values itself: use support/value-printer.ts"])
  })

  it("is red for an entry that is no longer needed, and for one whose file is gone", () => {
    const sources = new Map([["clean.test.ts", "// `(TsLean.JsNum.int ${v})`\nleanTerm(v, type, mod)"]])
    expect(wrong(sources, ["clean.test.ts", "gone.test.ts"])).toEqual(["clean.test.ts", "gone.test.ts"].map((name) => `${name} has no printer of its own any more: take it off the list`))
  })
})
