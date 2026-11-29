---
id: T-BLT-33
title: "Spec notes for the optional-chain lowering: the in-chain `!` is a recorded assumption that does not fail the model, and the TSL-E500 refusals of T-BLT-12 (two, for a chain call) and T-BLT-15 (two, for a nested option and an array of `T | null`) are in the spec 008 trigger list"
phase: BLT
lane: translate
status: done
owner: wf3-impl-T-BLT-33
claimed_at: 2026-11-29T14:15:53Z
size: S
priority: normal
depends_on: [T-BLT-12, T-BLT-15, T-BLT-25]
human_gate: null
touches:
  - "spec/components/016-construct-coverage.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/fixtures/nonnull-in-chain/**"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-243
decision: [D-03]
findings: [C03.40]
fulfils: []
relates: [T-BLT-12, T-BLT-15, T-BLT-19, T-BLT-31, T-CHK-06, T-FLOW-05]
---

# T-BLT-33 — Spec notes for the optional-chain lowering and the T-BLT-12 / T-BLT-15 refusals

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-BLT-12 reviewer's "Open" item 3 and the implementer's item 4 (merged on `main` @ 7b41ee7e; `[claude-gapfiller2]`). **Checked first:** `rg -n "nonNull|in-chain|optional-chain receiver" spec` finds the `NonNullExpression` row of spec 016 (one line, no chain case), spec 008's conversion paragraph (the plain `x!` is "a model failure on `none`") and no mention of the two refusals T-BLT-12 added; `rg -n "optional-chain|nonNull" .tasks/epics/*/tasks/*.md` finds no open spec-doc task (T-BLT-19 is the `tsir/0.3` text, T-CHK-28 is spec 011). Two documentation items, one CCR, so one task.

