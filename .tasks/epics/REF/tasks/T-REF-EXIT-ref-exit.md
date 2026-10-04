---
id: T-REF-EXIT
title: "Close REF: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: REF
lane: process
status: done
owner: claude-impl-refexit
claimed_at: 2026-10-04T05:21Z
size: S
priority: normal
depends_on: [T-REF-01]
human_gate: null
touches:
  - ".tasks/reports/REF-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
decision: [D-05, D-10]
findings: []
fulfils: []
relates: [T-P2-34]
---

# T-REF-EXIT — Close REF: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every task of REF is done. This task writes `.tasks/reports/REF-exit.md` with each of the following, and every measurement records the command and its result:
- the REF half of D-05's Verification section, measured on `main`;
- a proof with `rg` that the six walkers and the per-module paths are gone;
- confirmation that the waste tests are replaced by interface tests;
- the epic's domain terms, appended to `.plan/GLOSSARY.md`.

## Why
D-01 §6 (epic exits) and D-01 V5: an epic is closed only when the evidence that its findings are closed is recorded on `main`. REF closes C02.1–C02.5 and C10.3, and fulfils T-P2-34. A later reviewer (T-TRK-EXIT) re-runs this report's commands rather than trusting the task files.

## Findings addressed
- None directly (an EXIT task). It verifies closure of C02.1, C02.2, C02.3, C02.4, C02.5 (per-translation half) and C10.3, all closed by T-REF-01.

## Decision
- D-05 §Verification: soundness regressions, behaviour preserved, structural gates and single emission.
- D-01 §6: what an epic exit does.
- D-10 §6: REF is followed by NAME in the translator column. Confirm no other epic's translator task landed between T-REF-01 and T-NAME-01's claim (`git log --oneline -- packages/translate/src` over that window).

## Read first
- `.tasks/decisions/D-05-translator-linking.md` §Verification.
- `.tasks/epics/REF/README.md` (exit gate).
- `.tasks/epics/REF/tasks/T-REF-01-program-reference-graph.md`: the Acceptance criteria and its handoff log (baseline `expect(` count, emission counter, commit list).
- `.plan/templates/PHASE-EXIT-REPORT.md` (report shape; adapt the headings to an epic).

## Deliverables
- **`.tasks/reports/REF-exit.md`** with these sections:
  1. The gate table: each check, target, measured value, command and pass/fail.
  2. The deletion check output.
  3. Test replacement: the list of moved or deleted cases, and the `expect(` counts before and after.
  4. Findings closure: the finding, its closing task, and the evidence (test name or command).
  5. The T-P2-34 fulfilment record: its status on `main` and the paired handoff entries.
  6. Honest residuals: e.g. the transitional exports that T-OUT-01/02 delete, and each one's owner task.
