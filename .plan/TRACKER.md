# Tracker

> **Generated view.** The source of truth is each task's front matter (PROTOCOL §2). Regenerate with `node scripts/check-plan.mjs --write` once T-M0-12 lands; until then, update rows by hand in the same commit as the front-matter change.

## Summary

| Status | Count |
|---|---|
| `todo` | 82 |
| `claimed` | 6 |
| `in-progress` | 0 |
| `blocked` | 0 |
| `needs-human` | 0 |
| `review` | 0 |
| `done` | 270 |
| `dropped` | 4 |
| **total** | **362** |

Sizes: S = 138, M = 176, L = 48 (S ≤ ½ day · M 1–2 days · L 3–5 days of focused agent work).

## M0 — Stabilize & prepare

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-M0-00](phases/M0-stabilize/tasks/T-M0-00-human-kickoff.md) | Human kickoff: commit the plan, resolve H-1/H-2/H-8/H-9, pin qadi | process | S | ★ | — | H-2 | `done` | — |
| [T-M0-01](phases/M0-stabilize/tasks/T-M0-01-baseline-and-freeze.md) | Record the baseline (SHA, CCR mark, corpus, qadi SHA) | process | S | ★ | T-M0-00 |  | `done` | — |
| [T-M0-02](phases/M0-stabilize/tasks/T-M0-02-pin-toolchains.md) | Pin TypeScript, Node, record the Lean pin and the TypeScript patch policy | process | S |  | T-M0-01 | H-9 | `done` | — |
| [T-M0-03](phases/M0-stabilize/tasks/T-M0-03-license.md) | Add the repository LICENSE | process | S |  | T-M0-00 | H-1 | `done` | — |
| [T-M0-04](phases/M0-stabilize/tasks/T-M0-04-fixture-typecheck-gate.md) | Fixture type-validity gate (ratcheting baseline) | legacy | M |  | T-M0-02, T-M0-13 |  | `done` | — |
| [T-M0-05](phases/M0-stabilize/tasks/T-M0-05-fix-ill-typed-fixtures.md) | Make every fixture type-valid (empty the baseline) | legacy | L |  | T-M0-04 |  | `done` | codex-m0-05 |
| [T-M0-06](phases/M0-stabilize/tasks/T-M0-06-declare-number-assumption.md) | Declare the Nat number model as an explicit assumption | legacy | S |  | T-M0-01 |  | `done` | omp-proc-m0-06 |
| [T-M0-07](phases/M0-stabilize/tasks/T-M0-07-fix-utf16-sort.md) | Fix string sort order (UTF-16) in the legacy emitter | legacy | M |  | T-M0-01, T-M0-05, T-M0-06 |  | `done` | omp-proc-m0-06 |
| [T-M0-08](phases/M0-stabilize/tasks/T-M0-08-audit-object-identity.md) | Audit `===` on object-typed operands in the legacy subset | legacy | M |  | T-M0-01, T-M0-07 |  | `done` | omp-proc-m0-06 |
| [T-M0-09](phases/M0-stabilize/tasks/T-M0-09-determinism-gate.md) | Determinism double-run gate | process | M |  | T-M0-01 |  | `done` | — |
| [T-M0-10a](phases/M0-stabilize/tasks/T-M0-10a-adrs-batch-a.md) | Author ADR-EL-001…006 (Proposed) | process | M |  | T-M0-01 |  | `done` | — |
| [T-M0-10b](phases/M0-stabilize/tasks/T-M0-10b-adrs-batch-b.md) | Author ADR-EL-007…011 (Proposed) | process | M |  | T-M0-10a |  | `done` | — |
| [T-M0-10c](phases/M0-stabilize/tasks/T-M0-10c-adrs-batch-c.md) | Author ADR-EL-012…017 (Proposed) | process | M |  | T-M0-10b |  | `done` | — |
| [T-M0-11](phases/M0-stabilize/tasks/T-M0-11-workspace-skeleton.md) | pnpm workspace skeleton for the new packages | front | M | ★ | T-M0-02, T-M0-13, T-M0-10a |  | `done` | — |
| [T-M0-12](phases/M0-stabilize/tasks/T-M0-12-plan-lint.md) | Plan lint and tracker generator | process | M |  | T-M0-01, T-M0-13 |  | `done` | — |
| [T-M0-13](phases/M0-stabilize/tasks/T-M0-13-check-steps.md) | Modular check runner: auto-discovered check steps | process | M | ★ | T-M0-01 |  | `done` | — |
| [T-M0-14](phases/M0-stabilize/tasks/T-M0-14-ci-alignment.md) | Align CI with the plan (Node pin, then Go removal) | process | S |  | T-M0-02 |  | `done` | omp-proc-m0-14 |
| [T-M0-15](phases/M0-stabilize/tasks/T-M0-15-idiom-freeze-ratchet.md) | Idiom-freeze ratchet (evidence for ADR-EL-001) | legacy | S |  | T-M0-13, T-M0-01 |  | `done` | omp-lean-p1-04 |
| [T-M0-16](phases/M0-stabilize/tasks/T-M0-16-planned-gates.md) | Re-trigger the DoD planned gates for the new packages | process | S |  | T-M0-13 |  | `done` | omp-lean-p1-04 |
| [T-M0-17](phases/M0-stabilize/tasks/T-M0-17-ccr-reservation-ordering.md) | Fix check-plan CCR ordering check for pending reservations on active tasks | process | S |  | — |  | `done` | omp-reviewer |
| [T-M0-18](phases/M0-stabilize/tasks/T-M0-18-untrack-lake-artifacts.md) | Untrack stale .lake/build EffectLean artifacts | legacy | S |  | T-M0-07 |  | `done` | omp-proc-m0-06 |
| [T-M0-19](phases/M0-stabilize/tasks/T-M0-19-settle-generatedat-tension.md) | Settle the committed-dashboard generatedAt tension | legacy | S |  | T-M0-EXIT |  | `done` | omp-lean-p1-04 |
| [T-M0-20](phases/M0-stabilize/tasks/T-M0-20-frontier-slice-ids.md) | Plan lint: accept frontier-slice ids (T-<phase>-<NN>-F<k>) and normalise their priority | process | S | ★ | — |  | `done` | omp-orchestrator |
| [T-M0-21](phases/M0-stabilize/tasks/T-M0-21-test-suite-timing-hardening.md) | Harden the test suite against load: memoize corpus extraction, budget-independent SMT determinism test | process | M |  | — |  | `done` | omp-process-21 |
| [T-M0-EXIT](phases/M0-stabilize/tasks/T-M0-EXIT-m0-exit.md) | M0 exit: baseline KPIs, report, ADR-EL-001 Accepted | process | S |  | T-M0-03, T-M0-05, T-M0-06, T-M0-07, T-M0-08, T-M0-09, T-M0-10c, T-M0-12, T-M0-14, T-M0-15, T-M0-16, T-M0-11 |  | `done` | omp-proc-m0-06 |