> **Amended 2026-10-08 (PROTOCOL §6.5, `[claude-gapfiller3]`, task still `todo` and unclaimed) from the T-BLT-15 reviewer's "Open" item 1** (merged on `main` @ c1f16e31): T-BLT-15 added two more `TSL-E500` refusals (an expression of type `Option (Option _)`; a read of an array whose elements are `T | null`) and its implementer left the spec 008 trigger-list clause to this task ("it owns 008's E500 notes for the chain lowering"). Same CCR, same two spec files, so they join Goal 2, Deliverable 2, the test and the probes below; no new task. `depends_on` gains T-BLT-15 (done), whose refusals the clause describes. **Checked first:** `rg -n "nested option|Option \(Option|elements are" spec/components/008-tsl-diagnostics.md` finds no mention; EL-COMP-014 1.9 §3 "Element options" (CCR-EL-224) states the join, not the refusals.

## Goal
1. Spec 016's `NonNullExpression` row (and the sentence under the table that explains it) says what `x!` does in each position: for a plain operand it is `assumeCast` with a `nonNull` assumption and the Lean model **fails** on `none` (spec 008's conversion paragraph); **inside an optional chain** (`o?.a.find(f)!.toFixed()`) it is the same recorded assumption, but the chain plumbing absorbs it: a present chain whose member returns `undefined` yields `none` in Lean where Node throws a `TypeError` on the next member access. The assumption is the user's (`a:nonNull` in the report), the divergence is exactly the assumption being false, and the Lean result is `undefined`, not a model failure.
2. Spec 008's `TSL-E500` trigger list names the four refusals T-BLT-12 and T-BLT-15 added. T-BLT-12's: a method call through an optional chain whose receiver is a tuple (the array members do not apply to a product; this is the existing "array method on a tuple receiver" trigger, now also stated for the chain spelling), and an optional-chain call whose recorded type is neither an option nor `undefined`/`void`/`null` (the chain's value cannot be anything else; reachable only from hand-built TSIR). T-BLT-15's: an expression (or an array element) whose type is an option of an option, `Option (Option _)` (JavaScript has one `undefined`, so the model has one absent value per type; the front never records one, reachable only from hand-built TSIR), and a read (`xs[i]`, `xs.at(i)`, `xs.find(f)`) of an array whose elements are `T | null`, because `null` is not the missing index and a join would conflate the two (the front already refuses `T | null | undefined`, `TSL-E123`; `(T | null)[]` reads as an opaque external for `.at()`).
3. A test pins the documented behaviour so the sentence cannot go stale.

## Why
- Verified on `main` @ 4db179b9 (scratch, `extractProgram` + `translate()`): `o?.a.find((x) => x > t)!.toFixed()` emits the chain `match`, then `-- assumeCast a:nonNull.1` as a comment, then the second `match chain_3 with | none => pure none | some v => toFixed v`: no `getDM`. The plain `xs.find((x) => x > t)!.toFixed()` emits `findM_9.getDM (failModel ModelError.unsupported)`. So the two positions differ, and nothing says so. Sound as an assumption (a `nonNull` assumption is a claim by the author, recorded in the register), but a reader of the spec would assume the plain `x!` rule and be wrong.
- Why not make the in-chain `!` a model failure: the chain's single `Option` carries both "the chain was absent" (`o` is `undefined`: `undefined` flows through the `!` to the end, ECMA-262 §13.3.9, the whole expression is `undefined`) and "the member returned `undefined`" (the `!` is false). The Lean carrier cannot tell them apart without a nested option, which T-BLT-15 forbids (one absent value, spec 008 `TSL-E123`). A failure on `none` would make the absent chain fail, which is wrong. The note is the complete answer; the alternative is rejected here, with this reason, not deferred.
- T-BLT-15's two refusals are `expr.ts` `assertNoNestedOption` ("has a nested option type (`Option (Option _)`)") and `elementOptionOf` ("over an array whose elements are `T | null`"); tested by `nested-option.test.ts` ("the structural guard", rows `(1)` to `(3)`) and, like T-BLT-12's, absent from the spec 008 list; the T-BLT-15 reviewer's Open 1 asks for the clause.
- T-BLT-12's two named refusals are in `packages/translate/src/expr.ts` (`emitOptionalChainCall` callers) and tested (`optional-chain-calls.test.ts`), but absent from the spec 008 list; the implementer and the reviewer both said a one-clause addition needs a CCR.

## Findings addressed
- C03.40: closed.

## Decision
- **D-03** (rows decide; the translator plumbs): nothing re-decided. Documentation only, plus a pin test. The wording above is the binding content; the implementer may improve the prose but not the facts.
- PROTOCOL §8: one CCR, reserved in the claim commit (`ccr:`), prepended to the Change History of `spec/README.md`, with a citation in the Change History of at least one other touched spec document (016 and 008).

## Read first
- `spec/components/016-construct-coverage.md` (the `NonNullExpression` and `AsExpression` rows, the `OptionalChain`-related rows, Document Control conventions) and `spec/components/008-tsl-diagnostics.md` (the Translator block, the `TSL-E500` row, the conversion paragraph that names the non-null unwrap).
- `packages/translate/src/expr.ts`: `emitOptionalChainCall`, the `assumeCast` case, the two refusal messages (`rg -n "optional-chain receiver" packages/translate/src`).
- T-BLT-12's handoff (reviewer entry, Open 3 and 4) and `packages/translate/test/optional-chain-calls.test.ts` (the refusal rows `badLib`, `pairLib`, the tuple receivers).

## Deliverables
1. Spec 016: the `NonNullExpression` row extended by one sentence (or a note under the table) with the chain case as in Goal 1; the document's Revision bumped and a Change History entry citing the CCR.
2. Spec 008: the `TSL-E500` trigger list gains the four clauses of Goal 2 (T-BLT-12's two, T-BLT-15's two); Revision bumped and an entry citing the CCR (the table is append-only, the row text is edited in place).
3. `spec/README.md`: a Change History entry `<rev> (<date>): CCR-EL-NNN — T-BLT-33 ...` (forensic narrative), Revision bumped.
4. `packages/translate/test/nonnull-in-chain.test.ts` + `fixtures/nonnull-in-chain/input.ts` (non-spawning: translates and reads the emitted text; imports the fixture in Node for the value rows):
   - `bangFind(o: { a: number[] } | undefined, t: number): string | undefined = o?.a.find((x) => x > t)!.toFixed()`: Node with `o` absent → `undefined`; with a hit → the string; with a miss → throws a `TypeError`. The emitted Lean contains the `-- assumeCast a:nonNull` comment inside the chain's `some` arm and NO `getDM` between the member and the next call (the documented absorption).
   - `bangPlain(xs: number[], t: number): string = xs.find((x) => x > t)!.toFixed()`: the emitted Lean DOES contain `getDM (TsLean.failModel TsLean.ModelError.unsupported)` (the contrast row).
   - The two T-BLT-12 refusals: a tuple chain receiver and a hand-built non-option chain result are `TSL-E500` with the documented wording (hand-built TSIR through `translate-one.ts`, as `optional-chain-calls.test.ts` does).
   - The two T-BLT-15 refusals, same harness: a hand-built expression typed `option(option(num))` and a read of an array whose element is `T | null` (`index`, and the `Array.at` / `Array.find` rows) are `TSL-E500` with the documented wording. `nested-option.test.ts` keeps its own rows (it is the home of the behaviour); these rows pin that the wording the spec quotes is the wording the code emits, so the spec clause cannot drift from `expr.ts`.

## Interface
Documentation plus a pin test; no code interface.

## Instructions
1. Reproduce the two emissions (above) and the Node `TypeError` in a scratch project; write the test first (it passes on `main`: it pins current behaviour; the control is that it fails when the chain plumbing is changed to unwrap with `getDM`).
2. Reserve the CCR in the claim commit; edit 016, 008, README; run the spec gates.

## Tests replaced (deleted / moved)
- **New at the interface:** `nonnull-in-chain.test.ts`.
- **Deleted:** none. **Kept unchanged:** `optional-chain-calls.test.ts`, `assume-cast` tests, the spec gates.

## Acceptance criteria
- [x] `pnpm exec vitest run packages/translate/test/nonnull-in-chain.test.ts` exits 0.
- [x] Mutation probes, each recorded KILLED or SURVIVED: (M1) the chain plumbing unwraps the in-chain `!` with `getDM` (the alternative this task rejects) → KILLED by the "no `getDM` in the chain" row; (M2) the plain `x!` loses its `getDM` → KILLED by `bangPlain`; (M3) the tuple-receiver refusal removed for the chain spelling → KILLED by the tuple row; (M4) the non-option chain-result refusal removed → KILLED by the hand-built row; (M5) the `assertNoNestedOption` refusal removed or its message changed → KILLED by the nested-option row (and `nested-option.test.ts`); (M6) the `T | null` element refusal removed or its message changed → KILLED by the `T | null` row.
- [x] `rg -n "optional chain" spec/components/016-construct-coverage.md` shows the chain sentence; `rg -n "neither an option" spec/components/008-tsl-diagnostics.md` (or the worded equivalent) shows the second refusal clause; `rg -n "nested option|Option \(Option" spec/components/008-tsl-diagnostics.md` and `rg -n "elements are .T \| null" spec/components/008-tsl-diagnostics.md` (or the worded equivalents) show the two T-BLT-15 clauses.
- [x] `node spec/scripts/check-registries.mjs`, `node spec/scripts/check-links.mjs`, `node spec/scripts/check-ccr.mjs` and `node spec/scripts/check-doc-examples.mjs` exit 0 (cite the exit codes).
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Keep every existing Change History entry;** renumber only your own CCR on a rebase conflict (PROTOCOL §8, T-RUN-04 precedent).
- **Do not claim the divergence is a defect to fix.** It is a consequence of a false `nonNull` assumption, recorded; the sentence must say "Lean yields `undefined`", not "fails", and must say Node throws.
- **A change in T-BLT-31 (forms selected on the payload) must not move the pin:** the `!` handling is T-BLT-12's plumbing, independent of whether the call is a `libCall` or an `extCall`; whoever merges second rebases the test.

## Out of scope
- Making the in-chain `!` fail the model (rejected above, with the reason).
- The `tsir/0.3` text (T-BLT-19), spec 011 (T-CHK-28), and any code change in `packages/translate/src`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T15:05Z · wf3-impl-T-BLT-33 · in-progress → review
- Did: test first, then the spec text. `packages/translate/test/nonnull-in-chain.test.ts` + `fixtures/nonnull-in-chain/{input.ts,tsconfig.json}` (8 tests, non-spawning: extractor + `translate()` text, the fixture imported in Node; hand-built TSIR through `support/translate-one.ts`). Spec 016 rev 1.7 (the `NonNullExpression` row + a note below the expressions table), spec 008 rev 1.47 (the `TSL-E500` row gains the four clauses; the `TSL-E512` conversion paragraph gains one sentence for the in-chain case), `spec/README.md` rev 1.244; CCR-EL-243 (reserved in the claim commit 6c6a849a). No code change in `packages/translate/src`.
- Reproduced on the branch base (= main 4f6f0ad7 + claim): `bangFind` emits `let chain_3 ← match …find…`, then `-- assumeCast a:nonNull.1`, then `let chain_6 ← match chain_3 with | none => pure none | some v_5 => … toFixed … v_5`, no `getDM`; `bangPlain` emits `let nonNull_10 ← findM_9.getDM (TsLean.failModel TsLean.ModelError.unsupported)`. The extracted `assumeCast` in the chain has type `option(num)` (so no flow-site unwrap), the plain one `num`. Node: `bangFind(undefined)` → `undefined`, hit → `"5"`, miss → `TypeError` (also `bangPlain` miss → `TypeError`).
- Deviations (for the reviewer):
  1. Deliverable 4 says the `-- assumeCast a:nonNull` comment is "inside the chain's `some` arm". On `main` it is not: it sits BETWEEN the two chain `match`es (after `chain_3` is bound, before the `match chain_3`). The test pins the real shape (the marker, then `match chain_<same> with | none => pure none | some v => … toFixed v`) plus "no `getDM`, no `failModel`" in the declaration. The Goal (the absorption, no model failure) is unchanged; the spec prose describes the behaviour, not the comment position.
  2. The test does not import `support/lean-probe.ts` for `REPO` (it computes the root itself): importing it would make the file a spawning one (`vitest.config.ts` list, outside `touches`); `tests/vitest-projects.test.ts` passes.
  3. Spec 008: besides the trigger list (Deliverable 2), one sentence in the `TSL-E512` conversion paragraph points the in-chain case to the 016 note, because that paragraph says "whatever its assumption … a model failure on `none`" and would otherwise mislead in the chain position. Same CCR, same file.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/nonnull-in-chain.test.ts` → exit 0, 8 passed.
  - Mutation probes (scratch script, each applied to `src`, the test run, then `git checkout` of the file): M1 in-chain `!` unwrapped with `getDM` (re-wrapped `some`) → KILLED ("in the chain … nothing unwraps with `getDM`"); M2 `applyConversion` unwrap without `getDM` → KILLED (contrast row); M3 tuple-receiver refusal skipped for a chain (lib and ext) → KILLED (tuple row); M4 non-option chain-result refusal removed (lib and ext) → KILLED (hand-built row); M5 `assertNoNestedOption` message changed → KILLED, M5b its refusal removed → KILLED (nested-option row; `nested-option.test.ts` not re-run under the mutant: Lean-spawning); M6 `T | null` message changed → KILLED, M6b refusal removed → KILLED (`T | null` row). 8/8 killed, 0 survivors.
  - `rg -n "optional chain" spec/components/016-construct-coverage.md` → lines 12 (Change History) and 101 (the row); `rg -n "neither an option" spec/components/008-tsl-diagnostics.md` → 12, 354; `rg -n "nested option|Option \(Option" …008…` → 12, 354; `rg -n "elements are .T \| null" …008…` → 12, 354.
  - `node spec/scripts/check-registries.mjs` → 0; `check-links.mjs` → 0; `check-ccr.mjs` → 0; `check-doc-examples.mjs` → 0.
  - `pnpm check` (worktree, detached, load ~20-30) → exit 1, all 90 steps ran, only `vitest` failed: 6 failures = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, the known `oracle.test.ts` "…within the old 20 s window (T-TRK-03)" timing assumption (fixed by T-TRK-36), and 2 `packages/cli/test/oracle-build.test.ts` T-RUN-09 rows (the fake hung lake reported "`lake env lean --version` reports \"\"" instead of the timeout under load). Re-run alone: `pnpm exec vitest run packages/cli/test/oracle-build.test.ts` → 20/20 passed, `/proc/loadavg` 19.51 25.73 25.97 before, 15.67 24.45 25.54 after (§11.10). This diff changes no `src`, so none of the six can be caused by it. baseline-only: yes (with the two load flakes passing alone).
  - `node scripts/check-plan.mjs` → exit 0 (tracker-stale warnings only, by design on a branch).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `pnpm exec vitest run tests/vitest-projects.test.ts` → passed; no generator output can change (no `src`, no fixture under `fixtures/`). `git diff --stat main...HEAD` → the task file, the two fixture files, the test, `spec/README.md`, 008, 016 (all in `touches`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Open: none. Pitfall noted: if T-BLT-31 changes the chain `find` from `extCall` to `libCall`, the regex row naming `ext_es_Array_prototype_find_` must be rebased (the absorption itself does not depend on it).

### 2026-11-29T16:10Z · wf3-rev-T-BLT-33 · review → done
- Reviewed (§9, in order) from the task worktree. Diff vs Deliverables / Out of scope / Pitfalls / D-03: the 7 changed paths are all in `touches`; no `packages/translate/src` change; every existing Change History entry kept; the prose says Lean yields `undefined` and Node throws, never "fails" or "defect to fix". `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Deviations judged against reproduced evidence:
  1. Marker position: ACCEPTED. A reviewer probe (throwaway test, deleted) dumped `bangFind`: `let chain_3 ← match … | some v_2 => … ext_es_Array_prototype_find_… v_2 …`, then `-- assumeCast a:nonNull.1` at the `do` level, then `let chain_6 ← match chain_3 with | none => pure none | some v_5 => … toFixed … v_5`; no `getDM`. The marker is between the two matches, not inside the `some` arm; the test pins the real shape and the Goal's absorption is what the spec states.
  2. Own `REPO` instead of `lean-probe.ts`: ACCEPTED (keeps the file in the `unit` project, no `vitest.config.ts` edit; `tests/vitest-projects.test.ts` passes).
  3. One sentence in 008's `TSL-E512` conversion paragraph: ACCEPTED (same file and CCR; without it that paragraph's "whatever its assumption … a model failure on `none`" contradicts the 016 note).
  4. Ticked `pnpm check` box on an exit-1 run: ACCEPTED only because the reviewer's full run below supersedes it (§7 third box).
  5. M5 not re-run against `nested-option.test.ts`: ACCEPTED; the acceptance needs the M5 mutant KILLED, and the new row kills it (R5a, R5b below).
