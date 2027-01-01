/**
 * What a file named in the table of the gate (./gate-rules.mjs) loads, and its row does not ask for (T-P6-838). Every other import of a named file is in the row.
 * tests/gate-imports-guard.test.ts is red for an import that is in neither, and for a line here that is not needed any more.
 */
const LIMIT = "it puts the running program into a group with a limit on its memory, and gives it nothing. When the kernel ends a process there for its memory, a run that would end with 0 does not: that can turn a green run red, and never a red one green"
const THROUGH_THE_CORPUS = "the row says it: the scenarios see the front end and the translator only through the committed corpus, which steps 72 and 74 compare with that source"
const DEFERRED = "it is part of the harness that the mutants change or of what that stands on, and until the development is done a change there asks for no mutants (D-21)"

/**
 * The row, who imports what, and why a change of that cannot move the result of the row or does not ask for it.
 * @type {readonly { row: string, from: string, to: readonly string[], why: string }[]}
 */
export const NOT_ASKED = [
  { row: "recorded-tsir", from: "scripts/record-tsir.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "recorded-tsir", from: "scripts/record-tsir.mjs", to: ["scripts/lib/check-slots.mjs"], why: "it only answers whether the run has a low weight, and by that the number of workers; a recording is the same with one" },
  { row: "outcomes", from: "scripts/gen-tsir-goldens.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "emission", from: "scripts/gen-loop-examples.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "throw-free", from: "scripts/throw-free.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "drt-mutation", from: "scripts/drt-mutation.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "lean-scenarios", from: "packages/cli/src/pipeline/target.ts", to: ["packages/translate/src/index.ts"], why: THROUGH_THE_CORPUS },
  { row: "lean-scenarios", from: "packages/cli/src/pipeline/translation.ts", to: ["packages/translate/src/index.ts"], why: THROUGH_THE_CORPUS },
  { row: "lean-scenarios", from: "packages/cli/src/pipeline/extract.ts", to: ["packages/front/src/index.ts"], why: THROUGH_THE_CORPUS },
  ...["step-record", "test-record", "record-key"].map((name) => ({
    row: "gate-readers", from: `scripts/lib/${name}.mjs`, to: ["packages/cli/src/lean/index.ts"],
    why: "only which Lean there is and whether its build is made from the sources, for the key of a record. The row reads what a test has opened, and a record with another key is measured again",
  })),
  { row: "support-readers", from: "packages/drt/test/unknown-lean.ts", to: ["packages/tsir/src/index.ts"], why: "the row runs the tests of other packages that use this helper. They are in packages/translate, and packages/tsir/src/ asks for its whole suite" },
  { row: "throw-free", from: "packages/front/src/lower/receiver-mutation.ts", to: ["packages/front/src/diagnostics.ts"], why: "the texts of TSL-E313 and TSL-E314: which function throws is decided before a refusal gets its words" },
  { row: "throw-free", from: "packages/front/src/lower/receiver-mutation.ts", to: ["packages/front/src/tsir-scope.ts"], why: "only `localSourceName`, the name of a local in the message of a refusal" },
  { row: "drt-mutation", from: "scripts/drt-mutation.mjs", to: ["packages/cli/src/commands/drt.ts"], why: DEFERRED },
  { row: "drt-mutation", from: "scripts/lib/drt-mutant-run.mjs", to: ["packages/cli/src/lean/index.ts", "packages/cli/src/pipeline/layout.ts", "packages/drt/src/report.ts"], why: DEFERRED },
  { row: "drt-mutation", from: "scripts/lib/drt-mutation-key.mjs", to: ["packages/cli/src/pipeline/layout.ts", "packages/tsir/src/goldens.ts"], why: DEFERRED },
  { row: "drt-mutation", from: "packages/cli/src/pipeline/drt-corpus.ts", to: ["packages/tsir/src/index.ts", "packages/drt/src/without-runner.ts", "packages/translate/src/index.ts", "packages/cli/src/lean/index.ts", ...["translation", "locate", "steps"].map((name) => `packages/cli/src/pipeline/${name}.ts`)], why: DEFERRED },
  { row: "drt-mutation", from: "scripts/lib/drt-goldens.mjs", to: ["packages/tsir/src/canonical.ts", "packages/tsir/src/goldens.ts"], why: DEFERRED },
  {
    row: "drt-mutation", from: "packages/cli/test/support/drt-post-state-program.ts",
    to: ["packages/drt/src/index.ts", "packages/translate/src/index.ts", "packages/cli/src/lean/index.ts", "packages/cli/src/corpus.ts", ...["translation", "oracle-build", "layout"].map((name) => `packages/cli/src/pipeline/${name}.ts`)],
    why: DEFERRED,
  },
]
