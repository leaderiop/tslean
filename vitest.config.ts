import { gherkinTags, gherkinWatchTriggers } from "@effect-cucumber/vitest"
import path from "node:path"
import { configDefaults, defineConfig } from "vitest/config"
import type { TestSequencer, TestSpecification, Vitest } from "vitest/node"
import { checkProfile, excludedTests } from "./scripts/lib/check-profile.mjs"
import { STRESS_TESTS } from "./scripts/lib/stress-lane.mjs"

/**
 * Four vitest projects (T-TRK-02). The split is by what a test file does to
 * the machine, not by how long it takes:
 *
 * - gherkin  : features/**\/*.steps.test.ts, exactly the old settings (serial files).
 * - spawning : the explicit list below: files that start child processes (lake,
 *              lean, the CLI, tsl-oracle) directly or through a relative import
 *              (e.g. packages/translate/test/support/lean-probe.ts). Limited concurrency.
 * - stress   : the sweep, panic and scale files, `STRESS_TESTS` of scripts/lib/stress-lane.mjs (T-P6-376). They run in the same
 *              pool and with the same settings as the unit files; the project only gives them a name, so that the suite
 *              of the pre-merge gate can run without them (`--project=!stress`) and they alone (`--project=stress`).
 *              A run that names no project, a full check above all, runs every one of them.
 * - unit     : every other test file (the Lean-free ones). A new Lean-free file needs no edit here.
 *              Named `unit`, not `pure`, on purpose: vitest runs the projects of one group in NAME
 *              order, and the spawning files (verify.test.ts alone is ~200 s) must start first so
 *              the unit files fill the idle workers beside them (285 s instead of 305 s, T-TRK-02).
 *
 * tests/vitest-projects.test.ts keeps the list honest: every listed file exists,
 * every test file is in exactly one project, and a file outside the list that
 * reaches a child-process API must be added to the list.
 *
 * `isolate: false` is kept everywhere. Scenario isolation comes from WorldLive (fresh Ref per Scenario), not from
 * vitest module isolation (qadi measured this shape at 8s -> 1.1s).
 *
 * `pool: "forks"`: each worker is a process of its own (T-P6-564). As threads all workers share the memory of one process, 4.3 GB
 * in a full check. To start a child copies the page tables of all of it, 0.45 s in place of 0.03 s, and every other worker stands
 * still meanwhile. In a process `process.env.TZ` and `process.exitCode` are the worker's own and hold for its next files: take them
 * back. Its stack is a quarter of a thread's, as large as that of the command line.
 */
export const TEST_INCLUDE = ["features/**/*.steps.test.ts", "tests/**/*.test.ts", "packages/*/test/**/*.test.ts"]
export const GHERKIN_INCLUDE = ["features/**/*.steps.test.ts"]

