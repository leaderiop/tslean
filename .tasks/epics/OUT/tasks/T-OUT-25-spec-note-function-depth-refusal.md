---
id: T-OUT-25
title: "Spec note: spec 008's TSL-E500 trigger list names the function-body depth refusal of T-OUT-21"
phase: OUT
lane: translate
status: done
owner: wf4-impl-T-OUT-25
claimed_at: 2026-11-29T18:30:21Z
size: S
priority: normal
depends_on: [T-OUT-21]
human_gate: null
touches:
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/elaboration-depth-spec.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-244
decision: [D-05]
findings: [C10.22]
fulfils: []
relates: [T-OUT-21, T-OUT-23, T-OUT-17, T-BLT-33]
---

# T-OUT-25 — Spec 008 names the function-body depth refusal

> **Filed 2026-11-29 under PROTOCOL §6 step 5** from the T-OUT-21 review (finding F3, `[wf3-impl-T-OUT-21]`). Documentation only: no code changes. **Checked first:** `rg -n "too deep|elaboration budget|elaborationDepth" spec` finds no mention of the T-OUT-21 refusal; the open tasks that touch `spec/components/008-tsl-diagnostics.md` (T-FLOW-24, T-CHK-39) are about other codes, and T-BLT-33 (the last E500 trigger-list task) is `done`.

## Goal
1. Spec 008's `TSL-E500` trigger list gains one clause: a function whose emitted `do` block is estimated deeper than the elaboration budget (`ELABORATION_BUDGET`, 400, against Lean's `maxRecDepth` 512; `packages/translate/src/funs.ts` `elaborationDepth`) is refused at the function with the detail "has a body too deep for Lean to elaborate: its `do` block nests N elaboration steps deep, over the budget of 400 (Lean's `maxRecDepth`); split it into smaller functions", and its callers are `TSL-E507`. The clause says the estimate is calibrated on real Lean (a heuristic, not a proof) and that a function it admits that Lean still rejects is a loud elaboration error, never a silent value.
2. A test pins the clause against the code (the budget and the message stem), so the sentence cannot go stale.

## Why
T-OUT-21 (C10.18) added the refusal as the existing `TSL-E500` with a specific detail and no new code, because `spec/` was outside its `touches` and it reserved no CCR (its deviation 3). Spec 008's `TSL-E500` row therefore does not list this trigger. The T-OUT-21 reviewer asked for the follow-up to be carried by a task (finding F3), as T-BLT-33 carried the triggers of T-BLT-12 and T-BLT-15.

## Findings addressed
- C10.22: closed by Deliverables.

## Decision
- **D-05:** nothing re-decided; the refusal is T-OUT-21's. Documentation plus a pin test.
- PROTOCOL §8: one CCR, reserved in the claim commit (`ccr:`), prepended to the Change History of `spec/README.md`, with a citation in the Change History of spec 008.

## Read first
- `spec/components/008-tsl-diagnostics.md` (the Translator block, the `TSL-E500` row, revision 1.47 / CCR-EL-243 as the model of a trigger-list addition).
- `packages/translate/src/funs.ts` (`ELABORATION_BUDGET`, `elaborationDepth`, the refusal in `emitFunction`) and the T-OUT-21 handoff (calibration, margin).
- If T-OUT-23 has landed and added depth refusals of its own, state them in the same clause.