## P0 — Front-end on the TS 7 checker → TSIR v0

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P0-01](phases/P0-front-end/tasks/T-P0-01-tsir-schema.md) | TSIR v0 schema package and normative spec | front | L | ★ | T-M0-11, T-M0-10a |  | `done` | codex-root |
| [T-P0-02](phases/P0-front-end/tasks/T-P0-02-diagnostics-spans.md) | Diagnostics, spans, the TS-API adapter stub and the TSL-E code registry | front | S | ★ | T-P0-01 |  | `done` | — |
| [T-P0-03](phases/P0-front-end/tasks/T-P0-03-project-loader.md) | TS 7 API adapter and project loader with the type-validity gate | front | M | ★ | T-P0-02, T-M0-04 |  | `done` | — |
| [T-P0-04](phases/P0-front-end/tasks/T-P0-04-origin-registry.md) | Declaration-origin resolver and library model registry | front | M | ★ | T-P0-03 |  | `done` | omp-lean-p1-04 |
| [T-P0-05](phases/P0-front-end/tasks/T-P0-05-type-mapper.md) | Type mapper: checker types → TsirType | front | L | ★ | T-P0-04 |  | `done` | omp-lean-p1-06 |
| [T-P0-06](phases/P0-front-end/tasks/T-P0-06-lower-expressions.md) | Lowering: expressions | front | L | ★ | T-P0-05 |  | `done` | omp-lean-p1-06 |
| [T-P0-07](phases/P0-front-end/tasks/T-P0-07-lower-statements.md) | Lowering: statements and control flow | front | L | ★ | T-P0-06 |  | `done` | omp-proc-m0-06 |
| [T-P0-08](phases/P0-front-end/tasks/T-P0-08-lower-functions-modules.md) | Lowering: functions, modules, constants and externals | front | M | ★ | T-P0-07 |  | `done` | omp-proc-m0-06 |
| [T-P0-09](phases/P0-front-end/tasks/T-P0-09-lower-generators.md) | Lowering: generator blocks and registered library blocks | front | M |  | T-P0-08 |  | `done` | omp-lean-p1-06 |
| [T-P0-10](phases/P0-front-end/tasks/T-P0-10-effects-trust.md) | Effect summary and trust annotator | front | M |  | T-P0-08 |  | `done` | omp-proc-m0-06 |
| [T-P0-11](phases/P0-front-end/tasks/T-P0-11-tsir-serialize-determinism.md) | TSIR serializer, content hash and determinism gate | front | S | ★ | T-P0-08, T-M0-09 |  | `done` | omp-lean-p1-04 |
| [T-P0-12](phases/P0-front-end/tasks/T-P0-12-cli-extract.md) | `ts-lean extract` CLI | front | S |  | T-P0-11, T-P0-10 |  | `done` | omp-lean-p1-04 |
| [T-P0-13](phases/P0-front-end/tasks/T-P0-13-census-v2.md) | Census v2 and front-end benchmarks | front | M |  | T-P0-12, T-P0-19 |  | `done` | omp-proc-m0-06 |
| [T-P0-14](phases/P0-front-end/tasks/T-P0-14-corpus-parity.md) | Corpus TSIR goldens and the parity report | front | M |  | T-P0-12, T-P0-09, T-P0-19 |  | `done` | omp-lean-p1-04 |
| [T-P0-15](phases/P0-front-end/tasks/T-P0-15-legacy-bridge-ts7.md) | Move the legacy parse bridge onto the TS 7 API; retire tsgoparse | legacy | L |  | T-M0-02, T-M0-14 |  | `done` | omp-proc-m0-06 |
| [T-P0-16](phases/P0-front-end/tasks/T-P0-16-bdd-extract.md) | BDD scenarios for `ts-lean extract` | front | S |  | T-P0-12 |  | `done` | omp-lean-p1-04 |
| [T-P0-17](phases/P0-front-end/tasks/T-P0-17-ts-canary.md) | TypeScript 7.x canary | front | S |  | T-P0-14 |  | `done` | omp-proc-m0-06 |
| [T-P0-18](phases/P0-front-end/tasks/T-P0-18-thrown-types.md) | Thrown-type unions, catch policy and built-in throws | front | M |  | T-P0-07, T-P0-10 |  | `done` | omp-proc-m0-06 |
| [T-P0-19](phases/P0-front-end/tasks/T-P0-19-monomorphization.md) | Generic monomorphization | front | M |  | T-P0-08, T-P0-18 |  | `done` | omp-proc-m0-06 |
| [T-P0-20](phases/P0-front-end/tasks/T-P0-20-assumption-lint.md) | Assumption-completeness lint (TSL-S4) | front | S |  | T-P0-10 |  | `done` | omp-lean-p1-04 |
| [T-P0-21](phases/P0-front-end/tasks/T-P0-21-construct-coverage.md) | Construct-coverage table (TSL-C4) | front | M |  | T-P0-08 |  | `done` | omp-lean-p1-06 |
| [T-P0-22](phases/P0-front-end/tasks/T-P0-22-p0-normative.md) | Normative layer for P0 ADRs (behaviours, invariants, traceability) | front | M |  | T-P0-14, T-P0-16 |  | `done` | omp-lean-p1-04 |
| [T-P0-23](phases/P0-front-end/tasks/T-P0-23-extcall-receiver.md) | Front-end: keep the receiver of member-call extCalls | front | S | ★ | T-P0-14 |  | `done` | omp-front-p0-24 |
| [T-P0-24](phases/P0-front-end/tasks/T-P0-24-object-shorthand-dropped.md) | Front-end: object-literal shorthand properties and silently unlowered exports | front | S | ★ | T-P0-14 |  | `done` | omp-front-p0-24 |
| [T-P0-25](phases/P0-front-end/tasks/T-P0-25-multi-spread-records.md) | Front-end/translator: object literals with several spreads and optional-field override across spreads | front | M |  | T-P0-24, T-P0-23 |  | `done` | omp-front-p0-25 |
| [T-P0-26](phases/P0-front-end/tasks/T-P0-26-imported-callee-identity.md) | Front-end: resolve imported callees and identifiers by symbol, not by name | front | S |  | T-P0-24 |  | `done` | omp-front-p0-25 |
| [T-P0-27](phases/P0-front-end/tasks/T-P0-27-tsir-type-decl-span.md) | TSIR type declarations carry a source span (synthesized types included) | front | M |  | T-P2-08 |  | `todo` | — |
| [T-P0-28](phases/P0-front-end/tasks/T-P0-28-record-field-refusal-dropped.md) | A record whose field fails to map is refused, not emitted without the field (type-collection diagnostics surface) | front | S |  | — |  | `done` | omp-front-28 |
| [T-P0-29](phases/P0-front-end/tasks/T-P0-29-recursive-named-types.md) | Recursive and mutually recursive named types map (RNode, PChain, Rule/Policy) and are emitted | front | L |  | T-P0-28 |  | `done` | omp-front-29 |
| [T-P0-30](phases/P0-front-end/tasks/T-P0-30-block-lambda-reduce.md) | Block-bodied lambdas in expression position and the Array reduce/slice/concat/includes facade rows (permission-provenance visit) | front | M |  | T-P0-29 |  | `done` | omp-front-30 |
| [T-P0-31](phases/P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md) | Generic recursive interfaces (Role<TName>) map by named instantiation instead of refusing | front | M |  | T-P0-29 |  | `todo` | — |
| [T-P0-32](phases/P0-front-end/tasks/T-P0-32-permission-provenance-visit.md) | permission-provenance visit and permissionProvenance: identity-by-reference decision (fixture, assumption or keep refused) | front | S |  | T-P0-30 | H-11 | `done` | omp-front-32 |
| [T-P0-33](phases/P0-front-end/tasks/T-P0-33-throws-complete-walk.md) | Thrown-type analysis walks every expression position (if conditions, assignment values, loops, iterables, discriminants) | front | M | ★ | T-P0-30 |  | `done` | omp-front-33 |
| [T-P0-34](phases/P0-front-end/tasks/T-P0-34-capture-read-after-write.md) | R-Capture read half: a closure over a local the enclosing function reassigns later (silently wrong today) | front | M | ★ | T-P0-30 |  | `done` | omp-front-34 |
| [T-P0-35](phases/P0-front-end/tasks/T-P0-35-strict-equality-option-operands.md) | Strict equality with an optional operand: NaN (number \| undefined) and the remaining structural-equality audit | front | S | ★ | T-P0-30 |  | `done` | omp-front-34 |
| [T-P0-36](phases/P0-front-end/tasks/T-P0-36-loud-emission-failures.md) | Extracted constructs whose Lean does not elaborate: parameter assignment, thrown string literal, zero-parameter external callback, return inside try | front | M |  | T-P0-30 |  | `done` | wf36-impl-T-P0-36 |
| [T-P0-37](phases/P0-front-end/tasks/T-P0-37-null-undefined-conflation.md) | `T \| null \| undefined` maps to a single `none`: `null` and `undefined` are conflated (silently wrong meaning) | front | M | ★ | T-P0-35 |  | `done` | omp-front-37 |
| [T-P0-38](phases/P0-front-end/tasks/T-P0-38-remaining-walks-total-visitor.md) | Move the remaining TSIR walks onto the total visitor (ownership params/exact, module effect summary): they skip `{name,value}` field records and condition positions | front | M | ★ | T-P0-33 |  | `done` | omp-front-38 |
| [T-P0-39](phases/P0-front-end/tasks/T-P0-39-ownership-escape-and-throw-path-holes.md) | Ownership passes still miss two silent-wrong-meaning shapes: escape into a primitive-typed call (`arr.push(item)`) and a throw before the first mutation inside a loop | front | S | ★ | T-P0-38 |  | `done` | omp-front-39 |
| [T-P0-40](phases/P0-front-end/tasks/T-P0-40-param-mutation-summary-blind-spots.md) | `EffectSummary.mutatesParams` misses receiver-mutating calls on a parameter and mutation through a callee, so E301/E307/backward never see them | front | S | ★ | T-P0-39 |  | `done` | omp-front-own |
| [T-P0-41](phases/P0-front-end/tasks/T-P0-41-throw-path-external-throw-sites.md) | E307 ignores opaque externals (and throwing library models) as throw sites: `b.n = 1; s.indexOf(x)` is accepted although the function summary says it throws | front | S | ★ | T-P0-39 |  | `done` | omp-front-own |
| [T-P0-42](phases/P0-front-end/tasks/T-P0-42-shared-storage-through-containers.md) | Mutation through a nested place whose intermediate value is a local that escaped into the container is accepted (`w.inner.n = 5` while `item` is also read) | front | M | ★ | T-P0-39 |  | `done` | omp-front-own |
| [T-P0-43](phases/P0-front-end/tasks/T-P0-43-unique-param-argument-aliased-earlier.md) | R-UniqueParam accepts a last-use argument that was aliased or stored BEFORE the call (`const y = x; touch(x); return y.n`) | front | M | ★ | T-P0-39 |  | `done` | omp-front-own |
| [T-P0-44](phases/P0-front-end/tasks/T-P0-44-ownership-escape-precision.md) | Flow-insensitive escape refuses the mutate-then-publish builder (`it.n = 1; out.push(it)`) and in-place element updates (`for (const it of xs) it.n++`) | front | M |  | T-P0-39 |  | `done` | — |
| [T-P0-45](phases/P0-front-end/tasks/T-P0-45-inspected-unknown-values.md) | Values typed `unknown` that are only inspected (typeof / Array.isArray / hasOwn / keys / values) map to a JSON-like carrier and are emitted | front | L |  | T-P0-29 |  | `todo` | — |
| [T-P0-46](phases/P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md) | `unknown`-typed parameter/field that is only passed through (hasCustom) is refused (TSL-E101): carry it as a `TsLean.Unknown` value (T-P0-45's carrier, option (a)) or keep the refusal with a documented reason | front | M |  | T-P0-45 |  | `todo` | — |
| [T-P0-47](phases/P0-front-end/tasks/T-P0-47-receiver-mutation-refusal.md) | Receiver-mutating calls (`groups.set(k, v)`, `out.push(x)`, `xs.sort()`, `Object.assign(t, …)`) on a local or parameter silently vanish from the emitted Lean: refuse them at lowering (TSL-E313) | front | M | ★ | T-P0-38, T-P0-39 |  | `done` | omp-front-mut |
| [T-P0-48](phases/P0-front-end/tasks/T-P0-48-interior-assignment-loud-emission.md) | Re-admit the unaliased interior assignment (`o.f = v`, `xs[i] = v` on a `let` local nobody else holds) as a rebinding; TSL-E314 refuses every interior assignment until then | front | S |  | T-P0-47 |  | `done` | wf12-impl-T-P0-48 |
| [T-P0-49](phases/P0-front-end/tasks/T-P0-49-share-mutating-member-table.md) | One receiver-mutating member table: `ownership/local.ts` `MUTATING_METHODS` forks `mutating-members.ts`; T-P0-40's `mutatesParams` must read the shared table | front | S |  | T-P0-47 |  | `done` | omp-front-own |
| [T-P0-50](phases/P0-front-end/tasks/T-P0-50-throw-summary-function-values.md) | The throw summaries treat a call through a function value (and a function value handed to a library model) as non-throwing | front | S |  | T-P0-41 |  | `done` | wf9-impl-T-P0-50 |
| [T-P0-51](phases/P0-front-end/tasks/T-P0-51-implicit-tostring-non-primitive.md) | Implicit ToString of a non-primitive operand (template literal, string `+`) is extracted: the emitted Lean does not elaborate, and R-ThrowPath does not see the user `toString` it runs | front | S |  | — |  | `done` | wf17-impl-T-P0-51 |
| [T-P0-52](phases/P0-front-end/tasks/T-P0-52-for-update-compound-assignment-crash.md) | A compound assignment in a `for` update crashes extraction instead of lowering or refusing | front | M |  | — |  | `done` | omp-front-58 |
| [T-P0-53](phases/P0-front-end/tasks/T-P0-53-tuple-element-flags.md) | The type mapper tests the wrong ElementFlags bits: every fixed tuple is refused TSL-E115 | front | S |  | — |  | `done` | wf10-impl-T-P0-53 |
| [T-P0-54](phases/P0-front-end/tasks/T-P0-54-scope-outlives-function.md) | A function's parameter names stay in the lowering scope after the function: name-based captures over-approximate | front | S | ★ | — |  | `done` | omp-front-54 |
| [T-P0-55](phases/P0-front-end/tasks/T-P0-55-loop-updates-and-labels.md) | Lower `x++`/`x--` and compound `for` updates (extraction crash), and fix the loop-label stack (spurious TSL-E237) | front | M | ★ | T-P2-32 |  | `dropped` | — |
| [T-P0-56](phases/P0-front-end/tasks/T-P0-56-shadowed-local-ids.md) | Shadowed bindings share one LocalId: the per-function analyses keyed by LocalId conflate an inner binding with the outer one | front | M |  | T-P0-54 |  | `dropped` | — |
| [T-P0-57](phases/P0-front-end/tasks/T-P0-57-externals-from-lowered-calls.md) | A module's externals omit the opaque external a modelled library entry falls back to | front | S |  | T-P0-54 |  | `done` | wf31-impl-T-P0-57 |
| [T-P0-58](phases/P0-front-end/tasks/T-P0-58-bare-block-scope.md) | A bare block `{ … }` is spliced into its parent: a `let` that shadows an outer local outlives the block (the TSIR and the emitted Lean return the inner value) | front | S | ★ | — |  | `done` | omp-front-58 |
| [T-P0-59](phases/P0-front-end/tasks/T-P0-59-tsir-0-1-version.md) | Move TSIR to the tsir/0.1 spelling: additive changes since tsir/0 declared, consumers state their accepted range, unknown keys refused | front | M | ★ | — |  | `done` | omp-tsir-59 |
| [T-P0-60](phases/P0-front-end/tasks/T-P0-60-exponent-lowered-as-floor-division.md) | `a ** b` is lowered as floor division (`floorDiv`): a miscompilation and a false BOUNDED | front | S | ★ | — |  | `dropped` | — |
| [T-P0-61](phases/P0-front-end/tasks/T-P0-61-value-position-updates.md) | Assignments and `++`/`--` at a value position, `**=` and logical assignments stay TSL-E215 | front | M |  | T-P0-52 |  | `todo` | — |
| [T-P0-62](phases/P0-front-end/tasks/T-P0-62-exponentiation.md) | Model `a ** b`: a TSIR operation and a checked `JsNum.pow` (refused TSL-E214 since T-P0-52) | front | M |  | — |  | `todo` | — |
| [T-P0-63](phases/P0-front-end/tasks/T-P0-63-ownership-escape-precision-2.md) | Ownership escape precision II: branch-aware order, per-element sharing, element writes over local arrays, partial field escapes | front | M |  | T-P0-44 |  | `done` | wf9-impl-T-P0-63 |
| [T-P0-64](phases/P0-front-end/tasks/T-P0-64-front-census-freshness.md) | The committed front census (qadi.json) is stale: regenerate it, explain the drift, and keep it fresh | front | S |  | — |  | `done` | wf10-impl-T-P0-64 |
| [T-P0-65](phases/P0-front-end/tasks/T-P0-65-instance-id-schema.md) | A generic instantiated at a declared type gets a declaration id the TSIR schema rejects: `ts-lean extract --out` crashes | front | S |  | — |  | `dropped` | — |
| [T-P0-66](phases/P0-front-end/tasks/T-P0-66-this-parameter-lowering.md) | A function expression's `this` parameter is lowered as a real lambda parameter: refuse it (or drop it) instead of emitting Lean that does not elaborate | front | S |  | — |  | `done` | wf17-impl-T-P0-66 |
| [T-P0-67](phases/P0-front-end/tasks/T-P0-67-tuple-element-flags.md) | The type mapper reads TypeScript's ElementFlags with the wrong bits: every fixed tuple type is refused as "rest or variadic" (TSL-E115) | front | S |  | — |  | `done` | impl-T-CHK-06 |
| [T-P0-68](phases/P0-front-end/tasks/T-P0-68-function-expando-properties.md) | A property of a function value (`f.v`, a TypeScript expando assignment) is read by extracted code and the emitted Lean does not elaborate; a top-level write to it is not module state for T-P2-56 | front | S |  | T-CHK-13 |  | `done` | wf30-impl-T-P0-68 |
| [T-P0-69](phases/P0-front-end/tasks/T-P0-69-module-state-precision.md) | Module-state rule precision (T-P2-56): five qadi lookup constants are refused TSL-E244 because a refused Effect initializer's reach writes something — make the write/reach analysis precise enough to keep them, soundly | front | M |  | T-P2-56, T-CHK-13 |  | `done` | wf28-impl-T-P0-69 |
| [T-P0-70](phases/P0-front-end/tasks/T-P0-70-class-partial-method-refusal.md) | A class whose later method is refused leaves its earlier methods in the program with no outcome, its type with no outcome, and the refusal unlocated | front | S |  | — |  | `done` | wf23-impl-T-P0-70 |
| [T-P0-71](phases/P0-front-end/tasks/T-P0-71-this-parameter-declarations.md) | A function declaration's (and a method's) `this` parameter is lowered as a real parameter: drop it, as T-P0-66 does for function expressions | front | S |  | T-P0-66 |  | `done` | wf23-impl-T-P0-71 |
| [T-P0-72](phases/P0-front-end/tasks/T-P0-72-lib-anonymous-param-model.md) | `ts-lean extract` crashes (uncaught SchemaError on `lib:__type`) when an admitted `Object.keys` takes a declared record: the `{}` parameter of the lib signature maps to an invalid library model id | front | S |  | — |  | `done` | wf30-impl-T-P0-72 |
| [T-P0-73](phases/P0-front-end/tasks/T-P0-73-this-parameter-generic.md) | A generic declaration with a `this` parameter is refused (TSL-E122) at an inferred call: skip the `this` parameter when pairing formals with the resolved signature | front | S |  | T-P0-71 |  | `done` | wf31-impl-T-P0-73 |
| [T-P0-EXIT](phases/P0-front-end/tasks/T-P0-EXIT-p0-exit.md) | P0 exit: gates, front-end hygiene check, ADRs Accepted | front | S |  | T-P0-13, T-P0-14, T-P0-15, T-P0-16, T-P0-17, T-P0-18, T-P0-20, T-P0-21, T-P0-22, T-M0-EXIT |  | `done` | omp-proc-m0-06 |