export const SPAWNING_TESTS = [
  "packages/cli/test/a-defect-is-loud.test.ts",
  "packages/cli/test/analyze-bigint.test.ts",
  "packages/cli/test/analyze-lean-replay.test.ts",
  "packages/cli/test/analyze-type-valid.test.ts",
  "packages/cli/test/clock-reads.test.ts",
  "packages/cli/test/analyze.test.ts",
  "packages/cli/test/axiom-audit.test.ts",
  "packages/cli/test/cast-assumption-report.test.ts",
  "packages/cli/test/claims.test.ts",
  "packages/cli/test/compiled-fixpoint.test.ts",
  "packages/cli/test/counted-assumption-owner.test.ts",
  "packages/cli/test/cross-module-ref.test.ts",
  "packages/cli/test/drt-class-type-positions.test.ts",
  "packages/cli/test/drt-class-heritage.test.ts",
  "packages/cli/test/drt-types-of-a-module-cycle.test.ts",
  "packages/cli/test/drt-blind-spots.test.ts",
  "packages/cli/test/drt-class-member-kinds.test.ts",
  "packages/cli/test/drt-derived-field-names.test.ts",
  "packages/cli/test/drt-gate.test.ts",
  "packages/cli/test/drt-nothing-compared.test.ts",
  "packages/cli/test/drt-generic-type-declarations.test.ts",
  "packages/cli/test/drt-literal-tag-unions.test.ts",
  "packages/cli/test/drt-thrown-constants.test.ts",
  "packages/cli/test/drt-thrown-dictionary.test.ts",
  "packages/cli/test/drt-variant-shape-collision.test.ts",
  "packages/cli/test/drt-tag-of-an-encoded-variant.test.ts",
  "packages/cli/test/drt-post-state.test.ts",
  "packages/cli/test/drt-primitive-unions.test.ts",
  "packages/cli/test/drt-local-time.test.ts",
  "packages/cli/test/drt-zones.test.ts",
  "packages/cli/test/drt-dropped-void.test.ts",
  "packages/cli/test/drt-record-wider-value-plain.test.ts",
  "packages/cli/test/drt-record-member-union.test.ts",
  "packages/cli/test/drt-exact-optional-field.test.ts",
  "packages/cli/test/drt.test.ts",
  "packages/cli/test/effect-gate-corpus.test.ts",
  "packages/cli/test/effect-oracle-drt.test.ts",
  "packages/cli/test/effect-oracle-port-data.test.ts",
  "packages/cli/test/ended-checker.test.ts",
  "packages/cli/test/unread-annotations.test.ts",
  "packages/cli/test/extract-crash-freedom.test.ts",
  "packages/cli/test/extract.test.ts",
  "packages/cli/test/function-input-register.test.ts",
  "packages/cli/test/helper-ends.test.ts",
  "packages/cli/test/lean-audit.test.ts",
  "packages/cli/test/lean-scenarios.test.ts",
  "packages/cli/test/lean-toolchain.test.ts",
  "packages/cli/test/library-takes-no-part-cli.test.ts",
  "packages/cli/test/library-takes-no-part.test.ts",
  "packages/cli/test/locate-quoted-name.test.ts",
  "packages/cli/test/missing-lean-import.test.ts",
  "packages/cli/test/main.test.ts",
  "packages/cli/test/model-stops-join.test.ts",
  "packages/cli/test/model-stops.test.ts",
  "packages/cli/test/module-isolation.test.ts",
  "packages/cli/test/oracle-build.test.ts",
  "packages/cli/test/pipeline.test.ts",
  "packages/cli/test/proven-limits.test.ts",
  "packages/cli/test/reliance-id-collision.test.ts",
  "packages/cli/test/replay-target.test.ts",
  "packages/cli/test/report.test.ts",
  "packages/cli/test/report-size.test.ts",
  "packages/cli/test/report-wide.test.ts",
  "packages/cli/test/schema-domain-report.test.ts",
  "packages/cli/test/statement-assumptions.test.ts",
  "packages/cli/test/string-or-date-union.test.ts",
  "packages/cli/test/verify.test.ts",
  "packages/cli/test/verdict.test.ts",
  "packages/cli/test/kept-library.test.ts",
  "packages/cli/test/lean-wall-reach.test.ts",
  "packages/cli/test/lean-wall.test.ts",
  "packages/cli/test/theorem-notes-on-screen.test.ts",
  "packages/cli/test/verify-interrupt.test.ts",
  "packages/cli/test/gave-up.test.ts",
  "packages/cli/test/verify-project.test.ts",
  "packages/cli/test/verify-matcher-deps.test.ts",
  "packages/cli/test/verify-shipped-build.test.ts",
  "packages/drt/test/arbitrary.test.ts",
  "packages/drt/test/blind-spots.test.ts",
  "packages/drt/test/compare.test.ts",
  "packages/drt/test/clock-reads.test.ts",
  "packages/drt/test/compile-cache.test.ts",
  "packages/drt/test/date-zones.test.ts",
  "packages/drt/test/deep-values.test.ts",
  "packages/drt/test/dropped-void-values.test.ts",
  "packages/drt/test/effect-gate.test.ts",
  "packages/drt/test/effect-oracle-port-data.test.ts",
  "packages/drt/test/endless-cases.test.ts",
  "packages/drt/test/left-threads.test.ts",
  "packages/drt/test/error-throws.test.ts",
  "packages/drt/test/helper-ends.test.ts",
  "packages/drt/test/instance-walk.test.ts",
  "packages/drt/test/mutation.test.ts",
  "packages/drt/test/plain-object-record-parts.test.ts",
  "packages/drt/test/probe.test.ts",
  "packages/drt/test/record-class-instances.test.ts",
  "packages/drt/test/record-wider-value-plain.test.ts",
  "packages/drt/test/rest-params.test.ts",
  "packages/drt/test/run.test.ts",
  "packages/drt/test/schema-gate.test.ts",
  "packages/drt/test/smoke.test.ts",
  "packages/drt/test/unknown-carrier.test.ts",
  "packages/drt/test/starved-worker.test.ts",
  "packages/drt/test/tag-of-an-encoded-variant.test.ts",
  "packages/drt/test/worker-isolation.test.ts",
  "packages/drt/test/zone-window.test.ts",
  "packages/front/test/computed-key-of-a-class.test.ts",
  "packages/smt/test/solver-memory.test.ts",
  "packages/front/test/import-cycles.test.ts",
  "packages/front/test/module-state-package.test.ts",
  "packages/front/test/node-modules-that-run-code.test.ts",
  "packages/front/test/function-through-a-key.test.ts",
  "packages/front/test/keys-that-a-caller-decides.test.ts",
  "packages/front/test/text-makers.test.ts",
  "packages/front/test/keyed-reads-of-the-project.test.ts",
  "packages/front/test/values-of-a-package.test.ts",
  "packages/front/test/type-predicates-named.test.ts",
  "packages/front/test/types-that-lie.test.ts",
  "packages/front/test/shown-value.test.ts",
  "packages/front/test/adapter-effect.test.ts",
  "packages/front/test/ownership-realm.test.ts",
  "packages/front/test/overloaded-declaration.test.ts",
  "packages/front/test/specs-wiring.test.ts",
  "packages/front/test/compiler-options.test.ts",
  "packages/front/test/linked-files.test.ts",
  "packages/front/test/imported-files.test.ts",
  "packages/front/test/node-file.test.ts",
  "packages/front/test/script-files.test.ts",
  "packages/front/test/files-of-the-program.test.ts",
  "packages/translate/test/absence-routes.test.ts",
  "packages/translate/test/alias-groups.test.ts",
  "packages/translate/test/array-index-callbacks.test.ts",
  "packages/translate/test/at-call.test.ts",
  "packages/translate/test/array-sort.test.ts",
  "packages/translate/test/array-to-sorted.test.ts",
  "packages/translate/test/backward-mode.test.ts",
  "packages/translate/test/binder-of-a-number-field.test.ts",
  "packages/translate/test/block-lambda.test.ts",
  "packages/translate/test/built-ins-that-cannot-throw.test.ts",
  "packages/translate/test/hidden-arguments-end-to-end.test.ts",
  "packages/translate/test/index-of-a-literal-text.test.ts",
  "packages/translate/test/last-switch-clause.test.ts",
  "packages/translate/test/comments-and-checker-panic.test.ts",
  "packages/translate/test/literal-alias-text.test.ts",
  "packages/translate/test/math-computed-member.test.ts",
  "packages/translate/test/loose-equality-same-type.test.ts",
  "packages/translate/test/negated-option-in-union-test.test.ts",
  "packages/translate/test/nil-key-at-open-union.test.ts",
  "packages/translate/test/marked-optional-at-open-union.test.ts",
  "packages/translate/test/nilable-operand-of-or.test.ts",
  "packages/translate/test/reads-across-foreign-code.test.ts",
  "packages/translate/test/untyped-chain-in-nullish.test.ts",
  "packages/translate/test/operations.test.ts",
  "packages/translate/test/optional-chain-in-union-test.test.ts",
  "packages/translate/test/function-value-in-place.test.ts",
  "packages/translate/test/open-function-types.test.ts",
  "packages/translate/test/function-stored-in-a-written-list.test.ts",
  "packages/translate/test/shadowed-unknown-narrowing.test.ts",
  "packages/translate/test/record-member-codec.test.ts",
  "packages/translate/test/record-narrowing-once.test.ts",
  "packages/translate/test/record-plain-map-reads.test.ts",
  "packages/translate/test/object-entries-records.test.ts",
  "packages/translate/test/constant-alias-name.test.ts",
  "packages/translate/test/container-reads.test.ts",
  "packages/translate/test/fresh-container-targets.test.ts",
  "packages/translate/test/callback-recursion.test.ts",
  "packages/translate/test/callback-signatures.test.ts",
  "packages/translate/test/capture-read.test.ts",
  "packages/translate/test/callee-option-unwrap.test.ts",
  "packages/translate/test/omitted-optional-argument.test.ts",
  "packages/translate/test/omitted-undefined-argument.test.ts",
  "packages/translate/test/default-parameter-values.test.ts",
  "packages/translate/test/null-and-undefined-option.test.ts",
  "packages/translate/test/result-annotated-variant.test.ts",
  "packages/translate/test/field-named-union.test.ts",
  "packages/translate/test/generic-nil-alias.test.ts",
  "packages/translate/test/nilable-union-alias.test.ts",
  "packages/translate/test/nilable-union-conditional.test.ts",
  "packages/translate/test/cast-option-unwrap.test.ts",
  "packages/translate/test/checker-string-fidelity.test.ts",
  "packages/translate/test/class-heritage.test.ts",
  "packages/translate/test/class-member-kinds.test.ts",
  "packages/translate/test/generic-held-through-a-union.test.ts",
  "packages/translate/test/generic-type-declarations.test.ts",
  "packages/translate/test/collection-constructors.test.ts",
  "packages/translate/test/collection-constructors-annotated.test.ts",
  "packages/translate/test/empty-array-local.test.ts",
  "packages/translate/test/flatmap-result.test.ts",
  "packages/translate/test/lambda-result-exactness.test.ts",
  "packages/translate/test/constant-calls-function.test.ts",
  "packages/translate/test/constant-false-tag-cast.test.ts",
  "packages/translate/test/constant-from-plain-object.test.ts",
  "packages/translate/test/constant-undefined-field.test.ts",
  "packages/translate/test/constant-held-function-call.test.ts",
  "packages/translate/test/constant-holding-a-declared-thrower.test.ts",
  "packages/translate/test/optional-constant-of-an-arrow.test.ts",
  "packages/translate/test/constant-initialiser-16.test.ts",
  "packages/translate/test/constant-initialiser-17.test.ts",
  "packages/translate/test/constant-record-lambda-field.test.ts",
  "packages/translate/test/constant-names-function.test.ts",
  "packages/translate/test/constant-depth.test.ts",
  "packages/translate/test/constant-kernel-budget.test.ts",
  "packages/translate/test/concatenation-of-many-parts.test.ts",
  "packages/translate/test/constant-long-text.test.ts",
  "packages/translate/test/cross-module-ref.test.ts",
  "packages/translate/test/derived-instance-names.test.ts",
  "packages/translate/test/derived-field-names.test.ts",
  "packages/translate/test/destructuring-declarations.test.ts",
  "packages/translate/test/destructuring-defaults.test.ts",
  "packages/translate/test/annotated-pattern.test.ts",
  "packages/translate/test/destructuring-parameters.test.ts",
  "packages/translate/test/frac-search.test.ts",
  "packages/translate/test/fresh-shapes.test.ts",
  "packages/translate/test/function-expando-properties.test.ts",
  "packages/translate/test/flow-conversions.test.ts",
  "packages/translate/test/flag-dependent-types.test.ts",
  "packages/translate/test/effect-callback-parameter.test.ts",
  "packages/translate/test/effect-gen-emission.test.ts",
  "packages/translate/test/effect-type-alias.test.ts",
  "packages/translate/test/gen-type-arguments.test.ts",
  "packages/translate/test/index-eval-order.test.ts",
  "packages/translate/test/index-semantics.test.ts",
  "packages/translate/test/lean-probe-cache.test.ts",
  "packages/translate/test/lean-reserved-names.test.ts",
  "packages/translate/test/expression-chain-depth.test.ts",
  "packages/translate/test/exponentiation.test.ts",
  "packages/translate/test/facade.test.ts",
  "packages/translate/test/es-global-functions.test.ts",
  "packages/translate/test/error-constructors.test.ts",
  "packages/translate/test/date-intl-model.test.ts",
  "packages/translate/test/clock-reads.test.ts",
  "packages/translate/test/date-local-time.test.ts",
  "packages/translate/test/date-string-parse.test.ts",
  "packages/translate/test/date-objects.test.ts",
  "packages/translate/test/date-setters-local.test.ts",
  "packages/translate/test/call-result-provenance.test.ts",
  "packages/translate/test/unary-plus.test.ts",
  "packages/translate/test/uncalled-local-function.test.ts",
  "packages/translate/test/unchecked-index-names.test.ts",
  "packages/translate/test/unchecked-index-uses.test.ts",
  "packages/translate/test/library-callback-flows.test.ts",
  "packages/translate/test/libconst-rows.test.ts",
  "packages/translate/test/literal-node-text.test.ts",
  "packages/translate/test/literal-tag-unions.test.ts",
  "packages/translate/test/literal-union-keyed-record-access.test.ts",
  "packages/translate/test/long-function-body.test.ts",
  "packages/translate/test/local-builder-rebinding.test.ts",
  "packages/translate/test/splice-rebinding.test.ts",
  "packages/translate/test/lambda-builders.test.ts",
  "packages/translate/test/lambda-builders-parity-end-to-end.test.ts",
  "packages/translate/test/local-types-scope.test.ts",
  "packages/translate/test/lone-surrogate-literals.test.ts",
  "packages/translate/test/loops.test.ts",
  "packages/translate/test/loud-emission-failures.test.ts",
  "packages/translate/test/map-get-interpreted.test.ts",
  "packages/translate/test/map-size-write-back.test.ts",
  "packages/translate/test/mixed-logical-condition.test.ts",
  "packages/translate/test/module-state-doubt.test.ts",
  "packages/translate/test/module-statements.test.ts",
  "packages/translate/test/mono-defaults.test.ts",
  "packages/translate/test/name-capture.test.ts",
  "packages/translate/test/name-collision.test.ts",
  "packages/translate/test/narrow-translator-refusals.test.ts",
  "packages/translate/test/narrowed-constant.test.ts",
  "packages/translate/test/typeof-of-narrowed-option.test.ts",
  "packages/translate/test/claimed-nil-constant.test.ts",
  "packages/translate/test/narrowed-nilable-variant.test.ts",
  "packages/translate/test/narrowed-to-nil.test.ts",
  "packages/translate/test/tested-claimed-nil.test.ts",
  "packages/translate/test/array-claimed-nils.test.ts",
  "packages/translate/test/field-added-by-predicate.test.ts",
  "packages/translate/test/predicate-over-a-present-undefined.test.ts",
  "packages/translate/test/record-claimed-as-text.test.ts",
  "packages/translate/test/port-operation-argument.test.ts",
  "packages/translate/test/narrowed-to-some-variants.test.ts",
  "packages/translate/test/accepted-then-rejected.test.ts",
  "packages/translate/test/variant-in-map.test.ts",
  "packages/translate/test/literal-at-a-record.test.ts",
  "packages/translate/test/variant-in-tuple.test.ts",
  "packages/translate/test/narrowing-filters.test.ts",
  "packages/translate/test/narrowing-find.test.ts",
  "packages/translate/test/nested-option.test.ts",
  "packages/translate/test/never-nil-comparison.test.ts",
  "packages/translate/test/nilable-assertions.test.ts",
  "packages/translate/test/nilable-chain-calls.test.ts",
  "packages/translate/test/nilable-chain-tag.test.ts",
  "packages/translate/test/external-lossy-arguments.test.ts",
  "packages/translate/test/nilable-externals.test.ts",
  "packages/translate/test/nilable-local-writes.test.ts",
  "packages/translate/test/null-undef.test.ts",
  "packages/translate/test/nullish-binder.test.ts",
  "packages/translate/test/nullish-non-option-left.test.ts",
  "packages/translate/test/number-literal-unions.test.ts",
  "packages/translate/test/opaque-entries.test.ts",
  "packages/translate/test/option-eq.test.ts",
  "packages/translate/test/option-truthiness-if.test.ts",
  "packages/translate/test/nonnull-in-chain-values.test.ts",
  "packages/translate/test/optional-chain-calls.test.ts",
  "packages/translate/test/optional-chain-tag.test.ts",
  "packages/translate/test/optional-length.test.ts",
  "packages/translate/test/optional-element-both-nils.test.ts",
  "packages/translate/test/optional-list-of-unknown.test.ts",
  "packages/translate/test/unknown-field-by-key.test.ts",
  "packages/translate/test/library-member-by-key.test.ts",
  "packages/translate/test/reads-of-an-absent-tuple.test.ts",
  "packages/translate/test/unknown-field-by-union-key.test.ts",
  "packages/translate/test/element-of-narrowed-unknown.test.ts",
  "packages/translate/test/effect-data-channel.test.ts",
  "packages/translate/test/effect-oracle.test.ts",
  "packages/translate/test/oracle-post-state.test.ts",
  "packages/translate/test/oracle-process.test.ts",
  "packages/translate/test/oracle.test.ts",
  "packages/translate/test/oracle-native.test.ts",
  "packages/translate/test/permission-provenance.test.ts",
  "packages/translate/test/primitive-or-record-union.test.ts",
  "packages/translate/test/literal-or-record-union.test.ts",
  "packages/translate/test/untagged-presence-test.test.ts",
  "packages/translate/test/untagged-record-union.test.ts",
  "packages/translate/test/primitive-unions.test.ts",
  "packages/translate/test/program.test.ts",
  "packages/translate/test/record-fn-field-error-type.test.ts",
  "packages/translate/test/record-identity.test.ts",
  "packages/translate/test/recursive.test.ts",
  "packages/translate/test/reflection-on-const-object-literals.test.ts",
  "packages/translate/test/refused-owner.test.ts",
  "packages/translate/test/regex-literal.test.ts",
  "packages/translate/test/regex-match-all.test.ts",
  "packages/translate/test/regex-match.test.ts",
  "packages/translate/test/rejected.test.ts",
  "packages/translate/test/rest-params.test.ts",
  "packages/translate/test/schema-nested-record.test.ts",
  "packages/translate/test/alias-variant-order.test.ts",
  "packages/translate/test/field-name-capture.test.ts",
  "packages/translate/test/present-by-claimed-intersection.test.ts",
  "packages/translate/test/synthesized-names.test.ts",
  "packages/translate/test/schema-tagged-struct.test.ts",
  "packages/translate/test/set-has.test.ts",
  "packages/translate/test/overloaded-functions.test.ts",
  "packages/translate/test/overload-implementations.test.ts",
  "packages/translate/test/shadowing.test.ts",
  "packages/translate/test/shared-member-variants.test.ts",
  "packages/translate/test/large-types.test.ts",
  "packages/translate/test/shared-types.test.ts",
  "packages/translate/test/shapes.test.ts",
  "packages/translate/test/spread-merge-optional.test.ts",
  "packages/translate/test/spread-merge.test.ts",
  "packages/translate/test/spread-with-an-empty-array.test.ts",
  "packages/translate/test/string-includes.test.ts",
  "packages/translate/test/string-trim.test.ts",
  "packages/translate/test/string-or-array-unions.test.ts",
  "packages/translate/test/string-or-date-union.test.ts",
  "packages/translate/test/string-relational-comparison.test.ts",
  "packages/translate/test/switch-default-only.test.ts",
  "packages/translate/test/throw-values.test.ts",
  "packages/translate/test/thrown-dictionary.test.ts",
  "packages/translate/test/translation.test.ts",
  "packages/translate/test/tuples.test.ts",
  "packages/translate/test/truthiness.test.ts",
  "packages/translate/test/union-helper-names.test.ts",
  "packages/translate/test/union-tag-binder.test.ts",
  "packages/translate/test/union-narrowing-paths.test.ts",
  "packages/translate/test/union-logical-if-decidable.test.ts",
  "packages/translate/test/union-value-binding-type.test.ts",
  "packages/translate/test/unsound-programs.test.ts",
  "packages/translate/test/false-theorems.test.ts",
  "packages/translate/test/variant-cast.test.ts",
  "packages/translate/test/variant-shape-collision.test.ts",
  "packages/translate/test/predicate-intersection-narrowing.test.ts",
  "packages/translate/test/truthiness-of-narrowed-unions.test.ts",
  "packages/translate/test/value-of-narrowed-unions.test.ts",
  "packages/translate/test/value-printer.test.ts",
  "packages/translate/test/present-index-narrowing.test.ts",
  "packages/translate/test/index-variant-narrowing.test.ts",
  "packages/translate/test/tag-of-a-claimed-variant.test.ts",
  "packages/translate/test/claimed-tags-once.test.ts",
  "packages/translate/test/many-conditional-spreads.test.ts",
  "packages/translate/test/every-test-is-a-boolean.test.ts",
  "packages/translate/test/contradicting-constants.test.ts",
  "packages/translate/test/random-recursion.test.ts",
  "packages/translate/test/recursive-function-given-to-another.test.ts",
  "packages/translate/test/recursive-function-through-a-constant.test.ts",
  "packages/translate/test/local-named-rec.test.ts",
  "packages/translate/test/json-parse-of-a-tag.test.ts",
  "packages/translate/test/kept-functions.test.ts",
  "packages/translate/test/unknown-prototype.test.ts",
  "packages/translate/test/text-cast-to-a-tag.test.ts",
  "packages/translate/test/optional-tag-is-no-variant.test.ts",
  "packages/translate/test/tag-test-of-another-discriminant.test.ts",
  "packages/translate/test/present-index-optional-binding.test.ts",
  "packages/translate/test/void-discards-option-void.test.ts",
  "packages/translate/test/zero-arg-call.test.ts",
  "packages/translate/test/unknown-element-names.test.ts",
  "packages/translate/test/unnamed-union-across-modules.test.ts",
  "packages/translate/test/member-of-an-undeclared-union.test.ts",
  "packages/translate/test/subset-of-a-named-union.test.ts",
  "packages/translate/test/tag-of-the-target.test.ts",
  "packages/translate/test/constants-of-a-type.test.ts",
  "packages/translate/test/spread-of-a-variant.test.ts",
  "packages/translate/test/callback-built-list.test.ts",
  "packages/translate/test/restricted-on-return.test.ts",
  "packages/translate/test/recursive-type-of-another-module.test.ts",
  "packages/translate/test/types-of-a-module-cycle.test.ts",
  "packages/translate/test/object-in-a-constraint.test.ts",
  "packages/translate/test/empty-list-as-an-argument.test.ts",
  "packages/translate/test/operand-of-a-spread.test.ts",
  "packages/translate/test/map-of-converted-values.test.ts",
  "packages/translate/test/empty-list-at-a-union.test.ts",
  "packages/translate/test/empty-list-below-an-operator.test.ts",
  "packages/translate/test/intersection-narrows-a-field.test.ts",
  "packages/translate/test/literal-at-a-union.test.ts",
  "packages/translate/test/unknown-elements-in-constants.test.ts",
  "packages/translate/test/typeof-value-in-constants.test.ts",
  "packages/translate/test/unknown-tuple-member-narrowing.test.ts",
  "packages/translate/test/unknown-element-after-nil-test.test.ts",
  "packages/translate/test/named-unknown-list.test.ts",
  "packages/translate/test/unknown-inside-literals.test.ts",
  "packages/translate/test/unchecked-element-as-unknown.test.ts",
  "packages/translate/test/unknown-element-nil-test.test.ts",
  "packages/translate/test/taken-nilable-elements.test.ts",
  "packages/translate/test/undefined-initialised-local.test.ts",
  "packages/translate/test/nil-container-local.test.ts",
  "packages/translate/test/literal-keyed-collections.test.ts",
  "packages/translate/test/literal-keyed-lookups.test.ts",
  "packages/translate/test/literal-of-unknown-values.test.ts",
  "packages/translate/test/union-keyed-maps.test.ts",
  "packages/translate/test/void-element-reads.test.ts",
  "packages/translate/test/array-of-nils-into-unknown.test.ts",
  "packages/translate/test/container-of-a-claimed-record.test.ts",
  "packages/translate/test/claimed-element-types.test.ts",
  "packages/translate/test/claimed-module-function.test.ts",
  "packages/translate/test/claimed-rest-parameter.test.ts",
  "packages/translate/test/set-spread-beside-a-nil.test.ts",
  "packages/translate/test/throw-free-compared.test.ts",
  "packages/translate/test/unknown-inspection.test.ts",
  "packages/translate/test/unknown-holder-loop.test.ts",
  "packages/translate/test/unknown-constructor-match.test.ts",
  "packages/translate/test/unknown-codec.test.ts",
  "packages/translate/test/unknown-passthrough-params.test.ts",
  "packages/translate/test/unknown-record-entries.test.ts",
  "tests/affected-tests.test.ts",
  "tests/blocking-calls-guard.test.ts",
  "tests/compare-outputs.test.ts",
  "tests/census-generality-fresh.test.ts",
  "tests/census-generality.test.ts",
  "tests/check-extract-callers.test.ts",
  "tests/check-fixture-types.test.ts",
  "tests/check-lost-lines.test.ts",
  "tests/check-order.test.ts",
  "tests/check-plan.test.ts",
  "tests/check-slots.test.ts",
  "tests/hand-mutants.test.ts",
  "tests/gate-together.test.ts",
  "tests/gate-readers.test.ts",
  "tests/gate-together-made.test.ts",
  "tests/hand-mutants-answers.test.ts",
  "tests/hand-mutants-file.test.ts",
  "tests/gate.test.ts",
  "tests/gate-landed-before.test.ts",
  "tests/gate-main-moved.test.ts",
  "tests/gate-merge.test.ts",
  "tests/gate-table.test.ts",
  "tests/heavy-guards.test.ts",
  "tests/long-run-options.test.ts",
  "tests/heavy-queue.test.ts",
  "tests/memory-scope.test.ts",
  "tests/temporary-room.test.ts",
  "tests/load-flakes.test.ts",
  "tests/check-step-10-adapter.test.ts",
  "tests/check-step-10-plan-lint.test.ts",
  "tests/check-steps-empty.test.ts",
  "tests/check-steps-fail.test.ts",
  "tests/check-translate-imports.test.ts",
  "tests/ci-scope.test.ts",
  "tests/gates-on-the-repository.test.ts",
  "tests/contract-command.test.ts",
  "tests/differential/for-of-head.differential.test.ts",
  "tests/drt-mutation-post-state.test.ts",
  "tests/drt-mutation-real-runs.test.ts",
  "tests/drt-mutation-survivors.test.ts",
  "tests/drt-mutation-survivors-nightly-baseline.test.ts",
  "tests/drt-mutation-fresh.test.ts",
  "tests/drt-mutation-key.test.ts",
  "tests/drt-ceilings.test.ts",
  "tests/generality-proofs-step.test.ts",
  "tests/id-grammar-callers.test.ts",
  "tests/mutation-gate.test.ts",
  "tests/import-reader.test.ts",
  "tests/mutation-guard-census.test.ts",
  "tests/mutation-enumerate.test.ts",
  "tests/mutation-equivalents.test.ts",
  "tests/mutation-ledger.test.ts",
  "tests/mutation-incremental.test.ts",
  "tests/mutation-runner-calibration.test.ts",
  "tests/mutation-runner.test.ts",
  "tests/mutation-scope.test.ts",
  "tests/mutation-timeouts.test.ts",
  "tests/fetch-nightly-report.test.ts",
  "tests/lean-canary.test.ts",
  "tests/lean-files-are-built.test.ts",
  "tests/ts-canary-modules-guard.test.ts",
  "tests/ts-canary.test.ts",
  "tests/nightly-workflow.test.ts",
  "tests/pipe-11-drt-build.test.ts",
  "tests/pipe-11-lean-run.test.ts",
  "tests/pipe-12-lean-scripts.test.ts",
  "tests/qadi-snapshot.test.ts",
  "tests/record-tsir.test.ts",
  "tests/run-command.test.ts",
  "tests/recorded-tsir-faults.test.ts",
  "tests/recorded-tsir-fresh-1.test.ts",
  "tests/recorded-tsir-fresh-2.test.ts",
  "tests/recorded-tsir-fresh-3.test.ts",
  "tests/recorded-tsir-fresh-4.test.ts",
  "tests/recorded-tsir-shares.test.ts",
  "tests/run-check-known-failures.test.ts",
  "tests/run-check.test.ts",
  "tests/spec-changes.test.ts",
  "tests/spec-gate.test.ts",
  "tests/step-lanes.test.ts",
  "tests/step-record.test.ts",
  "tests/stryker-lean-skip.test.ts",
  "tests/test-record.test.ts",
  "tests/declared-inputs.test.ts",
  "tests/test-reuse.test.ts",
  "tests/test-reuse-answers.test.ts",
  "tests/test-reuse-changes.test.ts",
  "tests/test-reuse-commands.test.ts",
  "tests/kept-results.test.ts",
  "tests/with-main-lock.test.ts",
  "tests/last-words.test.ts",
  "tests/test-reuse-during.test.ts",
  "tests/test-reuse-modules.test.ts",
  "tests/suite-record.test.ts",
  "tests/test-time-budget.test.ts",
  "tests/tsl-census-e2e.test.ts",
  "tests/tsl-census-readonly.test.ts",
  "tests/v0-non-null-index-read.test.ts",
  "tests/worker-result.test.ts",
]