## Deliverables
1. Spec 008: the `TSL-E500` trigger list gains the clause of Goal 1; Revision bumped and a Change History entry citing the CCR (the row text is edited in place).
2. `spec/README.md`: the CCR entry prepended to the Change History cell, Revision bumped.
3. `packages/translate/test/elaboration-depth-spec.test.ts`: reads spec 008 and asserts the clause names the budget `ELABORATION_BUDGET` and the refusal's message stem as `funs.ts` writes it.

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/elaboration-depth-spec.test.ts` → exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The clause states what the code does; it must not promise that every function Lean rejects on depth is refused (the estimate is calibrated, not exact).

## Out of scope
- Any change to the estimate or the budget (T-OUT-21, T-OUT-24); constants (T-OUT-17, already in spec 008 revision 1.44).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T18:49Z · wf4-impl-T-OUT-25 · in-progress → review
- Did: `spec/components/008-tsl-diagnostics.md` revision 1.48: the `TSL-E500` row (edited in place) gains the T-OUT-21 clause: a function whose emitted `do` block is estimated deeper than `ELABORATION_BUDGET` = 400 (against Lean's `maxRecDepth` of 512; `elaborationDepth` in `packages/translate/src/funs.ts`) is refused at the function with the detail quoted verbatim (estimate written `N`), its callers are `TSL-E507`; the estimate is calibrated on real Lean (4.34), a heuristic, not a proof: it does not promise every depth failure is refused, an admitted function Lean still rejects is a loud elaboration error at that function, never a silent value, and the margin refuses some functions Lean accepts (Pitfall honoured). Change History entry 1.48 cites CCR-EL-244. `spec/README.md` revision 1.245: CCR-EL-244 entry prepended. New `packages/translate/test/elaboration-depth-spec.test.ts` (non-spawning, hand-built TSIR via `translateOne`, 5 tests): a straight line of `ELABORATION_BUDGET + 50` plain `let`s is refused `TSL-E500` and its caller `TSL-E507`; `ELABORATION_BUDGET - 50` is emitted; the spec row contains the translator's actual detail with the number replaced by `N` (so budget and stem are pinned against the code, not a copy); the row names `` `ELABORATION_BUDGET` = <constant> ``, `maxRecDepth` of 512, `elaborationDepth` in `funs.ts`, the `TSL-E507` callers and the calibrated-not-exact caveat. Written test-first: red on the 3 spec tests before the spec edit (commit fe186b7a), green after (3232d409).
- Acceptance:
  - `pnpm vitest run packages/translate/test/elaboration-depth-spec.test.ts` → exit 0, 5 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (check-ccr: 241 registered, 241 cited, coverage OK)
  - `pnpm check` (worktree, detached) → exit 1, baseline-only: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus the known load flake `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)" (received "`lake env lean --version` reports \"\"" under load); every other step of the summary `ok` (89 ok, only `vitest` FAILED); Test Files 2 failed | 309 passed, Tests 4 failed | 10603 passed
  - `node scripts/check-plan.mjs` → exit 0, 524 tasks valid (2 warnings: both trackers stale on the branch, by design)
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok). No generator's output can change (spec text and one test only), so no `--check` runs beyond those inside the full check (steps 49, 72, 74, 77, 78 ok).
- Tree: c545e6f003bee9fc5b93f486be769f2d322a254d (before this commit's task-file edit); base 56b06e27bdb08b456fe2f3795f5606d058bfd51d
- Baseline-only: yes
- Probes: mutations (`<scratchpad>/wf4-impl-T-OUT-25/mutate-T-OUT-25.py`, judged by the new test): 9 run, 9 KILLED, 0 survivors. Code: M1 budget 400→410, M2 stem "smaller functions"→"smaller pieces", M3 refusal code E500→E502, M4 check disabled, M5 "`maxRecDepth`"→"`maxHeartbeats`" in the message. Spec: S1 row budget 400→401, S2 stem drift ("nests N steps deep"), S3 callers E507→E502, S4 drops "never a silent value".
- Regenerated artifacts: unchanged (none listed, none touched).
- Flakes: `packages/cli/test/oracle-build.test.ts` failed in the full run, passed alone (22/22); load average 15.62 16.01 23.59 before the re-run, 15.04 after (23-34 during the full run).
- Evidence: commits fe186b7a, 3232d409 on `tsl/T-OUT-25-spec-function-depth`.
- Deviations: none. T-OUT-23 is `todo`, so no other depth refusal is stated (Read first, item 3).
- Open: none.
- Next: the reviewer re-runs the test and the spec checks; T-OUT-23 (or T-OUT-24, if it changes the budget) must extend this clause, and the pin test fails if the budget or the stem changes without the spec.

### 2026-11-29T20:40Z · wf4-rev-T-OUT-25 · review → done
- Reviewed (§9, a different agent from the implementer; nothing taken from the implementer's log): diff vs Deliverables 1-3, Out of scope (no change to the estimate, budget or constants: `funs.ts` untouched) and the Pitfall (the clause disclaims exactness: "it does not promise that every function Lean rejects on depth is refused"). The row's prose on the estimate (block elements nest, nested block below its element, each `else if` rung one deeper) checked against `elaborationDepth`, `NEST_COST`, `ELSE_IF_STEP` and the refusal text in `emitFunction`: accurate. §7: `git diff --stat main...HEAD` lists only the task file and the 3 `touches` paths; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. CCR-EL-244 is the claim-commit reservation, prepended to `spec/README.md` (revision 1.245) and cited in spec 008's Change History (1.48). Deviation (the nested `.lake/.lake` copy removed by the implementer): setup only, untracked, no effect on the tree; accepted.
- Acceptance (re-run in the worktree):
  - `pnpm vitest run packages/translate/test/elaboration-depth-spec.test.ts` → exit 0, 5 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 176 active links OK; 241 registered, 241 cited)
  - `node scripts/check-plan.mjs` → exit 0, 524 tasks valid (2 warnings: both trackers stale on the branch, by design)
  - `pnpm check` (once, on the tree rebased onto main 56449ee2, HEAD 9fefd539 before this commit) → exit 0; Test Files 1 failed | 310 passed, Tests 3 failed | 10604 passed: the only failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; `run-check: all steps passed`. Load average 18.66 at start, 20.34 at the end.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok).