## P1 — TsLean Lean library

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P1-01](phases/P1-lean-core/tasks/T-P1-01-lake-setup.md) | Lake libraries, test harness and the axiom gate | lean | S |  | T-M0-02, T-M0-13, T-M0-10b |  | `done` | — |
| [T-P1-02](phases/P1-lean-core/tasks/T-P1-02-jsresult.md) | JsResult carrier, JsFault, ModelError | lean | M |  | T-P1-01 |  | `done` | — |
| [T-P1-03](phases/P1-lean-core/tasks/T-P1-03-jsnum-spec.md) | JsNum normative semantics spec | lean | M |  | T-M0-10b |  | `done` | — |
| [T-P1-04](phases/P1-lean-core/tasks/T-P1-04-jsnum-impl-grid.md) | JsNum implementation and Node-derived grid tests | lean | L |  | T-P1-02, T-P1-03 |  | `done` | omp-lean-p1-04 |
| [T-P1-05](phases/P1-lean-core/tasks/T-P1-05-number-justification.md) | Number-model justification and boundary evidence (TCB note) | lean | S |  | T-P1-04 |  | `done` | omp-lean-p1-06 |
| [T-P1-06](phases/P1-lean-core/tasks/T-P1-06-jsstring.md) | JsString (UTF-16) implementation, spec and grids | lean | L |  | T-P1-04 |  | `done` | omp-lean-p1-06 |
| [T-P1-07](phases/P1-lean-core/tasks/T-P1-07-array-builtins.md) | Array built-ins with spec and monotonicity lemmas | lean | L |  | T-P1-04 |  | `done` | omp-lean-p1-07 |
| [T-P1-08](phases/P1-lean-core/tasks/T-P1-08-map-set-math-object.md) | Map, Set, Math and Object built-ins | lean | M |  | T-P1-06 |  | `done` | omp-lean-p1-07 |
| [T-P1-09](phases/P1-lean-core/tasks/T-P1-09-spec-facade.md) | `TsLean.Spec` VC facade and example proofs | lean | M |  | T-P1-07 |  | `done` | omp-lean-p1-06 |
| [T-P1-10](phases/P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md) | Reasoning about `partial_fixpoint` loops (termination and correctness) | lean | L |  | T-P1-09 |  | `done` | omp-lean-p1-06 |
| [T-P1-11](phases/P1-lean-core/tasks/T-P1-11-lean-canary.md) | Lean canary and toolchain upgrade policy | lean | S |  | T-P1-09 |  | `done` | omp-lean-p1-07 |
| [T-P1-12](phases/P1-lean-core/tasks/T-P1-12-p1-normative.md) | Normative layer for P1 ADRs | lean | S |  | T-P1-06, T-P1-08, T-P1-09 |  | `done` | omp-lean-p1-07 |
| [T-P1-13](phases/P1-lean-core/tasks/T-P1-13-lean-canary-toolchain.md) | Fix Lean RC canary toolchain name (RC build fails: invalid toolchain name) | lean | S |  | T-P1-EXIT |  | `done` | omp-lean-p1-06 |
| [T-P1-14](phases/P1-lean-core/tasks/T-P1-14-checker-hardening.md) | Native-checker lowering hardening (panic bisect) | lean | L |  | — |  | `done` | omp-proc-m0-06 |
| [T-P1-15](phases/P1-lean-core/tasks/T-P1-15-discriminated-union-capability.md) | Recursive and Schema-derived discriminated unions map to TSIR | lean | L |  | T-P1-14 |  | `done` | omp-proc-m0-06 |
| [T-P1-16](phases/P1-lean-core/tasks/T-P1-16-schema-const-wiring.md) | Schema module constants lower as wiring, and schema unions resolve identifier members | lean | M |  | T-P1-15 |  | `done` | omp-proc-m0-06 |
| [T-P1-17](phases/P1-lean-core/tasks/T-P1-17-match-pipe-context-tag.md) | Match.pipe and Context.Tag shapes: sharp classification for the residual E103 class | lean | M |  | T-P1-16 |  | `done` | omp-proc-m0-06 |
| [T-P1-18](phases/P1-lean-core/tasks/T-P1-18-annotation-site-resolution.md) | Type declarations collected before lowering (annotation-site resolution) | lean | M |  | T-P1-17 |  | `done` | omp-proc-m0-06 |
| [T-P1-19](phases/P1-lean-core/tasks/T-P1-19-typeat-contract-and-ordering.md) | typeAt diagnostic contract, collect-before-lower ordering, and the union-annotation landing | lean | L |  | T-P1-18 |  | `done` | omp-proc-m0-06 |
| [T-P1-20](phases/P1-lean-core/tasks/T-P1-20-checker-hardening-timebox.md) | Recursive self-ref discriminator under full guarding (timeboxed hardening) | lean | L |  | T-P1-19 |  | `done` | omp-proc-m0-06 |
| [T-P1-21](phases/P1-lean-core/tasks/T-P1-21-array-number-search-frac.md) | Array includes/indexOf over numbers: erased fractional values compare equal (silently wrong meaning) | lean | M | ★ | T-P0-30 |  | `done` | omp-lean-21 |
| [T-P1-EXIT](phases/P1-lean-core/tasks/T-P1-EXIT-p1-exit.md) | P1 exit: gates, report, ADRs Accepted | lean | S |  | T-P1-05, T-P1-06, T-P1-08, T-P1-10, T-P1-11, T-P1-12, T-M0-EXIT |  | `done` | omp-lean-p1-06 |

