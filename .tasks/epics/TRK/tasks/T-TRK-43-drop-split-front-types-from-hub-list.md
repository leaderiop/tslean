---
id: T-TRK-43
title: "Drop `packages/front/src/types.ts` from the §8.1 shared-hub list: after the T-P0-80 split it is a 13-line re-export entry, not a hub"
phase: TRK
lane: process
status: in-progress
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
