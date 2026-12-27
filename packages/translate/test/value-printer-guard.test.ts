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

/** Test files, without `.test.ts`, and files of `support/`. */
const HAND_WRITTEN = `
accepted-then-rejected alias-variant-order annotated-pattern array-index-callbacks array-of-nils-into-unknown array-sort
array-to-sorted at-call built-ins-that-cannot-throw call-result-provenance callee-option-unwrap cast-option-unwrap
checker-string-fidelity claimed-module-function claimed-rest-parameter class-heritage class-member-kinds clock-reads codec-block
collection-constructors-annotated collection-constructors comments-and-checker-panic constant-alias-name constant-calls-function
constant-false-tag-cast constant-held-function-call constant-initialiser-16 constant-kernel-budget constant-long-text
constant-names-function constant-record-lambda-field constant-undefined-field constants-of-a-type container-reads
date-intl-model date-local-time date-objects date-setters-local date-string-parse default-parameter-values derived-field-names
derived-instance-names destructuring-declarations destructuring-defaults destructuring-parameters effect-callback-parameter
effect-gen-emission effect-type-alias element-of-narrowed-unknown empty-array-local error-constructors es-global-functions
every-test-is-a-boolean exponentiation expression-chain-depth external-lossy-arguments field-added-by-predicate
field-name-capture field-named-union flag-dependent-types flatmap-result flow-conversions fresh-container-targets fresh-shapes
function-expando-properties gen-type-arguments generic-nil-alias index-eval-order index-of-a-literal-text index-semantics
index-variant-narrowing json-parse-of-a-tag lambda-builders lambda-result-exactness last-switch-clause lean-reserved-names
libconst-rows library-callback-flows library-member-by-key literal-alias-text literal-at-a-record literal-keyed-collections
literal-keyed-lookups literal-node-text literal-of-unknown-values literal-or-record-union literal-tag-unions
literal-union-keyed-record-access local-types-scope lone-surrogate-literals long-function-body loops loose-equality-same-type
many-conditional-spreads map-get-interpreted map-size-write-back math-computed-member model-run module-statements mono-defaults
mutation-emit-print mutation-expr-s02 mutation-expr-s06 mutation-expr mutation-model-run-library name-capture name-collision
named-unknown-list narrowed-constant narrowed-nilable-variant narrowed-to-nil narrowed-to-some-variants narrowing-filters
negated-option-in-union-test nested-option never-nil-comparison nil-container-local nil-key-at-open-union nilable-assertions
nilable-chain-tag nilable-externals nilable-local-writes nilable-operand-of-or nilable-union-alias nilable-union-conditional
nonnull-in-chain-values null-and-undefined-option nullish-non-option-left number-literal-unions object-entries-records
omitted-optional-argument omitted-undefined-argument option-truthiness-if optional-chain-calls optional-chain-in-union-test
optional-chain-tag optional-element-both-nils optional-length optional-list-of-unknown optional-tag-is-no-variant
oracle-post-state overload-implementations overloaded-functions port-operation-argument predicate-intersection-narrowing
predicate-over-a-present-undefined present-by-claimed-intersection present-index-narrowing primitive-or-record-union
primitive-unions reads-of-an-absent-tuple record-claimed-as-text record-fn-field-error-type record-identity record-member-codec
record-narrowing-once record-plain-map-reads reflection-on-const-object-literals refused-owner regex-literal regex-match-all
regex-match rest-params result-annotated-variant schema-nested-record schema-tagged-struct set-spread-beside-a-nil shadowing
shapes shared-member-variants splice-rebinding spread-merge-optional spread-merge string-includes string-or-array-unions
string-or-date-union string-relational-comparison string-trim support/false-theorems.ts support/runs-as-node.ts
support/unsound-programs.ts synthesized-names tag-of-a-claimed-variant tag-test-of-another-discriminant taken-nilable-elements
tested-claimed-nil text-cast-to-a-tag throw-values truthiness-of-narrowed-unions tuples typeof-of-narrowed-option unary-plus
uncalled-local-function unchecked-index-names unchecked-index-uses undefined-initialised-local union-helper-names
union-keyed-maps union-narrowing-paths union-tag-binder unknown-constructor-match unknown-element-after-nil-test
unknown-element-nil-test unknown-field-by-key unknown-holder-loop unknown-inside-literals unknown-inspection
unknown-passthrough-params unknown-record-entries unknown-tuple-member-narrowing unnamed-union-across-modules
untagged-presence-test untagged-record-union variant-cast variant-in-map variant-in-tuple variant-shape-collision
void-discards-option-void void-element-reads
`.trim().split(/\s+/).map((name) => (name.startsWith("support/") ? name : `${name}.test.ts`))

describe("no test of the translator writes a printer of its own (T-P6-427)", () => {
  it("only the listed files have one, and each of them has", () => {
    expect(wrong(new Map(FILES.map((name) => [name, readFileSync(join(DIR, name), "utf8")])), HAND_WRITTEN)).toEqual([])
  })

  it("the list is sorted and names no file twice", () => {
    expect(HAND_WRITTEN).toEqual([...new Set(HAND_WRITTEN)].sort())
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
