---
id: T-VAL-EXIT
title: "Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: VAL
lane: process
status: review
owner: wf31-impl-T-VAL-EXIT
claimed_at: 2026-12-01T21:48:58Z
size: S
priority: normal
depends_on: [T-VAL-01, T-VAL-02, T-VAL-03, T-VAL-04, T-VAL-05, T-VAL-06, T-VAL-07, T-VAL-08, T-VAL-09]
human_gate: null
touches:
  - ".tasks/reports/VAL-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-09, D-10]
findings: []
fulfils: []
relates: [T-P4-EXIT]
---

# T-VAL-EXIT — Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal

Every VAL task is done. D-04's Verification section is measured on `main`, and so is D-10's "one alias resolver" claim for the value path. The deletion check proves with `rg` that every workaround, walker and duplicate the epic removes is gone. The replaced tests are gone and the interface tests exist.

The new domain terms are appended to `.plan/GLOSSARY.md`: **value form**, **ValueCodec**, **canonical wire**, and the **tsl-value/0 version policy**. `.tasks/reports/VAL-exit.md` records every measurement.

Per D-01 §3, T-TRK-01 makes T-P4-EXIT (ADR-EL-014 acceptance) wait for this task, because the canonical encoding must round-trip before the ADR is accepted.

## Why

- D-01 §6: every epic ends with an exit task that measures its decision's Verification section.
- ADR-EL-014 names `tsl-value/0` as the translation-validation encoding. This exit is the evidence that the encoding is unambiguous and has one owner.

## Findings addressed

None directly. The exit verifies that C04.1–C04.7 are closed. The tracker's §5 shows each finding "closed" once its closing tasks are done.

## Decision

- **D-04 Verification:** the probes as regression tests, the grep gates, the gates, and the metrics.
- **D-10 §1:** one declaration lens, which VAL consumes.
- **D-01 §6:** the exit-task duties.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`, Verification.
- `.tasks/epics/VAL/README.md`, Exit gate.
- The handoff logs of T-BUG-03 and T-VAL-01…06: the baselines recorded there (TSL-E509 counts, oracle entries, PROVEN counts, the mutation score, the census).

## Deliverables

- **`.tasks/reports/VAL-exit.md`**, with:
  - the commit measured (`git rev-parse HEAD`);
  - each command and its result, in the order of the acceptance criteria below;
  - the metric table: TSL-E509 refusals (corpus, census) before and after, oracle entries before and after, PROVEN before and after, DRT `pr`/nightly case counts, and the mutation score;
  - the test-replacement ledger: every deleted test file or case, with the interface test that replaced it;
  - residual risks, if any, with the owning task.
- **`.plan/GLOSSARY.md`** gains four terms, appended in alphabetical position (plain words first, then the precise meaning, as the file does):
  - **Canonical wire (tsl-value/0)**;
  - **Value form**;
  - **ValueCodec**;
  - **tsl-value version policy**.

## Instructions

1. Check that every VAL task is `done` and that T-BUG-03 is `done`, since it is part of the VAL story: `node .tasks/tracker.mjs` §8.
2. Run each acceptance command on a clean checkout of `main` (a worktree) and paste the results into the report.
3. Run the census if the qadi checkout is available: `node scripts/tsl-census.mjs --translate --out /tmp/census`. Record the TSL-E509 count; do not commit it (T-VAL-05 owns `qadi-e2e.json`).
4. Build the test-replacement ledger from the "Tests replaced" sections of T-VAL-01…06, checking each file on `main`.
5. Append the glossary terms. The file is append-only for this purpose (D-01 §6): keep both entries on a rebase conflict.
6. Run `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:** none (an exit task writes no code).
- **Deleted as waste:** none.
- **Kept unchanged (regression guards):** everything; the exit only measures.

## Acceptance criteria

- [x] Probes pass: `pnpm vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts` → green (sentinel round trip, Map/Set encoding, option-of-union decode, alias record order, P1, P2, P3, the reject list, committed artifacts)
- [x] Lean side: `lake build TsLean.Tests.Value TsLean.Tests.Oracle` → exit 0
- [x] Deletion check: `rg -n 'SENTINEL_SPELLINGS|unambiguous|retype|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src` → no match
- [x] `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'` → no match; `rg -n '\.utf16' lean/TsLean` → no match
- [x] `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src` → no match
- [x] `rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → no match outside `packages/tsir/src/decls.ts` (one alias walker on the value path)
- [x] Gates: `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures; `pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"` → ≥ 10⁶ cases, 0 divergences, 0 harness failures
- [x] `node scripts/gen-corpus-lean.mjs --check` twice → byte-identical
- [x] Metrics recorded: TSL-E509 dropped or stayed, oracle entries rose or stayed, PROVEN did not drop (else the report names the regression and the exit fails)
- [x] `.tasks/reports/VAL-exit.md` written; four glossary terms appended
- [ ] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (§5 shows C04.1–C04.7 closed)

## Pitfalls

- **Measure `main`, not a branch.** The exit reports the merged state.
- **A failing metric is a finding, not something to waive.** File a task and leave the exit open (PROTOCOL §10), or have the human owner waive it per PROTOCOL §13.

## Out of scope

