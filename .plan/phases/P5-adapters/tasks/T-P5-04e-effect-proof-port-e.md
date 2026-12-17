---
id: T-P5-04e
title: "Effect proof port: CrossModuleTaggedError, TaggedDataUnion, MatcherUnion"
phase: P5
lane: adapters
status: done
owner: wf102-impl-T-P5-04e
claimed_at: 2026-12-17T07:13:34Z
size: L
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "proof/TsLeanProofs/CrossModuleTaggedError.lean"
  - "proof/TsLeanProofs/TaggedDataUnion.lean"
  - "proof/TsLeanProofs/MatcherUnion.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P5-proof-port/T-P5-04e.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-04e — Effect proof port: CrossModuleTaggedError, TaggedDataUnion, MatcherUnion

> **Status:** `todo` · **Size:** L · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Port CrossModuleTaggedError, TaggedDataUnion, MatcherUnion (≈ 35 theorems) to the new model, or document each as obsolete with evidence, in `.plan/reports/P5-proof-port/T-P5-04e.md`.

## Why

The PRD's headline use cases must be PROVEN in the new pipeline before cutover (ARCHITECTURE cutover checklist).

## Read first

- the legacy proofs
- the translated corpus modules
- EV-04, EV-13

## Deliverables

- ported proofs + the report file

## Instructions

1. Add imports to `proof/TsLeanProofs.lean` (append-only).
2. Use only the facade.

## Acceptance criteria