## P2 — Translator TSIR → Lean + non-Effect proof port

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P2-01](phases/P2-translator/tasks/T-P2-01-translator-skeleton.md) | Translator skeleton: IR loader and the LeanDoc AST + printer | translate | M | ★ | T-P0-11, T-P1-02 |  | `done` | omp-lean-p1-04 |
| [T-P2-02](phases/P2-translator/tasks/T-P2-02-names-layout.md) | Name mangling and generated file layout | translate | S | ★ | T-P2-01 |  | `done` | omp-lean-p1-04 |
| [T-P2-03](phases/P2-translator/tasks/T-P2-03-emit-types.md) | Type emission | translate | M | ★ | T-P2-02, T-P1-08 |  | `done` | omp-lean-p1-04 |
| [T-P2-04](phases/P2-translator/tasks/T-P2-04-emit-expressions.md) | Expression emission | translate | L | ★ | T-P2-03, T-P1-07 |  | `done` | omp-lean-p1-04 |
| [T-P2-05](phases/P2-translator/tasks/T-P2-05-emit-statements-loops.md) | Statement and loop emission | translate | L | ★ | T-P2-04 |  | `done` | omp-lean-p1-04 |
| [T-P2-06](phases/P2-translator/tasks/T-P2-06-emit-functions.md) | Functions, recursion and pure-vs-monadic emission | translate | M | ★ | T-P2-05, T-P0-18 |  | `done` | omp-lean-p1-04 |
| [T-P2-07](phases/P2-translator/tasks/T-P2-07-externals-regeneration.md) | External templates and the regeneration guard | translate | M |  | T-P2-02 |  | `done` | omp-lean-p1-06 |
| [T-P2-08](phases/P2-translator/tasks/T-P2-08-source-maps.md) | Source maps: Lean declaration ↔ TS span | translate | S |  | T-P2-06 |  | `done` | omp-translate-08 |
| [T-P2-09](phases/P2-translator/tasks/T-P2-09-corpus-lean.md) | Corpus Lean generation: `TsLeanCorpus` library and golden gate | translate | M | ★ | T-P2-06, T-P2-07, T-P0-14 |  | `done` | omp-lean-p1-04 |
| [T-P2-09-F1](phases/P2-translator/tasks/T-P2-09-F1-facade-functions.md) | F1 facade functions: Logic.nullish, Record.update, List.ofArray, JsString.ofUtf16, Inhabited TslValue | translate | M | ★ | T-P2-09 |  | `done` | omp-proc-m0-06 |
| [T-P2-09-F2](phases/P2-translator/tasks/T-P2-09-F2-externals.md) | Corpus externals: declarations for the unmodelled library callees | translate | S | ★ | T-P2-09 |  | `done` | omp-lean-p1-04 |
| [T-P2-09-F3](phases/P2-translator/tasks/T-P2-09-F3-field-projection.md) | F3 well-formed emission: typed binders, field projection, plain operators | translate | M | ★ | T-P2-09 |  | `done` | omp-lean-p1-04 |
| [T-P2-09-F4](phases/P2-translator/tasks/T-P2-09-F4-structural-records.md) | F4 corpus build gate live (step 75, whole-library axiom audit) and cross-module structural record identity | translate | S | ★ | T-P2-09-F3, T-P2-09-F2, T-P0-24, T-P0-23 |  | `done` | omp-lean-p1-04 |
| [T-P2-10](phases/P2-translator/tasks/T-P2-10-cli-verify-report.md) | `ts-lean translate` / `verify` commands and the tsl-report/0 skeleton | evidence | M |  | T-P2-09, T-P2-08 |  | `done` | omp-drt-cli |
| [T-P2-11a](phases/P2-translator/tasks/T-P2-11a-proof-port-a.md) | Proof port: LabelLattice | translate | L |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-11a |
| [T-P2-11b](phases/P2-translator/tasks/T-P2-11b-proof-port-b.md) | Proof port: SecurityLabel, CombiningAlgorithms, EvaluatorKernels | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-11b |
| [T-P2-11c](phases/P2-translator/tasks/T-P2-11c-proof-port-c.md) | Proof port: DecisionFold, PredicateAgreement | translate | L |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-11c |
| [T-P2-11d](phases/P2-translator/tasks/T-P2-11d-proof-port-d.md) | Proof port: PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-A |
| [T-P2-11e](phases/P2-translator/tasks/T-P2-11e-proof-port-e.md) | Proof port: RolePermissions, RulePolicyMutual, ChainSafety | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-11e |
| [T-P2-11f](phases/P2-translator/tasks/T-P2-11f-proof-port-f.md) | Proof port: SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-A |
| [T-P2-11g](phases/P2-translator/tasks/T-P2-11g-proof-port-g.md) | Proof port: JsonPredicates | translate | L |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-B |
| [T-P2-11h](phases/P2-translator/tasks/T-P2-11h-proof-port-h.md) | Proof port: JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-B |
| [T-P2-11i](phases/P2-translator/tasks/T-P2-11i-proof-port-i.md) | Proof port: MatcherEval, MatcherRefs, FieldPathShape | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-C |
| [T-P2-11j](phases/P2-translator/tasks/T-P2-11j-proof-port-j.md) | Proof port: PredicateTree | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-C |
| [T-P2-11k](phases/P2-translator/tasks/T-P2-11k-proof-port-k.md) | Proof port: GroupByHead, IterativeRoleNames | translate | L |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-D |
| [T-P2-11l](phases/P2-translator/tasks/T-P2-11l-proof-port-l.md) | Proof port: RecordUnknownWidening, NumberGuardErasure | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-D |
| [T-P2-11m](phases/P2-translator/tasks/T-P2-11m-proof-port-m.md) | Proof port: FieldPathProject, PermissionProvenance (if landed by H-2) | translate | M |  | T-P2-13, T-P1-10 |  | `done` | omp-proof-D |
| [T-P2-12](phases/P2-translator/tasks/T-P2-12-census-e2e-bdd.md) | End-to-end census and BDD scenarios for translate/verify | translate | M |  | T-P2-10, T-P0-13 |  | `done` | claude-impl-p212 |
| [T-P2-13](phases/P2-translator/tasks/T-P2-13-proofs-scaffold.md) | TsLeanProofs scaffold and proof gates | translate | M |  | T-P2-09, T-P2-07 |  | `done` | omp-lean-p1-04 |
| [T-P2-14](phases/P2-translator/tasks/T-P2-14-lean-determinism.md) | Lean output determinism gate | translate | S |  | T-P2-09 |  | `done` | omp-translate-08 |
| [T-P2-16](phases/P2-translator/tasks/T-P2-16-mutation-gate.md) | Mutation-testing gate for tsir, front and translate | translate | M |  | T-P2-06, T-M0-16 |  | `done` | wf21-impl-T-P2-16 |
| [T-P2-17](phases/P2-translator/tasks/T-P2-17-p217-normative.md) | Normative layer for P2 ADRs | translate | S |  | T-P2-12 |  | `done` | wf19-impl-T-P2-17 |
| [T-P2-18](phases/P2-translator/tasks/T-P2-18-math-namespace-callees.md) | Front-end: resolve Math.max / Math.min member calls (unblocks security-label join/meet and their proofs) | front | M |  | T-P2-11b |  | `done` | omp-front-18 |
| [T-P2-19](phases/P2-translator/tasks/T-P2-19-proof-port-e-rerun.md) | Proof port E re-run: RolePermissions, RulePolicyMutual, ChainSafety over the emitted recursive corpus | translate | M |  | T-P2-11e, T-P0-29 |  | `done` | omp-proof-19 |
| [T-P2-20](phases/P2-translator/tasks/T-P2-20-math-remaining-members.md) | Register Math#ceil/trunc/round/sign/pow in the library registry and the translator table | front | S |  | T-P2-18 |  | `done` | omp-proof-22 |
| [T-P2-21](phases/P2-translator/tasks/T-P2-21-proof-port-security-label-join.md) | Proof port: SecurityLabel join theorems over the emitted join (join_dominates_left/right, mem_dedupStrings) | translate | M |  | T-P2-18, T-P2-11b |  | `done` | omp-proof-21 |
| [T-P2-22](phases/P2-translator/tasks/T-P2-22-rebase-proofs-array-facade.md) | Re-base the merged proofs on the monadic Array facade and interpret read-only array callbacks everywhere | translate | M |  | T-P0-29, T-P2-21 |  | `done` | omp-proof-22 |
| [T-P2-23](phases/P2-translator/tasks/T-P2-23-proof-port-gh-rerun.md) | Proof port G/H re-run: JsonPredicates, JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard over the emitted corpus | translate | L |  | T-P2-11g, T-P2-11h, T-P0-45 |  | `todo` | — |
| [T-P2-24](phases/P2-translator/tasks/T-P2-24-proof-port-iterative-role-names.md) | Proof port follow-up: IterativeRoleNames (flattenPermissions, flattenAll, roleNames) once extracted | translate | M |  | T-P2-11k, T-P0-31 |  | `todo` | — |
| [T-P2-25](phases/P2-translator/tasks/T-P2-25-record-unknown-widening-model.md) | Open records over unknown (Readonly<Record<string, unknown>>): model them or record the permanent refusal, then port RecordUnknownWidening | translate | M |  | T-P2-11l |  | `todo` | — |
| [T-P2-26](phases/P2-translator/tasks/T-P2-26-number-predicates-interpreted.md) | Interpret Number.isInteger/isFinite/isNaN through the library instead of opaque externals, and drop the NumberGuardErasure hypotheses | translate | S |  | T-P2-11l, T-P2-22 |  | `done` | wf19-impl-T-P2-26 |
| [T-P2-27](phases/P2-translator/tasks/T-P2-27-proof-port-permission-provenance.md) | Proof port follow-up: PermissionProvenance (visit, permissionProvenance) once H-11 is resolved | translate | M |  | T-P2-11m, T-P0-32 |  | `done` | omp-front-32 |
| [T-P2-28](phases/P2-translator/tasks/T-P2-28-proof-port-field-path-project.md) | Proof port follow-up: FieldPathProject project / projectRec once open records over unknown are extracted | translate | M |  | T-P2-11m, T-P2-25, T-P2-31 |  | `todo` | — |
| [T-P2-29](phases/P2-translator/tasks/T-P2-29-array-sort-registry.md) | `Array#sort` (comparator-less on `string[]`/`number[]`, and with a comparator) lowers to the facade instead of an opaque external | translate | M |  | — |  | `done` | claude-impl-p229 |
| [T-P2-30](phases/P2-translator/tasks/T-P2-30-array-index-callbacks-slice-interpreted.md) | Interpret ReadonlyArray#every/some with an index callback and ReadonlyArray#slice through the facade, and drop the FieldPathShape hypotheses ExtEvery/ExtSlice | translate | M |  | T-P2-11i, T-P2-22 |  | `done` | claude-impl-p230 |
| [T-P2-31](phases/P2-translator/tasks/T-P2-31-local-builder-rebinding.md) | Accept local builders: emit `push`/`unshift`/`pop`/`shift`/`splice`, `Map#set/delete/clear`, `Set#add/delete/clear` on an owned, non-escaping local as a rebinding, narrowing TSL-E313, and re-port the groupByHead theorems | translate | M |  | T-P0-47, T-P3-02, T-P2-11k, T-P2-11m |  | `todo` | — |
| [T-P2-32](phases/P2-translator/tasks/T-P2-32-while-loop-emission.md) | Emit TSIR `loop` statements (while / for(;;) / do-while): stmt.ts drops them silently today | translate | M | ★ | — |  | `done` | omp-translate-32 |
| [T-P2-33](phases/P2-translator/tasks/T-P2-33-try-state-threading.md) | Carry assignments to enclosing locals through `try` (narrow TSL-E505): a throw path that keeps the post-state | translate | M |  | T-P2-32 |  | `done` | wf10-impl-T-P2-33 |
| [T-P2-34](phases/P2-translator/tasks/T-P2-34-cross-module-refusals.md) | Close translator refusals across modules (TSL-E507 for a user in another module) and count them in the census | translate | S |  | T-P2-32 |  | `done` | claude-impl-ref01 |
| [T-P2-35](phases/P2-translator/tasks/T-P2-35-loop-run-reasoning.md) | Reasoning principles for `TsLean.Loop.run`: measure termination, value, and a port of the while-loop example to the emitted shape | lean | M |  | T-P2-32 |  | `done` | omp-lean-235 |
| [T-P2-36](phases/P2-translator/tasks/T-P2-36-narrow-translator-refusals.md) | Narrow the T-P2-32 translator refusals: static type tests, string/map iteration, definitely-assigned `let` | translate | M |  | T-P2-32 |  | `done` | wf23-impl-T-P2-36 |
| [T-P2-37](phases/P2-translator/tasks/T-P2-37-translator-local-types-scope.md) | The translator's declared-type table of locals outlives the block that declared the local | translate | S |  | T-P2-32 |  | `done` | omp-translate-40 |
| [T-P2-38](phases/P2-translator/tasks/T-P2-38-zero-argument-lambda-call.md) | A call of a zero-parameter local lambda is emitted without its unit argument | translate | S |  | — |  | `done` | omp-translate-40 |
| [T-P2-39](phases/P2-translator/tasks/T-P2-39-throw-non-record-value.md) | `throw 7` (a thrown non-record value) emits ill-typed Lean: `throwJs (JsNum.int 7)` against the `TslValue` error type | translate | S |  | — |  | `done` | omp-translate-40 |
| [T-P2-40](phases/P2-translator/tasks/T-P2-40-fresh-name-capture.md) | A translator temporary can take the name of a source local (`let add_1 ← …` shadows `const add_1`): a silent miscompilation | translate | S | ★ | — |  | `done` | omp-translate-40 |
| [T-P2-41](phases/P2-translator/tasks/T-P2-41-non-boolean-logic-and-literal-concat.md) | Extracted `&&`/`\|\|`/`!` on numbers and a string concatenation with a number literal emit Lean that does not elaborate | translate | S |  | — |  | `done` | omp-translate-40 |
| [T-P2-42](phases/P2-translator/tasks/T-P2-42-unused-monadic-binders.md) | Emitted Lean binds the result of an expression statement to an unused name: Lean warns in every build of generated code | translate | S |  | — |  | `done` | wf14-impl-T-P2-42 |
| [T-P2-43](phases/P2-translator/tasks/T-P2-43-verify-any-project.md) | `ts-lean verify` / `translate` for a project other than the corpus: a generated Lake workspace, and a manifest from `extract --out` | evidence | M |  | T-P2-10 |  | `done` | claude-impl-p243 |
| [T-P2-44](phases/P2-translator/tasks/T-P2-44-loop-body-vc-automation.md) | `tsl_vcgen` closes an emitted loop body without manual unfolding: JsNum leaf specs and a let-transparent `tsl_finish` | lean | M |  | T-P2-35 |  | `done` | claude-impl-p244 |
| [T-P2-45](phases/P2-translator/tasks/T-P2-45-axiom-audit-kernel-replay.md) | `check-lean-axioms` replays the kernel: a declaration added without kernel checking passes the axiom audit today | lean | S |  | T-P2-10 |  | `done` | omp-lean-245b |
| [T-P2-46](phases/P2-translator/tasks/T-P2-46-lean-reserved-spellings.md) | A TypeScript name spelled like a Lean token (`mut`, `unless`, `Type`, `local`, `using`, `sorry`, `λ`…) or holding a letter Lean does not accept (Cyrillic, fullwidth) emits Lean that does not parse | translate | S |  | T-P2-40, T-P2-47 |  | `done` | omp-translate-47 |
| [T-P2-47](phases/P2-translator/tasks/T-P2-47-lone-surrogate-literals.md) | A string literal holding a lone surrogate is emitted as a Lean string literal, where the surrogate becomes U+FFFD: a silent miscompilation | translate | S | ★ | — |  | `done` | omp-translate-47 |
| [T-P2-48](phases/P2-translator/tasks/T-P2-48-checker-string-fidelity.md) | Literal-union members, tags and property names the checker reports with U+FFFD are refused (T-P2-47): recover their exact units from the declaring nodes | front | M |  | T-P2-47 |  | `done` | — |
| [T-P2-49](phases/P2-translator/tasks/T-P2-49-record-string-key-access.md) | A string-keyed element access on a record (`k["with space"]`) is emitted as `TsLean.Array.atIndex` over the record: Lean that does not elaborate | translate | S |  | T-P2-46 |  | `done` | — |
| [T-P2-50](phases/P2-translator/tasks/T-P2-50-literal-node-text-residuals.md) | An object-literal computed key `[k]` is read as the identifier's TEXT `k` (SILENT: `{ [p]: 1, [q]: 2 }` with `p = "q"`, `q = "p"` swaps the fields in Lean), string-literal NODE texts still read over the BOM-dropping API wire (object-literal and destructuring keys, Effect tags/keys), and declaration names reach docstrings raw | front | M | ★ | T-P2-47, T-P2-46, T-P2-48 |  | `done` | claude-impl-p250 |
| [T-P2-51](phases/P2-translator/tasks/T-P2-51-synthesized-name-collisions.md) | Synthesized declaration names are built by concatenation (`Record` + capitalized field names / tags) and registered with an unchecked `ctx.decls.set`: two different shapes, or a shape and a user declaration, share one name and the later one silently replaces the earlier in TSIR | front | M |  | T-P2-48 |  | `done` | wf30-impl-T-P2-51 |
| [T-P2-52](phases/P2-translator/tasks/T-P2-52-schema-tagged-struct-text-path.md) | The Schema initializer text path never reads a `Schema.TaggedStruct("Tag", …)` tag (`schemaLiteralValue` expects `Literal(…)`): a `Schema.Union` of TaggedStruct members is refused TSL-E103 at its alias | front | S |  | T-P2-48 |  | `done` | wf19-impl-T-P2-52 |
| [T-P2-53](phases/P2-translator/tasks/T-P2-53-array-to-sorted.md) | `Array#toSorted` (comparator and comparator-less) lowers to the facade like `sort`; an imported alias element type reaches the comparator-less rows | translate | S |  | T-P2-29 |  | `todo` | — |
| [T-P2-54](phases/P2-translator/tasks/T-P2-54-refused-owner-lean-errors.md) | Two emissions that do not elaborate instead of a refusal: a method of a class refused TSL-E107 is extracted against the missing `Record_<Class>`, and a `switch` on a data-class union's `_tag` projects the narrowed field from the union (`e.n` on `Union_X`) | translate | M |  | T-P2-50 |  | `todo` | — |
| [T-P2-55](phases/P2-translator/tasks/T-P2-55-cross-module-value-reference.md) | A reference to another module's constant is emitted unqualified (and its module not imported): `Unknown identifier`, or silently the wrong constant | translate | S | ★ | T-P2-50 |  | `done` | claude-impl-p255 |
| [T-P2-56](phases/P2-translator/tasks/T-P2-56-module-statements-ambient-consts.md) | A module-level statement that is not a declaration (`W.A = 5`, `Object.defineProperty(G, …)`) is refused on its own while the constants it changes and every reader stay extracted, and a `declare const k = "q"` is extracted as a program constant (SILENT: Lean reads the initial / ambient value, Node the changed one or throws) | front | M | ★ | T-P2-50 |  | `done` | claude-impl-p256 |
| [T-P2-57](phases/P2-translator/tasks/T-P2-57-unconverted-record-flows-ill-typed.md) | Extracted declarations whose record flows the translator does not convert emit ill-typed Lean (callback type arguments, function values, variant injection, a non-null assertion's field read) | translate | M |  | T-P3-14 |  | `done` | impl-T-FLOW-06 |
| [T-P2-58](phases/P2-translator/tasks/T-P2-58-verify-workspace-stale-lake-manifest.md) | `verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout of this repository: the build fails, or runs against another `TsLean` | evidence | S |  | — |  | `done` | impl-T-PIPE-04 |
| [T-P2-59](phases/P2-translator/tasks/T-P2-59-map-constructor-argument.md) | `new Map(entries)` with an argument is extracted, and its row `TsLean.JsMap.empty` is applied to the argument: the emitted Lean does not elaborate | translate | S |  | — |  | `done` | impl-T-BLT-08 |
| [T-P2-60](phases/P2-translator/tasks/T-P2-60-bracket-index-semantics.md) | Lower `a[i]` / `s[i]` with bracket-index semantics, not `.at()` (a negative or NaN index reads an element where JavaScript gives undefined) | translate | S |  | — |  | `done` | wf17-impl-T-P2-60 |
| [T-P2-61](phases/P2-translator/tasks/T-P2-61-carried-try-followups.md) | Carried `try` follow-ups: ADR-EL-010 and the E505 title state the narrowed refusal; carry a `Loop.run` loop inside a carrying `try` | translate | M |  | T-P2-33 |  | `done` | wf23-impl-T-P2-61 |
| [T-P2-62](phases/P2-translator/tasks/T-P2-62-schema-nested-record-identity.md) | A Schema.Union alias mapped by declaration text gives a nested Struct/TaggedStruct field a record that the checker path does not reuse: functions that narrow the alias get a second same-shape union and fail in Lean | front | S |  | T-P2-52 |  | `done` | wf30-impl-T-P2-62 |
| [T-P2-63](phases/P2-translator/tasks/T-P2-63-stryker-score-tsir.md) | Raise the Stryker mutation score of @ts-lean/tsir to ≥ 80 (DoD merge-gate 45) | process | L |  | T-P2-16 |  | `done` | wf26-impl-T-P2-63 |
| [T-P2-64](phases/P2-translator/tasks/T-P2-64-stryker-score-front.md) | Raise the Stryker mutation score of @ts-lean/front to ≥ 80 (DoD merge-gate 45) | front | L |  | T-P2-16 |  | `todo` | — |
| [T-P2-65](phases/P2-translator/tasks/T-P2-65-stryker-score-translate.md) | First file of the translate Stryker raise: type-decls.ts ≥ 80 and the package measurement | translate | S |  | T-P2-16 |  | `done` | wf30-impl-T-P2-65 |
| [T-P2-66](phases/P2-translator/tasks/T-P2-66-stryker-pr-gate-ci.md) | Enforce the Stryker score gate per PR in CI (TSL_MUTATION=pr, DoD merge-gate 45) | process | S |  | T-P2-16, T-P2-63, T-P2-64, T-P2-65 |  | `todo` | — |
| [T-P2-67](phases/P2-translator/tasks/T-P2-67-dod-row-47-el-comp-006.md) | DoD merge-gate 47 names EL-COMP-006 §4 as the fourth specification source of the built-in id gate | process | S |  | T-P2-26, T-P2-16, T-TRK-40 |  | `done` | wf29-impl-T-P2-67 |
| [T-P2-68](phases/P2-translator/tasks/T-P2-68-stryker-lean-probe-skip.md) | Mutation runs keep the translate tests that compile with Lean, with the Lean step skipped | process | S |  | T-P2-16 |  | `done` | wf30-impl-T-P2-68 |
| [T-P2-69](phases/P2-translator/tasks/T-P2-69-stryker-translate-close.md) | @ts-lean/translate reaches a Stryker mutation score ≥ 80 (closing full run, DoD merge-gate 45) | translate | M |  | T-P2-65, T-P2-68, T-P2-70, T-P2-71, T-P2-72, T-P2-73, T-P2-74, T-P2-75, T-P2-76, T-P2-83, T-P2-84, T-P2-85, T-P2-86, T-P2-87, T-P2-88, T-P2-89, T-P2-90, T-P2-91, T-P2-92 |  | `todo` | — |
| [T-P2-70](phases/P2-translator/tasks/T-P2-70-stryker-translate-ignore-static.md) | The translate mutation gate ignores static mutants (each one runs the whole suite) and reports how many it left out | process | S |  | T-P2-68 |  | `done` | wf33-impl-T-P2-70 |
| [T-P2-71](phases/P2-translator/tasks/T-P2-71-stryker-translate-model-run.md) | Translate Stryker raise, area model-run: model-run.ts ≥ 80 (ignoreStatic) | translate | M |  | T-P2-70 |  | `done` | wf35-impl-T-P2-71 |
| [T-P2-72](phases/P2-translator/tasks/T-P2-72-stryker-translate-expr.md) | Translate Stryker, area expr: land the first in-process test file and the slice plan (re-scoped) | translate | S |  | T-P2-70 |  | `claimed` | wf35-impl-T-P2-72 |
| [T-P2-73](phases/P2-translator/tasks/T-P2-73-stryker-translate-convert.md) | Translate Stryker raise, area convert: convert.ts, codec.ts, json.ts ≥ 80 (ignoreStatic) | translate | M |  | T-P2-70 |  | `done` | wf35-impl-T-P2-73 |
| [T-P2-74](phases/P2-translator/tasks/T-P2-74-stryker-translate-stmt.md) | Translate Stryker raise, area stmt: stmt.ts, funs.ts, loops.ts, backward-mode.ts ≥ 80 (ignoreStatic) | translate | M |  | T-P2-70 |  | `claimed` | wf35-impl-T-P2-74 |
| [T-P2-75](phases/P2-translator/tasks/T-P2-75-stryker-translate-names.md) | Translate Stryker raise, area names: sourcemap.ts, names.ts, lean-names.ts, scoped-names.ts, lean-tokens.ts, leandoc.ts ≥ 80 (ignoreStatic) | translate | M |  | T-P2-70 |  | `claimed` | wf35-impl-T-P2-75 |
| [T-P2-76](phases/P2-translator/tasks/T-P2-76-stryker-translate-emit.md) | Translate Stryker raise, area emit: print.ts, program.ts, facade.ts, translation.ts, types.ts, oracle.ts, externals.ts, shapes.ts, unions.ts, refusal.ts, library-args.ts ≥ 80 (ignoreStatic) | translate | M |  | T-P2-70 |  | `claimed` | wf35-impl-T-P2-76 |
| [T-P2-77](phases/P2-translator/tasks/T-P2-77-alias-pass-variant-order.md) | A union alias collected before the union that has a nested field's record as a member maps that field to an anonymous record; the checker path later gives the variant record, so a function that narrows the alias gets a second same-shape union | front | S |  | T-P2-62 |  | `done` | wf36-impl-T-P2-77 |
| [T-P2-78](phases/P2-translator/tasks/T-P2-78-literal-named-like-alias.md) | A string literal whose text equals a type alias name is typed as that alias: `mapType` looks the alias up by the reference-site text (`propertyNameOf(at)`), and a literal node's text is its value | front | S |  | T-P2-51 |  | `todo` | — |
| [T-P2-79](phases/P2-translator/tasks/T-P2-79-union-tag-binder.md) | A union variant whose tag is `v` makes the emitted narrowing `\| .v v => some v` fail to elaborate: the pattern variable `v` resolves to the constructor `v` of the union's own namespace | translate | S |  | — |  | `done` | wf36-impl-T-P2-79 |
| [T-P2-80](phases/P2-translator/tasks/T-P2-80-union-narrowing-property-path.md) | A union value reached through a property path and narrowed there (`o.inner._tag === "Ok" ? o.inner.data : …`) is emitted as a projection on the union that does not elaborate | translate | S |  | T-P6-14 |  | `todo` | — |
| [T-P2-81](phases/P2-translator/tasks/T-P2-81-optional-chain-tag-read.md) | An optional-chain read of a union's tag (`u?._tag === "Ok"`, `u?.success === true` on `U \| undefined`) is emitted as a projection on the `Option` that does not elaborate | translate | S |  | T-P6-14 |  | `todo` | — |
| [T-P2-82](phases/P2-translator/tasks/T-P2-82-shared-member-variant-identity.md) | Two unions with a structurally identical member: a narrowed value of the second is typed at the FIRST union's variant record, so its reads are emitted as projections on the union that do not elaborate | front | S |  | T-P6-14 |  | `todo` | — |
| [T-P2-83](phases/P2-translator/tasks/T-P2-83-stryker-translate-expr-s01.md) | Translate Stryker raise, expr.ts slice s01: head: imports and helpers before `emitExprInner` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-84](phases/P2-translator/tasks/T-P2-84-stryker-translate-expr-s02.md) | Translate Stryker raise, expr.ts slice s02: `emitExprInner` up to `case "logic"` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-85](phases/P2-translator/tasks/T-P2-85-stryker-translate-expr-s03.md) | Translate Stryker raise, expr.ts slice s03: `emitExprInner` arms `logic` up to `call` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-86](phases/P2-translator/tasks/T-P2-86-stryker-translate-expr-s04.md) | Translate Stryker raise, expr.ts slice s04: `emitExprInner` arms `call` up to `spreadUpdate` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-87](phases/P2-translator/tasks/T-P2-87-stryker-translate-expr-s05.md) | Translate Stryker raise, expr.ts slice s05: `emitExprInner` arms from `spreadUpdate` to its end ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-88](phases/P2-translator/tasks/T-P2-88-stryker-translate-expr-s06.md) | Translate Stryker raise, expr.ts slice s06: record and spread helpers (`RecordDecl` … `truthiness`) ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-89](phases/P2-translator/tasks/T-P2-89-stryker-translate-expr-s07.md) | Translate Stryker raise, expr.ts slice s07: `thunkList` … `stringPart` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-90](phases/P2-translator/tasks/T-P2-90-stryker-translate-expr-s08.md) | Translate Stryker raise, expr.ts slice s08: `assertNoNestedOption` … before `typeTestDecision` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-91](phases/P2-translator/tasks/T-P2-91-stryker-translate-expr-s09.md) | Translate Stryker raise, expr.ts slice s09: `typeTestDecision`, `typeofUnionEquality` … before `emitOptionalChainCall` ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-92](phases/P2-translator/tasks/T-P2-92-stryker-translate-expr-s10.md) | Translate Stryker raise, expr.ts slice s10: `emitOptionalChainCall` to the end of the file ≥ 80 (ignoreStatic) | translate | M |  | T-P2-72 |  | `todo` | — |
| [T-P2-93](phases/P2-translator/tasks/T-P2-93-union-helper-name-collision.md) | A union variant tagged like one of the union's own helper declarations (`tsTag`, `tsAs_<other tag>`, or a name Lean derives for the inductive) collides with that declaration and the module does not elaborate | translate | S |  | T-P2-79 |  | `claimed` | wf37-impl-T-P2-93 |
| [T-P2-EXIT](phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md) | P2 exit: gates, proof-port report, ADRs Accepted | translate | S |  | T-P2-11a, T-P2-11b, T-P2-11c, T-P2-11d, T-P2-11e, T-P2-11f, T-P2-11g, T-P2-11h, T-P2-11i, T-P2-11j, T-P2-11k, T-P2-11l, T-P2-11m, T-P2-12, T-P2-18, T-P2-19, T-P2-21, T-P2-14, T-P2-16, T-P2-17, T-P0-32, T-P0-33, T-P0-34, T-P0-35, T-P0-37, T-P1-21, T-P0-EXIT, T-P1-EXIT, T-P0-46, T-P2-25, T-P0-45, T-P2-23, T-P2-31, T-P2-24, T-P2-27, T-P2-28, T-P2-32, T-P2-50, T-P2-56, T-BUG-04, T-P2-61, T-P2-63, T-P2-64, T-P2-65, T-P2-68, T-P2-69, T-P2-70, T-P2-71, T-P2-72, T-P2-73, T-P2-74, T-P2-75, T-P2-76, T-P2-83, T-P2-84, T-P2-85, T-P2-86, T-P2-87, T-P2-88, T-P2-89, T-P2-90, T-P2-91, T-P2-92 |  | `todo` | — |

## P3 — Tier-1 ownership, identity and exactness

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P3-01](phases/P3-ownership/tasks/T-P3-01-ownership-spec.md) | Ownership & identity semantics spec | front | M |  | T-P0-10, T-M0-10c, T-P0-EXIT |  | `done` | omp-lean-p1-06 |
| [T-P3-02](phases/P3-ownership/tasks/T-P3-02-local-mutation.md) | Local mutation analysis and the live-iteration rule | front | L |  | T-P3-01, T-P0-07 |  | `done` | omp-lean-p1-06 |
| [T-P3-03](phases/P3-ownership/tasks/T-P3-03-identity-rule.md) | Identity restrictions: primitives only | front | M |  | T-P3-01 |  | `done` | omp-lean-p1-04 |
| [T-P3-04](phases/P3-ownership/tasks/T-P3-04-exactness.md) | Exactness analysis for reflective operations | front | M |  | T-P3-01 |  | `done` | omp-lean-p1-06 |
| [T-P3-05](phases/P3-ownership/tasks/T-P3-05-backward-functions.md) | Owned-parameter mutation as backward functions | translate | L |  | T-P3-02, T-P2-06 |  | `done` | omp-lean-p1-06 |
| [T-P3-06](phases/P3-ownership/tasks/T-P3-06-callbacks-realm.md) | Callbacks, captures and realm assumptions | front | M |  | T-P3-02 |  | `done` | omp-lean-p1-04 |
| [T-P3-07](phases/P3-ownership/tasks/T-P3-07-ownership-corpus.md) | Ownership corpus: positive and negative fixtures | front | M |  | T-P3-08 |  | `done` | wf9-impl-T-P3-07 |
| [T-P3-08](phases/P3-ownership/tasks/T-P3-08-ownership-integration.md) | Integrate ownership passes into extract, TSIR and the translator | front | M |  | T-P3-02, T-P3-03, T-P3-04, T-P3-05, T-P3-06, T-PS-02, T-P0-38, T-P0-39, T-P0-40, T-P0-41, T-P0-42, T-P0-43 |  | `done` | omp-front-p308 |
| [T-P3-09](phases/P3-ownership/tasks/T-P3-09-p309-normative.md) | Normative layer for ADR-EL-012 | front | S |  | T-P3-07 |  | `done` | wf19-impl-T-P3-09 |
| [T-P3-10](phases/P3-ownership/tasks/T-P3-10-external-and-callback-mutation.md) | Mutation the built-in table cannot see: package externals that write their arguments (Ref.set, HashMap in place), non-ES receivers (URLSearchParams, Error.captureStackTrace, structuredClone transfer), and function VALUES that write their arguments | front | M |  | T-P0-47, T-P3-06 |  | `done` | wf35-impl-T-P3-10 |
| [T-P3-11](phases/P3-ownership/tasks/T-P3-11-exactness-enforcement.md) | Enforce R-Exact (TSL-E305) in extraction under a sixth realm assumption (H-12 option b): declared properties are own, enumerable data properties | front | M |  | T-P3-08 | H-12 | `done` | omp-own-311 |
| [T-P3-12](phases/P3-ownership/tasks/T-P3-12-realm-refusals.md) | Enforce the realm refusals of spec 007 §10 (TSL-E310): accessors and valueOf on user data types, reflected realm operations | front | M |  | T-P3-08 |  | `done` | claude-impl-bug05 |
| [T-P3-13](phases/P3-ownership/tasks/T-P3-13-exact-assumption-kind.md) | A dedicated TSIR assumption kind for declared exact boundaries (`//@ exact <param>`), recorded today as `cast` | front | S |  | T-P3-11, T-P0-59, T-CLAIM-07 |  | `done` | impl-p3-13 |
| [T-P3-14](phases/P3-ownership/tasks/T-P3-14-widening-flow-guard.md) | Guard the R-Exact widening check against drift from the translator's record conversions (`coerceValue` call sites) | front | S |  | T-P3-11 |  | `done` | claude-impl-p314 |
| [T-P3-15](phases/P3-ownership/tasks/T-P3-15-non-record-structural-flow.md) | Refuse the structural flow of a non-record value (array, string, Map, function) into a declared record type | front | S |  | T-P3-11 |  | `done` | claude-impl-p315 |
| [T-P3-16](phases/P3-ownership/tasks/T-P3-16-param-reassigned-to-allocation.md) | A parameter reassigned to an allocation and then written: refuse it (TSL-E300), never a pending parameter of a backward function | front | S |  | — |  | `done` | wf14-impl-T-P3-16 |
| [T-P3-17](phases/P3-ownership/tasks/T-P3-17-external-modifies-contract.md) | External contracts: a `modifies`/`captures` clause on the TSIR external record, read by R-External and the backward function | front | M |  | T-P3-10 |  | `todo` | — |
| [T-P3-EXIT](phases/P3-ownership/tasks/T-P3-EXIT-p3-exit.md) | P3 exit: refusal-precision sample, ADR-EL-012 Accepted | front | S |  | T-P3-07, T-P3-09, T-P2-EXIT, T-FLOW-EXIT, T-P3-16 |  | `todo` | — |

## P4 — Differential random testing (translation validation)

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P4-01](phases/P4-drt/tasks/T-P4-01-value-encoding.md) | tsl-value/0 canonical value encoding (TS and Lean) | drt | L |  | T-P0-01, T-P1-06, T-P1-08 |  | `done` | omp-lean-p1-04 |
| [T-P4-02](phases/P4-drt/tasks/T-P4-02-lean-oracle.md) | Lean oracle generation | drt | L | ★ | T-P4-01, T-P2-09 |  | `done` | omp-drt-p402 |
| [T-P4-03](phases/P4-drt/tasks/T-P4-03-arbitraries.md) | Arbitrary deriver: TSIR types → fast-check | drt | L |  | T-P4-01 |  | `done` | omp-lean-p1-04 |
| [T-P4-04](phases/P4-drt/tasks/T-P4-04-ts-runner.md) | TS runner: call the real module, capture results and post-state | drt | M |  | T-P4-01 |  | `done` | omp-lean-p1-04 |
| [T-P4-05](phases/P4-drt/tasks/T-P4-05-drt-gate.md) | Comparator, classification, shrinking and the `ts-lean drt` gate | drt | L | ★ | T-P4-02, T-P4-03, T-P4-04, T-P4-10 |  | `done` | claude-impl-p405 |
| [T-P4-06](phases/P4-drt/tasks/T-P4-06-test262-subset.md) | Curated test262 subset for the built-in models | drt | M |  | T-P4-05, T-M0-03 | H-1 | `todo` | — |
| [T-P4-07](phases/P4-drt/tasks/T-P4-07-drt-mutation.md) | DRT harness mutation check (seeded translator bugs) | drt | M |  | T-P4-05 |  | `done` | claude-impl-p407 |
| [T-P4-08](phases/P4-drt/tasks/T-P4-08-nightly-ci.md) | Nightly CI: DRT nightly profile, canaries, 7-day record | drt | M |  | T-P4-05, T-P0-17, T-P1-11, T-M0-14 | H-10 | `todo` | — |
| [T-P4-09](phases/P4-drt/tasks/T-P4-09-p409-normative.md) | Normative layer for ADR-EL-014 | drt | S |  | T-P4-07 |  | `done` | wf19-impl-T-P4-09 |
| [T-P4-10](phases/P4-drt/tasks/T-P4-10-arbitrary-depth-bound.md) | Arbitrary deriver: a depth-exhausted `ref` generates `undefined`, an ill-typed value (records, unions and enums at the bound) | drt | S | ★ | — |  | `done` | omp-drt-cli |
| [T-P4-11](phases/P4-drt/tasks/T-P4-11-oracle-key-membership.md) | Oracle decoders: map keys and set elements of enum/literal type check membership, not only the key kind | drt | S |  | T-P4-10 |  | `done` | omp-lean-245 |
| [T-P4-12](phases/P4-drt/tasks/T-P4-12-sentinel-string-encoding.md) | tsl-value/0: a string spelled "NaN", "+Inf" or "-Inf" encodes as {utf16}, so no decoder reads it as a number | drt | S |  | — |  | `done` | claude-impl-bug03 |
| [T-P4-13](phases/P4-drt/tasks/T-P4-13-outside-drift-gate.md) | DRT: detect translation defects that only turn answers into model failures (outside-only mutants) | drt | M |  | T-P4-07 |  | `done` | wf9-impl-T-P4-13 |
| [T-P4-14](phases/P4-drt/tasks/T-P4-14-outside-pin-freshness.md) | DRT: the outside pin stays fresh (a declaration unpinned because its module's TSIR changed fails the gate) | drt | S |  | T-P4-13 |  | `done` | wf10-impl-T-P4-14 |
| [T-P4-15](phases/P4-drt/tasks/T-P4-15-drt-aliased-and-function-inputs.md) | DRT generators: shared-reference inputs and function-typed inputs, as ADR-EL-014 promises (or amend the ADR) | drt | M |  | T-P4-09 |  | `todo` | — |
| [T-P4-EXIT](phases/P4-drt/tasks/T-P4-EXIT-p4-exit.md) | P4 exit: DRT gates, ADR-EL-014 Accepted | drt | S |  | T-P4-06, T-P4-07, T-P4-09, T-P4-15, T-P2-EXIT, T-VAL-EXIT |  | `todo` | — |

## PS — SMT Analyzer (Z3): counterexamples and bounded checks

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-PS-01](phases/PS-smt/tasks/T-PS-01-smt-encoder.md) | Z3 dependency and the TSIR → SMT encoder (pure, bounded subset) | smt | L |  | T-P0-11, T-P1-03 |  | `done` | omp-lean-p1-06 |
| [T-PS-02](phases/PS-smt/tasks/T-PS-02-spec-annotations.md) | `//@ requires` / `//@ ensures` annotations → TSIR specs | front | M |  | T-P0-06, T-P0-08 |  | `done` | omp-lean-p1-06 |
| [T-PS-03](phases/PS-smt/tasks/T-PS-03-smt-planner.md) | Query planner and solver driver | smt | M |  | T-PS-01, T-PS-02 |  | `done` | omp-lean-p1-06 |
| [T-PS-04](phases/PS-smt/tasks/T-PS-04-smt-replay.md) | Counterexample reification and replay on real TS | smt | M |  | T-PS-03, T-P4-04 |  | `done` | omp-lean-p1-04 |
| [T-PS-05](phases/PS-smt/tasks/T-PS-05-smt-inputs.md) | SMT-generated DRT inputs for preconditions | smt | S |  | T-PS-03, T-P4-03 |  | `done` | omp-lean-p1-06 |
| [T-PS-06](phases/PS-smt/tasks/T-PS-06-lean-smt-eval.md) | Evaluate lean-smt (cvc5) for kernel-checked SMT goals | lean | M |  | T-P1-09 |  | `done` | omp-lean-p1-06 |
| [T-PS-07](phases/PS-smt/tasks/T-PS-07-claim-levels.md) | Claim levels in reports + the report-claims gate | evidence | M | ★ | T-PS-04, T-PS-10, T-PS-12, T-PS-20, T-P2-10, T-P4-05 |  | `done` | impl-T-CLAIM-05 |
| [T-PS-08](phases/PS-smt/tasks/T-PS-08-analyze-cli.md) | `ts-lean analyze` CLI, bench and analyze report | smt | M |  | T-PS-04, T-PS-05 |  | `done` | omp-lean-p1-04 |
| [T-PS-09](phases/PS-smt/tasks/T-PS-09-ps09-normative.md) | Normative layer for ADR-EL-015 | evidence | S |  | T-PS-07 |  | `done` | wf14-impl-T-PS-09 |
| [T-PS-10](phases/PS-smt/tasks/T-PS-10-early-return-encoding.md) | SMT encoder: early returns guard the rest of the body (a false BOUNDED today) | smt | M | ★ | T-PS-03 |  | `done` | omp-smt |
| [T-PS-11](phases/PS-smt/tasks/T-PS-11-replay-unbound-and-nan-inputs.md) | Replay: unconstrained parameters get a value, and non-integer number models are either replayed or excluded | smt | S |  | T-PS-04 |  | `done` | omp-smt |
| [T-PS-12](phases/PS-smt/tasks/T-PS-12-wire-spec-annotations.md) | Wire `//@ requires` / `//@ ensures` into extraction so `ts-lean analyze` checks them | front | M | ★ | T-PS-02, T-PS-03 |  | `done` | omp-smt |
| [T-PS-13](phases/PS-smt/tasks/T-PS-13-spec-tempdir-signal-cleanup.md) | The spec pass leaves its `.ts-lean-specs-*` directory in the user's project when the process is interrupted | front | S |  | T-PS-12 |  | `done` | omp-smt-2 |
| [T-PS-14](phases/PS-smt/tasks/T-PS-14-bench-median-soft-kpi.md) | TSL-E5 soft-KPI miss: the seeded-bug bench median is 1.35 s against the < 1 s target | smt | S |  | T-PS-11 |  | `done` | omp-smt-2 |
| [T-PS-15](phases/PS-smt/tasks/T-PS-15-smt-precision-followups.md) | SMT precision: unconfirmed-but-sound answers found by the T-PS-10 review (fraction order duality, record inputs in replay, re-solve after an unconfirmed havoc model) | smt | M |  | T-PS-11 |  | `done` | omp-smt-2 |
| [T-PS-16](phases/PS-smt/tasks/T-PS-16-smt-name-injective.md) | `smtName` is not injective: `l:x#2`, `l:x_2` and fresh `l:x` names can spell one SMT symbol | smt | S |  | — |  | `done` | claude-impl-ps16 |
| [T-PS-17](phases/PS-smt/tasks/T-PS-17-smt-fraction-refinement.md) | SMT precision after T-PS-15: re-solve cannot try a second fraction magnitude, and order havocs have no transitivity | smt | M |  | T-PS-15 |  | `done` | claude-impl-ps17 |
| [T-PS-18](phases/PS-smt/tasks/T-PS-18-spec-signal-listener-uninstall.md) | The spec pass's signal listener stays installed for the process lifetime: a host without its own listener is killed only at the next event-loop turn | smt | S |  | T-PS-13 |  | `done` | claude-impl-ps18 |
| [T-PS-19](phases/PS-smt/tasks/T-PS-19-check-isolation-timeout-flake.md) | `check-isolation` "short timeout at its end" answers `unknown` under a loaded `pnpm check` | smt | S |  | — |  | `done` | claude-impl-ps19 |
| [T-PS-20](phases/PS-smt/tasks/T-PS-20-report-counterexample-inputs.md) | `ts-lean analyze` report lists each confirmed counterexample: the inputs and the real result | smt | S | ★ | T-PS-12 |  | `done` | claude-impl-ps20 |
| [T-PS-21](phases/PS-smt/tasks/T-PS-21-bench-bounded-label.md) | `analyze --bench` labels an entry BOUNDED only when every query of it is bounded | smt | S |  | — |  | `done` | claude-impl-ps21 |
| [T-PS-22](phases/PS-smt/tasks/T-PS-22-sigkill-spec-dir-test-race.md) | specs-wiring SIGKILL test kills before owner.json is written under a loaded `pnpm check` | smt | S |  | — |  | `done` | claude-impl-ps18 |
| [T-PS-23](phases/PS-smt/tasks/T-PS-23-specs-sigkill-test-race.md) | specs-wiring SIGKILL test races the spec directory's owner.json under load (reads an empty file): wait for the owner file, not the directory | smt | S |  | — |  | `done` | wf9-impl-T-PS-23 |
| [T-PS-24](phases/PS-smt/tasks/T-PS-24-analyze-claim-scenarios.md) | Acceptance scenarios for the analyze claim levels (BEH-EL-011) and the report refusal (BEH-EL-010) | smt | M |  | T-PS-09 |  | `done` | wf17-impl-T-PS-24 |
| [T-PS-25](phases/PS-smt/tasks/T-PS-25-smt-row-confirmation-from-verdict.md) | smt-analyze/4 rows: the replay-confirmation fact is the row's own verdict word, so a row relabelled unconfirmed → REFUTED (summary re-summed) passes claimInvariants and ts-lean report headlines it REFUTED (INV-EL-011: no level from a producer's own label) | smt | M |  | T-PS-24 |  | `todo` | — |
| [T-PS-EXIT](phases/PS-smt/tasks/T-PS-EXIT-ps-exit.md) | PS exit: SMT gates, ADR-EL-015 Accepted | smt | S |  | T-PS-06, T-PS-08, T-PS-09, T-PS-10, T-PS-11, T-PS-12, T-PS-24, T-PS-25, T-P4-07, T-P2-EXIT, T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01, T-BUG-02 |  | `todo` | — |