- Mutations (reviewer's own script, judged by the new test): 14 run, 14 KILLED, 0 survivors. Code: C1 budget 400→399; C2 detail "into smaller functions"→"into helpers"; C3 detail drops "(Lean's `maxRecDepth`)"; C4 code E500→E599; C5 threshold ×3; C6 plain element cost 1→2; C7 "elaboration steps"→"steps". Spec: S1 callers E507→E502; S2 `maxRecDepth` 512→256; S3 quoted budget 400→401; S4 drops "a heuristic, not a proof"; S5 drops "never a silent value"; S6 `ELABORATION_BUDGET` = 450; S7 drops the CCR cite. Tree restored and clean after each.
- Rebase: onto main 56449ee2 (T-TRK-35, T-CLAIM-EXIT claim: neither touches translate or spec 008), no conflicts. Reviewer duty R4: no regenerated artifact listed or changed; nothing to regenerate.
- Baseline-only: yes
- Findings: none. Approved.

### 2026-11-29T21:55Z · wf4-rev-T-OUT-25 · done (reviewer note after rebase onto moved main)
- The first merge attempt's `--ff-only` failed: main had gained T-BLT-31 (touches `packages/translate`, the task's package), so the full gate was re-run on the tree rebased onto 47a5e119: `pnpm check` → exit 0, Test Files 1 failed | 312 passed, Tests 3 failed | 10634 passed, the only failures the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `run-check: all steps passed`. Baseline-only: yes.
- Main then moved again to eaa12bbc (T-CHK-37: `packages/front` only; T-FLOW-32 filing: plan files only). Re-ran what those commits can affect on the rebased tree: `pnpm typecheck:packages` → exit 0; `gen-tsir-goldens.mjs --check` → 49 byte-identical; `gen-corpus-lean.mjs --check` → 132 byte-identical; spec checks → exit 0 (241 registered, 241 cited); `node scripts/check-plan.mjs` → exit 0 (525 tasks valid); front hygiene ok; `pnpm vitest run packages/front` → 87 files, 5896 passed; `elaboration-depth-spec.test.ts` → 5 passed. Tracker diff on the branch empty.
- Main moved once more to c41af2b4 (T-CLAIM-EXIT: `.plan/GLOSSARY.md`, its task file, `.tasks/reports/CLAIM-exit.md`, trackers; no code or spec). Rebased; `node scripts/check-plan.mjs` → exit 0 and the spec checks → exit 0 on the rebased tree; nothing else those commits can affect.
