import { existsSync, globSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** T-P6-363 (D-33): a test of the translator reads recorded TSIR (`packages/translate/test/support/recorded-tsir.ts`), so a
 * change of the front end does not run it again. `translate-front-free.json` lists the files that still reach the front
 * end, and it only shrinks:
 *
 * - `toMove`: files to move. A name that was not there at the start ({@link AT_START}) cannot be added.
 * - `arriving`: files of tasks that were being implemented when the list was made, with the task. One may be absent until
 *   its task merges; after that it is as one of `toMove`.
 * - `endToEnd`: files whose subject is the step from TypeScript to TSIR, with the reason. They keep the front end and say
 *   `end-to-end` in their name.
 *
 * What counts is the graph of relative imports, through the helpers too, and the package name.
 *
 * The tests of the CLI and of the DRT read recorded TSIR too (T-P6-370). The second part holds them to {@link KEEP_FRONT}:
 * the files that load the front end, each with its reason. A test that starts a command on a project (`--project`) runs the
 * whole pipeline on purpose; the command loads the front end when it extracts, and no import shows that. */

const LIST = "tests/translate-front-free.json"
const HOW = "read its programs with recordings(import.meta.url) of packages/translate/test/support/recorded-tsir.ts and run `node scripts/record-tsir.mjs <the file>` once; only a test about the step from TypeScript to TSIR keeps the front end, as <name>-end-to-end.test.ts with its reason in `endToEnd`"
const TESTS = "packages/translate/test"

/** The files that reached the front end on 2026-12-26, or were on their way to `main`. Never add a name. */
const AT_START = new Set(
  `
alias-variant-order annotated-pattern array-claimed-nils array-index-callbacks array-of-nils-into-unknown array-sort
array-to-sorted at-call binder-of-a-number-field block-lambda call-callee-guard call-result-provenance
callback-recursion callee-option-unwrap capture-read cast-option-unwrap checker-string-fidelity
claimed-element-types claimed-nil-constant claimed-rest-parameter class-heritage class-member-kinds clock-reads
collection-constructors collection-constructors-annotated comments-and-checker-panic concatenation-of-many-parts
constant-alias-name constants-of-a-type constant-calls-function constant-false-tag-cast constant-from-plain-object
constant-held-function-call constant-initialiser-16 constant-initialiser-17 constant-kernel-budget
constant-line-sites constant-long-text constant-names-function constant-record-lambda-field constant-undefined-field
container-of-a-claimed-record container-reads convert cross-module-ref date-intl-model date-local-time date-objects
date-setters-local date-string-parse default-parameter-values derived-field-names derived-instance-names
destructuring-declarations destructuring-defaults destructuring-parameters effect-callback-parameter
effect-gen-emission effect-type-alias element-of-narrowed-unknown empty-array-local error-constructors
es-global-functions exponentiation expression-chain-depth external-lossy-arguments facade false-theorems
field-added-by-predicate field-name-capture field-named-union flag-dependent-types flatmap-result flow-conversions
frac-search fresh-container-targets fresh-shapes function-expando-properties function-stored-in-a-written-list
function-value-in-place gen-type-arguments generic-nil-alias generic-type-declarations index-eval-order
index-of-a-literal-text index-semantics index-variant-narrowing json-parse-of-a-tag lambda-builders
lambda-result-exactness last-switch-clause lean-reserved-names library-callback-flows library-member-by-key
literal-alias-text literal-at-a-record literal-keyed-collections literal-keyed-lookups literal-node-text
literal-of-unknown-values literal-or-record-union literal-tag-unions literal-union-keyed-record-access
local-builder-rebinding local-types-scope lone-surrogate-literals long-function-body loops loose-equality-same-type
loud-emission-failures map-get-interpreted map-size-write-back math-computed-member mixed-logical-condition
module-statements mono-defaults name-capture named-unknown-list narrow-translator-refusals narrowed-constant
narrowed-nilable-variant narrowed-to-nil narrowed-to-some-variants narrowing-filters narrowing-find
negated-option-in-union-test nested-option never-nil-comparison nil-container-local nil-key-at-open-union
nilable-assertions nilable-chain-calls nilable-chain-tag nilable-externals nilable-local-writes
member-of-an-undeclared-union nilable-operand-of-or nilable-union-alias nilable-union-conditional nonnull-in-chain null-and-undefined-option
null-undef nullish-binder nullish-non-option-left number-literal-unions number-predicates-interpreted
object-entries-records omitted-optional-argument omitted-undefined-argument opaque-entries open-function-types
option-eq option-truthiness-if optional-chain-calls optional-chain-in-union-test optional-chain-tag
optional-element-both-nils optional-length optional-list-of-unknown optional-tag-is-no-variant oracle oracle-native
overload-implementations overloaded-functions port-operation-argument predicate-intersection-narrowing
present-by-claimed-intersection present-index-narrowing present-index-optional-binding primitive-or-record-union
primitive-unions reads-of-an-absent-tuple record-claimed-as-text record-fn-field-error-type record-identity
record-map-reads record-member-codec record-plain-map-reads reflection-on-const-object-literals refused-owner
regex-literal regex-match regex-match-all rest-params result-annotated-variant schema-nested-record
schema-tagged-struct set-has set-spread-beside-a-nil shadowed-unknown-narrowing shadowing shared-member-variants
splice-rebinding spread-merge-optional spread-with-an-empty-array string-includes string-or-array-unions
string-or-date-union string-relational-comparison string-trim subset-of-a-named-union switch-default-only switch-scrutinee-once
spread-of-a-variant synthesized-names tag-of-a-claimed-variant tag-of-the-target tag-test-of-another-discriminant taken-nilable-elements
tested-claimed-nil text-cast-to-a-tag throw-values truthiness truthiness-of-narrowed-unions tuples
typeof-of-narrowed-option typeof-value-in-constants unary-plus uncalled-local-function unchecked-element-as-unknown
unchecked-index-names unchecked-index-uses undefined-initialised-local union-helper-names union-keyed-maps
union-logical-if-decidable union-narrowing-paths union-tag-binder union-value-binding-type unknown-constructor-match
unknown-element-after-nil-test unknown-element-names unknown-element-nil-test unknown-elements-in-constants
unknown-field-by-key unknown-field-by-union-key unknown-holder-loop unknown-inside-literals unknown-inspection
unknown-passthrough-params unknown-record-entries unknown-tuple-member-narrowing unnamed-union-across-modules
unsound-programs untagged-presence-test untagged-record-union untyped-chain-in-nullish value-of-narrowed-unions
variant-cast variant-in-map variant-in-tuple variant-shape-collision void-discards-option-void void-element-reads
zero-arg-call
`
    .trim()
    .split(/\s+/)
    .map((name) => `${TESTS}/${name}.test.ts`),
)

interface List {
  readonly toMove: readonly string[]
  readonly arriving: Readonly<Record<string, string>>
  readonly endToEnd: Readonly<Record<string, string>>
}

/** What is wrong with `list` when `reaching` are the test files that reach the front end. */
function faults(list: List, reaching: ReadonlySet<string>, present: (file: string) => boolean = existsSync, atStart: ReadonlySet<string> = AT_START): readonly string[] {
  const listed = [...list.toMove, ...Object.keys(list.arriving), ...Object.keys(list.endToEnd)]
  return [
    ...[...reaching].filter((file) => !listed.includes(file)).map((file) => `${file} starts the front end and is not in ${LIST}: ${HOW}`),
    ...listed.filter((file, i) => listed.indexOf(file) !== i).map((file) => `${file} is twice in ${LIST}`),
    ...listed.filter((file) => !reaching.has(file) && (present(file) || !(file in list.arriving))).map((file) => `${file} ${present(file) ? "no longer starts the front end" : "does not exist"}: take it off ${LIST}`),
    ...[...list.toMove, ...Object.keys(list.arriving)].filter((file) => !atStart.has(file)).map((file) => `${file} was added to ${LIST}, which only shrinks: ${HOW}`),
    ...Object.entries(list.endToEnd).filter(([file, reason]) => !file.endsWith("end-to-end.test.ts") || reason.trim() === "").map(([file]) => `${file} is in \`endToEnd\` of ${LIST} without \`end-to-end\` in its name or without a reason`),
    ...(list.toMove.join() === [...list.toMove].sort().join() ? [] : [`\`toMove\` of ${LIST} is not sorted`]),
  ]
}

const FRONT = "packages/front/src/"
/** What says how the compiler is started (T-P6-867) reads no program: a file that loads it, and what it loads itself, is read on like one of another package. */
const COMMANDS = `${FRONT}compiler-runs.ts`
const LOADS_NO_FRONT_END: readonly string[] = [COMMANDS, `${FRONT}compiler-options.ts`, `${FRONT}tsapi/compiler-program.ts`]

/** The first file of the front end reachable from `file` through relative imports and the package name, or undefined. */
function reachesFront(file: string, read: (file: string) => string | undefined, seen = new Set<string>()): string | undefined {
  if (file.startsWith(FRONT) && !LOADS_NO_FRONT_END.includes(file)) return file
  if (seen.has(file)) return undefined
  seen.add(file)
  for (const [, specifier] of (read(file) ?? "").matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*["'`]([^"'`\n]+)["'`]/g)) {
    if (specifier === "@ts-lean/front/compiler-runs.ts") {
      const hit = reachesFront(COMMANDS, read, seen)
      if (hit !== undefined) return hit
      continue
    }
    if (specifier!.startsWith("@ts-lean/front") || specifier!.includes(FRONT)) return specifier
    if (!specifier!.startsWith(".")) continue
    const base = path.posix.join(path.posix.dirname(file), specifier!)
    const next = [base, `${base}.ts`, `${base}.mjs`, `${base}/index.ts`].find((candidate) => candidate.startsWith(FRONT) || read(candidate) !== undefined)
    const hit = next === undefined ? undefined : reachesFront(next, read, seen)
    if (hit !== undefined) return hit
  }
  return undefined
}

/** Each file once: the tests import the same ones, and under the tracer of the records each look costs. */
function once<A>(read: (file: string) => A): (file: string) => A {
  const known = new Map<string, A>()
  return (file) => {
    if (!known.has(file)) known.set(file, read(file))
    return known.get(file)!
  }
}
const looks = new Map<string, number>()
const readRepository = once((file) => {
  looks.set(file, (looks.get(file) ?? 0) + 1)
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true ? readFileSync(file, "utf8") : undefined
})

describe("the tests of the translator leave the front end", () => {
  const list = JSON.parse(readFileSync(LIST, "utf8")) as List
  const reaching = new Set(globSync(`${TESTS}/**/*.test.ts`).filter((file) => reachesFront(file, readRepository) !== undefined))

  it("the list is exactly the test files that still start it, and it only shrinks", () => {
    const found = faults(list, reaching)
    expect(found, found.join("\n")).toEqual([])
  })

  it("no file was looked at twice for it", () => {
    expect(looks.size).toBeGreaterThan(500)
    expect([...looks].filter(([, times]) => times > 1)).toEqual([])
  })

  it("the reader of the recordings does not reach it", () => {
    for (const file of ["recorded-tsir.test.ts", "support/recorded-tsir.ts", "support/recorded-program.ts"]) expect(reachesFront(`${TESTS}/${file}`, readRepository), file).toBeUndefined()
  })

  it("sees each fault of the list", () => {
    const base: List = { toMove: ["a.test.ts", "b.test.ts"], arriving: { "c.test.ts": "T-P6-1" }, endToEnd: { "d-end-to-end.test.ts": "its subject" } }
    const start = new Set(["a.test.ts", "b.test.ts", "c.test.ts", "m.test.ts"])
    const judge = (change: Partial<List>, reach: readonly string[] = ["a.test.ts", "b.test.ts", "d-end-to-end.test.ts"], present: readonly string[] = reach) => faults({ ...base, ...change }, new Set(reach), (file) => present.includes(file), start)
    const all = ["a.test.ts", "b.test.ts", "c.test.ts", "d-end-to-end.test.ts"]
    expect(judge({})).toEqual([])
    expect(judge({}, all)).toEqual([])
    expect(judge({}, [...all, "new.test.ts"])).toEqual([expect.stringContaining("new.test.ts starts the front end and is not in")])
    expect(judge({ toMove: ["a.test.ts", "b.test.ts", "new.test.ts"] }, [...all, "new.test.ts"])).toEqual([expect.stringContaining("which only shrinks")])
    expect(judge({ arriving: { ...base.arriving, "z.test.ts": "T-P6-2" } })).toEqual([expect.stringContaining("which only shrinks")])
    expect(judge({}, ["a.test.ts", "d-end-to-end.test.ts"], ["a.test.ts", "b.test.ts", "d-end-to-end.test.ts"])).toEqual([expect.stringContaining("b.test.ts no longer starts the front end")])
    expect(judge({}, ["a.test.ts", "d-end-to-end.test.ts"])).toEqual([expect.stringContaining("b.test.ts does not exist")])
    // an arriving file that came without the front end leaves the list as well
    expect(judge({}, ["a.test.ts", "b.test.ts", "d-end-to-end.test.ts"], all)).toEqual([expect.stringContaining("c.test.ts no longer starts the front end")])
    expect(judge({ toMove: ["b.test.ts", "a.test.ts"] })).toEqual([expect.stringContaining("not sorted")])
    expect(judge({ arriving: { "a.test.ts": "T-P6-1" } })).toEqual([expect.stringContaining("twice")])
    expect(judge({ endToEnd: { "d-end-to-end.test.ts": " " } })).toEqual([expect.stringContaining("without a reason")])
    expect(judge({ endToEnd: { "m.test.ts": "its subject" } }, ["a.test.ts", "b.test.ts", "m.test.ts"])).toEqual([expect.stringContaining("without `end-to-end` in its name")])
  })

  it("follows an import through helpers, directories and the package name, and stops at a cycle", () => {
    const files: Readonly<Record<string, string>> = {
      "t/direct.ts": `import { x } from "../packages/front/src/extract.ts"`,
      "t/dynamic.ts": "const m = await import(`file://${root}/packages/front/src/extract.ts`)",
      "t/named.ts": `import type { X } from "@ts-lean/front"`,
      "t/helper.ts": `export * from "./direct.ts"`,
      "t/deep.ts": `import "./dir"`,
      "t/dir/index.ts": `import "../helper"`,
      "t/none.ts": `import "./cycle.ts"\nimport "effect"\nconst path = "packages/front/src/extract.ts"`,
      "t/cycle.ts": `import "./none.ts"`,
    }
    const of = (name: string) => reachesFront(`t/${name}.ts`, (file) => files[file]) !== undefined
    expect(Object.fromEntries(["direct", "dynamic", "named", "helper", "deep", "none"].map((name) => [name, of(name)]))).toEqual({ direct: true, dynamic: true, runs: false, named: true, helper: true, deep: true, none: false })
  })
})

