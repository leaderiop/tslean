---
id: D-19
title: "Touch granularity and shared hubs: `main` is the only authority for `touches`, file-granular touches in source directories, a closed list of 5 shared hubs at a cap of 2, and the train resolves append-only rebase stops"
status: decided
decided_by: "owner-delegated agent panel, 2026-12-15: 3 proposers and a judge, under the owner's standing instructions (\"decide by agent panel\", \"go with recommendation\"); open to the human owner's veto"
date: 2026-12-15
epics: [TRK]
adrs: []
reopens: ["PROTOCOL §3 rule 4 (overlap judged on whole paths and globs, append-only files the only exemption)", "PROTOCOL §6 step 3 (where a touches amendment is recorded)", "PROTOCOL §9.1 step 2 (every rebase stop takes a branch off the train)"]
human_gate: null
---

# D-19 — `main` is the only authority for `touches`; touches are file-granular; 5 shared hubs at a cap of 2; the train resolves append-only rebase stops

> Asked by the owner: why is development so slow? Applied in four plan commits on `main` (2026-12-15): the PROTOCOL text (§2 schema, §3 rule 4, §5.1, §6 step 3, §7, §8.1, §9 step 2.1, §9.1 step 2), the one-time migration of the active tasks' `touches`, the re-filing of 14 `todo` tasks, and the filing of [T-TRK-42](../epics/TRK/tasks/T-TRK-42-touches-granularity-and-hub-tooling.md) (tooling) and [T-P0-80](../../.plan/phases/P0-front-end/tasks/T-P0-80-split-front-types-hub.md) (the `types.ts` split).

## Question

Waves start 1 to 3 implementers although about 20 `todo` tasks are ready and the §14 cap is 16. What serialises the work, and what rule change raises parallelism without weakening `main`'s gate?

## Facts (main @ 6b52af453, 2026-12-15, read-only checks by the judge)

| Fact | Source |
|---|---|
| §3 rule 4 compares whole paths and globs. T-P0-76 claimed `packages/translate/src/**`; its branch changes only `translate/src/{expr,scope,stmt,unknown-match}.ts` plus `proof/TsLeanProofs/JsonDepthGuard.lean`; its `vitest.config.ts` change is one `SPAWNING_TESTS` entry. | `git diff --name-only main...tsl/T-P0-76-*` |
| T-P0-46 holds `front/src/types.ts`. The other 6 active tasks are 5 test-only front mutation areas and T-P4-27 on `scripts/mutation-runner.mjs` (a real overlap with T-P2-155, kept). | task files on `main` |
| §6.3 never said where a `touches` amendment is recorded. Of the 109 "touches amended" commits, nearly all were made on task branches. T-P0-46's branch commit 9dc0f24f5 adds 20 paths `main` did not show (`front/src/lower/unknown-uses.ts`, `front/test/unknown-inspection.test.ts`, `types.test.ts`, `fixtures/unknown-inspection/*`, …); T-P0-76's branch adds `JsonDepthGuard.lean`. Eligibility on `main` was therefore unsound: narrowing globs first would have made T-P0-77 "eligible" while it collides with T-P0-46. | `git log --grep`; branch task files |
| Of about 20 ready `todo` tasks, only T-P2-69 and T-P6-45 were claimable. | judge's eligibility replay |
| `typeofTagOfMember` lives in tsir `schema.ts` and is used by `translate/typeof-unions.ts`, `drt/arbitrary.ts` and `tsir/value.ts`: T-P6-22 is a TSIR form change (§7 exception (a), solo). The Math floor, ceil, trunc and round rows already exist in `es/math.ts`: T-P6-58 needs no `tsir/src/builtins/**`. | spot checks |
| Replays of past adjacent hub pairs: about 75-83 % apply cleanly in parallel, about 67 % against 2 co-holders (a 17-33 % conflict rate). | proposals 1 and 3 |
| 4 of the 5 train bounces were `spec/README.md` / EL-COMP-008 renumbering, i.e. append-only conflicts. | train handoffs |
| `packages/front/src/types.ts` is 4302 lines with 68 commits in 30 days. | `wc -l`; `git log --since=30.days` |

## Decision

Adopted: proposal 1's core and proposal 3's bounded hub sharing, plus its rule that the train resolves append-only conflicts. In order:

