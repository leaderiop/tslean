---
id: T-P2-107
title: "Audit of done mutation areas: recompute the strict full-denominator score of tsir (T-P2-63), T-P2-65, T-P2-71, T-P2-73, and of T-P2-72/74/75/76 if they merge under their old acceptance"
phase: P2
lane: process
status: done
owner: wf38-impl-T-P2-107
claimed_at: "2026-12-03T02:46:08Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/mutation-audit/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-107 — Audit of done mutation areas

> **Status:** `done` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) ("Areas": done areas are audited by recomputing the full-denominator score).

## Goal

A recorded table gives the strict full-denominator score of every mutation area accepted before D-15, recomputed from its saved report with sources verified against their commits where available, and every area below 80, unverifiable, or resting on reused incremental results has a filed follow-up.

## Why

The areas accepted before D-15 cited Stryker's standard score under `ignoreStatic`, sometimes from incremental runs that reused results across commits (T-P2-74's area2 report reused 1,920 of 2,515). D-15 counts Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. An area that met the old acceptance may not meet the new one (T-P2-75: 95.75 standard, 78.72 full-denominator).

## Read first

- D-15 Findings and Decision 8 to 10; the handoffs of T-P2-63, T-P2-65, T-P2-71, T-P2-73 (report paths, commits); `fullDenominatorScore` once T-P2-95 lands (until then, compute the same formula by hand and show it).

## Deliverables