/** The tests of the CLI and the DRT that load the front end, with the reason. A test that only needs the TSIR of a program
 * does not belong here: {@link HOW}. */
const KEEP_FRONT: Readonly<Record<string, string>> = {
  "packages/cli/test/drt-module-form.test.ts": "its subject is the way of the front end's `notEs` through the manifest to the report of `ts-lean drt`; a recording holds the modules and not that key",
  "packages/cli/test/ended-checker.test.ts": "its subject is what the commands say when the TypeScript process of the extraction was ended",
  "packages/cli/test/extract-internal-error.test.ts": "its subject is `ts-lean extract`: what the command writes and says when the extraction fails",
  "packages/cli/test/project-outside-root.test.ts": "its subject is what the CLI's door and `ts-lean extract` say about a project the loader refuses",
  "packages/cli/test/reliance-id-collision.test.ts": "to move: T-P6-293 was changing it when the others moved (T-P6-370)",
  "packages/cli/test/scale-bound.test.ts": "its subject is the loader's bound on nesting, found by search over programs of any depth",
  "packages/cli/test/score-definition.test.ts": "its subject is which class members the front end lists for the score, from the TypeScript through the manifest to the count",
  "packages/cli/test/unread-annotations.test.ts": "its subject is what `ts-lean verify` says of an annotation that the front end does not read",
  "packages/cli/test/verify-shipped-build.test.ts": "its rows run the whole of `ts-lean verify`, from TypeScript to the verdict; those in this process, on the corpus, share one extraction, which has to pass for a refusal to be that of a compiled file, and a recording has no schema domains",
  "packages/drt/test/schema.test.ts": "its subject is the front end's `schemaInputDomains`, which reads an opened project and is in no TSIR document",
}

