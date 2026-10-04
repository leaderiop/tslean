---
id: T-BUG-EXIT
title: "Close BUG: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: BUG
lane: process
status: done
owner: claude-impl-bugexit
claimed_at: 2026-10-04T02:58Z
size: S
priority: normal
depends_on: [T-BUG-01, T-BUG-02, T-BUG-03, T-BUG-04, T-BUG-05, T-BUG-06]
human_gate: null
touches:
  - ".tasks/reports/BUG-exit.md"
  - ".plan/GLOSSARY.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-10]
findings: []
fulfils: []
relates: []
---

# T-BUG-EXIT — Close BUG: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every task of BUG is done, and the report `.tasks/reports/BUG-exit.md` records the checks below:
- each bug's original reproduction, re-run on `main` and shown fixed;
- the deletion check, proving with `rg` that each patched or removed path is gone;
- the regression tests, present at their interfaces;
- the `fulfils` pairs (T-P4-12, T-P3-12), done;
- the new domain terms, appended to `.plan/GLOSSARY.md`.

## Why
D-01 §6 "Epic closing tasks" and §4 (bugs first): each epic exit measures its gate, runs the deletion test, verifies test replacement and updates the glossary. BUG's gate is D-01 §4's table (reproduction → regression test at the public interface) plus D-10 §3's two added bugs. T-PS-EXIT waits on T-BUG-01/02 and T-P2-EXIT waits on T-BUG-04 (D-01 §3; T-TRK-01 adds the edges), so this report is also their evidence.

## Findings addressed
- None directly (EXIT task). The report proves B1, B2, B3, B4, C03.9, C03.10, C03.12 and C07.9 closed. C04.1's remainder closes in T-VAL-01.

## Decision
- **D-01 §4 and §6:** the exit contents.
- **D-10 §3:** the scope of each bug task and the later task that keeps each test (RUN-01, PIPE-04, VAL-01, REF-01, BLT-05, BLT-03).