## P5 — Library adapters (Effect, Promise, JSON, Schema)

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P5-01](phases/P5-adapters/tasks/T-P5-01-effect-adapter-spec.md) | Effect adapter semantics spec | adapters | M |  | T-P2-06, T-M0-10c |  | `done` | omp-lean-p1-06 |
| [T-P5-01b](phases/P5-adapters/tasks/T-P5-01b-effect-spec-clarifications.md) | Effect adapter spec clarifications from the Lean model | adapters | S |  | T-P5-03a |  | `done` | omp-adapters |
| [T-P5-02](phases/P5-adapters/tasks/T-P5-02-effect-adapter-front.md) | Effect adapter in the front-end (registry and lowering) | adapters | L |  | T-P5-01, T-P0-09 |  | `done` | omp-adapters |
| [T-P5-03a](phases/P5-adapters/tasks/T-P5-03a-effect-lean-model.md) | `TsLean.Lib.Effect` Lean model and spec lemmas | adapters | L |  | T-P5-01, T-P1-09 |  | `done` | omp-adapters-03a |
| [T-P5-03b](phases/P5-adapters/tasks/T-P5-03b-effect-translate.md) | Translator Effect adapter and corpus regeneration | adapters | L |  | T-P5-02, T-P5-03a, T-P5-01b, T-P2-09, T-P3-08, T-CHK-25, T-CHK-37, T-CHK-39, T-CHK-45, T-OUT-16, T-OUT-17, T-TRK-14, T-TRK-16, T-TRK-29, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-BLT-21, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-PIPE-07, T-CHK-28, T-CHK-38, T-OUT-14, T-OUT-19, T-OUT-20, T-OUT-21, T-OUT-23 |  | `todo` | — |
| [T-P5-03c](phases/P5-adapters/tasks/T-P5-03c-effect-drt.md) | DRT support for Effect functions | adapters | M |  | T-P5-02, T-P4-05, T-RUN-01 |  | `done` | wf9-impl-T-P5-03c |
| [T-P5-04a](phases/P5-adapters/tasks/T-P5-04a-effect-proof-port-a.md) | Effect proof port: ClassServicePort, ServicePort, PaymentPort, SignatureHistory | adapters | M |  | T-P5-03b |  | `todo` | — |
| [T-P5-04b](phases/P5-adapters/tasks/T-P5-04b-effect-proof-port-b.md) | Effect proof port: PaymentIdempotency, AuthorizationSafety, DecisionsFailClosed | adapters | M |  | T-P5-03b |  | `todo` | — |
| [T-P5-04c](phases/P5-adapters/tasks/T-P5-04c-effect-proof-port-c.md) | Effect proof port: LedgerAccounting, TransferSafety | adapters | M |  | T-P5-03b |  | `todo` | — |
| [T-P5-04d](phases/P5-adapters/tasks/T-P5-04d-effect-proof-port-d.md) | Effect proof port: SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening | adapters | M |  | T-P5-03b |  | `todo` | — |
| [T-P5-04e](phases/P5-adapters/tasks/T-P5-04e-effect-proof-port-e.md) | Effect proof port: CrossModuleTaggedError, TaggedDataUnion, MatcherUnion | adapters | L |  | T-P5-03b |  | `todo` | — |
| [T-P5-05](phases/P5-adapters/tasks/T-P5-05-async-adapter.md) | Promise/async adapter (sequential semantics) | adapters | M |  | T-P3-06, T-P2-06, T-P4-05, T-P2-10, T-P5-01 |  | `done` | wf7-impl-T-P5-05 |
| [T-P5-06](phases/P5-adapters/tasks/T-P5-06-json-adapter.md) | JSON adapter | adapters | M |  | T-P1-08, T-P3-04, T-P4-05, T-P2-10 |  | `done` | wf9-impl-T-P5-06 |
| [T-P5-07](phases/P5-adapters/tasks/T-P5-07-schema-inputs.md) | Effect Schema as input domains (DRT arbitraries and assumption discharge) | adapters | M |  | T-P5-02, T-P4-03, T-P4-05 |  | `done` | wf10-impl-T-P5-07 |
| [T-P5-08](phases/P5-adapters/tasks/T-P5-08-p508-normative.md) | Normative layer for ADR-EL-016 | adapters | S |  | T-P5-04a |  | `todo` | — |
| [T-P5-09](phases/P5-adapters/tasks/T-P5-09-json-parse-boundary.md) | JSON.parse boundary: a guarded unknown result and the ASSUMED cast | adapters | L |  | T-P5-06, T-P0-45 |  | `todo` | — |
| [T-P5-10](phases/P5-adapters/tasks/T-P5-10-json-stringify-records.md) | JSON.stringify of exact records: the runtime key order | adapters | M |  | T-P5-06 |  | `done` | wf12-impl-T-P5-10 |
| [T-P5-11](phases/P5-adapters/tasks/T-P5-11-effect-drt-gate-wiring.md) | Wire Effect functions into the DRT gate | drt | M |  | T-P5-03c, T-P5-03b |  | `todo` | — |
| [T-P5-12](phases/P5-adapters/tasks/T-P5-12-schema-domain-report-wiring.md) | Wire schema input domains into the DRT run and the verify report (ASSUMED → validated) | adapters | M |  | T-P5-07, T-P5-11 |  | `todo` | — |
| [T-P5-EXIT](phases/P5-adapters/tasks/T-P5-EXIT-p5-exit.md) | P5 exit: adapters, Effect proof port, ADR-EL-016 Accepted | adapters | S |  | T-P5-04a, T-P5-04b, T-P5-04c, T-P5-04d, T-P5-04e, T-P5-03c, T-P5-05, T-P5-06, T-P5-07, T-P5-08, T-P5-09, T-P5-10, T-P5-11, T-P5-12, T-P3-EXIT, T-P4-EXIT |  | `todo` | — |