- **Rows appended to `.plan/GLOSSARY.md`** (append-only; keep the table's alphabetical placement by inserting rows, never editing others):
  - **Program index / reference graph**: the id-keyed graph of one translation (`program.ts`), with its edge kinds `call`, `value`, `type`, `object`, `variant` and `external`.
  - **Linking**: closing local translator refusals into TSL-E507/TSL-E511 as one fixpoint by id.
  - **Single emission**: each declaration is emitted once per translation.

## Instructions
1. Check that T-REF-01 is `done` and T-P2-34 is `done` on `main`: `grep -E '^status:' .tasks/epics/REF/tasks/T-REF-01-*.md .plan/phases/P2-translator/tasks/T-P2-34-*.md`.
2. On a clean checkout of `main`, run each command below and paste its result into the gate table:
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (byte-identical corpus);
   - `node --experimental-strip-types scripts/check-determinism.mjs --lean` (order independence);
   - `pnpm vitest run packages/translate/test/program.test.ts packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts`;
   - the single-emission test (`-t "one emission per declaration"`);
   - `~/.elan/bin/lake build TsLeanCorpus`, or the toolchain module's discovered `lake` once T-PIPE-01 has landed.
3. Run the deletion check and paste its output. The expected result for each command:
   - `rg -n "collectCallees|collectCalleeIds|declUses|bodyCallsSelf|scanBody|collectExtCalls|translatorRefusals|function externalReach|function cyclicComponents|function declarationReferences|function typeReferences" packages/translate/src` → no match.
   - `rg -n "Object\.values\((view|value)|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src` → `program.ts` only.
   - `rg -n "program === undefined|program\?\." packages/translate/src/funs.ts packages/translate/src/emit.ts packages/translate/src/oracle.ts` → no match.
   - `rg -n "translate/src/oracle" packages/cli/src/corpus.ts` → no match.
4. Verify test replacement:
   - Compare T-REF-01's recorded `expect(` counts with `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'` on `main`. The count must be ≥ the pre-REF baseline.
   - List the cases moved from `funs.test.ts`/`wellformed.test.ts` to `program.test.ts`.
   - Confirm the three regression guards are unchanged: `git log --oneline <pre-REF-base>..main -- packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` shows no REF commit.
5. Record each transitional export that T-REF-01 left, with the task that deletes it (T-OUT-01 for test users, T-OUT-02 for exports).
6. Append the glossary rows, write the report, run `node .tasks/tracker.mjs --write`, and commit the report, the glossary and the tracker. Findings coverage in `.tasks/TRACKER.md` §5 shows C02.1–C02.4 `closed`. C02.5 and C10.3 stay `open` until T-OUT-01 is done, because T-OUT-01 closes them too. The report says which half REF delivered.

## Tests replaced (deleted / moved)
- **New at the interface:** none; this task only verifies.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the three guard files listed above. Verify them; do not modify them.

## Acceptance criteria
- [ ] `.tasks/reports/REF-exit.md` exists with the six sections, and every gate row has a command and a result: `test -s .tasks/reports/REF-exit.md && rg -c "^\| " .tasks/reports/REF-exit.md` → ≥ 6 table rows.
- [ ] The byte-identical corpus holds on `main`: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [ ] The deletion-check commands of Instruction 3 return exactly the expected output. It is pasted into the report.
- [ ] The regression guards pass: `pnpm vitest run packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` → pass.
- [ ] The glossary rows are present: `rg -n "Program index|Linking|Single emission" .plan/GLOSSARY.md` → 3 matches.
- [ ] T-P2-34 is `done`: `grep '^status: done$' .plan/phases/P2-translator/tasks/T-P2-34-*.md` → match.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **C02.5 and C10.3 are closed by two tasks** (T-REF-01 and T-OUT-01). Do not mark either closed in the report until T-OUT-01 is done; the tracker computes closure from both.
- **Match the pre-REF baseline, not a later count.** Measure the `expect(` count against the baseline T-REF-01 recorded. By the time this exit runs, T-NAME-01 or T-OUT-01 may have changed the test tree.
- **Glossary rows are appended in place,** in alphabetical position. Never reorder or edit other rows: the file is append-only for the `.tasks` programme (D-01 §6).

## Out of scope
- Deleting the transitional exports: T-OUT-01/T-OUT-02.
- The name-environment checks: T-NAME-EXIT.
- The whole-programme architecture re-review: T-TRK-EXIT.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T08:20Z · claude-impl-refexit · claimed → review
- Did: measured the REF half of D-05's Verification on a worktree of main (`f577afca`); wrote `.tasks/reports/REF-exit.md` (gate table, deletion check, test replacement, findings closure, T-P2-34 record, residuals); appended the glossary rows Linking, Program index / reference graph, Single emission; regenerated `.tasks/TRACKER.md`.
- Acceptance: corpus `gen-corpus-lean.mjs --check` → 129 files byte-identical, exit 0; `check-determinism.mjs --lean` → 129 files byte-identical; `lake build TsLeanCorpus` → exit 0 (69 jobs); `program.test.ts` + 3 guard files → 4 files, 60 passed; guards alone → 3 files, 26 passed; `-t "one emission per declaration"` → 2 passed; deletion-check rg → as expected (program.ts:162 only for the walk check); `expect(` 891 (74c640d0) → 953; guard files untouched since 74c640d0; `rg -n "Program index|Linking|Single emission" .plan/GLOSSARY.md` → 3 matches; T-P2-34 `status: done`; `rg -c "^\| " .tasks/reports/REF-exit.md` → 38; `node .tasks/tracker.mjs` → exit 0; `pnpm check` → exit 1 only from baseline `evaluate-decision.differential` (3 tests); check-steps 49..82 individually all OK.
- Findings: (0) T-OUT-04 lists C10.3 (already open on T-OUT-01), not C02.3, so C02.1-C02.4 stay closed. (1) C02.2 was green before REF (T-P2-55 fixed it), so its test is a guard, not red to green; the REF README row 6 overstates it. (2) Verified the `@deprecated transitional` views all have an owner in T-OUT-01 or T-OUT-02 text (table in the report). `oracleFiles`/`renderModuleOracle` notes say T-OUT-02 while T-OUT-01 deletes `oracleFiles`; either removes them. (3) Spec 008 prose (`:324-326`, `:359`) still names `programFacts` as the TSL-E507/E511 producer and no task owned rewording it: filed **T-OUT-04** (OUT epic, `depends_on: [T-OUT-01]`, CCR reserved at its claim) and added it to `T-OUT-EXIT.depends_on` and the OUT README table (the tracker rejects an unreferenced epic task; REF-EXIT must not wait on OUT). (4) T-OUT-01 should check `rg -n "indexOfFacts|closed:" packages/translate/src` (not named in its text).
- Deviations: touched files beyond `touches` (report, glossary): `.tasks/TRACKER.md` (regenerated, per Instruction 6), `.tasks/epics/OUT/tasks/T-OUT-04-spec-008-linking-producers.md` (new), `.tasks/epics/OUT/tasks/T-OUT-EXIT-out-exit.md` (front-matter `depends_on` only), `.tasks/epics/OUT/README.md` (one table row). No CCR (no spec change). The findings-coverage row for C02.5 and C10.3 stays `open` by design.
- Open: C02.5 and C10.3 close with T-OUT-01. Next: reviewer re-runs the section 1 commands; T-NAME-01 may be claimed (no translator commit landed after T-REF-01).

### 2026-10-04T10:00Z · claude-reviewer-refexit · review → done
- Verdict: approved.
- Re-ran on the rebased tree: deletion-check rg x4 as expected (program.ts:162 only for the walk check); `gen-corpus-lean.mjs --check` 129 files byte-identical; `program.test.ts` + 3 guard files 4 files, 60 passed; "one emission per declaration" 2 passed; `-t "T-P2-34"` 1 passed; `expect(` 953 (>= 891); guard files and translator src untouched since 74c640d0 other than T-REF-01's 4608b315; glossary diff additions only (3 rows, 0 removed lines); T-P2-34 `status: done`; report 38 table rows; `node .tasks/tracker.mjs` exit 0. `pnpm check` (rebased onto 206503fe): exit 1 only from baseline `evaluate-decision.differential` (3 tests; ../qadi effect@4.0.0); 186/187 files, 4726 passed. check-steps 49,50,51,52,53,60,70-79,80-drt-pr,80-lake-oracle,82 individually rc 0. The final rebase (onto front/tsir-builtins-only changes) touched no translate/cli file.
- Verified: C02.2 was never red (T-P2-55 fixed it; guard only), README gate row 6 overstates, report says so. All nine `@deprecated` views have owners in T-OUT-01 (Deliverables "Every other export is deleted") or T-OUT-02 (`oracleTable`); the `oracleFiles`/`renderModuleOracle` notes naming T-OUT-02 are inconsistent but harmless. T-OUT-04 is well-formed against the template; V1-V10 pass; spec 008 lines quoted exist on main; depends_on [T-OUT-01] adds no cycle (T-OUT-EXIT depends on it); C10.3 is already open on T-OUT-01 so no finding reopens; touches on spec 008/spec README overlap T-OUT-03 and others, which the tracker accepts; facts in it checked, none fabricated.
- Reviewer change: `indexOfFacts` (program.ts:520, only caller the transitional views in funs.ts) and the `closed` option of `linkProgram` were unowned; folded into T-OUT-01 Acceptance as a deletion `rg` bullet and recorded in the report residuals. No new task needed.
