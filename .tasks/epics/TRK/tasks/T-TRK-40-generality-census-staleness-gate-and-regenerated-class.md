---
id: T-TRK-40
title: "The generality census gets a pnpm check staleness gate (check-step 88, `tsl-census.mjs --corpus generality --check`), is refreshed, and joins the D-11 regenerated class (REGENERATED, PROTOCOL §8) under D-14"
phase: TRK
lane: process
status: in-progress
owner: wf20-impl-T-TRK-40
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
- [ ] `npx vitest run tests/census-generality-fresh.test.ts tests/check-plan.test.ts tests/census-generality.test.ts` → exit 0.
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` (T-TRK-39) → exit 0 on the branch, and exit 1 after a one-byte edit of `report.md` (restored afterwards); the wall time is in the handoff.
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (D-11 R2 for this task: generator `node scripts/tsl-census.mjs --corpus generality`, gate check-step 88).
- [ ] Generator determinism: two runs of `node scripts/tsl-census.mjs --corpus generality` leave `.reports/tsl/census/generality/` byte-identical (`git diff --exit-code` after the second run).
- [ ] `grep -n 'census/generality' scripts/check-plan.mjs .plan/PROTOCOL.md` → the `REGENERATED` entry and the §8 table row.
- [ ] `node spec/scripts/check-dod-table.mjs && node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] Mutations M1 to M5 each killed, listed in the handoff.
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5). The diff touches `scripts/**`, so §7 exception (a) applies: the implementer runs the full check once too.
- [ ] `node scripts/check-plan.mjs` exits 0.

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