## P6 — Generality corpus

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P6-01](phases/P6-generality/tasks/T-P6-01-generality-select.md) | Select and vendor the generality corpus | process | M |  | T-M0-03 | H-4 | `done` | omp-proc-m0-06 |
| [T-P6-01b](phases/P6-generality/tasks/T-P6-01b-generality-readmission.md) | Re-admit the generality corpus under D-13: vendor what the rule selects (expected @std/semver@f834d02 and @formkit/tempo@e80e7f2), record each library's D-13 gate config, keep zod unchanged | process | M | ★ | T-P6-01 | H-14 | `done` | wf18-impl-T-P6-01b |
| [T-P6-02](phases/P6-generality/tasks/T-P6-02-generality-census.md) | Generality census and construct-gap ranking | front | M |  | T-P6-01, T-P2-12 |  | `done` | wf9-impl-T-P6-02 |
| [T-P6-03a](phases/P6-generality/tasks/T-P6-03a-generality-proofs-a.md) | Demo properties on generality library A | translate | L | ★ | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-01b, T-P6-26, T-P6-27, T-P6-07, T-P6-08, T-P2-31, T-P6-17, T-P6-18, T-P6-19, T-P6-20, T-P6-21, T-P6-31 |  | `todo` | — |
| [T-P6-03b](phases/P6-generality/tasks/T-P6-03b-generality-proofs-b.md) | Demo properties on generality library B | translate | L |  | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-04, T-P6-01b, T-P6-26, T-P6-27, T-P6-31, T-P6-32 |  | `todo` | — |
| [T-P6-03c](phases/P6-generality/tasks/T-P6-03c-generality-proofs-c.md) | Demo properties on generality library C | translate | L |  | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-04, T-P6-05, T-P6-06, T-P6-08, T-P6-13, T-P6-14, T-P6-18, T-P6-01b, T-P6-26, T-P6-27 |  | `todo` | — |
| [T-P6-04](phases/P6-generality/tasks/T-P6-04-any-typed-boundaries.md) | Split TSL-E100 by origin (explicit `any` vs an untyped JavaScript binding) and verify JavaScript sources only under `checkJs` | front | M |  | T-P6-02, T-P6-25, T-P6-26 |  | `done` | wf25-impl-T-P6-04 |
| [T-P6-05](phases/P6-generality/tasks/T-P6-05-class-type-positions.md) | A class the lowering admits as a record maps to that record where its type is used (TSL-E107 refuses every non-adapter class type today) | front | M |  | T-P6-02 |  | `todo` | — |
| [T-P6-06](phases/P6-generality/tasks/T-P6-06-class-heritage.md) | Class heritage: a class that extends a program class, and a class that extends `Error`, lower to records with the inherited members | front | L |  | T-P6-02 |  | `todo` | — |
| [T-P6-07](phases/P6-generality/tasks/T-P6-07-regex-literal.md) | Regular-expression literals: a RegExp value and its `test`/`exec` (and the string methods that take one) through the built-in catalogue | front | L |  | T-P6-02 |  | `todo` | — |
| [T-P6-08](phases/P6-generality/tasks/T-P6-08-primitive-unions.md) | Unions of primitive types (`string \| number`, `string \| boolean`) map to a Lean sum discriminated by `typeof` | front | M |  | T-P6-02 |  | `done` | wf33-impl-T-P6-08 |
| [T-P6-09](phases/P6-generality/tasks/T-P6-09-class-member-kinds.md) | Class members beyond readonly fields and methods: constructors, accessors and field initialisers lower into the record+methods model | front | L |  | T-P6-02 |  | `todo` | — |
| [T-P6-13](phases/P6-generality/tasks/T-P6-13-generic-type-declarations.md) | Generic type declarations (interfaces, type aliases) map by named instantiation at each use, instead of refusing the declaration | front | L |  | T-P6-02, T-P0-31 |  | `todo` | — |
| [T-P6-14](phases/P6-generality/tasks/T-P6-14-literal-tag-unions.md) | A union of object types discriminated by any common literal-typed property (not only `_tag`/`kind`/`type`; string or boolean literals) maps to a tagged sum | front | M |  | T-P6-02 |  | `done` | wf36-impl-T-P6-14 |
| [T-P6-15](phases/P6-generality/tasks/T-P6-15-conditional-types.md) | Conditional types resolve where the checker can resolve them (at concrete instantiations); a deferred conditional is refused, located, with its check type named | front | M |  | T-P6-02, T-P6-13 |  | `todo` | — |
| [T-P6-16](phases/P6-generality/tasks/T-P6-16-type-parameters-in-bodies.md) | A type parameter inside a type body maps through the instantiation's binding; an unbound one is refused at the use, naming the parameter and its generic | front | S |  | T-P6-02, T-P6-13 |  | `todo` | — |
| [T-P6-17](phases/P6-generality/tasks/T-P6-17-error-constructors.md) | `new Error(msg)` / `new TypeError(msg)` (the ECMA-262 Error constructors) build a modelled error value, and a function that throws several of them has one thrown type | front | M |  | T-P6-02 |  | `todo` | — |
| [T-P6-18](phases/P6-generality/tasks/T-P6-18-es-global-functions.md) | The ES global functions `parseInt`, `parseFloat`, `isNaN`, `isFinite` and the primitive conversion calls `String(x)`, `Number(x)`, `Boolean(x)` get built-in catalogue rows (TSL-E213 "names an ambient declaration" today) | front | M |  | T-P6-02 |  | `claimed` | wf36-impl-T-P6-18 |
| [T-P6-19](phases/P6-generality/tasks/T-P6-19-destructuring-declarations.md) | Destructuring `const`/`let` declarations (`const [a, b] = e`, `const { x, y } = o`, holes and nesting) lower to one binding per name through a single evaluation of the initializer | front | M |  | T-P6-02 |  | `todo` | — |
| [T-P6-20](phases/P6-generality/tasks/T-P6-20-string-relational-comparison.md) | Relational comparison (`<`, `<=`, `>`, `>=`) on two strings (UTF-16 code-unit order) and on `string \| number` operands (the ECMA-262 IsLessThan algorithm) | front | M |  | T-P6-02, T-P6-08, T-P6-18 |  | `todo` | — |
| [T-P6-21](phases/P6-generality/tasks/T-P6-21-number-literal-unions.md) | A union of number literal types (`0 \| 1 \| -1`, the inferred return type of a comparator) maps to the number model instead of TSL-E103 "non-string literal union has no enum form" | front | S |  | T-P6-02 |  | `done` | wf36-impl-T-P6-21 |
| [T-P6-22](phases/P6-generality/tasks/T-P6-22-string-or-array-unions.md) | A union of `string` and string arrays (`string \| string[] \| RegExpMatchArray`) maps to a sum, and the members its kinds share (`length`, `[i]`) lower to a match over it | front | M |  | T-P6-02, T-P6-07, T-P6-08 |  | `todo` | — |
| [T-P6-23](phases/P6-generality/tasks/T-P6-23-literal-union-keyed-record-access.md) | Element access on a `const` object literal with a key whose type is a union of its own keys (`map[op]`, `op: '>' \| '>=' \| …`) lowers to a match on the key (TSL-E214 today) | front | S |  | T-P6-02 |  | `todo` | — |
| [T-P6-24](phases/P6-generality/tasks/T-P6-24-reflection-on-const-object-literals.md) | `Object.keys`/`values`/`entries` on a `const` object literal that no code writes is exact by construction (TSL-E305 "runtime key set is not provably the static type" today) | front | S |  | T-P6-02 |  | `todo` | — |
| [T-P6-25](phases/P6-generality/tasks/T-P6-25-adr-006-types-are-an-input.md) | Amend ADR-EL-006 to "Types are an input" (clauses a to e) and rewrite the matching spec text (008 project loader, subset 002 Type input, 014 reference) under one CCR | process | M | ★ | — | H-14 | `done` | wf18-impl-T-P6-25 |
| [T-P6-26](phases/P6-generality/tasks/T-P6-26-per-flag-strict-gate.md) | The project gate accepts `strict: true` with a strict-family flag turned off: check each strict-family flag on its own (TSL-E002 per flag) | front | S | ★ | — |  | `done` | wf18-impl-T-P6-26 |
| [T-P6-27](phases/P6-generality/tasks/T-P6-27-clause-e-flag-dependent-types.md) | Clause (e): with `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off, every construct that reads a type the flag weakens is lowered from the model or refused at its site; retire the `a:compilerOption` assumption | front | L | ★ | T-P6-25, T-P6-26 |  | `done` | wf18-impl-T-P6-27 |
| [T-P6-28](phases/P6-generality/tasks/T-P6-28-extract-crash-freedom.md) | `ts-lean extract` crashes with an uncaught SchemaError (Declaration id) on badrap/valita@87b62bb instead of a located refusal: fix it, keep a regression fixture, and add a crash-freedom test over the generality corpus | front | M |  | T-P6-01b |  | `done` | wf18-impl-T-P6-28 |
| [T-P6-29](phases/P6-generality/tasks/T-P6-29-census-controls-and-type-input.md) | Generality census: luxon and compare-versions move to a non-scored `controls` group (last rows frozen in retired.md), a per-library type-input line, and the re-measurement of the D-13 corpus | evidence | M | ★ | T-P6-01b, T-P6-26, T-P6-27, T-P6-28, T-P6-04 |  | `done` | wf30-impl-T-P6-29 |
| [T-P6-30](phases/P6-generality/tasks/T-P6-30-unary-plus.md) | Unary `+` on a `string` (and on `number`) lowers to the ToNumber model shared with `Number(x)` instead of TSL-E214 | front | S |  | T-P6-18 |  | `todo` | — |
| [T-P6-31](phases/P6-generality/tasks/T-P6-31-default-parameter-values.md) | Default parameter values (`function f(x: T = e)`) lower to an optional parameter whose `undefined` is replaced by `e`, evaluated at call time, instead of TSL-E230 | front | M |  | T-P6-02 |  | `todo` | — |
| [T-P6-32](phases/P6-generality/tasks/T-P6-32-date-intl-model.md) | A pure `Date` (and the `Intl` members @formkit/tempo uses) library model: time-value arithmetic over a modelled time value, host-dependent reads behind explicit realm assumptions, no facade added to raise TSL-C3 | lean | L |  | T-P6-01b |  | `todo` | — |
| [T-P6-33](phases/P6-generality/tasks/T-P6-33-tsl-c3-counting-definition.md) | H-15: one TSL-C3 counting definition shared by the census and `ts-lean verify` (re-exports out of the denominator, type-only outcomes reported apart, end-to-end counting, a refusal-transparency row); the ≥ 60 % hard threshold does not move | evidence | M | ★ | T-P6-29 | H-15 | `todo` | — |
| [T-P6-34](phases/P6-generality/tasks/T-P6-34-extract-internal-error-exit.md) | `ts-lean extract` reports an internal error it catches as a project refusal (exit 2) instead of `ts-lean internal error` (exit 1) | front | S |  | T-P6-28 |  | `done` | wf27-impl-T-P6-34 |
| [T-P6-35](phases/P6-generality/tasks/T-P6-35-instance-id-user-name-collision.md) | A generic instance's declaration id (`v:<rel>#<generic>__<key>`) is never checked against a user declaration that already has that name | front | S |  | T-P6-28 |  | `done` | wf27-impl-T-P6-35 |
| [T-P6-36](phases/P6-generality/tasks/T-P6-36-anonymous-outcome-id-collision.md) | Two destructuring declarations in one module produce two outcome rows with the same id `v:<rel>#anonymous` | front | S |  | T-P6-35 |  | `done` | wf31-impl-T-P6-36 |
| [T-P6-37](phases/P6-generality/tasks/T-P6-37-ts-nocheck-refused.md) | A source file under `@ts-nocheck` is never verified: refuse it | front | S |  | T-P6-04 |  | `done` | wf36-impl-T-P6-37 |
| [T-P6-38](phases/P6-generality/tasks/T-P6-38-merged-declaration-outcome-rows.md) | Merged and redeclared module declarations give several outcome rows with one id; then assert outcome ids unique program-wide | front | M |  | T-P6-36 |  | `done` | wf34-impl-T-P6-38 |
| [T-P6-39](phases/P6-generality/tasks/T-P6-39-extract-internal-error-mock-order.md) | extract-internal-error.test.ts fails in the full run (vi.mock not applied): make it independent of file order under isolate:false | process | S |  | — |  | `done` | wf33-impl-T-P6-39 |
| [T-P6-40](phases/P6-generality/tasks/T-P6-40-census-retired-literal-pinned.md) | The frozen RETIRED census rows are pinned whole by a test (fields no rendered row shows can change silently today) | process | S |  | T-P6-29 |  | `done` | wf33-impl-T-P6-40 |
| [T-P6-41](phases/P6-generality/tasks/T-P6-41-variant-shape-collision.md) | A narrowed member of a union whose shape equals a variant of an EARLIER union reads as that union's variant: the emitted Lean projects a field of the union itself and does not compile | front | M |  | T-P6-14 |  | `todo` | — |
| [T-P6-EXIT](phases/P6-generality/tasks/T-P6-EXIT-p6-exit.md) | P6 exit: generality gates | process | S | ★ | T-P6-03a, T-P6-03b, T-P6-03c, T-P6-04, T-P6-05, T-P6-06, T-P6-07, T-P6-08, T-P6-09, T-P6-13, T-P6-14, T-P6-15, T-P6-16, T-P6-17, T-P6-18, T-P6-19, T-P6-20, T-P6-21, T-P6-22, T-P6-23, T-P6-24, T-P6-01b, T-P6-25, T-P6-26, T-P6-27, T-P6-28, T-P6-29, T-P6-30, T-P6-31, T-P6-32, T-P6-33, T-P6-37 |  | `todo` | — |

