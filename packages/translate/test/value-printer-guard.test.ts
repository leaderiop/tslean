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
 * that takes every failure for one. */
const PRINTS = [
  /JsNum\.int \(?\$\{/,
  /(?:JsNum)?\.(?:nan|frac|posInf|negInf)["`]/,
  /(?:ofUtf16|ofString) \$\{|ofUnits #\[\$\{/,
  /(?:\?|return|=>) ["`]\(?none\b/,
  /Nilable\.(?:undef|null)["`]/,
  /\(\.error _\) => true|\(\.ok _\) => false \| _ => true/,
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

/** The listed test files, without `.test.ts`, and files of `support/`, by what their printer can hide. A file that can hide more
 * than one thing is in the first group that fits. The groups come from the search in the task: convert from the top. */
const HAND_WRITTEN_BY_WHAT_IT_HIDES: Readonly<Record<string, string>> = {
  // Marked: null with undefined, or a throw with a failure of the model, and the fixture has both. They come first.
  "waiting": `
    field-added-by-predicate name-capture narrowed-constant narrowed-to-some-variants narrowing-filters nilable-operand-of-or
    nonnull-in-chain-values uncalled-local-function
  `,
  // null and undefined are one word; the fixture types only one of the two.
  "nil": `
    cast-option-unwrap comments-and-checker-panic destructuring-defaults effect-callback-parameter effect-type-alias
    element-of-narrowed-unknown field-named-union index-variant-narrowing library-member-by-key literal-or-record-union
    negated-option-in-union-test optional-chain-in-union-test overload-implementations overloaded-functions
    port-operation-argument present-index-narrowing primitive-or-record-union primitive-unions record-claimed-as-text
    record-narrowing-once string-or-date-union tag-of-a-claimed-variant tag-test-of-another-discriminant tested-claimed-nil
    truthiness-of-narrowed-unions typeof-of-narrowed-option unknown-field-by-key untagged-presence-test untagged-record-union
  `,
  // NaN or an infinity is written as a fraction.
  "number": `
    callee-option-unwrap constant-calls-function constant-initialiser-16 constant-names-function constant-record-lambda-field
    default-parameter-values destructuring-declarations destructuring-parameters external-lossy-arguments flow-conversions
    function-expando-properties null-and-undefined-option nullish-non-option-left omitted-optional-argument
    option-truthiness-if record-fn-field-error-type rest-params unchecked-index-names variant-cast void-discards-option-void
  `,
  // Any failure is taken for the one expected; some do it on purpose, for an assumption that is violated.
  "failure": `
    at-call flag-dependent-types index-semantics literal-union-keyed-record-access many-conditional-spreads
    math-computed-member narrowed-nilable-variant nilable-local-writes optional-length predicate-over-a-present-undefined
  `,
  // No two values of one word were found by the search of T-P6-427, which went by pattern and did not read these.
  "nothing found": `
    accepted-then-rejected alias-variant-order annotated-pattern array-index-callbacks array-of-nils-into-unknown array-sort
    array-to-sorted built-ins-that-cannot-throw call-result-provenance checker-string-fidelity claimed-module-function
    claimed-rest-parameter class-heritage class-member-kinds clock-reads codec-block collection-constructors-annotated
    collection-constructors constant-alias-name constant-false-tag-cast constant-held-function-call constant-kernel-budget
    constant-long-text constant-undefined-field constants-of-a-type container-reads date-intl-model date-local-time
    date-objects date-setters-local date-string-parse derived-field-names derived-instance-names effect-gen-emission
    empty-array-local error-constructors es-global-functions every-test-is-a-boolean exponentiation expression-chain-depth
    field-name-capture flatmap-result fresh-container-targets fresh-shapes gen-type-arguments generic-nil-alias
    index-eval-order index-of-a-literal-text json-parse-of-a-tag lambda-builders lambda-result-exactness last-switch-clause
    lean-reserved-names libconst-rows library-callback-flows literal-alias-text literal-at-a-record literal-keyed-collections
    literal-keyed-lookups literal-node-text literal-of-unknown-values literal-tag-unions local-types-scope
    lone-surrogate-literals long-function-body loops loose-equality-same-type map-get-interpreted map-size-write-back
    model-run module-statements mono-defaults mutation-emit-print mutation-expr-s02 mutation-expr-s06 mutation-expr
    mutation-model-run-library name-collision named-unknown-list narrowed-to-nil nested-option never-nil-comparison
    nil-container-local nil-key-at-open-union nilable-assertions nilable-chain-tag nilable-externals nilable-union-alias
    nilable-union-conditional number-literal-unions object-entries-records omitted-undefined-argument optional-chain-calls
    optional-chain-tag optional-element-both-nils optional-list-of-unknown optional-tag-is-no-variant oracle-post-state
    predicate-intersection-narrowing present-by-claimed-intersection reads-of-an-absent-tuple record-identity
    record-member-codec record-plain-map-reads reflection-on-const-object-literals refused-owner regex-literal regex-match-all
    regex-match result-annotated-variant schema-nested-record schema-tagged-struct set-spread-beside-a-nil shadowing shapes
    shared-member-variants splice-rebinding spread-merge-optional spread-merge string-includes string-or-array-unions
    string-relational-comparison string-trim support/false-theorems.ts support/runs-as-node.ts support/unsound-programs.ts
    synthesized-names taken-nilable-elements text-cast-to-a-tag throw-values tuples unary-plus unchecked-index-uses
    undefined-initialised-local union-helper-names union-keyed-maps union-narrowing-paths union-tag-binder
    unknown-constructor-match unknown-element-after-nil-test unknown-element-nil-test unknown-holder-loop
    unknown-inside-literals unknown-inspection unknown-passthrough-params unknown-record-entries
    unknown-tuple-member-narrowing unnamed-union-across-modules variant-in-map variant-in-tuple variant-shape-collision
    void-element-reads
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
    ["any failure for a throw", "const guard = `#guard (match ${call}.run with | some (.error _) => true | _ => false)`"],
    ["anything but a value", "const guard = `#guard (match ${call}.run with | some (.ok _) => false | _ => true)`"],
  ])("is red for a planted printer: %s", (_, source) => {
    expect(wrong(new Map([["planted.test.ts", source]]), [])).toEqual(["planted.test.ts writes Lean values itself: use support/value-printer.ts"])
  })

  it("is red for an entry that is no longer needed, and for one whose file is gone", () => {
    const sources = new Map([["clean.test.ts", "// `(TsLean.JsNum.int ${v})`\nleanTerm(v, type, mod)"]])
    expect(wrong(sources, ["clean.test.ts", "gone.test.ts"])).toEqual(["clean.test.ts", "gone.test.ts"].map((name) => `${name} has no printer of its own any more: take it off the list`))
  })
})
