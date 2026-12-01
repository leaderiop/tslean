---
id: T-TRK-40
title: "The generality census gets a pnpm check staleness gate (check-step 88, `tsl-census.mjs --corpus generality --check`), is refreshed, and joins the D-11 regenerated class (REGENERATED, PROTOCOL §8) under D-14"
phase: TRK
lane: process
status: done
owner: wf22-impl-T-TRK-40
claimed_at: 2026-12-01T06:16:40Z
size: S
priority: critical-path
depends_on: [T-TRK-39, T-P6-01b]
human_gate: null
touches:
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "tests/census-generality-fresh.test.ts"
  - ".reports/tsl/census/generality/**"
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: CCR-EL-264
decision: [D-14, D-11]
findings: [T40]
fulfils: []
relates: [T-P6-02, T-P6-01b, T-P6-33, T-TRK-01, T-TRK-09]
---

# T-TRK-40 — Generality census: a staleness gate, a refresh, and the regenerated class (D-14)

> **Filed 2026-12-01 under PROTOCOL §6 step 5** by the plan agent `[wf-plan-touches]` on `main` @ 19253f1f, with decision D-14 (owner approval of 2026-12-01 to treat shared generated reports as non-exclusive). **Checked first (V8/V10):**
> - `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are listed by open `.tasks` tasks:
>   - T-TRK-10 gains a `depends_on` edge on this task in the filing commit;
>   - T-TRK-20 and T-TRK-21 already depend on T-TRK-10, so they come after this task;
>   - T-TRK-39 (claimed, `.plan/PROTOCOL.md`) is in this task's `depends_on`.
> - `scripts/check-steps/88-*` and the two spec files are §8 append-only. `.reports/tsl/census/generality/**` is listed by `.plan` tasks only, none of them active.
> - T-P6-01b (claimed) changes the census's input `fixtures/generality/**`, so this task waits for it. If the gate landed first, T-P6-01b's merge would fail it.
> - T-TRK-EXIT depends on this task.

## Goal
`pnpm check` fails when `.reports/tsl/census/generality/census.json` or `report.md` differs from what `node scripts/tsl-census.mjs --corpus generality` produces on the tree. The committed census is refreshed so that the gate passes on `main`. The glob `.reports/tsl/census/generality/**` then becomes a D-11 regenerated artifact (D-14): it is listed in `REGENERATED` and in PROTOCOL §8's table. The 23 open tasks that list it stop serialising on it.

## Why
- **The census is stale on `main` and no gate sees it.** On `main` @ 19253f1f, `node scripts/tsl-census.mjs --corpus generality --check` exits 1 for both files. `census.json` differs from a fresh run in 191 diff lines (for example zod `declarations` is 304 committed against 302 regenerated, `refused` 269 against 267). No `scripts/check-steps/*` module runs `--check`. It has existed since T-P6-02 (`censusCheck`), and nothing calls it in the gate.
- **It serialises 23 tasks for nothing.** 23 of 110 `todo` tasks list the glob, all of them P6 generality tasks that regenerate the census as a deliverable. PROTOCOL §3 rule 4 keeps any two of them from running at once, even when they share no source file.
- **It meets D-11's other two conditions** (D-14, Findings):
  - deterministic: two runs of `generalityCensusFiles` are byte-identical; the generator's contract is "canonical, no clock and no absolute path";
  - committed input: `fixtures/generality/**`;
  - offline, in-repo and cheap: 3.7 s wall for `--check` at load 16.

## Findings addressed
- T40 (new): closed in full.

## Decision
- D-14: the generality census enters the class only in the change that adds its gate. `pr.json` and the qadi census stay exclusive.
- D-11: R1 to R5 apply to the new entry. The reviewer regenerates it last, after TSIR goldens → Lean corpus → digest (D-14 §3).

## Read first
- `scripts/tsl-census-generality.mjs`: `generalityCensusFiles` (:84), `runGeneralityCensus` and its `check` branch (:116-140). Also `scripts/tsl-census.mjs` (:257-275, `--corpus generality`).
- `scripts/lib/census-generality.mjs` (`censusCheck`) and `tests/census-generality.test.ts` (`censusCheck (--check)`). T-P6-33 lists that test file, so this task does **not** edit it.
- `scripts/check-steps/71-census-freshness.mjs` (a census freshness step, for its shape) and `scripts/check-steps/80-drt-pr.mjs` with its test `packages/cli/test/drt-gate.test.ts` :660-695 (a step whose spawn is injectable, tested without running the real command).
- `scripts/check-plan.mjs` `REGENERATED` (:26-41). `tests/check-plan.test.ts` :765-780 ("lists exactly the six regenerated globs of D-11 and names each glob and generator in §8").
- `.plan/PROTOCOL.md` §8 "Regenerated artifacts" table (:179-196).
- `spec/process/definitions-of-done.md`: the merge-gate rows (row 49, check-step 71, is the model) and the check-step extension point paragraph. `node spec/scripts/check-dod-table.mjs`.
- `.tasks/decisions/D-14-shared-generated-reports.md` and `D-11-regenerated-artifacts.md`.

## Deliverables
1. `scripts/check-steps/88-census-generality-fresh.mjs`:
   - its `title` names the census;
   - `run()` runs `node scripts/tsl-census.mjs --corpus generality --check` in a child process (`spawn` injectable, as in step 80) and returns its exit code;
   - it writes no tracked file.

   With no `fixtures/generality/*/tsconfig.ts-lean.json`, the generator already exits 0 with "skipping gracefully". Keep that behaviour and say so in the module's comment.
2. `tests/census-generality-fresh.test.ts`:
   - the step's argv is exactly the generator with `--check`;
   - a non-zero child exit is the step's exit;
   - a spawn error throws.

   The test uses the injected spawn and runs no real census, so it is not a spawning test and `vitest.config.ts` does not change. If the implementer adds a real-run case, it is a `SPAWNING_TESTS` entry and a §6.3 amendment, checked against T-TRK-29, which lists `vitest.config.ts`.
3. `.reports/tsl/census/generality/census.json` and `report.md`, regenerated with `node scripts/tsl-census.mjs --corpus generality` on the tree after T-P6-01b has landed. The handoff summarises the delta against `main`: libraries, totals, and the top-10 construct gaps before and after.
4. `scripts/check-plan.mjs`:
   - `REGENERATED` gains `{ glob: ".reports/tsl/census/generality/**", generator: "node scripts/tsl-census.mjs --corpus generality", gate: "check-step 88" }`, last;
   - the D-11 comment above `REGENERATED` names D-14.
5. `tests/check-plan.test.ts`:
   - the "lists exactly the six regenerated globs" case becomes seven, naming the new glob;
   - a case shows that two open `.tasks` fixtures overlapping only on `.reports/tsl/census/generality/census.json` pass V8, while a shared `.reports/tsl/census/qadi.json` still fails it.
6. `.plan/PROTOCOL.md` §8: the "Regenerated artifacts" table gains the row (glob, generator, `check-step 88`). The sentence "The class is **closed** (new entries need a superseding decision)" cites D-11 and D-14. No other §8 wording changes.
7. `spec/process/definitions-of-done.md`: a merge-gate row for the step, appended with the next free number and modelled on row 49 (check-step 71). `spec/README.md` gets a Change History entry with the CCR reserved in the claim commit (§8 CCR rules; the DoD file is the second citation `check-ccr` needs).

## Instructions
1. Rebase on `main` after T-P6-01b's merge. Run the generator's `--check` once and record the exit code and wall time in the handoff (expected: exit 1, stale).
2. Write the step and its test (Deliverables 1 and 2). Red first: the test fails before the module exists.
3. Run the step on the stale tree: exit 1. Regenerate (Deliverable 3), run it again: exit 0. Record both.
4. **Budget check (D-14 open risk).** If the step takes more than 60 s wall on the re-admitted corpus, stop: do not add the `REGENERATED` entry. Report under PROTOCOL §10, because condition 2 of D-11 fails.
5. Deliverables 4 to 7. Then run `node scripts/check-plan.mjs --write` **only in this worktree, to see the result, and discard it** (`git checkout -- .plan/TRACKER.md .tasks/TRACKER.md`): trackers never change on a branch (§5). Confirm that `node scripts/check-plan.mjs` exits 0. With the glob exempt, V8/V9/V10 report no finding whose only shared path is that glob.
6. Mutations, each run once and then restored. Record each as `mutation → killing test`:
   - (M1) the step drops `--check` (it would rewrite the census) → Deliverable 2's argv case;
   - (M2) the step returns 0 whatever the child's exit → Deliverable 2's exit case;
   - (M3) the `REGENERATED` entry is removed → the seven-globs case and the V8 exemption case;
   - (M4) the PROTOCOL §8 row is removed → the "names each glob and generator in §8" case;
   - (M5) a byte of `report.md` is edited → step 88 exits 1 (a command line in the handoff, not a test).
7. Hand-off for the merger (D-14 §4). After the merge, a plan commit under the §5 lock adds the R2 acceptance line ``node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)`` to every non-active task that lists the glob. Active tasks get it through their owners. List the task ids in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/census-generality-fresh.test.ts`; the seven-globs and generality-exemption cases of `tests/check-plan.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `tests/census-generality.test.ts` (`censusCheck`), the D-11 cases of `tests/check-plan.test.ts`, `packages/cli/test/drt-gate.test.ts`.

## Acceptance criteria
- [x] `npx vitest run tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → exit 0.
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` (T-TRK-39) → exit 0 on the branch, and exit 1 after a one-byte edit of `report.md` (restored afterwards); the wall time is in the handoff.
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (D-11 R2 for this task: generator `node scripts/tsl-census.mjs --corpus generality`, gate check-step 88).
- [x] Generator determinism: two runs of `node scripts/tsl-census.mjs --corpus generality` leave `.reports/tsl/census/generality/` byte-identical (`git diff --exit-code` after the second run).
- [x] `grep -n 'census/generality' scripts/check-plan.mjs .plan/PROTOCOL.md` → the `REGENERATED` entry and the §8 table row.
- [x] `node spec/scripts/check-dod-table.mjs && node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [x] Mutations M1 to M5 each killed, listed in the handoff.
- [x] `pnpm check` exits 0 (reviewer, §9 step 5, solo under §7 exception (a): exit 0, baseline-only, see the reviewer entry of 2026-12-01T08:25Z; implementer run: exit 0, baseline-only, see the 2026-12-01T08:15Z entry). The diff touches `scripts/**`, so §7 exception (a) applies: the implementer runs the full check once too.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- `pr.json` and the qadi census are **not** admitted (D-14 §2). Do not add `.reports/tsl/census/**` or any `.reports/tsl/drt/*` path to `REGENERATED`.
- Check-step numbers 85, 86 and 87 are taken or reserved: 85-extract-callers, 86 by T-RUN-07, 87 by T-TRK-09. Use 88. A shared number makes `run-check.mjs --step` reject the bare number (T-TRK-39).
- Never hand-edit the census files (R5). If the gate fails after a rebase, regenerate.
- `tests/census-generality.test.ts` belongs to T-P6-33's `touches`. Put new cases in the new file.

