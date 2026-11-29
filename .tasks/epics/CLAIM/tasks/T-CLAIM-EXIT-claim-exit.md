---
id: T-CLAIM-EXIT
title: "Close CLAIM: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: CLAIM
lane: process
status: done
owner: wf4-impl-T-CLAIM-EXIT
claimed_at: 2026-11-29T18:42:16Z
size: S
priority: normal
depends_on: [T-CLAIM-01, T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-CLAIM-05, T-CLAIM-06, T-CLAIM-07, T-CLAIM-08, T-CLAIM-09, T-CLAIM-10]
human_gate: null
touches:
  - ".tasks/reports/CLAIM-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
decision: [D-08, D-10]
findings: []
fulfils: []
relates: [T-PS-07]
---

# T-CLAIM-EXIT — Close CLAIM: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every CLAIM task is `done`. `.tasks/reports/CLAIM-exit.md` records the measurement of D-08 §Verification, as re-homed by D-10 §8, together with the deletion check, the test-replacement check and the T-PS-07 fulfilment. The epic's terms are appended to `.plan/GLOSSARY.md`.

## Why
D-01 §6: each epic exit shows with commands that the judgement really has one owner and that the reports carry all five levels, rather than trusting the handoffs.

## Findings addressed
- None directly. This task re-verifies that C08.1–C08.7 are closed; every closing task must be `done` (`.tasks/TRACKER.md` §5).

## Decision
- D-01 §6; D-08 §Verification; D-10 §8 (the single `ALLOWED_AXIOMS`, one `smt-analyze/3` bump).

## Read first
- `.tasks/decisions/D-08-claim-levels.md` §Verification, and `.tasks/epics/CLAIM/README.md` "Exit gate".
- The handoff logs of T-CLAIM-01…05, and of T-PS-07 (closed as delivered by T-CLAIM-05).
- `.plan/GLOSSARY.md` (format), which already has PROVEN, BOUNDED(N), TESTED(K, seed), REFUTED and ASSUMED rows. Extend them; do not duplicate.

## Deliverables
- **`.tasks/reports/CLAIM-exit.md`:** one section per check below, each with its command, output (trimmed) and pass/fail.
- **`.plan/GLOSSARY.md`:**
  - **new rows:**
    - **Claim level judgement:** `claims.ts`, the only producer of level words.
    - **Combined claims report:** `tsl-claims/0`, `ts-lean report`.
    - **Stale evidence:** a module hash mismatch; never a claim.
    - **Contradiction:** REFUTED beside PROVEN or BOUNDED for one property.
    - **`fidelity-refuted`:** the boundary.
  - **edited rows:** TESTED(K, seed) gains "K = agreeing cases", and ASSUMED gains "each register entry".

## Instructions
1. **Confirm every task is done.** `node .tasks/tracker.mjs` (after T-TRK-01, `node scripts/check-plan.mjs`) shows T-CLAIM-01…05 `done` and C08.* closed; T-PS-07 is `done` in `.plan`, and T-PS-09 and T-P6-03a/b/c are unblocked.
2. **Run and record each check:**
   - **One list:** `rg -n '"Quot.sound"' packages/*/src` → exactly one TypeScript definition, in the toolchain module (`packages/cli/src/lean/kernel-audit.ts`; it stays there, since H-13 was rejected by D-12).
   - **Producers:** `rg -nE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → nothing.
   - **One producer of level words:** `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → nothing.
   - **Deletion check:**
     - `rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|ALLOWED_AXIOMS: ReadonlySet|PROVEN with a disallowed axiom|t\.axioms\.every' packages/*/src` → nothing;
     - `rg -n 'tsl-report/0|smt-analyze/2|tsl-drt-report/0' packages/*/src` → only the refusal messages.
   - **Tests:**
     - `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts` → pass;
     - `claims.test.ts` covers every level and non-claim, and the T-PS-21 table;
     - `analyze.test.ts` has no `describe("aggregateVerdict")`.
   - **The gate:**
     - `node scripts/check-report-claims.mjs` → exit 0 on the corpus (time recorded);
     - a tampered copy (`sorryAx` in a PROVEN theorem) → exit 1;
     - a REFUTED without a replay record → exit 1;
     - step 90 is green in `pnpm check`.
   - **Corpus content:** `jq '.summary'` of the corpus's `tsl-claims/0` shows TESTED(K, seed) for every declaration DRT ran, a BOUNDED, REFUTED or unknown headline per analyzed function, PROVEN theorems and ASSUMED entries.
   - **T-PS-07:** its three acceptance lines re-run verbatim, with results.
3. **Add the glossary rows.**
4. **Write the report,** then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** none (verification only).
- **Deleted:** none.
- **Kept unchanged (regression guards):** everything the CLAIM tasks left.

## Acceptance criteria
- [x] `.tasks/reports/CLAIM-exit.md` exists, with every check of Instructions step 2 recorded as pass (command + output).
- [x] `.plan/GLOSSARY.md` has the new and extended rows.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0, and every C08.* finding shows `closed`.