- `.reports/tsl/mutation-audit/README.md`: per area (tsir = T-P2-63's package score, T-P2-65's first translate file, T-P2-71, T-P2-73, and the four below): report path, report commit, source verification result (`git show <commit>:<path>` byte-equal to the report's sources, or "unverifiable" with the reason), counts, standard score, strict full-denominator score, timeout split, reused-result count where the report shows reuse.
- The same table in the handoff.

## Instructions

1. Recompute the strict full-denominator score for **tsir (T-P2-63), T-P2-65, T-P2-71 and T-P2-73** from the saved reports, verifying sources against their commits where available. (The panel's plan change names "T-P2-65 (tsir)"; its decision text names "tsir", and T-P2-65 is translate's first area, so both are audited.)
2. **ALSO, for the claimed tasks T-P2-72, T-P2-74, T-P2-75 and T-P2-76:** if any of them merges under its old acceptance (the D-15 amendment delivered through its owner was not applied), recompute its strict full-denominator score from the report its reviewer cited, the same way.
   - A task among the four that is already `done` when this task is claimed is audited here.
   - A task among the four that is still open when this task is claimed: record it as pending in the table, and file (PROTOCOL §6 step 5) a follow-up audit task that depends on it, so no area escapes the audit.
3. File a follow-up task (PROTOCOL §6 step 5, under the §5 lock) for **every area below 80, every unverifiable area, and every area whose score rests on reused incremental results** (cross-commit reuse, or reuse not permitted by the T-P2-97 exactness rule). Each follow-up is accepted on a cold run under D-15.

## Acceptance criteria

- [x] a recorded table in the handoff (and in `.reports/tsl/mutation-audit/README.md`) covering tsir (T-P2-63), T-P2-65, T-P2-71, T-P2-73, and each of T-P2-72/74/75/76 that merged under its old acceptance (or recorded pending with its follow-up filed)
- [x] a follow-up task id for every area below 80, unverifiable, or resting on reused incremental results
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Killing survivors (each follow-up does that); the ledger (T-P2-96).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-107"; record D-15. Instruction 2 added at filing: the claimed tasks T-P2-72/74/75/76 are not edited on `main` (§6.3, §11.9); their amendments go to their owners, and this task catches any that merges under the old acceptance.

### 2026-12-03T03:00Z · wf38-impl-T-P2-107 · in-progress → review
- Did: added `.reports/tsl/mutation-audit/README.md`, which holds the table, the formula, the verification method, the per-file figures of the two verified reports, and notes. Filed the follow-ups T-P2-111..115 in plan commit 029d446c on `main`, under the §5 lock, with both trackers regenerated; `--check-trackers` → exit 0. The branch changes no code, config or test.
- Formula: T-P2-95 Instruction 1, computed by hand because `fullDenominatorScore` has not landed.
  - Strict = (Killed + `Hit limit reached` Timeouts) / every mutant.
  - Ignored, Survived, NoCoverage, RuntimeError, missing, unconfirmed time-based Timeouts and unregistered equivalents count as undetected.
  - When a report is gone and its handoff does not record the Timeout split, the strict score is a range. The low end decides.
- Table. Counts are K / T (hit · time) / S / NC / I / RE = total.
  - **tsir (T-P2-63).**
    - Report: `.reports/tmp/stryker/tsir/mutation.json` (sha256 215548b1…6826), the reviewer's run after b85bba8a. **Unverifiable**: the worktree was removed.
    - Counts: 6642 / 22 (split not recorded) / 673 / 263 / 0 / 164 = 7764.
    - Scores: standard 87.68, strict **85.55–85.83**. No reuse.
    - Follow-up: **T-P2-111**.
  - **type-decls.ts (T-P2-65).**
    - Report: reviewer re-run at 5ea44c76; implementer copy at 022a1f48. **Unverifiable**: both reports are gone.
    - Counts: 224 / 0 / 39 / 12 / 0 / 0 = 275.
    - Scores: standard 81.45, strict **81.45**. No reuse.
    - Follow-up: **T-P2-112**.
  - **model-run.ts (T-P2-71).**
    - Report: the reviewer's clean run at b51daa81. **Unverifiable**: the report is gone.
    - Counts: 2394 / 2 (2 · 0) / 225 / 21 / 35 / 0 = 2677.
    - Scores: standard 90.69, strict **89.50**. No reuse in the cited run.
    - Follow-up: **T-P2-113**.
  - **expr.ts slices 331-345 and 1218-1241 (T-P2-72, merged under its old acceptance).**
    - Report: the reviewer's cold runs at c8e281b8. **Unverifiable**: the reports are gone.
    - Counts: 36/36 and 25/25 Killed.
    - Scores: strict **100 / 100**.
    - Follow-ups: the existing **T-P2-84** (s02 holds slice 1, the `null` arm), **T-P2-88** (s06 holds the `writesLocal` part of slice 2, 1218-1220 at c8e281b8, line 1233 on main) and **T-P2-89** (s07 holds the `thunkList` part of slice 2, 1227-1234 at c8e281b8, lines 1242-1249 on main). All three are accepted on a cold D-15 run, so no new task was filed. (T-P2-89 added after review finding 1, see the entry below.)
  - **convert (T-P2-73).**
    - Report: the reviewer's non-incremental run at **1098f9d8**, copy sha256 e5d99c8a…10cd1f9.
    - **Verified**: 3/3 `src` and 101/101 test files byte-equal to `git show 1098f9d8:<path>`; the mutant keys equal a fresh instrumenter 10.1.1 enumeration (1666 = 1666, 0 missing, 0 extra).
    - Counts: 1555 / 22 (16 · 6) / 45 / 10 / 34 / 0 = 1666.
    - Scores: standard 96.63, strict **94.30** (1571/1666). No reuse.
    - Follow-up: none needed.
  - **stmt (T-P2-74, merged under its old acceptance).**
    - Report: the reviewer's fresh run at **fef7b52e**, copy sha256 898b7ced…dd74ddb5.
    - **Verified**: 4/4 `src` and 115/115 test files byte-equal; enumeration 2515 = 2515, 0 missing, 0 extra.
    - Counts: 2178 / 38 (6 · 32) / 204 / 59 / 36 / 0 = 2515.
    - Scores: standard 89.39, strict **86.84** (2184/2515).
    - Reuse: none in the cited run. The implementer's area2 run reused 1,920 results; the reviewer did not cite it, and recomputed it gives 87.59 (2203/2515), matching D-15.
    - Follow-up: none needed.
  - **names (T-P2-75, merged under its old acceptance).**
    - Report: the reviewer's run at 25c13660. **Unverifiable**: the report is gone.
    - Counts: 1204 / 35 (split not recorded) / 47 / 8 / 280 / 0 = 1574.
    - Scores: standard 95.75, strict **76.49–78.72**, **below 80**.
    - Follow-up: **T-P2-114**. It depends on T-P2-100, because 280 mutants are only-static and the iterate profile caps the area's strict score at 82.21.
  - **emit (T-P2-76, merged under its old acceptance).**
    - Report: the implementer's re-measure, 9b889867 on feecd8a7. **Unverifiable** now (the report is gone); its reviewer had checked the sources and the enumeration.
    - Counts: 2305 / 41 (27 · 14) / 109 / 2 / 178 / 0 = 2635.
    - Scores: standard 95.48, strict **88.50**.
    - **Rests on reused results**: 2,268 of 2,635 results were reused across commits while in-scope `src` changed (D-15 Decision 7).
    - Follow-up: **T-P2-115**.
- Acceptance:
  - [x] Table: in this entry and in `.reports/tsl/mutation-audit/README.md`.
    - All of T-P2-72/74/75/76 were `done` at claim (5fbbc054), so all are audited and none is pending.
    - T-P2-72 and T-P2-76 merged under the old acceptance, as their reviewers recorded. The task files of T-P2-74 and T-P2-75 carry no amendment either.
  - [x] Follow-up ids:
    - tsir → T-P2-111
    - T-P2-65 → T-P2-112
    - T-P2-71 → T-P2-113
    - T-P2-72 → T-P2-84, T-P2-88 and T-P2-89 (T-P2-89 added after review finding 1)
    - T-P2-75 → T-P2-114
    - T-P2-76 → T-P2-115
    - T-P2-73 and T-P2-74 are verified, ≥ 80 and not reuse-based, so they need none.
    - `node scripts/check-plan.mjs` on main after the filing → 642 tasks valid; `--check-trackers` → exit 0.
  - [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5, or the merge train. No §7 exception (a)/(b) applies: the diff is a report README and this task file.
- Cheap gates (branch head):
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok".
  - `node scripts/check-plan.mjs` → 642 tasks valid, 1 warning (the stale tracker on the branch, by design).
  - `npx vitest run tests/test-tree-purity.test.ts tests/check-plan.test.ts` → 2 files, 221 passed. Both tests read `.reports` or plan files.
  - No generator output can change.
- Pre-review gate: no `packages/<pkg>/` is in the diff, so there is no package vitest suite to run. No check-step reads `.reports/tsl/mutation-audit/`: grep of `scripts/check-steps/*.mjs` shows that only 71, 80 and 88 read `.reports/tsl`, and each reads a fixed file of its own. So no check-step applies.
- Implementer mutations: the diff adds no guard or branch (a document only). I checked instead that the verification is not vacuous, by pointing it at the wrong commit:
  - T-P2-74's report against 59d75ede → 16 test-file mismatches;
  - T-P2-73's report against `main` → `codec.ts` and `convert.ts` source mismatches, 5 test-file mismatches, and an enumeration of 1683 vs 1666 with 1446 keys missing. Each check flags the stale report.
- Deviations, for the reviewer:
  1. The two surviving reports were found as copies in the scratch directories of the finished wf35 reviewers (`wf35-rev-T-P2-73/mutation-rev.json`, `wf35-rev-T-P2-74/reviewer-mutation.json`). I copied them, read-only, into my own scratch directory and worked only on the copies. I read no script there and ran nothing there.
     - My prompt forbids reading a *script* in another scratch directory. These are data files of tasks that are already `done`, and no other source of the cited reports exists.
     - D-15 Decision 6 says local copies are never the authority. Here they serve only as the audit's input, checked byte for byte against the commits.
     - The other cited reports (T-P2-63, 65, 71, 72, 75, 76) exist nowhere on the machine: `find /tmp /home/yopu` found no copy.
  2. RuntimeError mutants (tsir: 164) count in the denominator as undetected. This follows T-P2-95 Instruction 1 ("denominator = every enumerated mutant") literally. If they were left out, tsir would be 87.39–87.68; either way it is ≥ 80, and the follow-up is filed because the report is unverifiable.
  3. T-P2-72's follow-ups reuse the existing slice tasks (T-P2-84, T-P2-88, and T-P2-89 added after review finding 1) instead of duplicating them: they already require a cold strict D-15 run over ranges that contain both of T-P2-72's slices.
  4. Recommendation, not done (it would edit a todo task outside `touches`): add T-P2-111..115 to T-P2-69's `depends_on`, so that the translate attestation waits on the area re-runs. The package claim does not need them (D-15 Decision 1), so I left this to the orchestrator.
- Observation: `adapters/json.ts` alone is 75.00 strict (23 of 100 mutants are only-static). Its area is 94.30, so no follow-up; audit Phase B (T-P2-99, T-P2-100) measures those mutants. The hybrid Phase C re-confirmation is not applied to the verified scores (T-P2-100 does not exist yet); see the README notes.
- `git diff --stat main...HEAD`: this task file and `.reports/tsl/mutation-audit/README.md`, both inside `touches` (plus the task's own file). No tracker change on the branch.
- Scratch, not committed: the report copies and the `audit-report.mjs` and `enumerate-check.mjs` scripts are in my private scratch directory.

### 2026-12-03T04:05Z · wf38-rev-T-P2-107 · review → in-progress (changes requested)
- Verdict: **changes requested** (one finding: a wrong follow-up mapping in the table). Everything else reproduced; see below.
- §9 step 1: `git diff --stat main...HEAD` = this task file + `.reports/tsl/mutation-audit/README.md`, inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No §7 exception (a)/(b).
- §9 step 2, acceptance re-run independently (my own scripts in my private scratch dir; data copied from the two wf35 reviewer scratch dirs, sha256 e5d99c8a…10cd1f9 and 898b7ced…dd74ddb5, equal to the README):
  - T-P2-73 report: counts K 1555 / T 22 (Hit-limit 16 · time 6) / S 45 / NC 10 / I 34 / RE 0 = 1666 → standard 96.63, strict 94.30; per file json 75.00, codec 95.08, convert 95.76. Sources 3/3 and test files 101/101 byte-equal to `git show 1098f9d8:<path>`; instrumenter 10.1.1 enumeration at 1098f9d8: 1666 enumerated, 0 missing, 0 extra. Negative control against `main`: 2 sources + 5 test files differ, 1683 enumerated, 1446 missing / 1429 extra.
  - T-P2-74 report: K 2178 / T 38 (6 · 32) / S 204 / NC 59 / I 36 / RE 0 = 2515 → standard 89.39, strict 86.84; per file matches the README. Sources 4/4, test files 115/115 byte-equal at fef7b52e; enumeration 2515 / 0 missing / 0 extra.
  - Note: the reports' `statusReason` is `Hit limit reached (N/M)`, so a prefix match is needed (an exact match gives 0 Hit-limit and strict 93.34 / 86.60).
  - Handoff-sourced rows checked against the source handoffs: tsir 6642/22/673/263/164 = 7764 (T-P2-63 l.132; Ignored 0 is right: `ignoreStatic` arrived with a671a459, not an ancestor of b85bba8a), 85.55–85.83; type-decls 224/275 = 81.45 (T-P2-65 l.98; a671a459 not an ancestor of 5ea44c76/022a1f48); model-run 2396/2677 = 89.50 (T-P2-71 l.88); names 1204..1239/1574 = 76.49–78.72, cap (1574−280)/1574 = 82.21 (T-P2-75 l.90); emit 2332/2635 = 88.50, reuse 2268/2635 (T-P2-76 l.124–160). All correct.
  - Follow-up files T-P2-111..115 on main (029d446c): status todo, cold D-15 acceptance, depends_on the audited task + T-P2-95 (T-P2-114 also T-P2-100). `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0.
- §9 step 3 probes: the wrong-commit negative controls above (verification is not vacuous); the slice-to-follow-up mapping check below.
- §9 step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 642 valid, 1 warning (stale tracker on the branch, by design); `npx vitest run tests/test-tree-purity.test.ts tests/check-plan.test.ts` → 221 passed. Load 6.37.
- Deviations judged: 1 (data files read from finished reviewers' scratch dirs, verified byte for byte) acceptable; 2 (RuntimeError undetected) matches T-P2-95 Instruction 1; 3 accepted in principle but its mapping is incomplete (finding 1); 4 is an orchestrator matter, recorded.
- Findings:
  - [ ] **1. T-P2-72's second slice is not fully covered by the cited follow-ups.** T-P2-72's slice `expr.ts:1218-1241` at c8e281b8 contains `writesLocal` (1218-1220) **and** `thunkList` (1227-1234). An instrumenter 10.1.1 enumeration at c8e281b8 restricted to nodes inside 1218-1241 gives 25 mutants: 12 in `writesLocal`, 13 in `thunkList`. `writesLocal` is in s06 (T-P2-88: `type RecordDecl` up to the line before `thunkList`'s doc comment), but `thunkList` is in s07 (T-P2-89: from `thunkList`'s doc comment to the line before `assertNoNestedOption`'s). So 13 of the 25 mutants are covered by neither T-P2-84 nor T-P2-88. Fix: in the README table row and the handoff, name **T-P2-89** (s07 holds `thunkList`, lines 1242-1249 on main) as a third follow-up of T-P2-72 (it already exists, is todo, depends on T-P2-72 and T-P2-95, and is accepted on a cold strict D-15 run, so no filing is needed), and correct "T-P2-88 (s06 holds `writesLocal`)" so that the row says which slice holds which part of 1218-1241. Also fix the "Follow-up ids" list in the handoff (T-P2-72 → T-P2-84, T-P2-88, T-P2-89).
- Recorded for the orchestrator (not a finding): deviation 4, add T-P2-111..115 to T-P2-69's `depends_on`.

### 2026-12-03T05:00Z · wf38-impl-T-P2-107 · in-progress → review
- Did: fixed review finding 1 (documentation only; no code, config or test changed).
  - [x] **1. T-P2-89 named as T-P2-72's third follow-up.** Checked first: `git show c8e281b8:packages/translate/src/expr.ts` has `writesLocal` at 1218 and `thunkList` at 1227, both inside slice 2 (1218-1241); on main `thunkList` is at 1242-1249 (`grep -n 'function thunkList' packages/translate/src/expr.ts` → 1242). T-P2-89's title is "expr.ts slice s07: `thunkList` … `stringPart`", status todo, `depends_on: [T-P2-72, T-P2-95]`, acceptance a cold strict full-denominator run ≥ 80; T-P2-88's title is s06 "`RecordDecl` … `truthiness`". So nothing needs filing.
    - `.reports/tsl/mutation-audit/README.md`, T-P2-72 row: follow-ups now say T-P2-84 (s02, slice 1, the `null` arm 331-345), T-P2-88 (s06, the `writesLocal` part of slice 2, 1218-1220 at c8e281b8, line 1233 on main, 12 of the 25 mutants) and T-P2-89 (s07, the `thunkList` part, 1227-1234 at c8e281b8, 1242-1249 on main, the other 13). The mutant split 12/13 is the reviewer's instrumenter 10.1.1 enumeration.
    - This task's handoff (the earlier entry's table row and its "Follow-up ids" list): T-P2-72 → T-P2-84, T-P2-88 and T-P2-89, each marked as added after review finding 1. Deviation 3 of that entry ("reuse the existing slice tasks") now names T-P2-89 too: T-P2-84, T-P2-88 and T-P2-89 together cover both T-P2-72 slices.
- Acceptance (unchanged apart from the follow-up list):
  - [x] Table: `.reports/tsl/mutation-audit/README.md` and the earlier entry, T-P2-72 row corrected.
  - [x] Follow-up ids: tsir → T-P2-111; T-P2-65 → T-P2-112; T-P2-71 → T-P2-113; T-P2-72 → T-P2-84, T-P2-88, T-P2-89; T-P2-75 → T-P2-114; T-P2-76 → T-P2-115; T-P2-73 and T-P2-74 none.
  - [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (or the merge train). No §7 exception (a)/(b).
- Cheap gates (branch head, load 10.04):
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok".
  - `node scripts/check-plan.mjs` → 642 tasks valid, 1 warning (stale tracker on the branch, by design).
  - `npx vitest run tests/test-tree-purity.test.ts tests/check-plan.test.ts` → 2 files, 221 passed.
- Pre-review gate: no `packages/<pkg>/` in the diff and no check-step reads `.reports/tsl/mutation-audit/`, so none applies (as in the earlier entry).
- Implementer mutations: none applicable (no guard or branch added; a document fix).
- `git diff --stat main...HEAD`: this task file and `.reports/tsl/mutation-audit/README.md`, inside `touches`; no tracker change.

### 2026-12-03T04:05Z · wf38-rev-T-P2-107 · review (approved (train))
- Verdict: **approved (train)**. Merge train named by this wave (§9 step 5, §9.1); not a solo exception (no §7 (a)/(b) diff, not an exit task, `priority: normal`).
- Re-review after changes requested (repeats §9 steps 1 to 4 for the new diff a02e4477):
  - §9 step 1: `git diff --name-only main...HEAD` → this task file and `.reports/tsl/mutation-audit/README.md`, inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations unchanged from the previous review and judged there (1, 2 acceptable; 3 now complete; 4 recorded for the orchestrator).
  - Finding 1 verified fixed: `git show c8e281b8:packages/translate/src/expr.ts` → `writesLocal` at 1218, `thunkList` at 1227 (slice 1218-1241 holds only these two functions plus their doc comments); on main `writesLocal` at 1233, `thunkList` at 1242. T-P2-89 title "expr.ts slice s07: `thunkList` … `stringPart`", status todo, `depends_on: [T-P2-72, T-P2-95]`, Instruction 3 a cold strict full-denominator run; T-P2-88 s06 "`RecordDecl` … `truthiness`"; T-P2-84 s02. The README row and the handoff (table row, Follow-up ids, deviation 3) now name T-P2-84, T-P2-88 and T-P2-89 with the correct slice parts. No filing needed.
  - §9 step 2 acceptance: table and follow-up ids as above (the numeric rows were reproduced in the previous review and the fix does not change them); `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0.
  - §9 step 3 probes: the slice-to-function check above (both functions of slice 2 mapped to the slice task holding them on main). No code, so no code mutation applies.
  - §9 step 4 cheap gates (load 11.02): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 642 tasks valid, 1 warning (stale tracker on the branch, by design); `npx vitest run tests/test-tree-purity.test.ts tests/check-plan.test.ts` → 2 files, 221 passed.
- §9 step 5 pre-merge gate: branch already based on main 029d446c (no rebase needed). R4: no regenerated artifact listed. Pre-review gate: no `packages/<pkg>/` in the diff, no check-step reads `.reports/tsl/mutation-audit/`, so none applies; cheap gates green as above.
- Full gate: not run by the reviewer (merge train, §9.1); the "`pnpm check` exits 0" line is ticked by the train.
- train: ready

### 2026-12-03T04:30Z · wf38-train-1 · review → done
- Merge train wf38-train-1 (§9.1), carrying T-P2-107 alone. Handoff ended with `train: ready` (verified).
- Stack: detached worktree at main 54b12356; the six branch commits (029d446c..9bf4eb5f) cherry-picked cleanly; stack top 255bb5fe. R4: no regenerated artifact listed, nothing regenerated.
- full gate: train wf38-train-1, `pnpm check` on 255bb5fe → exit 0, "run-check: all steps passed"; vitest 425 files, 14599 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline-only: yes). Load 5.28 at start, 13.66 peak, 5.48 at end.
- main did not move during the gate (54b12356 before and after).
- Acceptance "`pnpm check` exits 0" ticked from that run. Status done; merged `--ff-only` from the primary checkout under the §5 lock, trackers regenerated on main.
