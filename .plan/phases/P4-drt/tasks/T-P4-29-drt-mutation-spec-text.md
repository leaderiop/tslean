---
id: T-P4-29
title: "EL-COMP-009 §8.7 and EL-BEH-006 state the DRT mutation run's nightly escalation and the declaration-level `uncompared`"
phase: P4
lane: drt
status: done
owner: wf118-impl-T-P4-29
claimed_at: 2026-12-19T04:01:02Z
size: S
priority: normal
depends_on: [T-P4-28, T-P6-63]
human_gate: null
touches:
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-349
---

# T-P4-29 — The spec states the DRT mutation run's nightly escalation and the declaration-level `uncompared`

> **Status:** `done` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** T-P4-28 (the code), T-P6-63 (holds both spec files)
> **Filed by:** T-P4-28 (wf96-impl-T-P4-28). T-P4-28 changes `scripts/drt-mutation.mjs`; the two spec files that describe it were held by T-P6-63 (claimed) when T-P4-28 resumed, so T-P4-28 could not edit them (PROTOCOL §6.3(c)).

## Goal
The normative text of the harness mutation check matches `scripts/drt-mutation.mjs` after T-P4-28.

## Why
T-P4-28 changed two rules of the mutation run that EL-COMP-009 §8.7 and EL-BEH-006 state:
1. **Nightly escalation.** A mutant that survives the PR profile (§8.6) is run again under the nightly profile (same seed, the case stream extended to the nightly count), against an unmutated nightly run of the same modules. A kill there records `profile: "nightly"` with the PR result, and the totals count `killedNightly`. A registered equivalence is escalated too, so a claim the nightly run refutes fails the run. TSL-S3 is the nightly configuration (KPI-GATES P4 row 1). The spec still says the run "runs the PR profile" and EL-BEH-006 says it "measures that the PR profile catches".
2. **`uncompared` for translator mutants is judged per declaration.** A translator mutant is `uncompared` when no case of its declaration, or of any corpus declaration whose body names it (transitively, by whole-word match), is compared in the unmutated run. The spec defines `uncompared` over "the modules that can reach it".

## Read first
- `scripts/drt-mutation.mjs` after T-P4-28: the escalation in `main()`, `declarationReachers`, the `uncompared` judgement, and the header comment.
- `spec/components/009-drt-encoding.md` §8.7 (the paragraph starting "`node scripts/drt-mutation.mjs` measures whether the gate catches").
- `spec/behaviors/006-p4-drt.md`, the paragraph starting "`scripts/drt-mutation.mjs` measures that the PR profile catches".
- T-P4-28's handoff log.

## Deliverables
- EL-COMP-009 §8.7: the run, its escalation to the nightly profile, the `killed` record (`profile`), the `uncompared` definition at the declaration level for translator mutants (module level unchanged for model mutants), and the escalation of registered equivalences.
- EL-BEH-006: the same, in one or two sentences.
- `spec/README.md`: a CCR-EL row (reserved at claim), cited in the Change History of both spec docs.

## Instructions
1. Claim with a reserved CCR-EL (PROTOCOL §8).
2. Edit the two paragraphs; describe what the code does, nothing new.
3. Run the spec gates.

## Acceptance criteria
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] The text matches `scripts/drt-mutation.mjs` (reviewer reads both)
- [x] `pnpm check` exits 0 (merge train wf118-train-1, §9.1: exit 0, baseline-only)

## Pitfalls
- Don't change the score formula or the statuses; T-P4-28 did not.