/** The CLI's door: it loads the front end when it is called, so a test that imports it, itself or through a helper of the
 * tests, runs the front end. The commands import it too, and a test of their reports calls none that extracts. */
const DOOR = /\b(?:from|import)\s*\(?\s*["'`][^"'`\n]*\/pipeline\/extract\.ts["'`]/g

/** `text` of `file` with the imports that load nothing taken out: those of types, and in the source of a package an
 * `await import(…)`, which loads when it is reached. In a test it counts, and so does the door, as the front end itself. */
const loading = (file: string, text: string): string => {
  const values = text.replace(/\b(?:import|export)\s+type\b[^;"'`]*?\bfrom\s*["'][^"'\n]+["']/g, "")
  return /^packages\/[^/]+\/src\//.test(file) ? values.replace(/\bawait\s+import\(\s*["'][^"'\n]+["']\s*\)/g, "") : values.replace(DOOR, `from "@ts-lean/front"`)
}

/** Does the test `file` load the front end, or call the CLI's door to it? */
const loadsFront = (file: string, read: (file: string) => string | undefined): boolean =>
  reachesFront(file, (at) => { const own = read(at); return own === undefined ? undefined : loading(at, own) }) !== undefined

describe("the tests of the CLI and the DRT leave the front end (T-P6-370)", () => {
  it("only the listed files load it, and each of them does", () => {
    const loads = globSync(["packages/cli/test/**/*.test.ts", "packages/drt/test/**/*.test.ts"]).filter((file) => loadsFront(file, readRepository)).sort()
    expect(loads, `a test that needs the TSIR of a program: ${HOW}`).toEqual(Object.keys(KEEP_FRONT))
  })

  it("sees a value import, the door, and a dynamic import in a test, and no import that loads nothing", () => {
    const files: Readonly<Record<string, string>> = {
      "packages/cli/src/pipeline/extract.ts": `import type { X } from "@ts-lean/front"\nexport const door = async () => (await import("@ts-lean/front")).x`,
      "packages/cli/src/reads-only.ts": `import { door } from "./pipeline/extract.ts"`,
      "packages/cli/src/eager.ts": `import {\n  x,\n} from "@ts-lean/front"`,
      "packages/cli/test/report.ts": `import { report } from "../src/reads-only.ts"\nimport type { Y } from "../../front/src/extract.ts"`,
      "packages/cli/test/eager.ts": `import type { Y } from "../src/reads-only.ts"\nimport { x } from "../src/eager.ts"`,
      "packages/cli/test/door.ts": `import { door } from "../src/pipeline/extract.ts"`,
      "packages/cli/test/support/project.ts": `export { door } from "../../src/pipeline/extract.ts"`,
      "packages/cli/test/door-through-helper.ts": `import { door } from "./support/project.ts"`,
      "packages/cli/test/direct.ts": `import { x } from "../../front/src/extract.ts"`,
      "packages/front/src/compiler-runs.ts": `import { optionsThatAre } from "./compiler-options.ts"`,
      "packages/cli/src/runs.ts": `import { compilerRun } from "@ts-lean/front/compiler-runs.ts"`,
      "packages/cli/test/runs.ts": `import { runs } from "../src/runs.ts"`,
      "packages/cli/test/dynamic.ts": `const { x } = await import("../../front/src/extract.ts")`,
    }
    const of = (name: string): boolean => loadsFront(`packages/cli/test/${name}.ts`, (file) => files[file])
    expect(Object.fromEntries(["report", "eager", "door", "door-through-helper", "direct", "dynamic", "runs"].map((name) => [name, of(name)]))).toEqual({ report: false, eager: true, door: true, "door-through-helper": true, direct: true, dynamic: true, runs: false })
  })
})