## Read first
- The six BUG task files and their handoff logs (the red and green runs recorded there).
- `.tasks/decisions/D-01-plan-integration.md` §4 and §6; `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §3.
- `.plan/GLOSSARY.md` (the format: `| **Term** | Plain words | Precise meaning |`, alphabetical).

## Deliverables
- **`.tasks/reports/BUG-exit.md`** with these sections:
  1. **Reproductions.** For each bug: the original reproduction command, its output on `87316129` (quoted from the task's red run), and its output on current `main`:
     - B1: `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-bigint/tsconfig.json --out /tmp/b1.json` → exit 0, `f` REFUTED, `defaulted: ["u"]`.
     - B2: the ill-typed fixture → exit 2, `TSL-E001`, no report.
     - B3: `node -e` round trip of the three strings through `@ts-lean/tsir`, plus the Lean mirror build.
     - B4: `pnpm vitest run packages/translate/test/name-collision.test.ts`.
     - C03.9/C03.10: `pnpm vitest run packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts`.
     - C03.12: `pnpm vitest run packages/front/test/externals-register.test.ts`.
     - C07.9: the `tsconfig.src.json` case of `analyze-type-valid.test.ts`.
  2. **Deletion check.** Each command with its (empty) output:
     - `rg -n 'extractProgram' packages/cli/src/commands/analyze.ts`
     - `rg -n 'unambiguous\b|SENTINEL_SPELLINGS' packages/cli/src`
     - `rg -n 'function declUses' packages/translate/src`
     - `rg -n 'REFLECTED_OPERATIONS|reflectedOperationRefusal' packages/front`
     - `rg -n 'registry\.lookup\(origin\) === undefined' packages/front/src/lower/module.ts`
  3. **Test replacement.** A table with columns *test file → interface → the later task that must keep it unchanged*:

     | Test | Kept unchanged by |
     |---|---|
     | `analyze-bigint.test.ts` | T-RUN-01 |
     | `analyze-type-valid.test.ts` | T-PIPE-04 |
     | tsir golden `str_spelled_*` | T-VAL-02 |
     | `name-collision.test.ts` | T-REF-01, T-OUT-01 |
     | `reflective-reads.test.ts`, `ownership-realm.test.ts` | T-BLT-05 |
     | `externals-register.test.ts` | T-BLT-03 |

     Also list the waste tests the epic deleted: the `reflectedOperationRefusal(calleeText)` cases.
  4. **`fulfils` ledger.** T-P4-12 and T-P3-12 are `done`; their handoff entries point at T-BUG-03 and T-BUG-05.
  5. **Census.** TSL-C1 before and after T-BUG-05 (from its handoff), with the soundness justification for each newly refused declaration.
  6. **Residuals.** What later tasks still own:
     - C04.1's DRT workarounds → T-VAL-01;
     - deleting `runTs` → T-RUN-01;
     - catalogue facts → T-BLT-05.
- **`.plan/GLOSSARY.md`**, append-only and alphabetical. Add only terms that are absent:
  - **Canonical sentinel spelling**: the strings `"NaN"`, `"+Inf"` and `"-Inf"` travel as `{utf16}`; the bare JSON strings are the number sentinels (spec 009 §3).
  - **Externals register**: `module.externals`, exactly the opaque `extCall` ids a module calls, each an ASSUMED trust point (spec 005 §2).
  - **Reflective read**: an operation that observes a value's own keys (`Object.keys`, `Object.hasOwn`, `Reflect.has`, …), which requires exactness (spec 007 §6).
  - **Realm-refused operation**: a built-in whose presence breaks the realm assumptions (`Proxy`, `Reflect.get/set/has/ownKeys`, `Object.defineProperty/setPrototypeOf`), refused with TSL-E310 by origin.

## Interface
None. This is a process task; its interface is the report.

## Instructions
1. Check the precondition: `node .tasks/tracker.mjs` (after T-TRK-01: `node scripts/check-plan.mjs`) shows T-BUG-01…06 `done`.
2. On a clean checkout of `main`, run every command of Deliverables §1–§2 and paste each command with its exit code and the relevant output lines.
3. Fill §3–§6 from the task files and handoffs. Where a handoff lacks a red run, re-create it on `git worktree add ../tsl-bug-exit-red 87316129` and record it.
4. Append the glossary rows.
5. Run `pnpm check` on the branch, then hand off for review.

## Tests replaced (deleted / moved)
- **New at the interface:** none. This task writes a report only.
- **Deleted:** none.
- **Kept unchanged:** every test listed in §3 of the report.

## Acceptance criteria
- [ ] `.tasks/reports/BUG-exit.md` exists with sections 1–6. Every command in §1–§2 is shown with its exit code, and every deletion check is empty.
- [ ] `pnpm vitest run packages/cli/test/analyze-bigint.test.ts packages/cli/test/analyze-type-valid.test.ts packages/tsir/test/value.test.ts packages/translate/test/name-collision.test.ts packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts packages/front/test/externals-register.test.ts` → all passed.
- [ ] `grep -E '^status: done$' .plan/phases/P4-drt/tasks/T-P4-12-*.md .plan/phases/P3-ownership/tasks/T-P3-12-*.md` → 2 matches.
- [ ] `.plan/GLOSSARY.md` gained each absent term, alphabetically, and no existing row changed (`git diff main -- .plan/GLOSSARY.md` shows additions only).
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`). Findings B1–B4, C03.9, C03.10, C03.12 and C07.9 show `closed`.

## Pitfalls
- **C04.1 is not closed by this epic.** T-VAL-01 also lists it, so the tracker shows it `open` until then. Say so in §6; do not mark it closed.
- **Glossary rows are append-only** (the tracker treats `.plan/GLOSSARY.md` as append-only). On a rebase conflict, keep both entries.