- [x] `lake build TsLeanProofs` exits 0
- [x] the axiom check passes
- [x] every listed theorem appears in the report
- [x] the verify report and digest are regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`); the claims part changes only by the added theorems (R2/R3)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't reintroduce Nat. Preconditions carry the domain.
- 'Obsolete' needs a concrete reason.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T08:00Z · wf102-impl-T-P5-04e · claimed → in-progress → review
- Scope note: the orchestrator's prompt was framed as a "reviewer requested changes" resume, but the task was `todo` on `main` with no branch, worktree or handoff. Its findings were standing instructions, not review findings. I therefore claimed it per §5 (`97da925b3`) and implemented it. D-21 (mutation runs deferred) does not park this task. No Stryker run and no spool job were involved. The only mutants were hand-applied (§7).
- Did: `proof/TsLeanProofs/TaggedDataUnion.lean` (12 legacy theorems restated over `TsLeanCorpus.Apps.TaggedDataUnion`, + `errorCode_total`); `proof/TsLeanProofs/MatcherUnion.lean` (18 of 21 legacy theorems restated over `TsLeanCorpus.Apps.MatcherUnion`, + builder equations, `_rec` forms over the union constructors, `matcherDepth_leaf`, `matcherDepth_step_int`, `matcherKind_total`); two import lines appended to `proof/TsLeanProofs.lean`; report `.plan/reports/P5-proof-port/T-P5-04e.md` (all 35 legacy theorems, one row each); digest regenerated. Facade only (`open TsLean TsLean.Spec`, `rw [f]` on the `partial_fixpoint` equation, `simp`, `decide`). No `Nat`: depth is `JsNum` and the integer step carries `safeInt` premises.
- Obsolete (5): `valueRefKind_{subject,action,literal}`, because `valueRefKind` is refused `TSL-E203` at `void exhaustive` (`apps/matcher-union.ts:154:7`); `failureSubjectId_{reads_own_field,concrete}`, because `AccessFailure` is refused `TSL-E101` for its `cause: Schema.Defect()` (`unknown` in a data-class field, deliberately refused by T-P0-46; T-P5-02 handoff line 103) and `failureSubjectId` is refused with it. The emitted CrossModuleTaggedError module is empty, so no proof file is created for it (no theorem can be stated). The located diagnostics come from `pnpm ts-lean extract --project fixtures/tsconfig.json --json` and are confirmed by `fixtures/golden/tsir/manifest.json` `refused`. In Node all five legacy claims still hold for the TypeScript program (probe in the report): obsolete by refusal, not false.
- Acceptance:
  - `lake build TsLeanProofs` → exit 0 (95 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, "94 source files … clean"
  - every listed theorem appears in the report: 35/35 rows (legacy counts CrossModuleTaggedError 2, TaggedDataUnion 12, MatcherUnion 21)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 831 theorems 831 PROVEN; TSL-C3 78.75 % (unchanged)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path in the diff)
- Pre-review gate: `npx vitest run packages/cli` (the digest is under `packages/cli`) → exit 0, 36 files, 890/890 (load ~40) · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No `packages/*/src`, TSIR, corpus or translator input changed, so steps 71-75 do not apply.
- Cheap gates: `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → exit 0, ok · `node scripts/check-plan.mjs` → exit 0 (warnings only) · `node scripts/check-plan.mjs --touches-diff T-P5-04e` → exit 0, 5 paths all inside touches on main.
- Tree: `467538b3a951018109406515748d921acf9c9de8` (HEAD `82d1d439d`, before this entry); base `main` `b35c861f2`.
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, each a `lake build` of the proof module, restored afterwards): m1 `errorCode_missingResource` expects "ACL002" → killed (TaggedDataUnion.lean:58) · m2 `isAllow_deny` expects true → killed (:95) · m3 `matcherDepth_three_layers` expects int 2 → killed (MatcherUnion.lean:223) · m4 `isLeafMatcher_someMatch` expects true → killed (:108) · m5 corpus `errorCode` "ACL003"→"ACL009" → killed (`errorCode_invalidBoundedPermits`) · m6 corpus `matcherDepth` FieldMatch arm adds 2 → killed (`matcherDepth_fieldMatch_rec`) · m7 corpus `matcherKind` "every"→"evry" → killed (`matcherKind_everyMatch`). 7/7 killed, no survivors.
- Regenerated artifacts: `packages/cli/test/golden/corpus.report.digest.json` changed (`82d1d439d`). Claims part `main` → branch (`jq '{verdict, steps, summary, register, theorems}'`): `verdict` pass and `steps` the same; `register` the same; `theorems` +45 entries, all PROVEN (13 `TsLeanProofs.TaggedDataUnion.*`, 32 `TsLeanProofs.MatcherUnion.*`), none removed or changed; `summary` theorems/proven 786 → 831, declarationsWithProvenTheorems 179 → 197 (the 12 MatcherUnion functions and traceLabel/tracePolicyTag gain theorems), theoremsAboutNoDeclaration 157 → 158 (`matcherDepth_step_int`, about `JsNum.add` only). Determinism: the generator run twice → byte-identical digest.
- Flakes: none.
- Evidence: `.plan/reports/P5-proof-port/T-P5-04e.md`; commits `1d738244c`→rebased `64b8d4a52`, `82d1d439d`.
- Deviations: (1) touches amended on `main` by plan commit `2dd509c0b`: +`packages/cli/test/golden/corpus.report.digest.json` (§8 R1/R3: the new theorems enter the digest), with the R2 acceptance line, mirroring T-P5-04b. Not an estimate miss (no `src` file). (2) `.reports/tsl/verify/report.json` is rewritten by the generator but is not in touches and no gate reads it, so it is not committed (restored). (3) No `proof/TsLeanProofs/CrossModuleTaggedError.lean` (module empty, above), although it is listed in touches.
- Open: none filed. `valueRefKind` becomes portable if a future task admits `void` of a `never`-typed exhaustiveness witness (no open task covers `TSL-E203`); `failureSubjectId` if a data-class `unknown` field is admitted.
- Next: review. Proof-port siblings T-P5-04a..d append import lines to `proof/TsLeanProofs.lean` (append-only, keep both on rebase), and T-P5-04b/d and T-P5-13 also regenerate the digest (regenerated artifact: rerun the generator after rebase, never hand-merge).

### 2026-12-17T08:10Z · wf102-rev-T-P5-04e · review → review (approved (train))
- Verdict: **approved (train)**. Reviewer is a different agent from the implementer; nothing taken from the implementer's log.
- §9.1 (diff): rebased onto `main` `a9d4e4570` (only plan commits since base `b35c861f2`; clean, no conflict). 6 paths changed, `node scripts/check-plan.mjs --touches-diff T-P5-04e` → exit 0, all inside touches on `main`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables met: legacy counts re-derived from `proof/Proof/{CrossModuleTaggedError,TaggedDataUnion,MatcherUnion}.lean` = 2 + 12 + 21 = 35, every name has a report row. Pitfalls: no `Nat` in the new proofs (only in doc comments naming the legacy types); facade only. Obsolete reasons checked: `fixtures/golden/tsir/manifest.json` lists `AccessFailure`, `failureSubjectId` and `valueRefKind` under `refused`; `lean/TsLeanCorpus/Apps/CrossModuleTaggedError.lean` has no declaration.
- Deviations judged: (1) digest touches amend `2dd509c0b` is on `main` with the R2 line: correct per §8 R1/R3. (2) `.reports/tsl/verify/report.json` not committed: not in touches, no gate reads it; accepted. (3) no `CrossModuleTaggedError.lean`: reproduced, the emitted module is empty; accepted (an unused touch is not a scope breach). (4) fresh claim: consistent with the task's `main` history. (5) load: noted.
- Acceptance (re-run on the rebased tree):
  - `lake build TsLeanProofs` → exit 0 (95 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, 94 source files, clean
  - report rows: 35/35 legacy theorems present
  - R4: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 831/831 PROVEN, TSL-C3 78.75 %; digest byte-identical to the branch's (no regeneration commit needed). Claims part vs rebased `main`: `verdict`, `steps`, `register` identical; `theorems` +45, all `TsLeanProofs.{TaggedDataUnion,MatcherUnion}.*` PROVEN, none removed or changed; `summary` 786 → 831 theorems/proven, declarationsWithProvenTheorems 179 → 197, theoremsAboutNoDeclaration 157 → 158: all explained by the implementer's handoff.
  - `pnpm check` exits 0: left to the merge train (§9.1 full gate).
- Pre-merge gate: `npx vitest run packages/cli` → exit 0, 36 files, 890/890 (incl. `verify.test.ts`; load ~49-55) · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → ok · `node scripts/check-plan.mjs` → exit 0.
- Reviewer mutations (hand-applied, `lake build` of the proof module, restored; D-21 keeps these; no Stryker run): r1 `missingAttribute_concrete` expects "rol" → killed · r2 `fieldMatchField_nested` expects the inner "b" → killed · r3 `matcherKind_exists` expects "eq" → killed · r4 corpus `stampSubjectId` returns `self.event` → killed (`TaggedDataUnion.lean:117`) · r5 corpus `isLeafMatcher` SomeMatch arm returns true → killed (`MatcherUnion.lean:108`) · r6 corpus `matcherDepth` leaf returns `int 1` → killed (`MatcherUnion.lean:149`). 6/6 killed, no survivors; tree restored and rebuilt clean.
- Tree: `5a618118857930d26c9ae948225abd935fd28539` (rebased, before this entry). Baseline-only: n/a (full gate is the train's). Flakes: none.
train: ready

### 2026-12-17T12:45Z · wf102-train-2 · review → done
- Train: wf102-train-2 (PROTOCOL §9.1), carried T-P5-04c, T-P5-04a, T-P5-04e, T-P5-13 in that order; every branch ended with `train: ready`. Stacked on `main` `69ef76c87` for the gate (gated top `48aa66525`), then rebased onto `main` `f1f29e94f` before the merge: 4 plan-only commits (T-P2-158 claim and touches amends: its task file and `.plan/TRACKER.md`), none in this train's paths, so only `node scripts/check-plan.mjs` was re-run (exit 0) per the §9 step 3 rule.
- Train work on this branch: the stack pick of `495a242fc` stopped on `proof/TsLeanProofs.lean` (append-only import block, both sides kept in stack order: T-P5-04a's lines, then this task's two) and of `e5cc8326d` on `packages/cli/test/golden/corpus.report.digest.json` (regenerated artifact: this branch's side taken; the stack-top R4 regeneration on T-P5-13 supersedes it). No other change.
- full gate: train wf102-train-2, `pnpm check` on the stack top `48aa66525` → exit 1 at check-step 68-test-time-budget, baseline-only: yes (no failure is the train's). (1) Step 68: `packages/front/test/lower-panic.test.ts > … > unknown-inspection: typeAt` over its 20020 ms allowance, still over when re-run alone (27423 ms, load1 16.66); it reproduces on `main` `69ef76c87` alone (27316 ms and 30470 ms, load1 13.8-16.9) as on the stack top (24825 ms and 32024 ms, load1 14.1): not the train's (§9.1 step 5, §11 rule 10). Every other test over budget in step 68 was within budget alone (load). (2) Because the gate aborts at step 68, the rest was run on the same top: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 70-front-hygiene … 90-report-claims (all 21 modules) → exit 0, each ok; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --vitest-only` → 17127 tests, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and 1 unexpected, `packages/cli/test/drt-gate.test.ts > … > leakyExit (shared worker, 3 cases)` ("expected 0 to be greater than 0" on the fault count), which passes re-run alone (`-t leakyExit`: 2 passed, load1 21.18): a load flake (§11 rule 10), outside the train's diff (no `packages/cli/src` or `packages/drt` change). Steps 10-67 and the static/Lean checks before 68 all ok in the full run (load1 19.4 at start, 51-69 during the front suite).
- Acceptance: `pnpm check` exits 0 → ticked from the train's full gate as baseline-only (above).
- Status: done.
