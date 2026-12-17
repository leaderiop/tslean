---
id: T-TRK-43
title: "Drop `packages/front/src/types.ts` from the §8.1 shared-hub list: after the T-P0-80 split it is a 13-line re-export entry, not a hub"
phase: TRK
lane: process
status: done
owner: wf106-impl-T-TRK-43
claimed_at: "2026-12-17T16:36:04Z"
size: S
priority: normal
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
findings: [T43]
fulfils: []
relates: [T-TRK-42, T-P0-80]
---

# T-TRK-43 — Drop the split `front/src/types.ts` from the shared-hub list

> **Filed 2026-12-17 under PROTOCOL §6 step 5** by the wave orchestrator. **Solo review: §7 exception (a)** (the diff touches `scripts/**`). **Checked first (V8/V10):**
> - `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are listed by the open `.tasks` tasks T-TRK-10, T-TRK-20 and T-TRK-21. T-TRK-10 gains a `depends_on` edge on this task in the filing commit; T-TRK-20 and T-TRK-21 already depend on T-TRK-10.
> - No `claimed` / `in-progress` / `review` `.plan` task lists any of the three files.
> - T-TRK-EXIT depends on this task.

## Goal
`packages/front/src/types.ts` is no longer one of the D-19 shared hubs. T-P0-80 (done) split it into `packages/front/src/types/{classes,codes,collect,context,map-type,naming,schema,structural}.ts` (plus later modules such as `brand.ts`), and the entry file is now a short re-export module that tasks rarely edit. Keeping it in the closed `HUBS` list makes every task that still names it count against a cap of 2 for a file nobody changes, which serialises front-end tasks for no reason.

## Deliverables
1. `scripts/check-plan.mjs`: remove `"packages/front/src/types.ts"` from `HUBS` (line ~51). The cap (`HUB_CAP = 2`) and the other four hubs are unchanged. A task that lists `types.ts` is then checked under the ordinary V8/V10 file rules.
2. `tests/check-plan.test.ts`: the hub tests that use `packages/front/src/types.ts` as their example hub (around lines 1490 and 1603–1608) switch to another hub that stays in the list (for example `packages/front/src/lower/expr.ts`). Add one test that two active tasks both listing `packages/front/src/types.ts` now trip V8/V10 like any non-hub file, and that the file no longer appears in the "Eligible now" hub section.
3. `.plan/PROTOCOL.md` §8.1: remove `packages/front/src/types.ts` from the hub list line (line ~222) and add one sentence: "`packages/front/src/types.ts` left the list on 2026-12-17 (T-TRK-43): T-P0-80 split it into `packages/front/src/types/*.ts`; tasks list the module they edit." Run `npx vitest run tests/check-plan.test.ts` before and after the PROTOCOL edit.
4. Do not edit open task files to rewrite their `types.ts` touches; tasks narrow their own touches at claim (D-19).

## Acceptance
- `npx vitest run tests/check-plan.test.ts` passes.
- `node scripts/check-plan.mjs` and `node scripts/check-plan.mjs --check-trackers` exit 0 on the branch.
- `rg -n 'front/src/types\.ts' scripts/check-plan.mjs .plan/PROTOCOL.md` shows only the new history sentence.

## Handoff log

### 2026-12-17T17:55Z · wf106-impl-T-TRK-43 · in-progress → review
- Did:
  - `scripts/check-plan.mjs`: `HUBS` drops `packages/front/src/types.ts` (4 hubs left, `HUB_CAP = 2` unchanged); doc comment records why.
  - **Deviation (inside touches, needed for acceptance):** with the hub gone, `node scripts/check-plan.mjs` failed on main's real tree: `.plan/phases/P0-front-end/tasks/T-P0-80-split-front-types-hub.md: hub_exclusive lists "packages/front/src/types.ts", which is not a PROTOCOL §8.1 hub` (T-P0-80 is `done` and held the file exclusively to split it). Deliverable 4 forbids rewriting task files, and rewriting a done task's history is wrong anyway, so `checkHubExclusive` no longer checks hub membership for a `done` or `dropped` task (shape is still checked; every open status still is). PROTOCOL §8.1 says so in one added sentence.
  - `tests/check-plan.test.ts`: the §8.1 pin expects 4 hubs; the `hub_exclusive validation` describe uses `packages/front/src/lower/expr.ts`; the "k/2 or exclusive" test uses `lower/expr.ts` as the exclusive hub and `tsir/src/builtins/forms.ts` as the 0/2 hub. New describe `T-TRK-43: the split packages/front/src/types.ts is an ordinary file, not a §8.1 hub` (6 tests): not in HUBS; V8 unordered overlap errors and an edge clears it; V10 in-flight wait errors; one active holder keeps a candidate out of Eligible now and the hub section does not name the file (every remaining hub is named); `hub_exclusive` on an open task rejects it; done/dropped tasks keep a historical `hub_exclusive` in both roots while todo/claimed/in-progress/blocked/review still error, and a done task's non-array is still rejected.
  - `.plan/PROTOCOL.md` §8.1: hub line without `types.ts`, plus the history sentence from Deliverable 3 and the done/dropped sentence.
- Acceptance:
  - [x] `npx vitest run tests/check-plan.test.ts` → before the PROTOCOL edit (code + tests changed): 218 passed, 1 failed (the §8.1 pin, as expected); baseline before any edit: 213 passed; after the PROTOCOL edit: 219 passed, exit 0.
  - [x] `node scripts/check-plan.mjs` → exit 0 (0 errors, warnings only).
  - [ ] `node scripts/check-plan.mjs --check-trackers` → exit 1 on the branch, by design: `.tasks/TRACKER.md is stale`. `--write` on the branch (then reverted with `git checkout`) changes exactly one line, `- \`packages/front/src/types.ts\`: 0/2` in "Eligible now" of `.tasks/TRACKER.md` (plus the status flip). A branch must not edit a tracker (§5), so this holds only on main after the merge snippet's `--write`; the merger runs it there.
  - [x] `rg -n 'front/src/types\.ts' scripts/check-plan.mjs .plan/PROTOCOL.md` → one line, `.plan/PROTOCOL.md:224`, the new history sentence.
- Cheap gates (§7): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-43` → exit 0 ("4 changed path(s), all inside its touches on main"); check-step `10-plan-lint` alone → exit 0 (trackers advisory on the branch); `npx vitest run tests/check-plan.test.ts tests/vitest-projects.test.ts` → 226 passed. No package touched, so no package suite applies.
- Full check (§7 exception (a), scripts/**; run once, detached, at load ~14): `pnpm check` → exit 1; 96 of 97 steps ok; vitest 17150 tests, 3 KNOWN-FAILURE `evaluate-decision.differential` (baseline) + 1 unexpected: `tests/mutation-gate.test.ts > … > exit-scope: a whole-front attestation, …` "Test timed out in 30000ms" (48.6 s). Re-run alone (§11.10): `npx vitest run tests/mutation-gate.test.ts -t "exit-scope"` → 1 passed, load 7.29 9.72 15.32. Not touched by this diff (the file does not import check-plan). baseline-only: yes (after the solo re-run). "`pnpm check` exits 0": the reviewer's solo run (§9 step 5).
- Mutations (`mutation → killing test`), each applied to `scripts/check-plan.mjs` and restored (cmp clean):
  - M1 re-add `packages/front/src/types.ts` to `HUBS` → 7 tests fail, incl. "is not in HUBS", the V8/V10 tests, "hub_exclusive may no longer list it" and the §8.1 pin.
  - M2 drop the `!closed` guard (always report a non-hub) → "the real repository > loads both roots into one valid graph" and "a done or dropped task keeps its historical hub_exclusive".
  - M3 `closed = true` → "rejects a non-array, a non-hub …", "hub_exclusive may no longer list it", "a done or dropped task …".
  - M4 `closed` = done only → "a done or dropped task …" (dropped case).
  - M5 `closed` = dropped only → "loads both roots into one valid graph", "a done or dropped task …".
  - 5/5 killed.
- Hubs held shared: none. Open: none. Next: merger runs `--write` + `--check-trackers` on main; T-TRK-10 may start after the merge.

### 2026-12-17T19:45Z · wf106-rev-T-TRK-43 · review → done (approved, train: solo, §7 exception (a))
- Verdict: **approved**. Solo merge: the diff touches `scripts/**` (§7 exception (a), §9 step 5), so the reviewer ran the full gate once and merges alone.
- §9.1 diff: matches Deliverables 1-4; no tracker edit on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty); `--touches-diff T-TRK-43` → 4 paths, all inside touches.
- Deviations judged against reproduced evidence:
  1. done/dropped skip in `checkHubExclusive`: accepted. Reproduced: with the guard removed, `node scripts/check-plan.mjs` on the real tree errors on `T-P0-80-split-front-types-hub.md: hub_exclusive lists "packages/front/src/types.ts", which is not a PROTOCOL §8.1 hub`. Rewriting a done task's history is the wrong fix; open statuses (todo, claimed, in-progress, blocked, review) are still checked, and PROTOCOL §8.1 records the rule.
  2. `--check-trackers` on the branch: accepted (trackers are stale on a branch by design, §2/§5); checked on main after the merge snippet's `--write`. A throwaway `--write` on the rebased branch (reverted) changed only the status flip and the removal of the `packages/front/src/types.ts: 0/2` line from "Eligible now".
  3. fresh claim: accepted (task was `todo`, no branch).
- Acceptance re-run (rebased onto main 5cb6ddbc3):
  - [x] `npx vitest run tests/check-plan.test.ts` → 219 passed.
  - [x] `node scripts/check-plan.mjs` → exit 0. `--check-trackers` → on main after the merge snippet (see merge commit).
  - [x] `rg -n 'front/src/types\.ts' scripts/check-plan.mjs .plan/PROTOCOL.md` → only `.plan/PROTOCOL.md:224`, the history sentence.
  - [x] `pnpm check` exits 0: reviewer solo run below, baseline-only.
- Reviewer mutation probes (independent, on `scripts/check-plan.mjs`, restored by cmp):
  - R2 `closed` also true for `review` → killed ("a done or dropped task keeps its historical hub_exclusive … every open status is checked").
  - R3 `closed = status !== "todo"` → killed (same test).
  - R4 guard removed → real-tree check-plan exit 1 (T-P0-80) and the real-repository test.
  - R1 `if (closed) continue` at the loop head (closed tasks also skip the "not in its touches" check for a current hub) → **survived** (219 passed, real tree exit 0). Non-blocking: that branch is pre-existing behaviour, unchanged by this diff and untested for closed statuses on main too; the real tree has no such case. Recorded for T-TRK-10/T-TRK-EXIT, not a bounce.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; check-step `10-plan-lint` alone → 0; `npx vitest run tests/check-plan.test.ts tests/vitest-projects.test.ts` → 226 passed. No package touched; no regenerated artifact listed (R4: nothing to regenerate).
- Full gate (solo, once, detached, on the tree rebased onto 1baacff7d; load 6 at start, up to 56 during): `pnpm check` → exit 1; 97 steps ran, only the vitest step failed: 17175 passed, 5 failed = 3 KNOWN-FAILURE `evaluate-decision.differential` (baseline) + `tests/mutation-gate.test.ts > … exit-scope …` (30 s timeout under load, as in the implementer's run) + `packages/cli/test/drt-gate.test.ts > … leakyExit (shared worker, 3 cases) …` (fault count 0 under load). Re-run alone (§11.10): `npx vitest run packages/cli/test/drt-gate.test.ts -t "leakyExit"` → 2 passed (load 18.35 24.56 29.67); `npx vitest run tests/mutation-gate.test.ts -t "exit-scope"` → 1 passed (load 17.92 24.36 29.58). Neither file imports or exercises check-plan. **baseline-only: yes**.
- Main moved after the full run (5cb6ddbc3: plan-only commits on P5/P6 task files and `.plan/TRACKER.md`); re-ran what they can affect: rebased, `node scripts/check-plan.mjs` → 0, `--touches-diff` → 0, `tests/check-plan.test.ts` + `tests/vitest-projects.test.ts` → 226 passed.