## Out of scope
- Any code change. A failing reproduction reopens the owning BUG task (PROTOCOL §10), not this one.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T05:45Z · claude-impl-bugexit · claimed → review
- Did: wrote `.tasks/reports/BUG-exit.md` (sections 1-6) and appended four rows to `.plan/GLOSSARY.md` (Canonical sentinel spelling, Externals register, Realm-refused operation, Reflective read; additions only). Red side re-created at `87316129` (`../tsl-bug-exit-red`, tests and fixtures copied in) and a fresh before/after census at `f36dfcce` / `d1bd4ff1` against the same `../qadi`. No code and no spec/ change, so no CCR.
- Acceptance:
  - report sections 1-6, every command with exit code, five deletion checks all empty (rg exit 1) → met.
  - `pnpm vitest run` over the 7 named test files → 44 passed (7 files), exit 0. Same files at `87316129` → 22 failed / 22 passed.
  - `grep -E '^status: done$' …T-P4-12-*.md …T-P3-12-*.md` → 2 matches.
  - `git diff main -- .plan/GLOSSARY.md` → 4 additions, 0 removals.
  - `pnpm check` in the worktree → exit 1, ONLY the known baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests; 182/183 files, 4628/4631 tests passed; ../qadi has effect@4.0.0). Every `scripts/check-steps/*` module from 49 to 82 then run individually → all ok (log: scratchpad `steps-bugexit.log`).
  - `node .tasks/tracker.mjs` → exit 0.
- Evidence: `.tasks/reports/BUG-exit.md`; census 34/560 before and after T-BUG-05 (identical refusal ranking, no TSL-E305/E310 entries).
- Deviations: (1) the acceptance line "Findings … C03.9, C03.10 … show `closed`" is not met: the tracker keeps C03.9 and C03.10 `open` because T-BLT-05 (`todo`) also lists them (D-10 §3 gives it the catalogue half). Same shape as the C04.1 pitfall; recorded in report section 6, no new task needed since T-BLT-05 owns the remainder. (2) C04.1 now shows `closed` since T-VAL-01 is already `done`. (3) The red run at `87316129` of `name-collision.test.ts` fails all 7 cases (harness API drift), so for B4 the report relies on T-BUG-04's own red run.
- Open: none.
- Next: reviewer re-runs the acceptance commands, then merges and regenerates `.tasks/TRACKER.md` on main. Remove the scratch worktrees `../tsl-bug-exit-red`, `../tsl-bug-exit-cb`, `../tsl-bug-exit-ca` (detached, not mine to leave around; I leave them for the reviewer's evidence).

### 2026-10-04T06:20Z · claude-reviewer-bugexit · review → done
- Verdict: APPROVED.
- Re-ran: five deletion `rg` checks (all exit 1, empty); the 7 named vitest files → 7 files / 44 tests passed; B1 `analyze` → exit 0, `f` REFUTED, `defaulted: ["u"]`; B2 ill-typed → exit 2, TSL-E001, no report file; `grep '^status: done$'` on T-P4-12 / T-P3-12 → 2 matches; `git diff main...HEAD -- .plan/GLOSSARY.md` → 4 additions, 0 removals; touches respected (3 files). `pnpm check` in the worktree → exit 1 with ONLY the known baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests; 182/183 files, 4628/4631). `scripts/check-steps/49..82` run individually → all ok.
- Unmeetable line judged: "C03.9, C03.10 show `closed`". tracker.mjs line ~571 marks a finding closed only when EVERY closing task is `done`; T-BLT-05 (`todo`, W10, depends on T-BLT-03) lists both and cannot be done by this task (out of scope: "Any code change"; dropping the finding from T-BLT-05 would contradict D-10 §3 and its "full, with T-BUG-05" text). So the wording cannot be met; report section 6 and the implementer handoff record it faithfully. Accepted.
- Report accuracy: numbers match (34/560 before/after recorded; the 564 in T-BUG-05's handoff is explained); handoff of T-BUG-05 confirms no clean "before".
- Merged ff-only after rebase onto current main (docs-only conflicts: none).
