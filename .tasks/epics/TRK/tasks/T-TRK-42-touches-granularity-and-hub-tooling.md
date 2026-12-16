---
id: T-TRK-42
title: "check-plan enforces D-19: V11 (file-granular touches, PROTOCOL §5.1), `--touches-diff <id>` against the task file on `main`, the closed HUBS list with the cap of 2 and `hub_exclusive` in \"Eligible now\", and the V8/V10 hub exemption within the cap"
phase: TRK
lane: process
status: done
owner: wf85-impl-T-TRK-42
claimed_at: "2026-12-15T21:51:07Z"
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-19]
findings: [T42]
fulfils: []
relates: [T-TRK-01, T-TRK-10, T-TRK-40]
---

# T-TRK-42 — check-plan enforces file-granular touches and the shared-hub cap (D-19)

> **Filed 2026-12-15 under PROTOCOL §6 step 5** by the plan editor of the D-19 panel decision, on `main`. **Solo review: §7 exception (a)** (the diff touches `scripts/**`). **Checked first (V8/V10):**
> - `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are listed by the open `.tasks` tasks T-TRK-10, T-TRK-20 and T-TRK-21. T-TRK-10 gains a `depends_on` edge on this task in the filing commit; T-TRK-20 and T-TRK-21 already depend on T-TRK-10.
> - No `claimed` / `in-progress` / `review` `.plan` task lists any of the three files.
> - T-TRK-EXIT depends on this task.

## Goal
`node scripts/check-plan.mjs` enforces the D-19 rules that PROTOCOL §3 rule 4, §5.1, §6 step 3, §7 and §8.1 state in prose, so the orchestrator no longer checks them by hand:
1. **V11**: under `packages/*/src/`, `lean/TsLean/`, `proof/` and `scripts/`, a glob in `touches` is a **warning** on a `todo` task and an **error** on a `claimed`, `in-progress` or `review` task, unless the glob's fixed directory prefix does not exist on the tree (a directory the task creates).
2. **`--touches-diff <id>`**: exits 1 and lists every path of `git diff --name-only main...HEAD` that matches no `touches` entry of the task **as it is on `main`** (`git show main:<task-file>`). It ignores the two TRACKERs, the task's own task file, and a `vitest.config.ts` whose diff only adds or removes `SPAWNING_TESTS` entries (§8).
3. **HUBS**: an exported `HUBS` list equal to PROTOCOL §8.1's closed list (5 files), with `HUB_CAP = 2`. A new optional front-matter field `hub_exclusive` (array of strings; each a `HUBS` member that is also in the task's `touches`) is validated in both roots.
4. **Eligibility** ("Eligible now" of `.tasks/TRACKER.md`, and the same predicate wherever §3 rule 4 is computed): an overlap on a hub is allowed while the hub has fewer than `HUB_CAP` active holders and neither an active holder nor the candidate lists it in `hub_exclusive`. Any other overlap blocks as today. The tracker names, per hub, its active holders as `k/2` (or `exclusive`).
5. **V8/V10 hub exemption**: an overlap that is only on hubs within the cap is not a V8 or V10 error; V9 still warns.

## Why
- Finding T42 (D-19): §3 rule 4 compared whole paths and globs, so `packages/translate/src/**` on one active task blocked every translate task; of about 20 ready `todo` tasks only 2 were claimable. D-19 makes touches file-granular and lets 2 tasks share a hub, but until the tool knows the rules, the orchestrator enforces them by hand and records `hub <file> shared k/2` in claim messages; a miscount is caught only at review or in the train.
- D-19 also makes `main` the only authority for `touches`. Today §7's diff-inside-touches check reads the branch's own task file, which is how 109 branch-side amendments stayed invisible to eligibility on `main`.

## Read first
- `.tasks/decisions/D-19-touch-granularity-and-hubs.md`; PROTOCOL §3 rule 4, §5.1, §6 step 3, §7 (diff-inside-touches and hub bullets), §8, §8.1, §15 (V8–V10).
- `scripts/check-plan.mjs`: `APPEND_ONLY`, `REGENERATED`, `EXEMPT_RE`/`isExempt`, `pathsOverlap`, `touchOverlaps`, the V8 block and the V9/V10 block in `validatePlan`, `eligible` and "## 2. Eligible now" in `renderTasksTracker`, `main` (argument parsing: today any argument other than `--write` and `--check-trackers` is rejected).
- `tests/check-plan.test.ts`: "PROTOCOL §8 and the exported lists" (the §8 parse, the model for a §8.1 parse), the V8/V10 fixture cases (`makePlan`, `own`).

## Deliverables
1. `scripts/check-plan.mjs`:
   - `export const HUBS` (the 5 paths of §8.1, in §8.1 order) and `export const HUB_CAP = 2`, with a comment naming PROTOCOL §8.1 and D-19;
   - `hub_exclusive` validation (optional; array of strings; each in `HUBS` and in `touches`), in both roots;
   - V11 as in Goal 1, with a message naming the glob, the directory class and §5.1;
   - hub-aware overlap: a helper that splits an overlap into hub and non-hub paths; §3 rule 4 / "Eligible now" and V8/V10 use it as in Goals 4 and 5; V9 unchanged;
   - `--touches-diff <id>` as in Goal 2 (reads `git` through an injectable runner so the tests need no repository); exit 0 when every changed path is inside, 1 otherwise, 2 for an unknown id;
   - the `.tasks` tracker's "Eligible now" note and a per-hub holder line.
2. `tests/check-plan.test.ts`:
   - `HUBS` equals the backticked paths of PROTOCOL §8.1's list (parsed between `### 8.1` and `## 9.`), and `HUB_CAP` equals the cap §8.1 rule 1 states; the existing §8 parse cases still pass unchanged;
   - V11: a `todo` fixture with `packages/x/src/**` → warning; the same fixture `claimed` → error; a glob whose directory does not exist → no finding; a glob under `packages/x/test/` → no finding;
   - hubs: two active holders of a hub → a third candidate is not eligible, a second is; an active holder with `hub_exclusive` → no other candidate is eligible; a candidate with `hub_exclusive` and one active holder → not eligible; a non-hub overlap still blocks; two open `.tasks` fixtures sharing only a hub pass V8, sharing a hub plus a non-hub file fail it; V10 likewise;
   - `--touches-diff`: inside → 0; one path outside → 1 and the path printed; a branch-side `touches` edit not on `main` does not count (the path is reported outside); the TRACKERs, the task file and a `SPAWNING_TESTS`-only `vitest.config.ts` hunk are ignored; another `vitest.config.ts` change is reported.
3. `.plan/PROTOCOL.md`: remove the interim clauses that this task ends ("Until V11 lands, …" in §5.1; "Until that mode lands, …" in §7; "Until `scripts/check-plan.mjs` enforces the cap, the orchestrator does: …" in §8.1 rule 7, keeping the claim-message line `hub <file> shared <k>/2` as a record); §15 V8 and V10 name the §8.1 exemption. No other wording changes.

## Instructions
1. Red first: write the test cases of Deliverable 2, see them fail.
2. Implement Deliverable 1. Keep `APPEND_ONLY` and `REGENERATED` unchanged; hubs are a third class, not exempt files (an overlap beyond the cap still blocks).
3. Run `node scripts/check-plan.mjs` on the real repository: record every V11 warning in the handoff (expected: the `todo` tasks not yet re-filed under §5.1). It must report no V11 **error**; if an active task still holds a §5.1 glob, stop and report (§10): that is an orchestrator migration, not this task's edit.
4. Run `node scripts/check-plan.mjs --write` only in the worktree to inspect "Eligible now", then discard it (`git checkout -- .plan/TRACKER.md .tasks/TRACKER.md`; §5).
5. Mutations, each applied once and restored, recorded as `mutation → killing test`: (M1) `HUB_CAP` 2 → 3; (M2) the exclusive check removed; (M3) V11 severity swapped; (M4) `--touches-diff` reads the branch task file instead of `main`'s; (M5) the `SPAWNING_TESTS` filter accepts any `vitest.config.ts` hunk; (M6) one hub removed from `HUBS`; (M7) the V8 hub exemption applied beyond the cap.

## Acceptance criteria
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0, with the cases of Deliverable 2.
- [x] `node scripts/check-plan.mjs` → exit 0 on the branch; its V11 warnings listed in the handoff; no V11 error.
- [x] `node scripts/check-plan.mjs --touches-diff T-TRK-42` → exit 0 on this branch.
- [x] `grep -n 'HUBS\|HUB_CAP\|hub_exclusive\|touches-diff' scripts/check-plan.mjs` → the export, the cap, the validation and the mode.
- [x] Mutations M1 to M7 each killed, listed in the handoff.
- [x] `pnpm check` exits 0 (§7 exception (a): implementer once, reviewer once, solo merge per §9 step 5).

## Pitfalls
- `tests/check-plan.test.ts` parses PROTOCOL §8 between `## 8. ` and `## 9. `, which now includes §8.1. Do not put the strings `**Append-only files**` or `**Regenerated artifacts**` into §8.1, and keep the §8.1 hub paths out of `APPEND_ONLY`.
- The hub cap counts **active** holders (`claimed`, `in-progress`, `review`), across both roots.
- `--touches-diff` must not need a network or a checkout of `main`: `git show main:<path>` and `git diff --name-only main...HEAD` only.
- `main` gains more `plan(amend)` commits under D-19; this task's rebase may meet `touches` changes in other task files, never in its own three files.

## Out of scope
- Per-declaration hub regions (`hub_regions`, a `hub-regions.mjs`, union resolution by the train): rejected by D-19.
- Changing the hub list or the cap (a plan commit under §8.1).
- The `packages/front/src/types.ts` split (T-P0-80).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T23:55Z · wf85-impl-T-TRK-42 · claimed → in-progress → review
- Did: claimed on `main` (04f9c12da, load 22.06 at claim). `scripts/check-plan.mjs`: `export const HUBS` (the 5 §8.1 paths, §8.1 order) and `HUB_CAP = 2`; `hub_exclusive` validated in both roots (optional; array of strings; each a hub and in `touches`); V11 (a glob reaching `packages/*/src/`, `lean/TsLean/`, `proof/` or `scripts/`, including a `**` glob above one such as `packages/x/**`: warning on `todo`, error on `claimed`/`in-progress`/`review`, nothing when the glob's fixed directory does not exist; append-only/regenerated globs skipped); `splitOverlaps` splits an overlap into hubs both tasks list by name and everything else (a glob covering a hub is not a hub overlap, it blocks); "Eligible now" (`touchesFree`) allows a hub overlap while the hub has fewer than `HUB_CAP` active holders (both roots) and neither an active holder nor the candidate lists it in `hub_exclusive`; the tracker prints a per-hub line `k/2 (ids)` or `exclusive (ids)` under "Eligible now"; V8/V10 drop a hub the pair may hold shared (`orderingOverlaps`: 2 <= HUB_CAP and neither lists it exclusive), V9 unchanged; `--touches-diff <id>` (`touchesDiff`, injectable git runner, `git show main:<task-file>` + `git diff --name-only --no-renames main...HEAD`; ignores both TRACKERs, the task file, and a `vitest.config.ts` whose text at the merge base and at HEAD is equal once the `SPAWNING_TESTS` array body is removed; exit 0/1/2; `--touches-diff` takes no other argument). `tests/check-plan.test.ts`: 23 new cases (4 describe blocks, all of Deliverable 2). `.plan/PROTOCOL.md`: removed the three interim clauses (§5.1 "Until V11 lands…", §7 "Until that mode lands…", §8.1 rule 7 "Until … the orchestrator does:"; rule 7 keeps the claim-message record line and says check-plan enforces the cap); §15 V8 and V10 name the §8.1 exemption.
- Deviation (reported): importing `node:child_process` makes `tests/check-plan.test.ts` and `tests/check-step-10-plan-lint.test.ts` reach a child-process API (vitest-projects rule (d) failed). Both are added to `SPAWNING_TESTS` in `vitest.config.ts`, a membership-only hunk (PROTOCOL §8: shared like append-only, no `touches` entry, counts as inside; §7 exception (b) not triggered), checked with `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts tests/check-step-10-adapter.test.ts` → 4 files, 268 passed.
- Red first: the 23 new cases failed before the implementation (17 failed, the rest fixtures that only pass once the module loads); green after.
- Acceptance:
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 212 passed (189 before + 23 new); run before and after the PROTOCOL edit, both green
  - `node scripts/check-plan.mjs` → exit 0, `723 tasks valid (26 warning(s))`: 23 V11 warnings, all on `todo` `.plan` tasks, **no V11 error**; plus the pre-existing V9-style `.plan` active overlap T-P0-46/T-P0-76 and the 2 stale-tracker warnings of a task branch. V11 warnings: T-P6-46 `packages/translate/src/**`, `lean/TsLean/**`; T-P6-53 `packages/front/src/ownership/**`, `packages/translate/src/**`; T-P6-54 `lean/TsLean/Lib/**`, `lean/TsLean/Tests/**`, `packages/translate/src/**`, `packages/drt/src/**`; T-P6-55 `packages/translate/src/**`, `lean/TsLean/Lib/**`, `lean/TsLean/Tests/**`; T-P6-57 `packages/tsir/src/**`, `packages/translate/src/**`; T-P6-59 `packages/cli/src/**`; T-P6-60 `packages/translate/src/**`, `packages/drt/src/**`, `lean/TsLean/Lib/**`, `lean/TsLean/Tests/**`; T-P7-02 `scripts/check-steps/**`; T-P7-03 `proof/Proof/**`, `scripts/*.mjs`; T-P7-04 `lean/**`, `proof/**`
  - `node scripts/check-plan.mjs --touches-diff T-TRK-42` → exit 0, `5 changed path(s), all inside its touches on main` (the `vitest.config.ts` SPAWNING_TESTS hunk counted inside); `--touches-diff T-TRK-99` → exit 2; read-only probe from `../tsl-T-P0-76` (`node <this branch>/scripts/check-plan.mjs --touches-diff T-P0-76`) → exit 0, 19 paths, its SPAWNING_TESTS-only `vitest.config.ts` change counted inside
  - `grep -n 'HUBS\|HUB_CAP\|hub_exclusive\|touches-diff' scripts/check-plan.mjs` → the export (l.50), the cap (l.58), the validation (l.462-471), eligibility (l.798-814), the tracker line (l.894) and the mode (l.1077-1143)
  - `--write` in the worktree only, "Eligible now" inspected (_None._ after this claim; hub lines `types.ts 1/2 (T-P0-46)`, `lower/expr.ts 0/2`, `translate/src/expr.ts 1/2 (T-P0-76)`, `forms.ts 0/2`, `facade.ts 0/2`), then `git checkout -- .plan/TRACKER.md .tasks/TRACKER.md`
  - Mutations (each applied once, restored; `npx vitest run tests/check-plan.test.ts`), all 26 killed: M1 `HUB_CAP` 2→3 → "HUB_CAP equals the cap §8.1 rule 1 states", "lets a second holder share a hub but not a third"; M2 eligibility exclusive check removed → "an active holder with hub_exclusive keeps every other candidate out", "a candidate with hub_exclusive is not eligible beside one active holder"; M3 V11 severity swapped → "warns on a todo task … fails the same task when active", "the real repository: loads both roots"; M4 `--touches-diff` reads the branch task file → "ignores a branch-side touches edit"; M5 SPAWNING filter accepts any `vitest.config.ts` hunk → "reports any other vitest.config.ts change"; M6 `facade.ts` removed from `HUBS` → "HUBS equals the backticked paths of §8.1's closed list"; M7 V8/V10 exemption beyond the cap (exclusive ignored) → "V8: … or an exclusive hub, fail", "V10: … or an exclusive hub fails". Own guards: M8 V11 existence guard removed → "reports nothing for a glob whose fixed directory does not exist"; M9 wide-glob class removed → "applies to .plan tasks, every active status and the other §5.1 directories"; M10 non-todo/non-active skip removed → "reports nothing for … a non-active non-todo task"; M11/M12/M13 the three `hub_exclusive` checks removed → "rejects a non-array, a non-hub and a hub the task does not touch"; M14 glob over a hub counted as a hub overlap → "a non-hub overlap still blocks … a glob over a hub is not a hub overlap"; M15 non-hub overlap no longer blocks eligibility → same + V9 "lets a regenerated glob through"; M16 TRACKERs not ignored, M17 task file not ignored, M25 SPAWNING strip disabled → "ignores both TRACKERs, the task's own file and a SPAWNING_TESTS-only vitest.config.ts change"; M18 unknown id exit 2→1, M19 unreadable main file treated as empty, M21 extra-argument guard removed → "exits 2 for an unknown id …"; M20 glob matching removed → "exits 0 when every changed path is inside"; M22 `exclusive` label dropped → "names each hub's active holders as k/2 or exclusive"; M23/M24 V8/V10 exemption removed → the V8/V10 hub cases; M26 cap `>=`→`>` → "lets a second holder share a hub but not a third"
  - `pnpm check` exits 0: **deferred to §9 step 5** (reviewer's tick). §7 exception (a) implementer run, once (`TMPDIR=$PWD/.tmp pnpm check`, loads 17→88 during the run): exit 1; every check-step passed, only `vitest` failed with 5 failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus (i) `packages/smt/test/check-isolation.test.ts` "a script that sets a short timeout at its end does not bind the next check" (55 s under load ~50): passed alone (`-t`, load 47.77), a §11.10 load flake; (ii) `tests/mutation-runner.test.ts` "jobProblem and parseJobs": fails alone too, on `main`'s state, not this diff: its last line asserts the committed spool `.plan/mutation-jobs.json` is empty, and `main` now queues 10 survey jobs (055988bf4, 6e07dad22, …). That file is held by active T-P4-27 (its acceptance runs it); not filed here. baseline-only: no (both extra failures explained, neither in a file this diff touches)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (above); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok; `npx vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → 268 passed. No package under `packages/` changed (no package vitest suite applies); no generator output changes.
- Open: after merge, the `--write` on `main` adds the shared-hub lines and the 23 V11 warnings to `.tasks/TRACKER.md` §2/§9 and `.plan` warnings. PROTOCOL rule 7 now reads "`scripts/check-plan.mjs` enforces the cap and `hub_exclusive` in "Eligible now" (§3 rule 4); every claim commit message that takes a hub still records …" (the only wording beyond the removals and the §15 exemption). Solo review (§7 exception (a)).

### 2026-12-16T00:10Z · wf85-rev-T-TRK-42 · review → in-progress (changes requested)
- Verdict: **changes requested** (test gaps on reachable guard branches; the implementation itself reads correct). Solo review applies (§7 exception (a): `scripts/**`), so no train.
- §9.1 diff review: only the 3 touched files + task file + a `SPAWNING_TESTS`-only `vitest.config.ts` hunk; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1-6 judged acceptable (1: rule (d) reproduces; classification is membership-only, §8; 2: rule 7 wording is the minimum to stay grammatical; 3: pairwise V8/V10 exemption matches §8.1 rule 7, the live count is a claim-time property; 4: wide `**` globs are in the spirit of §5.1).
- Acceptance re-run (branch, load ~55): `npx vitest run tests/check-plan.test.ts` → 212 passed; `node scripts/check-plan.mjs` → exit 0, `723 tasks valid (26 warning(s))`, 23 V11 warnings, 0 V11 errors; `--touches-diff T-TRK-42` → exit 0 (5 paths); `--touches-diff T-TRK-99` → exit 2; grep line → export l.50, cap l.58, validation l.462-471, mode l.1077-1143.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → all steps passed; `npx vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → 268 passed.
- Reviewer mutations (independent; `npx vitest run tests/check-plan.test.ts`), 18 run: killed P2 (hub overlap counted when either side is a hub), P5/P5b (one side of the V8/V10 exclusive check dropped), P16 (eligibility cap +1), P18 (task file not ignored), P19 (globs matched literally), P20 (SPAWNING compare against `main` not the merge base), P21 (V11 existence guard off), P25 (non-hub overlap ignored in eligibility), P26 (string check of `hub_exclusive` dropped). Equivalent on every reachable input: P3 (V11 `isExempt` skip: no APPEND_ONLY/REGENERATED glob lies in a §5.1 directory), P23 (`SPAWNING_TESTS` presence guard on HEAD: the file is in the diff so both sides cannot be equal), P24 (`plan.root` undefined only for direct `validatePlan` calls), P27 (`HUB_CAP < 2` with the constant 2). **Reachable survivors:** P6, P14, P14b, P22 below.
- Findings (fix, then re-request review):
  - [ ] **F1 (gate soundness, test gap).** Mutating `withoutSpawningTests`'s non-greedy `[\s\S]*?\n\]` to greedy `[\s\S]*\n\]` survives the whole suite. It is reachable on the real `vitest.config.ts`: `SPAWNING_TESTS` ends at the `]` of l.216 and a second array ends at `] as const` (l.243). Reproduced with a fake git on the real file (a line inserted at l.231, inside the second array): the implementation reports `vitest.config.ts` outside (code 1), the greedy mutant reports code 0, i.e. a non-`SPAWNING_TESTS` config edit (a §7 exception (b) diff) passes `--touches-diff` silently. Add a `--touches-diff` case whose config fixture has a second array (a line that is only `]` or `] as const`) after `SPAWNING_TESTS` and changes only that second array → code 1, `outside: ["vitest.config.ts"]`; show it kills the greedy mutant.
  - [ ] **F2 (V11 test gap).** In `granularClass`, dropping `dir === "packages"` (P14) or the `dir === ""` alternative of the same line (P14b) survives: `packages/**` and a root-level `**/*.ts` (fixed directory empty) would no longer be flagged. Both inputs are plausible in `touches` (T-P7-04 already lists `lean/**` and `proof/**`). Add both to the V11 "other §5.1 directories" case (a `todo` warning naming the glob) and record the kills.
  - [ ] **F3 (nit, decide and pin).** `hub_exclusive: null` is accepted (P22: making null an error survives). The schema comment says "absent or [] = shared". Either keep null as "absent" and add it to the "accepts an absent, empty or valid" case, or reject it; pin whichever with a test.
- Next review: repeat §9 steps 1-4 on the new diff, re-run P6/P14/P14b/P22, then the solo full gate (§7 exception (a)) and merge.

### 2026-12-16T00:06+01:00 · wf85-impl-T-TRK-42 · in-progress → review
- Did: answered the three findings, tests only (`tests/check-plan.test.ts`); `scripts/check-plan.mjs` unchanged.
  - [x] **F1**: new `--touches-diff` case "reports a vitest.config.ts change to an array after SPAWNING_TESTS (the strip stops at SPAWNING_TESTS' own closing line)": the config fixture has `export const OTHER = [ … ] as const` after `SPAWNING_TESTS`, and HEAD adds an entry only to `OTHER` → `{ code: 1, outside: ["vitest.config.ts"] }`.
  - [x] **F2**: the V11 case "applies to .plan tasks, every active status and the other §5.1 directories" now also asserts a `todo` warning naming `"packages/**"` and a root-level `"**/*.ts"`, each with the class `(packages/*/src/)` (the class pins P14b: without `dir === ""` the root glob falls through to `lean/TsLean/`).
  - [x] **F3**: decision: `hub_exclusive: null` is read as absent (a YAML `hub_exclusive:` with no value; the schema comment's "absent or [] = shared"), the implementation's existing behaviour. Pinned in "accepts an absent, empty or valid hub_exclusive in both roots" (null in both roots → no error).
- Mutations (each applied once, restored; `npx vitest run tests/check-plan.test.ts`), all killed:
  - F1/P6 `withoutSpawningTests` `[\s\S]*?\n\]` → greedy `[\s\S]*\n\]` → "reports a vitest.config.ts change to an array after SPAWNING_TESTS …"
  - P14 `dir === "packages"` dropped in `granularClass` → "applies to .plan tasks, every active status and the other §5.1 directories"
  - P14b `dir === ""` alternative dropped on the same line → same case (label `(lean/TsLean/)` instead of `(packages/*/src/)`)
  - P22 `hub_exclusive: null` made an error → "accepts an absent, empty or valid hub_exclusive in both roots"
- Acceptance / gates (load ~50):
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 213 passed (212 + 1 new case; F2/F3 extend existing cases)
  - `npx vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → 4 files, 269 passed
  - `node scripts/check-plan.mjs` → exit 0, `723 tasks valid (26 warning(s))`, 23 V11 warnings (unchanged list), no V11 error
  - `node scripts/check-plan.mjs --touches-diff T-TRK-42` → exit 0, 5 paths, all inside
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok
  - `pnpm check` exits 0: **deferred to §9 step 5** (solo, §7 exception (a)). No second implementer full run: this round changes only the test file, and §7 (a) allows a second run only to confirm the fix of a failure the first run found.
- Open: none. Next review: §9 steps 1-4 on the new diff, P6/P14/P14b/P22, then the solo full gate.

### 2026-12-16T01:13+01:00 · wf85-rev-T-TRK-42 · review → done
- Verdict: **approved (solo)**. §7 exception (a) (`scripts/**`): reviewer ran the full gate once and merges alone (`train: solo`, not boarded).
- §9.1 diff (new round 8ee06dfce: `tests/check-plan.test.ts` + this task file only; whole branch: the 3 touched files, this task file and the `SPAWNING_TESTS`-only `vitest.config.ts` hunk): `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-TRK-42` → exit 0, 5 paths inside. Deviations judged: no second implementer full run (correct under §7 (a): the round changed only a test file); handoff timestamp with offset (accepted); F1-F3 ticked in the implementer's entry, not the reviewer's (accepted).
- F1-F3 verified: F1 new case kills P6 (greedy strip); F2 kills P14 and P14b; F3 pins `hub_exclusive: null` as absent and kills P22 (each re-applied by the reviewer once, restored).
- Acceptance re-run (branch): `npx vitest run tests/check-plan.test.ts` → 213 passed; `node scripts/check-plan.mjs` → exit 0, `723 tasks valid (26 warning(s))`, 23 V11 warnings, 0 V11 errors; `--touches-diff T-TRK-42` → 0; `--touches-diff T-TRK-99` → 2; grep → 28 lines (export, cap, validation, mode).
- Reviewer mutations this round (`npx vitest run tests/check-plan.test.ts`): killed P6, P14, P14b, P22, R4 (SPAWNING compare base read from `main` not the merge base). Survivors, judged nits (not bounced): R1 (`SPAWNING_TESTS` presence guard on HEAD dropped: equivalent, as P23); R2 (`above()` prefix without the `/` boundary: only a non-existent top-level dir such as `pro/**` or `lea/**` would be misclassified); R3 (strip without the `[^\n]*` tail of the closing line: makes the gate stricter, a `]` → `] as const` change on SPAWNING_TESTS' own closing line is today read as membership-only).
- Cheap gates (branch): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → all steps passed; `npx vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → 269 passed.
- Full gate (solo, once), rebased onto `main` 1541df812 (head a9d5aae6e), load ~23 at start, 17→68 during: `TMPDIR=$PWD/.tmp pnpm check` → exit 1; every check-step passed, only `vitest` failed: 4 failed | 16671 passed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus `tests/mutation-runner.test.ts` "jobProblem and parseJobs" (asserts the committed spool `.plan/mutation-jobs.json` is empty; `main` queues 10 survey jobs; not in this diff, already noted by the implementer). baseline-only: no (one extra failure, outside this diff, from `main`'s spool state; passes after the second rebase below).
- Main moved during the gate (T-P4-27 merge: `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`; T-P0-76 train; D-20 plan commit: `.plan/PROTOCOL.md` §14, `vitest.config.ts` one line; new task files T-P2-159..161; claims T-P6-50, T-P2-69). Rebased cleanly onto 6dc39a89d (head 681a8379a); `scripts/mutation-runner.mjs` does not import `check-plan.mjs`. Re-ran what those commits can affect (§9 step 3 rule): `node scripts/check-plan.mjs` → exit 0, `728 tasks valid (29 warning(s))`, 23 V11 warnings, 0 errors; `--touches-diff T-TRK-42` → 0; `npx vitest run tests/check-plan.test.ts tests/check-step-10-plan-lint.test.ts tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts tests/mutation-runner.test.ts` → 5 files, 366 passed (the spool test now green); `pnpm typecheck:packages` → 0; front hygiene ok; `10-plan-lint` → passed.
- R4: no regenerated artifact listed; none to regenerate. No hub held.
- train: solo