## Out of scope
- Making `pr.json` or the qadi census regenerated artifacts (D-14 §2 names what each would need).
- Changing the census's content rules (`scripts/lib/census-generality.mjs`) or the counting definition (T-P6-33).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T06:25Z · wf20-impl-T-TRK-40 · in-progress → blocked
- **Blocked by T-P6-28 (in flight, owner wf18-impl-T-P6-28; it holds `vitest.config.ts` in `touches`).** Unblocking condition: T-P6-28 is `done` (or drops `vitest.config.ts`); then a §6.3 amendment adds `vitest.config.ts` to this task's `touches` and one `SPAWNING_TESTS` entry `"tests/census-generality-fresh.test.ts"` (alphabetical, before `tests/check-extract-callers.test.ts`), plus a plan commit on `main` that orders T-TRK-29 (open `.tasks` task, also lists `vitest.config.ts`; V8) after this task (`T-TRK-29.depends_on += T-TRK-40`). Everything else is done and committed.
- **Plan error (§10, evidence).** Deliverable 2 says the injected-spawn test "is not a spawning test and `vitest.config.ts` does not change". That is wrong: `tests/vitest-projects.test.ts` rule (d) is textual and follows relative imports, so any test that imports a step module containing `node:child_process` (and the word `spawn`) must be in `SPAWNING_TESTS`, whether or not it spawns. Measured: `npx vitest run tests/vitest-projects.test.ts` → 1 failed: "(d) ... tests/census-generality-fresh.test.ts (reaches a child-process API via tests/census-generality-fresh.test.ts): add it to SPAWNING_TESTS in vitest.config.ts". The precedent for step tests is the same (`tests/check-step-10-adapter.test.ts`, `tests/check-extract-callers.test.ts` are listed). Hiding the import from the detector (non-literal dynamic import, renamed option) would weaken a gate (§11.4), so I did not. Probe: with the one-line entry applied locally (not committed, reverted) `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts` → 11 passed. The change is membership-only, so §7 exception (b) does not apply to it (exception (a) applies anyway: the diff touches `scripts/**`).
- **Census-input note for the merger.** T-P6-28 changes `packages/front/src/mono.ts` (instance ids), which may move the generality census. Whichever lands second regenerates `.reports/tsl/census/generality/**` (R4, last after TSIR goldens → Lean corpus → digest); T-P6-28 does not list the glob, so if it lands after this gate it needs a §6.3 amendment for it.
- Did:
  - `scripts/check-steps/88-census-generality-fresh.mjs`: `title` names the generality census; `run({ spawn })` runs `node scripts/tsl-census.mjs --corpus generality --check` (exported `CENSUS_ARGV`) from the repository root, passes the child's exit through (`null` → 1), throws a spawn error, writes nothing; comment keeps the "skipping gracefully" exit 0 with no corpus.
  - `tests/census-generality-fresh.test.ts` (4 cases, injected spawn): title; argv exactly the generator with `--check`, cwd = repo root, one call; exit codes 1 and 4 pass through, null → 1; a spawn error throws. Red first: before the module existed the file failed to load (1 failed file, no tests).
  - Census regenerated (`node scripts/tsl-census.mjs --corpus generality` on `main` @ 394b1234, i.e. after T-P6-01b's merge).
  - `REGENERATED` gains `{ glob: ".reports/tsl/census/generality/**", generator: "node scripts/tsl-census.mjs --corpus generality", gate: "check-step 88" }`, last; the comment names D-14. `tests/check-plan.test.ts`: the six-globs case is now seven (and pins the entry); new V8 case: two open `.tasks` fixtures sharing `.reports/tsl/census/generality/census.json` (or the glob vs the file) → no error; sharing `.reports/tsl/census/qadi.json` → "unordered overlap".
  - PROTOCOL §8: the table row (glob, generator, `check-step 88 (\`--check\`)`); the "class is **closed**" sentence cites D-11 and D-14. No other wording changed.
  - `spec/process/definitions-of-done.md` revision 1.110: merge-gate row 50 (modelled on row 49) and a Change History entry citing CCR-EL-264; `spec/README.md` revision 1.262 Change History entry CCR-EL-264 (reserved in the claim commit).
- Census delta against `main` (before = committed on `main`, after = this branch):
  - libraries 3 → 5 (measured 3 → 5): + std-semver@f834d02, + tempo@e80e7f2 (T-P6-01b's re-admission);
  - totals: declarations 617 → 949, extracted 19 → 39, typeOnly 16 → 34, reexport 21 → 118, refused 561 → 758; values extracted/emitted/refused 19/17/2 → 39/37/2; types emitted 4 → 8; TSL-C3 3.08 % → 4.11 %; value translation 89.47 % → 94.87 %;
  - per library: compare-versions 21/1/14 unchanged; luxon 292/13/278 unchanged; zod 304/5/269 → 302/5/267 (the drift D-14 measured); std-semver 114/15/69 new; tempo 220/5/130 new;
  - top-10 construct gaps before: 1 E100 `any` 162 · 2 E122 generic 87 · 3 E107 class 66 · 4 E121 heritage 50 · 5 E103 no common tag 28 · 6 E208 regex literal 25 · 7 E105 unresolved conditional 20 · 8 E103 union of primitive members 17 · 9 E121 member neither readonly field nor method 13 · 10 E111 unresolved substitution 10;
  - after: 1 E100 `any` 164 (3 libs) · 2 E122 generic 86 · 3 E107 class 66 · 4 E103 union of primitive members 50 (3 libs) · 5 E121 heritage 50 · 6 E103 no common tag 32 · 7 E208 regex literal 31 (5 libs) · 8 E123 union of null/object/primitive/undefined 28 · 9 E230 overloaded function 22 · 10 E103 union of object, primitive members 21.
- Acceptance:
  - Instruction 1: `node scripts/tsl-census.mjs --corpus generality --check` on the rebased tree (before regeneration) → exit 1, both files stale, wall 5.95 s (load 12.4).
  - Instruction 3: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 1 on the stale tree (7.58 s wall); after regeneration → exit 0, "all steps passed", 6.68 s / 6.72 s wall. Budget check (Instruction 4): ≈ 7 s ≪ 60 s, so the `REGENERATED` entry stands.
  - `npx vitest run tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → exit 0 (4 + 189 + the census-generality cases passed).
  - step 88 after a one-byte append to `report.md` → exit 1 ("report.md is stale"), restored.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - determinism: a second `node scripts/tsl-census.mjs --corpus generality` → `git diff --exit-code --stat .reports/tsl/census/generality/` exit 0.
  - `grep -n 'census/generality' scripts/check-plan.mjs .plan/PROTOCOL.md` → `scripts/check-plan.mjs:42` (the entry) and `.plan/PROTOCOL.md:189` (the row).
  - `node spec/scripts/check-dod-table.mjs && node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (44 rows / 31 modules agree; 258 registered, 258 cited).
  - `node scripts/check-plan.mjs` → exit 0 (warnings only: the pre-existing T-P2-16/T-P3-09 active overlap and the branch-stale trackers). `--write` in the worktree, then discarded: `.tasks/TRACKER.md` §10 lists `.reports/tsl/census/generality/**` with `check-step 88`; no V8/V9/V10 finding on that glob.
  - `pnpm check` exits 0: not run (blocked before review; §7 exception (a) applies, so the implementer's single full run is due once unblocked).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; check-steps `10-plan-lint`, `11-dod-table`, `88-census-generality-fresh` (one `run-check --step` each, TSL_PARTIAL_OK=1) → exit 0 each. No package under `packages/` is touched. **Red:** `tests/vitest-projects.test.ts` rule (d), the blocker above.
- Mutations (each applied once, restored):
  - M1 step drops `--check` → `census-generality-fresh` "runs exactly ... --check" fails;
  - M2 step returns 0 whatever the exit → "the generator's exit code is the step's" fails;
  - M3 `REGENERATED` entry removed → "lists exactly the seven regenerated globs" and "exempts the generality census (D-14)" fail;
  - M4 PROTOCOL §8 row removed → "lists exactly the seven ... names each glob and generator in §8" fails;
  - M5 one byte appended to `report.md` → `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` exit 1 ("report.md is stale");
  - extra: spawn-error throw removed → "a spawn error throws" fails; `?? 1` → `?? 0` → the exit-code case fails; `cwd` dropped → the argv case fails.
- Instruction 7 (for the merger, D-14 §4): after the merge, add the R2 line ``node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)`` to the non-active tasks listing the glob: T-P6-04, T-P6-05, T-P6-06, T-P6-07, T-P6-08, T-P6-09, T-P6-13, T-P6-14, T-P6-15, T-P6-16, T-P6-17, T-P6-18, T-P6-19, T-P6-20, T-P6-21, T-P6-22, T-P6-23, T-P6-24, T-P6-29, T-P6-30, T-P6-31, T-P6-32, T-P6-33 (all `todo` on 2026-12-01; none active).
- `git diff --stat main...HEAD`: only `touches` paths plus this task file; no tracker edits.
- Branch: `tsl/T-TRK-40-census-generality-gate` (worktree `../tsl-T-TRK-40`).

### 2026-12-01T08:15Z · wf20-impl-T-TRK-40 · blocked → review
- **Unblocked by the owner decision in plan commit 5e78cd26** (PROTOCOL §8: the `SPAWNING_TESTS` array of `vitest.config.ts` is shared-append; a membership-only change is not listed in `touches` and counts as inside the diff check). So `vitest.config.ts` is **not** added to `touches`, and T-TRK-29's `depends_on` is **not** changed (the edge proposed in the previous entry is no longer needed). Continuation of the same claim: owner and `claimed_at` unchanged.
- Did:
  - Rebased onto `main` @ 9446faf7, then again onto `main` @ 80a3e39d (T-P3-09 had merged). The second rebase conflicted in the `spec/README.md` Change History cell (append-only, §8): both entries kept in merge order, T-P3-09's CCR-EL-263 stays 1.262, this task's CCR-EL-264 entry renumbered to **1.263** and the Revision bumped to 1.263. `.plan/PROTOCOL.md` merged cleanly onto the current §8 text (the new append-only item from 5e78cd26 kept; this task's table row and the "class is **closed**" sentence on top).
  - `vitest.config.ts`: one `SPAWNING_TESTS` entry `"tests/census-generality-fresh.test.ts"`, alphabetical (before `tests/check-extract-callers.test.ts`). Membership-only, so §7 exception (b) does not apply to it.
  - **`main` was red in `tests/check-plan.test.ts` after 5e78cd26** (not caused by this branch): "every concrete append-only path PROTOCOL §8 names is an APPEND_ONLY entry" failed with `vitest.config.ts: expected [ 'spec/README.md', …(14) ] to include 'vitest.config.ts'`, because §8 now names `vitest.config.ts` while `APPEND_ONLY` (correctly) does not list it. Adding it to `APPEND_ONLY` would exempt the **whole** file from V8/V9 and the §3.4 overlap test, broader than the owner decision (a task that lists `vitest.config.ts` in `touches` makes a non-membership change and must stay ordered), so I did not. Instead (`tests/check-plan.test.ts`, in `touches`): a `SHARED_REGIONS` allow-list `{ "vitest.config.ts": "`SPAWNING_TESTS` array" }` excluded from the concrete-path case, plus a new case "a shared region §8 names is not an APPEND_ONLY entry, and §8 names the region" (the non-APPEND_ONLY concrete tokens of §8 are exactly the allow-list, deduplicated; none is in `APPEND_ONLY`; §8 contains "the `SPAWNING_TESTS` array of `vitest.config.ts`"). For the orchestrator: whichever lands first fixes `main`; T-TRK-29 or any task that edits this case rebases onto it.
- Acceptance (on the rebased tree, `main` @ 80a3e39d unless noted):
  - `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → exit 0, 4 files, 224 passed (before the test fix: 1 failed, the `APPEND_ONLY` case above).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0, "all steps passed", 6.84 s wall (load 16.1); the one-byte `report.md` edit → exit 1 is unchanged from the previous entry (M5).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after both rebases (`packages/front/src/types.ts` changed on `main` in between; the census did not move), 6.95 s wall. Determinism: a second `node scripts/tsl-census.mjs --corpus generality` → `git diff --exit-code --stat .reports/tsl/census/generality/` exit 0.
  - `grep -n 'census/generality' scripts/check-plan.mjs .plan/PROTOCOL.md` → `scripts/check-plan.mjs:42`, `.plan/PROTOCOL.md:189`.
  - `node spec/scripts/check-dod-table.mjs && node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 ("259 registered, 259 cited").
  - `node scripts/check-plan.mjs` → exit 0 (warnings only: an active overlap T-P3-09/T-P6-27 on `spec/README.md` seen before T-P3-09's merge, and the branch-stale trackers).
  - **Full `pnpm check` (§7 exception (a): the diff touches `scripts/**`), one run**, on the tree rebased onto 9446faf7 with the `SPAWNING_TESTS` entry and the test fix: exit 0, "run-check: all steps passed", about 22 min (load 16 at start, 25 at the end); vitest 1 failed file | 341 passed, 3 failed | 12398 passed, the 3 failures are exactly the KNOWN-FAILURE `evaluate-decision.differential` tests; step 88 ran (7855 ms, ok) and `tests/census-generality-fresh.test.ts` ran in the `spawning` project (4 tests). **baseline-only: yes.** The commits on `main` after it (9446faf7..80a3e39d) touch only plan files, `spec/**` and `features/**`; I re-ran the spec checks, check-steps 10, 11, 88 and the files above on the final tree, not a second full check. The task's "`pnpm check` exits 0" line stays the reviewer's (§9 step 5; solo per §9.1 exception (a)).
- Cheap gates (final tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` / `--step 11-dod-table` / `--step 88-census-generality-fresh` → exit 0 each. No `packages/**` file in the diff, so no package suite applies.
- Mutations (new this round, each applied once and restored):
  - `"vitest.config.ts"` added to `APPEND_ONLY` → "a shared region §8 names is not an APPEND_ONLY entry, and §8 names the region" fails;
  - §8 text "the `SPAWNING_TESTS` array of `vitest.config.ts`" reworded → the same case fails;
  - the `SPAWNING_TESTS` entry removed → `tests/vitest-projects.test.ts` "(d) a test file outside the list must not reach a child-process API" fails.
  M1 to M5 from the previous entry stand (the step and the census are unchanged by this round).
- `git diff --name-only main...HEAD`: the `touches` paths, this task file, and `vitest.config.ts` (the `SPAWNING_TESTS` hunk only, inside the diff check per §8); no tracker edits.
- Open: Instruction 7's list (previous entry) is for the merger. Merge: solo (§9.1 exception (a)).

### 2026-12-01T09:05Z · wf22-rev-T-TRK-40 · review → in-progress (changes requested)
- Step 1 (diff vs Deliverables / Out of scope / Pitfalls, §7): the step, its test, `REGENERATED`, the §8 row and sentence, merge-gate 50 and CCR-EL-264 match Deliverables 1, 2, 4, 6 and 7; no `pr.json`/qadi admission; step number 88; no tracker diff (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty). The `vitest.config.ts` hunk is membership-only (§8 shared `SPAWNING_TESTS`, 5e78cd26). Deviation check: reproduced that `main` @ 80a3e39d was red in `tests/check-plan.test.ts` ("every concrete append-only path …": `vitest.config.ts: expected [ 'spec/README.md', …(14) ] to include 'vitest.config.ts'`, 1 failed | 187 passed, detached worktree of `main`), so the `SHARED_REGIONS` deviation was justified **on 80a3e39d**.
- Step 2 (acceptance, branch head 5c355a3b on `main` @ 80a3e39d): `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → 4 files, 224 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0 (8.77 s wall); one-byte append to `report.md` → exit 1 ("report.md is stale"), restored; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; two regenerations → `git diff --exit-code --stat .reports/tsl/census/generality/` exit 0; `grep -n 'census/generality' …` → `scripts/check-plan.mjs:42`, `.plan/PROTOCOL.md:189`; the four spec scripts → exit 0 (44 rows / 31 modules; 259 registered, 259 cited); `node scripts/check-plan.mjs` → exit 0.
- Step 3 (independent mutations, each restored): REGENERATED glob widened to `.reports/tsl/census/**` → 2 failed in check-plan.test (seven-globs, qadi-stays-exclusive); `spawn(process.execPath` → `spawn("node"` → argv case fails; `?? 1` dropped → exit-code case fails; §8 `SPAWNING_TESTS` clause deleted → shared-region case fails; a bogus `SHARED_REGIONS` entry (`lakefile.toml`) → shared-region case fails; gate string `check-step 88` → `87` → seven-globs case fails. Survivors: none.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `--step 10-plan-lint`, `--step 11-dod-table` → exit 0 each.
- Full `pnpm check` (solo, §7 exception (a)) on 5c355a3b over `main` @ 80a3e39d (load 19.5 at start): exit 0, "run-check: all steps passed"; vitest 1 failed | 341 passed files, 3 failed | 12403 passed tests, the 3 failures exactly the KNOWN-FAILURE `evaluate-decision.differential` tests; step 88 ok (9293 ms). baseline-only: yes. **It does not count for the merge:** `main` moved to 803e64cb during the run (T-P2-16, 8c9c7d58, T-P2-26; touches `pnpm-lock.yaml`, `scripts/**`, `packages/tsir/src/builtins/forms.ts`, goldens, spec), and the branch no longer rebases cleanly or passes.
- Findings (each must be fixed before the next review):
  - [ ] **F1 — the `SHARED_REGIONS` deviation is obsolete and now red.** Plan commit 8c9c7d58 fixed `main` differently: it moved the `SPAWNING_TESTS` rule out of the §8 append-only list into its own paragraph ("**The `SPAWNING_TESTS` list** (owner decision 2026-12-01) is shared like an append-only file, but only that array: …"). On a trial rebase onto 803e64cb, `npx vitest run tests/check-plan.test.ts` → 1 failed: "a shared region §8 names is not an APPEND_ONLY entry, and §8 names the region" — `AssertionError: expected [] to deeply equal [ 'vitest.config.ts' ]`. Fix: drop the `SHARED_REGIONS` constant, the new case and the `!(token in SHARED_REGIONS)` filter from `tests/check-plan.test.ts` (main's §8 wording already makes the original case pass), and remove the deviation from the handoff. Keep the `SPAWNING_TESTS` entry in `vitest.config.ts`.
  - [ ] **F2 — rebase conflicts in append-only cells.** `git rebase main` (803e64cb) stops at 6c5acbee with conflicts in `spec/README.md` (Change History/Revision; `main` now carries CCR-EL-260 T-P2-16 and CCR-EL-265 T-P2-26) and `spec/process/definitions-of-done.md` (Change History 1.110 is taken by CCR-EL-260 T-P2-16; check whether 1.111 is taken by T-P2-26 too, and whether merge-gate row 50 is still the next free number). Keep both entries in merge order, renumber this task's entries and bump both Revisions (§8); re-run `node spec/scripts/check-dod-table.mjs && … check-ccr.mjs`.
  - [ ] **F3 — re-check the census after the rebase.** T-P2-26 changed `packages/tsir/src/builtins/forms.ts` (Number.isInteger/isFinite/isNaN forms) and `pnpm-lock.yaml` changed (T-P2-16): run `pnpm install --offline --frozen-lockfile`, then `node scripts/tsl-census.mjs --corpus generality --check`; if it exits 1, regenerate (never hand-edit, R5), and update the census delta in the handoff. (My trial-rebase probe in a scratch worktree with a root-only `node_modules` link refused every project with "project refused by extract (exit 2)"; that is a probe-environment artifact and says nothing about the real delta.)
  - [ ] **F4 (nit) — stale comment.** `tests/census-generality-fresh.test.ts:2` says "so this file is not a SPAWNING_TESTS entry"; it is one now (rule (d) is textual). Reword it to say it is listed because it imports a module that reaches `node:child_process`, even though the spawn is injected.
- Next review: steps 1–4 on the new diff, then the solo full gate (§7 exception (a)) on the final rebased tree and the merge.

### 2026-12-01T07:45Z · wf22-impl-T-TRK-40 · in-progress → review
- Continuation of the same claim by the fix-round implementer: `owner` is now `wf22-impl-T-TRK-40`, `claimed_at` unchanged.
- **Rebased onto `main` @ 803e64cb** (`git rebase main`). It stopped once, at the REGENERATED/DoD commit, in the two append-only cells (§8):
  - `spec/README.md`: both entries kept in merge order (T-P2-16 CCR-EL-260 at 1.263, T-P2-26 CCR-EL-265 at 1.264); this task's CCR-EL-264 entry renumbered to **1.265** (it now cites EL-PROC-02 revision 1.111) and the Revision bumped to **1.265**.
  - `spec/process/definitions-of-done.md`: T-P2-16's CCR-EL-260 keeps Change History 1.110 (T-P2-26 did not touch this file, so 1.111 was free); this task's CCR-EL-264 entry renumbered to **1.111** and the Revision bumped to **1.111**. Both merge-gate rows kept: T-P2-16's row 45 (it fills the planned reservation 45) and this task's row **50**, still the next free number (the highest row on `main` is 49).
  - The remaining commits, including the `vitest.config.ts` `SPAWNING_TESTS` entry, applied cleanly.
- **F1 fixed** (commit 2729c6c1): `tests/check-plan.test.ts` no longer has the `SHARED_REGIONS` constant, the case "a shared region §8 names is not an APPEND_ONLY entry, and §8 names the region", or the `!(token in SHARED_REGIONS)` filter. The concrete-path case is byte-identical to `main` again, and it passes because 8c9c7d58 moved the `SPAWNING_TESTS` rule into its own §8 paragraph. **The `SHARED_REGIONS` deviation and its mutations in the 2026-12-01T08:15Z entry are withdrawn.** The log is append-only, so that entry stays as written. The `SPAWNING_TESTS` entry `"tests/census-generality-fresh.test.ts"` in `vitest.config.ts` stays. It is a membership-only hunk under the §8 `SPAWNING_TESTS` paragraph, so `vitest.config.ts` is not in `touches` and §7 exception (b) does not apply.
- **F2 fixed:** see the rebase above.
- **F3 checked, the census did not move:** after `pnpm install --offline --frozen-lockfile` (exit 0), `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, 9.05 s wall (load about 38), on the rebased tree with T-P2-26's `forms.ts` and T-P2-16's lockfile. No regeneration was needed. The census delta in the 2026-12-01T06:25Z entry still holds as written.
- **F4 fixed** (commit 2729c6c1): `tests/census-generality-fresh.test.ts:2-3` now says the file is a `SPAWNING_TESTS` entry even though the spawn is injected, because it imports a step module that reaches `node:child_process` and rule (d) classifies by that import.
- Acceptance (final tree = `main` @ 803e64cb + this branch):
  - `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → exit 0, 4 files, 223 passed (224 before, minus the withdrawn case).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0, "all steps passed", 7.86 s wall (load about 38).
  - M5 again: append one byte to `report.md`, then step 88 → exit 1 ("report.md is stale"). Restored with `git checkout --`.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - Determinism: `node scripts/tsl-census.mjs --corpus generality` → `git diff --exit-code --stat .reports/tsl/census/generality/` exit 0.
  - `grep -n 'census/generality' scripts/check-plan.mjs .plan/PROTOCOL.md` → `scripts/check-plan.mjs:42`, `.plan/PROTOCOL.md:189`.
  - `node spec/scripts/check-dod-table.mjs && node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 ("45 merge-gate rows and 32 check-step modules agree; planned reservations 5"; "5 registries OK"; "218 active links OK"; "261 registered, 261 cited").
  - `node scripts/check-plan.mjs` → exit 0, "581 tasks valid (5 warning(s))". The warnings are three active overlaps that do not involve this task (T-P2-17/T-P6-27 `spec/README.md`, T-P2-36/T-P6-27 `008-tsl-diagnostics.md`, T-P6-27/T-P6-28 `fixtures/README.md`) and the two trackers, stale on the branch by design.
  - `pnpm check` exits 0: **deferred to §9 step 5** (the reviewer's solo run, §7 exception (a)). My earlier single full run (08:15Z entry) was green, baseline-only. F1 came from the reviewer's trial rebase, not from that run, so §7 allows no second implementer run. The 1-minute load was also about 38, over the §14 guard of 24.
- Cheap gates (final tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint`, `--step 11-dod-table` and `--step 88-census-generality-fresh` → exit 0 each. No `packages/**` file is in the diff, so no package suite applies.
- Mutations: this round adds no guard, branch, refusal or fallback. It removes the `SHARED_REGIONS` filter and case and changes a comment, so there is nothing new to mutate. M1 to M4 from the 06:25Z entry stand: the step, `REGENERATED` and the §8 row are unchanged by this round. M5 was re-run above.
- `git diff --name-only main...HEAD`: the `touches` paths, this task file and `vitest.config.ts` (the `SPAWNING_TESTS` hunk only). No tracker edits.
- Open: none. Instruction 7's list (06:25Z entry) is for the merger. Merge: solo (§9.1 exception (a)).

### 2026-12-01T08:25Z · wf22-rev-T-TRK-40 · review → done (approved, solo)
- **Solo, not train:** the diff touches `scripts/**` (§7 exception (a)), so §9 step 5 runs the full gate here and merges alone (`train: solo`).
- Step 1 (diff vs Deliverables / Out of scope / Pitfalls, §7): Deliverables 1–7 present. `REGENERATED` gains only `.reports/tsl/census/generality/**`, last, gate `check-step 88`: no `pr.json`, qadi or `.reports/tsl/drt/*` admission. The step number is 88. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Every other path is in `touches`. The exception is `vitest.config.ts`, whose hunk is the single `SPAWNING_TESTS` entry and counts as inside under the §8 `SPAWNING_TESTS` paragraph (owner decision 2026-12-01). `tests/check-plan.test.ts` no longer has the `SHARED_REGIONS` constant or its filter (F1). The spec cells hold both entries in merge order (F2). The comment at `tests/census-generality-fresh.test.ts:2-3` now says why the file is a `SPAWNING_TESTS` entry (F4).
- How I judged the deviations:
  - The withdrawal note instead of an edit of the 08:15Z entry is accepted: the log is append-only.
  - The out-of-order timestamps are accepted: at this review `date -u` read 07:44Z, so the 07:45Z entry is the real time and the earlier entries carry later, inaccurate times.
  - No second implementer full run is accepted: §7 allows a second run only to confirm a fix of a failure the first run found.
  - `vitest.config.ts` not being in `touches` is accepted: under §8 a membership-only hunk is not listed.
- Step 2 (acceptance, from the branch head c7a1ace1 on `main` @ 803e64cb, after `pnpm install --offline --frozen-lockfile` → exit 0):
  - `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → 4 files, 223 passed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0, "all steps passed", 7.61 s wall.
  - One byte appended to `report.md`, then step 88 → exit 1: "report.md is stale", step reported FAILED (1). Restored.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - Determinism: two runs of `node scripts/tsl-census.mjs --corpus generality` → `git diff --exit-code --stat .reports/tsl/census/generality/` exit 0 after each.
  - `grep -n 'census/generality' scripts/check-plan.mjs .plan/PROTOCOL.md` → `scripts/check-plan.mjs:42`, `.plan/PROTOCOL.md:189`.
  - The four spec scripts → exit 0: 45 rows and 32 modules agree; 261 registered, 261 cited.
  - `node scripts/check-plan.mjs` → exit 0, 581 tasks valid. The 5 warnings are 3 active overlaps that do not involve this task and the 2 trackers, stale on the branch.
- Step 3 (independent mutations, each applied once and restored):
  - R1: the step's spawn-error `throw` removed → "a spawn error throws" fails.
  - R2: `cwd: REPO_ROOT` → `process.cwd()` → **survives**. Vitest runs from the repository root, so the two values are equal. `pnpm check` and `run-check` also run from the root, so the mutant is equivalent on every reachable input. Nit, not a bounce.
  - R3: `status ?? 1` → `status === 0 ? 0 : 1` → the exit-code case fails (status 4).
  - R4: an extra `--write` in `CENSUS_ARGV` → the argv case fails.
  - R5: argv sliced at the spawn call (drops `--check`) → the argv case fails.
  - R6: the PROTOCOL §8 row's generator shortened → "seven regenerated globs … names each glob and generator in §8" fails.
  - R7: an extra key in the `REGENERATED` entry → the `REGENERATED.at(-1)` pin fails.
  - R8: the `REGENERATED` entry removed → 2 failed (the seven-globs case and the D-14 exemption case).
  - R9: the `SPAWNING_TESTS` entry removed → `tests/vitest-projects.test.ts` rule (d) fails.
  - T1: the test's exit-status list `[1, 4]` narrowed to `[1]` still passes. That only weakens the test; the stronger form is what is committed.
- Step 4 (cheap gates, c7a1ace1):
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok; `--step 11-dod-table` → ok.
  - No `packages/**` path is in the diff, so no package suite applies.
- Step 5, full gate (solo, §7 exception (a)): `pnpm check` on c7a1ace1 over `main` @ 803e64cb.
  - Started at a 1-minute load of 21.5 (the §14 guard waited about 5 min for it), peak load about 75. Result: exit 0, "run-check: all steps passed".
  - Vitest: 1 failed | 343 passed files, 3 failed | 12412 passed tests. The 3 failures are exactly the KNOWN-FAILURE `evaluate-decision.differential` tests.
  - Step 88 ran ok in 10460 ms, and `tests/census-generality-fresh.test.ts` ran in the `spawning` project (4 tests). **baseline-only: yes.**
- **`main` moved during the full run** to 58aa7626 (T-P2-17: `features/**`, `spec/**`, `.plan` task and tracker; no `packages/**`, `scripts/**` or `fixtures/generality/**` file). I rebased onto it.
  - `spec/README.md` Change History conflicted (append-only, §8). I kept both entries in merge order: T-P2-17's CCR-EL-267 stays 1.265, and this task's CCR-EL-264 entry becomes **1.266**, with the Revision bumped to **1.266**.
  - Per §9 step 3 (the new commits touch no package or file of this task), I re-ran what they can affect on the rebased tree instead of a second full gate:
    - the four spec scripts → exit 0 (45 rows / 32 modules agree; 240 active links OK; 262 registered, 262 cited);
    - `node scripts/check-plan.mjs` → exit 0;
    - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0;
    - `--step 10-plan-lint`, `--step 11-dod-table`, `--step 88-census-generality-fresh` → ok each;
    - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0;
    - `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts tests/check-step-10-plan-lint.test.ts` → 5 files, 261 passed;
    - `npx vitest run features/ts_lean_verify.steps.test.ts` (T-P2-17's changed feature) → 10 passed.
- R4 (regenerated artifacts): the census, this task's only listed regenerated artifact, passes `--check` on the rebased tree, so it did not move and nothing needed regenerating. The task lists no TSIR golden, Lean corpus or digest.
- Verdict: **approved (solo)**, `train: solo`. Merged with `--ff-only` from the primary checkout. D-14 §4 / Instruction 7: the merger adds the R2 line to the non-active tasks that list the glob, in a separate plan commit on `main`.
- `main` moved again before the merge, to 17e9d0e8 (a plan claim of T-P4-09: its task file and `.plan/TRACKER.md` only). I rebased cleanly onto it and re-ran `node scripts/check-plan.mjs` → exit 0 and `--step 10-plan-lint` → ok.