## P7 — Cutover, legacy deletion, rename

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P7-01](phases/P7-cutover/tasks/T-P7-01-cutover-readiness.md) | Cutover readiness review | process | S | ★ | T-M0-EXIT, T-P0-EXIT, T-P1-EXIT, T-P2-EXIT, T-P3-EXIT, T-P4-EXIT, T-PS-EXIT, T-P5-EXIT, T-P6-EXIT, T-P4-08 |  | `todo` | — |
| [T-P7-02](phases/P7-cutover/tasks/T-P7-02-repoint-gates.md) | Re-point DoD gates to `ts-lean`; retire legacy gates | process | M | ★ | T-P7-01 |  | `todo` | — |
| [T-P7-03](phases/P7-cutover/tasks/T-P7-03-delete-legacy.md) | Delete the legacy pipeline and withdraw legacy specs | legacy | M | ★ | T-P7-02 |  | `todo` | — |
| [T-P7-04](phases/P7-cutover/tasks/T-P7-04-rename.md) | Rename to ts-lean and amend the PRD scope (H-3) | process | L | ★ | T-P7-03 | H-3 | `todo` | — |
| [T-P7-05](phases/P7-cutover/tasks/T-P7-05-docs.md) | Documentation set for ts-lean | process | M | ★ | T-P7-03, T-P7-04 |  | `todo` | — |
| [T-P7-06](phases/P7-cutover/tasks/T-P7-06-p706-normative.md) | Normative layer for ADR-EL-017 | process | S |  | T-P7-04 |  | `todo` | — |
| [T-P7-EXIT](phases/P7-cutover/tasks/T-P7-EXIT-p7-exit.md) | P7 exit: cutover complete | process | S | ★ | T-P7-04, T-P7-05, T-P7-06 |  | `todo` | — |