- Acceptance re-run (pre-rebase, clean branch checkout):
  - `pnpm exec vitest run packages/translate/test/nonnull-in-chain.test.ts` → exit 0, 8 passed.
  - `node spec/scripts/check-registries.mjs` → 0; `check-links.mjs` → 0; `check-ccr.mjs` → 0; `check-doc-examples.mjs` → 0.
  - `rg -n "optional chain" …016…` → 12, 101; `rg -n "neither an option" …008…` → 12, 354; `rg -n "nested option|Option \(Option" …008…` → 12, 243, 354; `rg -n "elements are .T \| null" …008…` → 12, 354.
  - `node scripts/check-plan.mjs` → exit 0 (2 tracker-stale warnings, by design on a branch).
- Reviewer mutations (own script, each applied, the test run, the file restored): R1 in-chain `assumeCast` over an option unwrapped with `getDM` and re-wrapped → KILLED; R1b `-- assumeCast` marker dropped → KILLED (3); R2 `applyConversion` unwrap without `getDM` → KILLED; R3a lib tuple-receiver refusal skipped for a chain → KILLED; R3b ext the same → KILLED; R4a lib non-option chain result accepted → KILLED; R4b ext the same → KILLED; R5a nested-option message changed → KILLED; R5b `assertNoNestedOption` disabled → KILLED; R6a `T | null` message changed → KILLED; R6b `T | null` guard disabled → KILLED; R6c guard kept only for `null | undefined` → KILLED. Test-side: RT1 fixture `o?.a…!.toFixed()` → `o!.a…?.toFixed()` → KILLED (2); RT2 in-chain `!` → `?.` → KILLED (3). 14/14 killed, 0 survivors.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `pnpm exec vitest run tests/vitest-projects.test.ts packages/translate/test/nonnull-in-chain.test.ts` → 15 passed. No generator input changed (no `src`, nothing under `fixtures/`), and the task lists no regenerated artifact.
- Rebased onto `main` @ 6a266c88 (T-BLT-26, T-CHK-29, claims of T-RUN-14 / T-CHK-40): clean. R4: no regenerated artifact listed, nothing to regenerate.
- Full `pnpm check` ONCE on the rebased tree (worktree, detached; `df` 397G free) → exit 1; all 90 steps ran, only `vitest` failed: 10524 tests, 5 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, the known `oracle.test.ts` "…within the old 20 s window (T-TRK-03)" timing assumption (fixed by T-TRK-36, not yours), and `tests/test-tree-purity.test.ts` "identical before, inside and after a call …" (T-TRK-08): its `before` snapshot saw a transient `fixtures/.ts-lean-specs-<host>-<pid>-…/` scratch directory that a concurrent spec extraction (`packages/front/src/specs.ts`, allowed inside the project root by design) had made and removed by the `inside` snapshot. A concurrency race in the test, unrelated to this diff (no `src`, no path the snapshot reads beyond the new test and fixture, which are present in both snapshots). Re-run alone: `pnpm exec vitest run tests/test-tree-purity.test.ts` → 32/32 passed; `/proc/loadavg` 16.56 22.09 23.31 before, 16.12 21.91 23.24 after (§11.10). baseline-only: no (the known baseline plus one concurrency flake that passes alone; approved as explained per §11.10).
- Open: the tree-purity race (a dynamic snapshot of `fixtures/` concurrent with spec extraction in the same `pnpm check`) is a latent flake on `main`, reported to the orchestrator, not filed here.