## Out of scope
- Any change to `scripts/drt-mutation.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 wf96-impl-T-P4-28: filed
- Filed from T-P4-28: the spec files are held by T-P6-63 (PROTOCOL §6.3(c), option "file a follow-up task that depends on both").

### 2026-12-19T04:30Z · wf118-impl-T-P4-29 · claimed → in-progress → review
- Claimed in plan commit `3b7ecb146` (CCR-EL-349 reserved; T-P4-28 and T-P6-63 `done`; the only active co-holder of a touched path is T-RUN-07 on `spec/README.md`, whose Change History cell is §8 append-only, and this task edits only that cell). Note: the orchestrator prompt framed this as a change-request fix, but the task was `todo` with no branch or review; it was handled as a new claim, as the prompt's NEW CLAIM line says.
- Did (commit `85fb741ed`, branch `tsl/T-P4-29-drt-mutation-spec-text`):
  - EL-COMP-009 §8.7 (revision 1.27): the run uses the chosen profile (default PR); **nightly escalation** of PR survivors (same seed, case stream extended to the nightly count; judged against an unmutated nightly run of the escalated mutants' modules, built from the unmutated sources; rebuild failure or an unmutated nightly gate failure is exit 2); a nightly kill or error takes the nightly record with `profile: "nightly"` and the PR run as `pr`; `killedNightly` (part of `killed`); a mutant the nightly run does not kill stays `survived` with `nightly`; registered equivalences are escalated too, so a refuted claim fails the run. `uncompared` for a translator mutant is also judged at the declaration level (`declarationReachers`: the declaration and every corpus declaration whose body names a reaching one, transitively, whole-word match, an over-approximation); every other corpus mutant stays at the module level. Read against `scripts/drt-mutation.mjs` `main()` (lines ~1190-1220), `escalated`, `judgeCorpusRun`, `declarationReachers`, `runMutant` (declaration list only for `kind === "translator"`) and the totals.
  - EL-BEH-006 (revision 1.5), the BEH-EL-021 paragraph: the gate (PR, then the nightly escalation) catches the defects; equivalences escalated; declaration-level `uncompared`.
  - `spec/README.md` revision 1.353: CCR-EL-349 row, cited in the Change History of both docs.
  - Score formula, statuses and `tsl-drt-mutation/0` unchanged (Pitfall); `scripts/drt-mutation.mjs` not touched (Out of scope).
- Acceptance:
  - [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`5 registries OK`, `288 active links OK`, `343 registered, 343 cited, coverage OK`).
  - [x] text matches the script: implementer read both (above); the reviewer re-reads.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff is `spec/**` only).
- Cheap gates (branch): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (759 tasks valid, 19 warnings, none for T-P4-29); `node scripts/check-plan.mjs --touches-diff T-P4-29` → exit 0 (3 changed paths, all inside touches on main). No generator output can change (spec text only).
- Pre-review gate: the diff touches no `packages/*` and no check-step input (refusal codes, TSIR, translator output, Lean); the spec gates above are the check-steps it affects.
- Implementer mutations (no code; hand-applied to the CCR wiring): README row CCR-EL-349 deleted → `check-ccr` exit 1 (`CCR-EL-349 cited but not in the Document History register`); both doc citations renamed → `check-ccr` exit 1 (`CCR-EL-349 registered but never cited`).
- baseline-only: n/a (no full run by the implementer, §7). Load at handoff: 19.35.
- Reviewer notes: merge train eligible (no §7 exception; not an exit task). Spec-only: no DRT-mutation sampling applies (the diff changes no mutant, harness or Lean file).


### 2026-12-19T05:10Z · wf118-rev-T-P4-29 · review (approved (train))
- Verdict: **approved (train)**. Status stays `review`; the merge train (§9.1) runs the full gate and merges. Not a solo exception (diff is `spec/**` plus the task file: no §7 (a)/(b), not an exit task).
- §9.1 diff read: 4 paths (`spec/components/009-drt-encoding.md`, `spec/behaviors/006-p4-drt.md`, `spec/README.md`, the task file). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P4-29` → exit 0. Pitfall respected (score formula, statuses, `tsl-drt-mutation/0` unchanged); Out of scope respected (`scripts/drt-mutation.mjs` untouched). `spec/README.md` edit is the Change History cell only (§8 append-only; T-RUN-07 co-holds the file).
- Deviation (prompt framed as a change-request fix, handled as a new claim): checked on main: the claim commit `3b7ecb146` is the first non-`todo` state of the task; no prior branch or review. Accepted.
- Acceptance re-run (reviewer, clean branch):
  - [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`5 registries OK`, `288 active links OK`, `343 registered, 343 cited`).
  - [x] text matches the script: reviewer read `scripts/drt-mutation.mjs` header (l. 69-84), `declarationReachers` (l. 791-822), `judgeCorpusRun` (module-level `uncompared` first, then declaration-level when `declarations` given), `escalated` (killed/error → nightly record + `profile: "nightly"` + `pr`; otherwise PR record + `nightly`), `runMutant` (declarations only for `kind === "translator"`, l. 1092), `main()` l. 1190-1220 (escalation only under `--profile pr`, pending = corpus mutants (`program !== "synthetic"`) with status `survived`, which includes registered equivalences; nightly `cases: null`, same seed; modules = union over the escalated mutants; unmutated rebuild failure or nightly baseline `verdict !== "pass"` → exit 2), totals `killedNightly` (subset of `killed`), `wrongClaims` → exit 1. Every sentence of the new §8.7 and EL-BEH-006 text agrees.
  - [ ] `pnpm check` exits 0: the merge train's full gate (§9.1).
- Reviewer probes (hand-applied, restored with `git checkout <file>`):
  - README CCR-EL-349 row re-attributed to T-P4-28 → `check-plan` exit 1 (`CCR-EL-349 is already registered by T-P4-28`): killed.
  - EL-BEH-006 citation renumbered to CCR-EL-350 → `check-ccr` exit 1 (`CCR-EL-350 cited but not in the Document History register`): killed.
  - EL-COMP-009 header `Revision` reverted to 1.26 while its Change History says 1.27 → `check-registries` and `check-ccr` exit 0: survivor; no gate pins a doc's header revision against its Change History (pre-existing gate scope, not this task's; the branch's revisions are consistent: 1.27 / 1.5 / 1.353).
- Cheap gates (branch): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (759 tasks valid, 20 warnings, stale tracker only by design).
- Pre-merge gate (rebased: `git rebase main` → up to date on `3b7ecb146`): no `packages/*` touched, no regenerated artifact listed (R4 n/a). Spec-reading steps: `spec/scripts/check-{subset-rules,registries,links,doc-examples,ccr}.mjs` → all exit 0; check-step `11-dod-table` (module run) → exit 0; `npx vitest run packages/cli/test/report.test.ts` (reads `spec/components/009-drt-encoding.md`) → 69 passed. Train-bounce guards: `npx vitest run tests/vitest-projects.test.ts packages/tsir/test/spread-calls.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts packages/translate/test/sourcemap.test.ts packages/front/test/adapter-effect.test.ts` → 8 files, 312 passed.
- drt-mutation sampling: n/a (no acceptance command runs `scripts/drt-mutation.mjs`; diff changes no mutant, harness or Lean file).
- baseline-only: n/a (no full run by the reviewer; train). Load: 29.34 18.38 14.82.
- train: ready

### 2026-12-21 · wf118-train-1 · review → done
- Train wf118-train-1 (§9.1), carrying T-P4-29 alone. Boarded at main `60480e26b`, branch head `d98cadb2e` (handoff ended `train: ready`).
- Stack: replayed onto main `60480e26b`. The rebase stopped on `spec/README.md` only (Change History cell, §8 append-only; T-P6-54's CCR-EL-314 entry took 1.353): train wf118-train-1 resolves append-only conflict (spec/README.md): the CCR-EL-349 entry is renumbered **1.354** above T-P6-54's 1.353, README Revision 1.354; folded into the replayed commit `cc4b13eaf` (message names it). `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`5 registries OK`, `288 active links OK`, `344 registered, 344 cited`). EL-COMP-009 1.27 and EL-BEH-006 1.5 merged cleanly. R4: n/a (no regenerated artifact listed).
- full gate: train wf118-train-1, `pnpm check` exit 0 on the stack top `7d4da7258` (`run-check: all steps passed`; vitest 3 failed | 17579 passed, the 3 failures being the known baseline KNOWN-FAILURE `evaluate-decision.differential` tests): baseline-only. Main did not move during the gate. Load after: 5.07 7.39 9.00.
- [x] `pnpm check` exits 0 ticked from this run. Status → done.