## P8 — Tier-2 heap model (research track)

| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| [T-P8-01](phases/P8-heap/tasks/T-P8-01-heap-memo.md) | Research memo: Tier-2 heap model options | lean | M |  | T-P3-EXIT |  | `todo` | — |
| [T-P8-02](phases/P8-heap/tasks/T-P8-02-heap-prototype.md) | Prototype: verify three refused aliasing examples | lean | L |  | T-P8-01 |  | `todo` | — |
| [T-P8-EXIT](phases/P8-heap/tasks/T-P8-EXIT-p8-exit.md) | P8 research exit memo | lean | S |  | T-P8-02 |  | `todo` | — |

## Active in .tasks

> `.tasks` tasks (federated root, D-01) that are claimed, in progress or in review. Check their `touches` before claiming; the full view is [`.tasks/TRACKER.md`](../.tasks/TRACKER.md).

| ID | Task | Status | Owner | Touches |
|---|---|---|---|---|
| [T-FLOW-32](../.tasks/epics/FLOW/tasks/T-FLOW-32-and-left-operand-flow-site.md) | The left operand of `&&` is a flow site when it is a `boolean` and the result is optional, so `c && p` (`p: boolean \| undefined`) lowers; and `n \|\| p` tests a converted left operand at the type it landed at | `claimed` | wf36-impl-T-FLOW-32 | `packages/tsir/src/flows.ts`, `packages/tsir/test/flows.test.ts`, `packages/translate/src/expr.ts`, `packages/translate/test/truthiness.test.ts`, `packages/translate/test/fixtures/truthiness/**` |
| [T-FLOW-37](../.tasks/epics/FLOW/tasks/T-FLOW-37-no-hand-built-scope-and-d05-literal-gates.md) | No translator test builds a DeclarationScope by hand, and D-05's literal deletion gates hold (or are corrected at the decision level) | `claimed` | wf37-impl-T-FLOW-37 | `packages/translate/test/convert.test.ts`, `packages/translate/test/alias-lens.test.ts`, `packages/translate/test/adapter-json.test.ts`, `packages/translate/test/names.test.ts`, `packages/translate/test/support/**`, `packages/translate/src/scope.ts`, `packages/translate/src/funs.ts`, `packages/translate/src/lean-names.ts`, `scripts/check-regeneration.mjs` |