## Pitfalls
- **Fix nothing here.** A failing check reopens the owning task (PROTOCOL §9); record it and set this task `blocked`.

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-CLAIM-EXIT-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T19:05Z · wf4-impl-T-CLAIM-EXIT · in-progress → review
- Did: measured the CLAIM exit gate (D-08 §Verification as re-homed by D-10 §8) and wrote `.tasks/reports/CLAIM-exit.md` (sections 0-10, each with its command, its trimmed output and pass/fail). In `.plan/GLOSSARY.md`, added five rows in alphabetical place (Claim level judgement, Combined claims report, Contradiction, `fidelity-refuted`, Stale evidence) and extended two (TESTED(K, seed): K = agreeing cases; ASSUMED: each register entry). No code changed.
- Acceptance:
  - [x] report exists, every step-2 check PASS: one `"Quot.sound"` definition (`cli/src/lean/kernel-audit.ts:48`); producers `rg -n -e` exit 1; level words outside claims.ts exit 1; deletion check (see Deviations 1); old formats only in the `verify.ts:543` refusal comment; `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts` exit 0, 219 passed; `node scripts/check-report-claims.mjs` exit 0 in 36 s; sorryAx copy exit 1; REFUTED without its replay record exit 1; corpus summary ASSUMED 2015 / BOUNDED 1 / PROVEN 1142 / REFUTED 1 / TESTED 84 / unknown 96 / untested 20; the three T-PS-07 lines hold.
  - [x] glossary rows: `git diff main...HEAD -- .plan/GLOSSARY.md`: 7 insertions, 2 deletions (5 new rows, 2 extended).
  - [x] `pnpm check` (branch, detached) exit 0, 950 s, `run-check: all steps passed`; step 90 ok (31977 ms).
  - [x] `node .tasks/tracker.mjs`: exit 0 on `main` 56449ee2 and in a throwaway detached checkout of this HEAD after `--write` (`244 tasks, 253 findings, 12 decisions valid`). On the branch it exits 1 only on the by-design stale tracker. `.tasks/TRACKER.md` §5 shows C08.1-C08.14 `closed`.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (524 tasks valid, 2 stale-tracker warnings, by design). No generator output can change (no code or fixture touched). `git diff --stat main...HEAD` shows only `.plan/GLOSSARY.md`, `.tasks/reports/CLAIM-exit.md` and this task file. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty.