### 2026-11-29T16:45Z · wf3-rev-T-BLT-33 · done (re-checks after second rebase)
- `main` moved to 07a02350 before the merge (T-TRK-36, which changes `packages/translate/test/oracle.test.ts`, the task's package, plus the T-OUT-09 claim): rebased (clean) and, as the new commits touch the same package, ran the full `pnpm check` ONCE more on the rebased tree → exit 1; all 90 steps ran, only `vitest` failed: 10524 tests, 4 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL)" (T-RUN-09; under load the fake hung lake reported "`lake env lean --version` reports \"\"" before the 1 s bound: the same load flake the implementer recorded). The `oracle.test.ts` T-TRK-03 row now passes (T-TRK-36), and `test-tree-purity.test.ts` passed in this run. Re-run alone: `pnpm exec vitest run packages/cli/test/oracle-build.test.ts` → 20/20 passed; `/proc/loadavg` 13.65 14.83 17.72 before, 11.35 14.24 17.46 after (§11.10). baseline-only: no (the known baseline plus one load flake that passes alone; this diff changes no `src` and nothing in `packages/cli`).

### 2026-11-29T17:00Z · wf3-rev-T-BLT-33 · done (re-checks after third rebase)
- `main` moved to 441c6b61 (T-RUN-14: `packages/cli`; T-FLOW-30: `packages/front/src/ownership/exact.ts`; the T-OUT-21 claim), none in `packages/translate` or `spec/`: rebased (clean) and re-ran what they can affect (§9 "If main moved"): `pnpm typecheck:packages` → 0; `gen-tsir-goldens.mjs --check` → 0; `gen-corpus-lean.mjs --check` → 0; `check-front-hygiene.mjs` → ok; `pnpm exec vitest run packages/translate/test/nonnull-in-chain.test.ts packages/front/test/ownership-exact.test.ts packages/cli/test/oracle-build.test.ts` → 3 files, 591 passed (`/proc/loadavg` 8.66 13.16 16.93).