- **A. `main` is the only authority for `touches`** (PROTOCOL §3 rule 4, §6 step 3). An amendment is a `plan(amend)` commit on `main` under the §5 lock **before** the path is edited; a branch-side `touches` edit is void; on a rebase conflict in the `touches` block `main`'s block wins; the diff-inside-touches checks in §7 and §9 compare against `main`. **One-time migration** (an orchestrator reconciliation, not a change to a `todo` task): every active task's `touches` on `main` becomes the union of its `main` list, its branch list and its branch diff (TRACKERs and a `SPAWNING_TESTS`-only `vitest.config.ts` excluded). T-P0-46 gains the 22 branch-side paths; T-P0-76's `packages/translate/src/**` is narrowed to `expr.ts`, `scope.ts`, `stmt.ts` and `unknown-match.ts` (its branch diff and uncommitted worktree changes are inside them) and `JsonDepthGuard.lean` is published. The other 6 active tasks had no branch-side drift. The reviewer prompt of a narrowed task names its narrowed list (never SendMessage to a running workflow agent).
- **B. File-granular touches** (PROTOCOL §5.1). Under `packages/*/src/`, `lean/TsLean/`, `proof/` and `scripts/`, a task lists files; a glob only for a directory the task creates. New tests go in task-prefixed files; a shared test file is named and counts as overlap. The filer derives the list from Read first / Deliverables / Instructions, the nearest `done` precedent's diff, and a form change's fan-out. The claim commit narrows any glob left (`touches narrowed`). check-plan V11 (T-TRK-42): such a glob is a warning on a `todo` task and an error on an active one.
- **C. Shared hubs** (PROTOCOL §8.1), a cap, not an exemption. Closed list of 5: `packages/front/src/types.ts`, `packages/front/src/lower/expr.ts`, `packages/translate/src/expr.ts`, `packages/tsir/src/builtins/forms.ts`, `packages/translate/src/facade.ts`. At most 2 active holders per hub; local edits only, or `hub_exclusive`; a `git merge-tree` early warning before review; the second lander resolves a hub conflict on its own branch, and its reviewer reads the resolved hunks with `git range-diff` and re-runs mutations on them; the train never resolves code; a train stack carries at most 1 shared holder per hub; kill switch: the hub's cap drops to 1 if more than 1 in 4 hub-shared merges bounces on a hub conflict, or a red train bisects to an interaction of co-holders. Same-function pairs get `depends_on` edges instead: T-P6-15 → T-P6-16, T-P6-47 → T-P6-48, T-P6-56 → T-P6-22, T-P2-139 → T-P2-140, and T-P0-77 after T-P0-46 and T-P0-76. Until check-plan enforces the cap, the orchestrator does and writes `hub <file> shared k/2` in each claim commit message; the §9.1 full gate on the stacked tree still guards `main`, the cap only bounds rework.
- **D. The train resolves rebase stops whose conflicted paths are all §8 append-only files** (PROTOCOL §9.1 step 2): both entries kept in stack order, the boarding task's entry and revision renumbered, the spec checks run, the resolution committed on that task's branch and named in its handoff. Any other conflicted path still takes the branch off the train.
- **E. Follow-ups filed:** T-TRK-42 (§7 exception (a), solo; critical path): V11, `--touches-diff <id>`, `HUBS` with the cap and `hub_exclusive` in "Eligible now", the V8/V10 hub exemption, the `tests/check-plan.test.ts` updates. T-P0-80: an exclusive, behaviour-preserving split of `front/src/types.ts`, claimed only when no task holds it.

### Re-filed `todo` tasks (judge's lists, applied verbatim)

T-P0-77, T-P2-139, T-P2-140, T-P2-143, T-P6-15, T-P6-16, T-P6-22, T-P6-44, T-P6-45, T-P6-48, T-P6-49, T-P6-52, T-P6-56, T-P6-58. T-P6-47's list was already file-granular and is unchanged (T-P6-48 now depends on it). T-P2-139 and T-P2-140 move their new tests from the shared `local-builder-rebinding.test.ts` to task-prefixed files, and their acceptance lines follow. T-P6-22 and T-P6-56 now list `packages/tsir/src/schema.ts`: §7 exception (a), solo review. Each changed task carries a handoff entry citing this record. The per-task lists are estimates (precedent analysis plus spot checks), not proofs; a miss is a §6 step 3 amendment on `main`.

### Invariants kept

- `main`'s gate is unchanged: the §9.1 full gate on the stacked tree, the §9 step 5 pre-merge gate, R4.
- The §8 append-only and regenerated classes are unchanged; hubs are a third class with a cap, not exempt files.
- The train never resolves a conflict in code.
- No running workflow agent is messaged; narrowed lists reach a task through its next reviewer prompt.

## Rejected

- **Proposal 2's per-declaration `hub_regions`**, a `hub-regions.mjs`, union resolution by the train and order-swap probes: heavy new tooling that relies on an append-point refactor of `mapType`, which would serialise every hub while it runs. Revisit only if the cap-2 data shows hubs still bind.
- **"Additive hub edits are not overlap"**: the replays measured a 17-33 % conflict rate, too high for an exemption.
- **Any rule that lets the train resolve conflicts in code.**