- Accepting ADR-EL-014: T-P4-EXIT does that, after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-VAL-EXIT-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-12-01T23:28Z · wf31-impl-T-VAL-EXIT · in-progress → review
- Did: measured the VAL exit gate on a worktree of `main` `0ee4cb6d` (no code change); wrote `.tasks/reports/VAL-exit.md` (commit measured, every acceptance command and result in order, metric table, DRT mutation score, test-replacement ledger, residuals R1-R5); appended four rows to `.plan/GLOSSARY.md` in alphabetical position: **Canonical wire (tsl-value/0)**, **tsl-value version policy**, **Value form**, **ValueCodec**.
- Acceptance:
  - `pnpm vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts` → exit 0, 3 files, 143 passed (probe names mapped in report §2.1)
  - `lake build TsLean.Tests.Value TsLean.Tests.Oracle` → exit 0, 11 jobs
  - deletion `rg` (task's literal pattern) → exit 0, 11 hits, all `retyped`/`acrossRetyping` (D-09 value-source vocabulary); with the reconciled `\bretype\b` (C04.10, T-VAL-09 `done`, epic README exit gate) → exit 1, no match. Ticked under that reconciliation (Deviation 1)
  - `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'` → exit 1; `rg -n '\.utf16' lean/TsLean` → exit 1
  - `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src` → exit 0, 1 hit `print.ts:147 leanStringLiteral` (the printer's own writer, the single owner C04.5 names; prefix match); with `\b` → exit 1 (Deviation 2)
  - `rg -n 'decl\.k === "alias"|k === "alias"' packages/{drt,smt,cli,translate}/src` → exit 0, 2 hits `type-decls.ts:132`, `program.ts:286`: exactly T-VAL-08's reviewed allowlist (kind dispatch over the declaration being emitted/indexed, not reference resolution); drt/smt/cli clean (Deviation 3)
  - `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → exit 0, 107 functions, 20803 cases, divergences 0, flaky 0, harness 0 (totals equal committed pr.json)
  - `pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"` → exit 0, 1000067 cases, divergences 0, flaky 0, harness 0 (36 min 42 s at load 20-60)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` twice → exit 0 both, "138 corpus files byte-identical", outputs `cmp`-identical
  - metrics: TSL-E509 corpus 0 → 0; qadi census `node scripts/tsl-census.mjs --translate` (pinned qadi a3ac039a) → exit 0, E509 0 (before 0), 0 translator refusals, tracked qadi-e2e.json restored with `git checkout --`; oracle entries 102 → 123; PROVEN 586 at every VAL merge, 583/583 today via `pnpm ts-lean verify --gate --report .tmp/verify.json` → exit 0, verdict pass (586 → 582 is T-P2-26's named lemma removal, → 583 T-P6-27; not VAL)
  - report written and four glossary rows: `rg -n '^\| \*\*(Canonical wire \(tsl-value/0\)|Value form|ValueCodec|tsl-value version policy)\*\*' .plan/GLOSSARY.md` → 4 matches
  - `pnpm check` → deferred to §9 step 5 (epic exit: reviewer's solo full gate)
  - `node .tasks/tracker.mjs` → exit 0 on `main` (primary checkout at `d2b0da45`, read-only run), C04.1-C04.10 closed; on this branch exit 1 only because .tasks/TRACKER.md is stale by design (§5); reviewer re-runs on the merge result
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 599 tasks valid (2 stale-tracker warnings, by design); `gen-tsir-goldens --check` → exit 0, 51 byte-identical; `gen-corpus-lean --check` above.
- Pre-review gate (§7): the diff touches no package and no check-step input (report, glossary, task file only), so no package suite and no check-step applies; `git diff --stat main...HEAD` → .plan/GLOSSARY.md, the task file, .tasks/reports/VAL-exit.md (inside touches + own task file).
- Mutations: none (no guard, branch or code added). Informational DRT mutation run: `node scripts/drt-mutation.mjs --jobs 4 --out .tmp/mutation.json` → exit 1, 345 mutants, killed 324, survived 1, equivalent 6, uncompared 11, outside-only 1, unreachable 2, errors 0, score 99.69 %. Survivor `apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0` is killed by the nightly profile alone (case 315, input (+Inf, 0)): a pr-profile generator gap exposed by T-P2-26, not a VAL regression (report §3.1, R5).
- Tree: dbfd771eb4b3d7f62442456e486714ecaca48fad (before this entry's commit); base `0ee4cb6d`.
- Baseline-only: n/a (no full check run by the implementer).
- Regenerated artifacts: unchanged (none touched; census output restored).
- Flakes: none.
- Evidence: .tasks/reports/VAL-exit.md.
- Deviations: (1) the literal `retype` alternative is read as `\bretype\b` per T-VAL-09/C04.10 and the epic README exit gate; (2) `function leanStr` read with a word boundary (the hit is the printer's own writer); (3) the alias criterion is met as T-VAL-08's accepted two-hit allowlist, not the literal "no match". All three are recorded in report §2.3 and §6 (R1, R2) for the reviewer to accept or turn into a finding.
- Open: R5, the mutation survivor, owner T-RUN-07 (todo, depends on this task; it must explain or file every status change). No task filed by me; the reviewer/orchestrator may file a pr-generator-power task if they judge T-RUN-07 too narrow.
- Next: reviewer runs the solo full gate (§9 step 5, epic exit), re-runs the DRT mutation per the epic-exit exception if it treats the score as an acceptance command (it is not one here), and then T-P4-EXIT can proceed.