- Tree: f2c202623a03bfc86ccc808d6578de23dd522ed2 (before this commit); base 56449ee2.
- Baseline-only: yes (the 3 `evaluate-decision.differential` KNOWN-FAILUREs only; `oracle.test.ts` passed).
- Probes: tampered copies of the corpus `tsl-claims/0` (sorryAx in a PROVEN theorem; the REFUTED spec's replay record removed; a TESTED fidelity relabelled REFUTED). Each made the path-mode gate and `checkCorpusClaims` exit 1 with a located violation; the untampered document has 0 corpus-mode violations. This is a verification-only task, so no mutation of the implementation applies.
- Regenerated artifacts: unchanged (none touched).
- Flakes: none.
- Evidence: `.tasks/reports/CLAIM-exit.md`.
- Deviations:
  1. Instructions 2, deletion check: the literal `rg -n 'function aggregateVerdict|type Verdict =|…|t\.axioms\.every' packages/*/src` expects nothing and prints 5 lines. None of them is the deleted code: `drt/compare.ts:368` (the DRT bucket `Verdict`, T-P4-05), `translate/model-run.ts:32` (T-OUT-17), `front/lower/call-flows.ts:71` (T-FLOW-11), and `claims.ts:520/623` (string-shape checks in the owner). The scoped forms that T-CLAIM-02 and T-CLAIM-03 used return no match. I recorded this as PASS with the classification (report section 4.1, R1), not as a reopened task. Reviewer: accept or reject.
  2. `rg -nE` was run as `rg -n -e` (ripgrep 15 reads `-E` as `--encoding`), as earlier exits did.
  3. "TESTED for every declaration DRT ran": 84 of the 88 are TESTED with K and seed equal to the DRT record. The other 4 (`number-guard-erasure.ts`) had 0 agreeing cases (all 200 outside the model) and are `untested`, which is correct under the K ≥ 1 definition (report section 7).
- Open: none filed. R1 is a wording note for future exit tasks.
- Next: the reviewer re-runs the report's commands. The corpus document for the tamper probes is rebuilt with the five gate steps (`verify --gate`, `analyze`, `drt --profile pr`, `report`).

### 2026-11-29T19:27Z · wf4-rev-T-CLAIM-EXIT · review → done
- Reviewer (different agent from the implementer). Approved and merged; every result below reproduced from the worktree, not from the implementer's log.
- Diff (§9.1): only `.plan/GLOSSARY.md`, `.tasks/reports/CLAIM-exit.md` and this task file (all in `touches`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty; no code changed (Out of scope held); the 5 new glossary rows and the 2 extended rows match the Deliverables, no duplicate row.
- Acceptance re-run:
  - `rg -n '"Quot.sound"' packages/*/src` → 1 hit, `cli/src/lean/kernel-audit.ts:48`.
  - `rg -n -e '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → exit 1; `rg -n -e '(level|verdict|status):\s*"(PROVEN|…|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → exit 1.
  - Old formats: only the `commands/verify.ts:543` refusal comment. `analyze.test.ts` has no `describe("aggregateVerdict")` (exit 1).
  - `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts` → exit 0, 219 passed; per-level `level: "<L>"` counts in claims.test.ts all ≥ 1 (stale 1); the T-PS-21 `[bench]`/`[aggregate]` table at claims.test.ts:56.
  - `node scripts/check-report-claims.mjs` → exit 0, 40 s (loadavg 19.78).
  - Own corpus build (`verify --gate`, `analyze`, `drt --profile pr`, `report`, into `.tmp/rev-corpus`): two `report` runs byte-identical (`cmp`); `.summary` ASSUMED 2015, BOUNDED 1, PROVEN 1142, REFUTED 1, TESTED 84, unknown 96, untested 20; 84 TESTED with K = ok + throw of the DRT function record (0 mismatches) and seed = the DRT run seed 1592606800 (D-08 §4: `seed` is the run seed, not the per-function derived seed; the report's "the seed equals its seed" is to be read so); the 4 ran-but-untested are `number-guard-erasure.ts` with "every one of 200 cases was outside the model"; 98 spec headlines (BOUNDED 1, REFUTED 1, unknown 96); 1142 PROVEN theorems, 0 with an empty `assumed`.
  - C08.1-C08.14 `closed` in `.tasks/TRACKER.md` §5; T-CLAIM-01…10 and T-PS-07 `done`.
- Deviations judged: (1) accepted: I re-ran the literal pattern (5 hits) and read each: `drt/compare.ts:368` (T-P4-05 per-case bucket), `translate/model-run.ts:32` (T-OUT-17), `front/lower/call-flows.ts:71` (local rule answer), `claims.ts:520/623` (string-shape guards in the owner, not the old `ALLOWED.has` PROVEN rule); `analyze.ts`, `commands/verify.ts` and `smt/src` hold no `aggregateVerdict`, `ReplayVerdict` or axiom set; (2) accepted (`-E` is `--encoding` in ripgrep 15); (3) accepted, matches `judgeFidelity` (`drt.agree < 1` → untested) and D-08; (4) accepted: `node .tasks/tracker.mjs` exits 1 on the branch only on the stale tracker; it is re-run on `main` after the merge's `--write` (below).
- Probes (throwaway, at the gate's public interface, my own script on my own corpus document; `checkCorpusClaims` violations / path-mode exit): untampered 0 / 1 (failing verdict only, the intended refutation); sorryAx in a PROVEN theorem 4 / 1; kernelChecked false 4 / 1; unknown axiom 4 / 1; REFUTED replay record removed 4 / 1; replay `confirmed: false` 4 / 1; TESTED K + 1 1 / 1; K = 0 untested relabelled TESTED 3 / 1; a PROVEN theorem's `assumed` emptied 9 / 1; BOUNDED spec relabelled PROVEN 3 / 1. Every tamper caught with a located field.
- Mutations (implementation guarded by the tests the exit relies on; all reverted): `judgeFidelity` `agree < 1` → `< 0`: killed (1 claims.test failure); `judgeTheorem` ignores `kernelChecked`: killed (3); K counts out-of-model cases: killed (2); `check-report-claims.mjs` `confirmedByBoth` → `true`: killed (report.test.ts T-CLAIM-10 "an intended refutation the Lean oracle did not agree with is not excused"). Survivors: none.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (524 tasks valid, 2 stale-tracker warnings by design).
- Rebased onto `main` 47a5e119 (T-BLT-31 merge + T-BLT-32 claim; no overlap with this diff). R4: no regenerated artifact listed or changed.
- Full check on the rebased tree (tree 217888382ba0e6a59bb3a226a087f001a34eabfd), detached: `pnpm check` exit 0, `run-check: all steps passed`; vitest 3 failed | 10629 passed, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests; step 90-report-claims ok (38966 ms); loadavg 16.90 at start, 30.55 at end. No flake re-run needed.
- Baseline-only: yes.
- Nit (not blocking): report §7 "the seed equals its `seed`" is ambiguous; the recorded seed is the run seed per D-08 §4, which is correct.
- Main moved before the merge (T-CHK-37 merged, T-FLOW-32 filed: `packages/front/src/{extract,lower/module,trust}.ts`, front fixtures and tests; no overlap with this diff). Rebased onto `main` eaa12bbc and re-ran what those commits can affect (§9 "If `main` moved"; they touch no package this task touches, so no second full run): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (525 tasks valid); `gen-tsir-goldens.mjs --check` 49 byte-identical and `gen-corpus-lean.mjs --check` 132 byte-identical (so the corpus inputs of the report's sections 6-7 are unchanged); `node scripts/check-report-claims.mjs` exit 0 in 38 s; `pnpm vitest run packages/front/test/sibling-declarators.test.ts packages/cli/test/claims.test.ts` 283 passed.