/**
 * T-P6-119: the files that take about a minute or more alone, longest first. They start first in their project, so none of them is
 * left running alone at the end. Vitest orders files by their last duration only when it has one for both, which a fresh worktree
 * (every merge train) does not; without it the larger SOURCE file goes first, and a sweep of a few lines would start last.
 */
export const LONGEST_FIRST: readonly string[] = [
  "packages/front/test/lower-panic-fixtures.test.ts",
  "packages/front/test/lower-panic-classes.test.ts",
  "packages/front/test/lower-panic-queries.test.ts",
  "packages/front/test/lower-panic.test.ts",
  "packages/cli/test/verify-project.test.ts",
  "packages/cli/test/gave-up.test.ts",
  "packages/translate/test/large-types.test.ts",
  "tests/recorded-tsir-fresh-1.test.ts",
  "tests/recorded-tsir-fresh-2.test.ts",
  "tests/recorded-tsir-fresh-3.test.ts",
  "tests/recorded-tsir-fresh-4.test.ts",
  "packages/translate/test/oracle-native.test.ts",
  "packages/translate/test/name-capture.test.ts",
]

/** `files` with those of `LONGEST_FIRST` at the head of their own project; the order of the projects and of the other files stands. */
export function longestFirst<File extends { readonly moduleId: string; readonly project: { readonly name: string } }>(files: readonly File[]): File[] {
  const rank = (file: File): number => {
    const at = LONGEST_FIRST.findIndex((name) => file.moduleId.endsWith(`/${name}`))
    return at < 0 ? LONGEST_FIRST.length : at
  }
  const projects = [...new Set(files.map((file) => file.project.name))]
  return projects.flatMap((name) => files.filter((file) => file.project.name === name).sort((a, b) => rank(a) - rank(b)))
}

