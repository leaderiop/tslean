---
id: T-P0-10
title: "Effect summary and trust annotator"
phase: P0
lane: front
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T18:15:25Z
size: M
priority: normal
depends_on: [T-P0-08]
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/src/extract.ts"
kpis: [TSL-S4]
adrs: [ADR-EL-006, ADR-EL-012]
evidence: []
---

# T-P0-10 — Effect summary and trust annotator

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-P0-12](T-P0-12-cli-extract.md), [T-P3-01](../../P3-ownership/tasks/T-P3-01-ownership-spec.md), [T-P0-18](T-P0-18-thrown-types.md), [T-P0-20](T-P0-20-assumption-lint.md)

## Goal

Every TsirFunction carries an `EffectSummary` (throws, mutated params, mutated captures, async, library effects), and every trust point (`as`, `!`, `any`-typed values, `@ts-ignore`/`@ts-expect-error`, external calls, number inputs) is an `Assumption` in its module.

## Why

The report must never contain a silent trust point (TSL-S4, ADR-EL-006/011). The effect summary drives the translator's pure-vs-monadic choice and P3's ownership analysis.

## Read first

- [TSIR outline › Effect summary, assumptions](../../../reference/TSIR-v0-outline.md)
- [07 §4 type-trust policy](../../../../.research/07-aeneas-for-typescript.md)

## Deliverables

- `effects.ts`: a fixpoint over the call graph (`throws` propagates from callees; externals are conservative `throws: true` unless the contract says otherwise)
- `trust.ts`: a comment scan for `@ts-ignore`/`@ts-expect-error` via `getLeadingCommentRanges`; casts; non-null assertions; `any`
- tests
- summaries and assumptions attached to TSIR in `extract.ts` (review I8)

## Instructions

1. Mutual recursion: iterate to a fixpoint (monotone booleans).
2. Number inputs: every function parameter of type `num` gets a `numberInput` assumption **only if** the task's policy flag says so (default: recorded once per function as 'inputs range over all JS numbers', see the JsNum inputs section).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/effects-trust.test.ts` passes
- [x] a fixture with `x as Foo` yields exactly one `cast` assumption at the right span
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `@ts-expect-error` on a line that has no error is itself a compile error, so the loader refuses the file anyway. Don't double-report.

## Out of scope

- Using the summaries (P2/P3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T23:24Z · omp-proc-m0-06 · in-progress → review
- Did: `packages/front/src/effects.ts` — `refineThrowEffects(program)` runs a monotone fixpoint over the program's call graph: direct `throw` marks a function throwing; `call` edges propagate throws from callees to callers; package/lib callees missing the registry are conservative `throws: true` unless the external contract records otherwise; iterated to a fixed point (monotone booleans), then effects are mutated in place on the built program. `packages/front/src/trust.ts` — the trust annotator: `scanTsIgnoreComments` (line scan over the whole file — a marker may sit before any statement or inside a function body, so statement-boundary heuristics would miss it), `scanAnyTypedValues` (checker-intrinsic `any` walk — the remote type objects expose `intrinsicName`, and error types' flag bits overlap `any`'s, so the intrinsic name is the discriminator), and `numberInputAssumption` (one `numberInput` assumption per function with a `number` parameter, per the JsNum inputs policy; `off` policy disables). `packages/front/src/extract.ts` — the public `extractProgram` wires the annotate pre-hash hook: refines throws, appends trust assumptions per module. `packages/front/src/lower/module.ts` — `buildProgram` exported; `ExtractOptions` gained the annotate hook `(program, project) => void` invoked before the content hash. Fixture `packages/front/test/fixtures/effects/` + battery `packages/front/test/effects-trust.test.ts`.
- Acceptance: `pnpm vitest run packages/front/test/effects-trust.test.ts` → exit 0, 10/10 (cast: `castTrust`'s module carries EXACTLY one `cast` assumption spanning the `as Foo` expression; thrower/caller propagation; conservative external throwing; any/tsIgnore/numberInput counts); the cast trust point rides the lowering's `assumeCast` (freshAssumption, T-P0-06) so span/file/line match the expression; `pnpm check` → exit 0 on the branch (all check-steps green: ratchet, determinism 47/47, tsir-determinism 2/2, dashboard 32/32 + 36/36, Vitest green incl. gen/serializer suites from the new neighbors, TsLean axiom audits, package typecheck, hygiene); `node scripts/check-plan.mjs` → exit 0 (150 tasks); spec gates (ccr: unchanged count — no new CCR: no spec/ document touched; registries 5 OK; links 148 OK); `git diff main --stat` → 8 files: 4 touch-paths + fixtures/effects (2, `fixtures/gen` untouched) + task file. Branch rebased onto main tip (T-P2-02 era); post-rebase battery + typecheck + hygiene re-verified green.
- Evidence: branch `tsl/T-P0-10-effect-summary` at the review flip; worktree `../tsl-T-P0-10`; battery `packages/front/test/effects-trust.test.ts`; fixture `packages/front/test/fixtures/effects/input.ts`.
- Deviations: (1) the number-input policy default records ONCE PER FUNCTION (the task's default), not per parameter — a per-parameter variant would need a policy extension; the `off` mode disables entirely. (2) `getLeadingCommentRanges` does not exist on the TS 7 unstable sync API — the tsIgnore scan is a deterministic line scan over `sourceFile.text` (equivalent coverage: every marker line yields exactly one assumption, including in-body markers that statement-boundary heuristics would miss). (3) `EffectSummary` fields other than `throws` (mutatesParams/mutatesCaptures/libEffects/async) were already computed at lowering time in T-P0-08's `effectSummary` — this task's fixpoint refines `throws` over the call graph on top; the naive lowering-time throws value is overwritten by the fixpoint result. (4) Any-typed PARAMETERS are refused by the type mapper (TSL-E100) before the trust scan runs — the any-assumption therefore records the TRUST SCAN's source-level view (e.g. an `any` import alias), independent of refusal outcomes.
- Open: none.
- Next: T-P0-12 (cli-extract) can expose `extractProgram` + outcomes via the CLI; P2 consumes the refined `throws` for pure-vs-monadic choice; T-P0-20 (assumption lint) consumes `module.assumptions` (cast/any/tsIgnore/numberInput kinds).