## Expected effect

- After A and B (plan-only, immediate): about 5 claimable implementers instead of 2 (T-P2-69, T-P2-138, T-P2-139, T-P6-49, T-P6-45).
- With C at cap 2: about 8 or 9 (a second `translate/src/expr.ts` holder beside T-P0-76, such as T-P2-143 or T-P6-50; a second `types.ts` holder beside T-P0-46, such as T-P6-15 or T-P6-47; T-P6-58 beside T-P6-45 on `front/src/lower/expr.ts`). The binding limit becomes §14 (16 agents, load 24), not §3 rule 4.
- Still serialised for real reasons: T-P2-155 behind T-P4-27 (`mutation-runner.mjs`); T-P5-03b and T-P6-56 behind T-P0-76 (`translate/src/stmt.ts`); T-P0-77 behind T-P0-46 and T-P0-76; the ordered pairs above; T-P6-44 and T-P6-52, which need 4 or 5 hub slots at once.
- **Recomputed on `main` after the migration and re-filing commits** (§3 rule 4 as amended, hub cap 2, active tasks T-P0-46, T-P0-76, T-P2-124, T-P2-135, T-P2-150, T-P2-151, T-P2-152, T-P4-27): of 15 ready `todo` tasks, 7 are claimable one at a time (T-P2-69, T-P2-139, T-P2-143, T-P6-15, T-P6-44, T-P6-47, T-P6-50), plus T-TRK-42 once filed. One wave can claim T-TRK-42, T-P2-69, T-P2-139, one `translate/src/expr.ts` co-holder (T-P2-143 or T-P6-50) and one `types.ts` co-holder (T-P6-15, T-P6-47 or T-P6-44). The judge's estimate is lower than expected for three tasks, because the migration published T-P0-46's branch-side reports and shared tests: T-P2-138 and T-P6-45 are blocked by `.reports/tsl/drt/pr.json` (and `.reports/tsl/verify/report.json`, `.reports/tsl/census/qadi.json`), which D-14 keeps exclusive; T-P6-49 by `packages/translate/test/oracle.test.ts`; T-P6-52 and T-P6-58 by `spec/components/016-construct-coverage.md`, which is not a §8 append-only file. These wait for T-P0-46 to merge.
- Cost: about 17-33 % of co-held hub pairs need a rebase-time resolution by the second lander (minutes to an hour plus a re-review of the resolved hunks), against waiting a whole task duration today.

## Risks

1. T-P0-76 is narrowed in flight; its agent started under the package-wide glob and may still edit another translate file now held by T-P2-138, T-P2-139, T-P2-143 or T-P6-49. Mitigation: the narrowed list matches its branch diff and worktree, and its reviewer prompt names it. Worst case is a rebase conflict (rework), not an unsound merge.
2. The migration had to land before any claim under the new rules; it did (the commit after the PROTOCOL commit).
3. Under-declared file lists cause mid-flight amendments onto held files, which then block. Mitigations: the §5.1 derivation rule, the `estimate miss` log, and the 30 % file-wider fallback per wave.
4. Hub sharing is a textual cap, not a semantic guarantee: a shared holder can change a helper another relies on. Safety net: the §9.1 full gate, one co-holder per hub per stack (one-hop bisect), the kill switch. The record of 0 interaction reds in 96 trains does not prove this safe, because code overlap never ran in parallel before.
5. A wrong second-lander resolution in semantic code can pass the tests; §8.1 rule 4's range-diff review and mutation re-run, and the "local edits only" rule, depend on reviewer judgement.
6. Until T-TRK-42 lands, V11, `--touches-diff`, the cap and `hub_exclusive` are enforced by prose and the orchestrator; a miscount is caught only at review or in the train. T-TRK-42 is critical path and should run early.
7. `tests/check-plan.test.ts` parses §8 (which now spans §8.1): the §8.1 text must not change how the append-only and regenerated tables parse. Checked: the test passed before and after the PROTOCOL commit.
8. More `plan(amend)` commits mean more §5 lock traffic and more RACE re-picks; keep the lock held for seconds.
9. Long multi-round reviews (T-P0-46 is on its 3rd round) hold a hub for days whatever the glob width; the `types.ts` split (T-P0-80) and proposal 2's regions stay the next levers.

## Verification

- `npx vitest run tests/check-plan.test.ts` green before and after the PROTOCOL commit; `node scripts/check-plan.mjs --check-trackers` exit 0 after each plan commit.
- The kill switch's two measurements are recorded per hub-shared merge in the reviewer handoffs (`hub conflict resolved: …` or `hub <file>: clean`).
- T-TRK-42's tests pin `HUBS` to §8.1's list and the cap to 2.