/** Vitest's own order, then `longestFirst`. `vitest/node` is loaded only by a run: tests and scripts import this file for its lists. */
class LongestFirstSequencer implements TestSequencer {
  private readonly ctx: Vitest
  constructor(ctx: Vitest) {
    this.ctx = ctx
  }
  private async base(): Promise<TestSequencer> {
    const { BaseSequencer } = await import("vitest/node")
    return new BaseSequencer(this.ctx)
  }
  async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    return (await this.base()).shard(files)
  }
  async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return longestFirst(await (await this.base()).sort(files))
  }
}

const integerEnv = (name: string, fallback: number): number => {
  const raw = process.env[name]
  if (raw === undefined || raw === "") return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be an integer >= 1, got "${raw}"`)
  return value
}

/** TSL_VITEST_SERIAL=1: every project runs its files one at a time (the pre-T-TRK-02 behaviour), for order-dependence debugging. */
const serial = process.env.TSL_VITEST_SERIAL === "1"
/**
 * TSL_VITEST_WORKERS (unit project, and by default the spawning one): default 4, clamped to 4..16. A run admitted by the
 * heavy-run queue gets its share of the cores here (`capTestWorkers`, scripts/lib/check-slots.mjs).
 */
const unitWorkers = Math.min(16, Math.max(4, integerEnv("TSL_VITEST_WORKERS", 4)))
/**
 * TSL_VITEST_SPAWN_WORKERS (spawning project): default = the unit project's worker count.
 * Vitest forbids two projects with different maxWorkers in one group and runs groups one after the
 * other, so a lower value here makes the spawning files run BEFORE the unit ones with fewer workers
 * (measured in T-TRK-02 at load 9: 2 spawning workers = 425 s, one shared pool of 4 = 285 s).
 */
const spawnWorkers = integerEnv("TSL_VITEST_SPAWN_WORKERS", unitWorkers)

/** Project definitions as data, so the classification test can evaluate them without running vitest. */
export const PROJECT_DEFINITIONS = [
  { name: "spawning", include: [...SPAWNING_TESTS], exclude: [...configDefaults.exclude] },
  { name: "stress", include: [...STRESS_TESTS], exclude: [...configDefaults.exclude] },
  { name: "unit", include: TEST_INCLUDE.filter((glob) => !GHERKIN_INCLUDE.includes(glob)), exclude: [...configDefaults.exclude, ...SPAWNING_TESTS, ...STRESS_TESTS] },
  { name: "gherkin", include: GHERKIN_INCLUDE, exclude: [...configDefaults.exclude] },
] as const

/**
 * The ONE table of test and hook timeouts; every project reads its entry, none runs on vitest's 5000 ms default
 * (tests/vitest-projects.test.ts rule (e)). A timeout is a bound on a hang, not a way to hide a slow test.
 *
 * - spawning : files that start the CLI, lake or lean run beside 3 other workers on a shared machine: the 5 s default
 *              timed out two `extract.test.ts` tests at load 25-35 (T-TRK-02 round 2).
 * - stress   : as unit, where these files were until T-P6-376; the long tests among them set their own bound.
 * - unit     : the in-process suites (front end, translator, checker) are CPU-bound: a slow suite timed out three tests at
 *              load 42-50 (T-TRK-02 round 3; that file has since been deleted), so the bound stays at 30 s. Tests that
 *              start `lean` or the CLI are in the spawning project instead.
 * - gherkin  : T-TRK-06. Each Scenario that proves or extracts spawns `lean`, `tsgoparse` or the CLI. Measured warm in a
 *              serial project: 1 to 1.5 s per payment/extract Scenario at load 10-21, up to 3.8 s at load 24-32 with a
 *              second vitest project running beside it; two reviewer full-check runs saw 6.8 to 9.7 s (cold cache,
 *              load 7-22, not reproducible warm). 30 s is >3x the worst observed value, equal to the other projects,
 *              and still bounds a real hang. (ts_lean_verify.feature carries its own `@timeout-900000`: ~25-45 s per Scenario.)
 */
export const TIMEOUTS = {
  spawning: { testTimeout: 30_000, hookTimeout: 30_000 },
  stress: { testTimeout: 30_000, hookTimeout: 30_000 },
  unit: { testTimeout: 30_000, hookTimeout: 30_000 },
  gherkin: { testTimeout: 30_000, hookTimeout: 30_000 },
} as const satisfies Record<(typeof PROJECT_DEFINITIONS)[number]["name"], { readonly testTimeout: number; readonly hookTimeout: number }>

const workersOf = { spawning: spawnWorkers, stress: unitWorkers, unit: unitWorkers, gherkin: 1 } as const

/**
 * T-P4-22 (owner decision 2026-12-13, "do not run mutation tests on ci"): under the `ci` check profile
 * (scripts/lib/check-profile.mjs) every project also excludes the Stryker-launching test files (CI_EXCLUDED_TESTS);
 * under `local` nothing more is excluded. PROJECT_DEFINITIONS stays the classification the projects test checks.
 */
const profileExclude = excludedTests(checkProfile())

/** The setup of every test file (T-P6-464). */
const NO_DEFECTS = path.join(import.meta.dirname, "packages/translate/test/support/no-defects.ts")

export default defineConfig({
  test: {
    isolate: false,
    pool: "forks",
    sequence: { sequencer: LongestFirstSequencer },
    projects: PROJECT_DEFINITIONS.map((definition) => ({
      extends: true,
      test: {
        name: definition.name,
        include: [...definition.include],
        exclude: [...definition.exclude, ...profileExclude],
        // A test that meets an error of the translator (`TSL-E599`) and does not ask for it fails (T-P6-464).
        setupFiles: [NO_DEFECTS],
        // A test that compares nothing fails (T-P6-608): vitest counts each `expect` that is judged, and a row states what it found. Only the
        // scenarios are left out: their steps ask `node:assert`, which vitest does not count.
        expect: { requireAssertions: definition.name !== "gherkin" },
        fileParallelism: !serial && definition.name !== "gherkin",
        maxWorkers: serial ? 1 : workersOf[definition.name],
        // Every project reads its bounds from TIMEOUTS (tests/vitest-projects.test.ts rule (e) fails on a project without one).
        ...TIMEOUTS[definition.name],
        // Projects with different maxWorkers must not share a group; groups run one after the other.
        // spawning, stress and unit share group 0 (one pool of the same size) unless the worker count of the spawning files differs.
        sequence: { groupOrder: definition.name === "gherkin" ? 2 : definition.name !== "spawning" && spawnWorkers !== unitWorkers ? 1 : 0 },
        // gherkinTags declares every tag present in the feature files (including
        // the reserved @skip/@only), no manual entries, they would collide.
        ...(definition.name === "gherkin" ? { tags: [...gherkinTags("features/**/*.feature", { cwd: process.cwd() })] } : {}),
      },
    })),
  },
  plugins: [gherkinWatchTriggers("features/**/*.feature", { cwd: process.cwd() })],
})
