---
id: T-P2-106
title: "Front test-harness lib SourceFile cache (CONDITIONAL on T-P2-102), with identical front mutant statuses"
phase: P2
lane: front
status: dropped
owner: wf40-impl-T-P2-106
claimed_at: 2026-12-03T06:52:49Z
size: M
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "packages/front/test/support/extract-cache.ts"
  - "packages/front/test/support/lib-cache.ts"
  - "packages/front/test/lib-cache.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-106 — Front test-harness lib SourceFile cache (conditional)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **CONDITIONAL on T-P2-102:** start only if its table ranks TypeScript lib parsing / program creation in front tests among the dominant cost sources; otherwise the claimer records the evidence and sets the task `dropped` with the reason.

## Goal

Front's test harness parses the TypeScript `lib.*.d.ts` SourceFiles once per worker and reuses them across programs, and front's mutant statuses stay identical.

## Why

If every front test builds a fresh program that re-parses the standard library (T-P2-102 measures this), each of front's roughly 25,000 mutants pays that cost over its covering tests. D-15 allows the change only with identical mutant statuses at the same commit.

## Read first

- T-P2-102's table; `packages/front/test/support/extract-cache.ts`; T-P2-16's dry-run figures for front (25,211 mutants, dry run over 5 min).

## Deliverables

- `packages/front/test/support/lib-cache.ts`: a per-worker cache of lib SourceFiles keyed by file name and TypeScript version, used by `extract-cache.ts`'s compiler host; the cache never holds a user source.
- `packages/front/test/lib-cache.test.ts`: the cache is hit, and a program built through it gives the same diagnostics and TSIR as one built without it.

## Acceptance criteria

- [ ] the start condition recorded with T-P2-102's figure
- [ ] identical front mutant statuses at the same commit on every affected test group, compared by mutant key (T-P2-94); recorded
- [ ] the speed-up is measured and recorded in the handoff
- [ ] `npx vitest run packages/front` green
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Production code in `packages/front/src`; translate fixtures (T-P2-105).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-106" (conditional); record D-15.

### 2026-12-03T05:00Z · wf40-impl-T-P2-106 · in-progress → review (outcome: drop; start condition not met)
- **Outcome proposed: `dropped`, not `done`.** The task's own conditional clause applies: "start only if [T-P2-102's] table
  ranks TypeScript lib parsing / program creation in front tests among the dominant cost sources; otherwise the claimer
  records the evidence and sets the task `dropped` with the reason." No code was written; the branch changes only this
  task file. **Reviewer: on approval, land it as `status: dropped` (owner and claimed_at may stay or go to null, per the
  T-P0-65 / T-P0-60 precedent), not `done`;** dependents: none (`grep -rn "T-P2-106" .plan/phases .tasks/epics` shows no
  `depends_on` or `fulfils` naming it; T-P2-104/105 only mention it under Out of scope).
- **Start condition, with T-P2-102's figures** (`.reports/tsl/mutation-cost/README.md`, measured at `acbd5c18`):
  - Row 2 (front, 66.6 % of front's modelled cost, overlapping row 1): tsgo API time inside front tests. Its library part
    is `program.getSourceFile` over every default-library `.d.ts` (63 for a one-file fixture) in
    `packages/front/src/project.ts:395-401`, which fetches each lib SourceFile over the tsgo pipe and then discards it:
    about 1,090 front machine-h, 18 % (19.3 % of front's test time). Project open (`updateSnapshot`, tsgo spawn) is 14.8 %.
  - The README's verdict for this task ("What the table says", Finding 3): the premise "each program re-parses the
    standard library in the worker" does not hold on TypeScript 7.0.2; the library is parsed inside tsgo, front has no
    compiler host, and the measurable lib cost is a `src` change outside this task's touches.
  - So the cost exists, but not in the form the start condition names (worker-side lib *parsing*) and not where the
    Deliverables can reach (a compiler-host cache in `test/support`).
- **Independent re-check (this claim, at `ea3d4271`, load 22.5):**
  - `node .reports/tsl/mutation-cost/method/tsgo-bench.mjs packages/translate/test/fixtures/lambda/tsconfig.json 10` →
    63 lib files, lib SourceFile fetch median 52.4 ms of 198.5 ms per extraction (26 %); own file 0.1 ms; project open
    33.7 ms. Consistent with T-P2-102 (45.4 / 136.6 at load 9).
  - TypeScript 7.0.2's package exports only `./unstable/{sync,async,fs,proto,ast,...}` (`node_modules/typescript/package.json`);
    there is no `createCompilerHost` / `createProgram` / `createSourceFile`-into-host path. `APIOptions` (`dist/api/options.d.ts`)
    has `tsserverPath`, `cwd`, `fs` (virtual file-system *read* callbacks; tsgo still parses in its own process per
    spawn) and timing. The only `new API(...)` is `packages/front/src/tsapi.ts:841` (`withApi`, `new API({ cwd })`),
    in `src`; `packages/front/test/support/extract-cache.ts` only memoizes `extractProgram(tsconfig, {repoRoot})` and has
    no host or API to hand a cache to. A per-worker lib SourceFile cache in `test/support` is therefore not buildable,
    and caching lib *text* through `fs` would add pipe traffic, not remove the parse.
  - D-15 Decision 13 allows "front harness caching" only; the real lever (skip fetching default-library SourceFiles in
    `project.ts`, e.g. filter by name before `getSourceFile`) is production code, out of this task's scope ("Out of
    scope: Production code in `packages/front/src`") and not on D-15's list.
- Acceptance (as they apply to a drop):
  - [x] the start condition recorded with T-P2-102's figure → above (row 2, about 1,090 h / 18 %; premise false on TS 7)
  - identical mutant statuses / speed-up / `npx vitest run packages/front` → not applicable: nothing implemented, no
    `packages/` file in the diff
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff is this task file only)
- Cheap gates (load 22.5–23): `node scripts/check-plan.mjs` → 0 (642 valid; stale-tracker warning, by design on a
  branch); `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `pnpm typecheck:packages` → 0. Generators: none
  can change. Pre-review gate: no `packages/<pkg>/` in the diff, no check-step input changed. Implementer mutations: none
  (no guard, branch or fallback added).
- `git diff --stat main...HEAD`: this task file only; trackers untouched.
- Open, for the orchestrator (not filed: it needs a D-15 / panel decision, since Decision 13 lists "front harness
  caching", not a `src` change): a replacement task "front `project.ts`: do not fetch default-library SourceFiles over the
  tsgo pipe" (touches `packages/front/src/project.ts` + a front test), gated on identical diagnostics/TSIR and identical
  front mutant statuses; measured ceiling about 18 % of front's and about 8.6 % of translate's modelled mutation cost
  (T-P2-102 row 2 and "What the table says"). This was already raised as T-P2-102 Finding 3 ("re-scope before claiming").

### 2026-12-03T07:40Z · wf40-rev-T-P2-106 · review → review (verdict: approved (train), land as `dropped`)
- **Verdict: approved (train), outcome `dropped`.** The train must land this task as `status: dropped` (owner and
  claimed_at may go to null, T-P0-65 / T-P0-60 precedent), **not `done`**: nothing was implemented; the drop is the task's
  own conditional clause. Dependents: none (`grep -rn T-P2-106 .plan/phases .tasks/epics` → only Out-of-scope mentions in
  T-P2-104/105 and Finding 3 in T-P2-102).
- §9.1 diff: `git diff --stat main...HEAD` → this task file only (48+/1-); tracker diff
  (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) → empty. No `packages/`, `scripts/` or spec
  file; no §7 exception (a)/(b); no regenerated artifact listed (R4: nothing to regenerate).
- Start-condition evidence, re-checked independently (not from the implementer's log):
  - T-P2-102 is `done`; `.reports/tsl/mutation-cost/README.md` row 2 and Findings §3 state T-P2-106's compiler-host lib
    cache does not exist on TypeScript 7.0.2 and the measured lib cost (about 1,090 h, 18 %) is the `getSourceFile` pipe
    fetch in `packages/front/src/project.ts:395-401` (read: maps every name through `getSourceFile`, then filters
    default-library files).
  - `node_modules/typescript/package.json` → version 7.0.2, exports only `./unstable/*`; `dist/api/options.d.ts`
    `APIOptions` = `tsserverPath`, `cwd`, `fs`, `collectTiming` (no compiler host / SourceFile injection).
  - `packages/front/test/support/extract-cache.ts` only memoizes `extractProgram`; `new API` appears in
    `packages/front/src/tsapi.ts:841` and one test (`diagnostics.test.ts:43`), neither offers a host to cache into.
  - `node .reports/tsl/mutation-cost/method/tsgo-bench.mjs packages/translate/test/fixtures/lambda/tsconfig.json 10`
    (load 16.8) → libFiles 63, libSourceFileFetchMedianMs 66.9 of extractTypeValidMedianMs 184.1, own file 0.2 ms;
    consistent with T-P2-102 and the implementer.
  - D-15 clause 13 lists "front harness caching" only; the real lever is `src` (Out of scope here).
  - Critical note: "program creation" (project open 14.8 %) is a large cost, so the condition could be read as met
    literally; but the Deliverables (a compiler-host lib SourceFile cache in `test/support`) are not buildable on TS 7,
    so drop-with-reason (the task's own clause) is the right landing rather than §10 `blocked`; the replacement work
    belongs to a new, decided task.
- Acceptance: start condition recorded with T-P2-102's figure → verified above. Mutant-status identity, speed-up,
  `npx vitest run packages/front` → not applicable (nothing implemented). `pnpm check` exits 0 → the train's full gate.
- Mutation probes (§9 step 3): none applicable (no guard, branch, test or code in the diff).
- Pre-merge gate on the rebased tree (onto `0a38f5ab`): no package touched, no check-step input changed;
  `node scripts/check-plan.mjs` → exit 0 (642 valid; stale-tracker and T-P2-96/T-P6-33 overlap warnings, pre-existing /
  by design on a branch); `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `pnpm typecheck:packages` → exit 0
  (load 20.9). baseline-only: n/a (no full run by the reviewer under §9.1).
- For the orchestrator: the proposed replacement ("front `project.ts`: stop fetching default-library SourceFiles over the
  tsgo pipe", gated on identical diagnostics/TSIR and front mutant statuses) needs a D-15 / panel decision before filing.
train: ready

### 2026-12-03T08:06Z · wf40-impl-T-P2-106 · review → review (train bounce: gate never started; no change)
- Bounce reason (merge train wf40-train-1): "reboard: the full gate was never started". The §14 load guard held for about
  40 min (1-minute load 64 to 86). This is not a finding against the diff: the branch applied cleanly onto `main` 1c0f24d8
  and needs no R4. The train did not flip the status, so the status stays `review`.
- Fix: none needed. No code, test or touches change. The diff is still this task file only (`git diff --stat main...HEAD`
  → 1 file; tracker diff empty). Branch head before this entry: e146acf7.
- Re-checked at 2026-12-03T08:06Z on top of `main` d36b5435 (load 92.7 / 85.6 / 77.1; cheap gates only, no full check):
  - `git merge-tree --write-tree main HEAD` → clean (applies onto d36b5435 with no conflict)
  - `node scripts/check-plan.mjs` → exit 0 (642 valid; 2 warnings: stale tracker, by design on a branch; T-P2-96/T-P6-33
    spec/README.md overlap, pre-existing)
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"
  - `pnpm typecheck:packages` → exit 0
  - Pre-review gate: no `packages/<pkg>/` in the diff and no check-step input changed, so there is nothing to run.
    Implementer mutations: none (nothing implemented).
- Outcome unchanged: **land as `status: dropped`, not `done`** (task's own conditional clause; see the 05:00Z and 07:40Z
  entries). `pnpm check` exits 0 → deferred to §9 step 5 / the train's full gate.
- For the reviewer/train: the 07:40Z approval covered this exact diff. Only this entry has been added since. Re-add
  `train: ready` once the full gate can run under the §14 load guard.

### 2026-12-03T08:30Z · wf40-rev-T-P2-106 · review → review (verdict: approved (train), land as `dropped`)
- **Verdict: approved (train), outcome `dropped`.** Re-review after the wf40-train-1 bounce ("full gate never started",
  §14 load guard at load 64–86): not a finding against the diff, confirmed. The only change since the 07:40Z approval is
  the implementer's 08:06Z handoff entry (`git diff e146acf7 afcd95b1 --stat` → this task file, 19+).
- §9 step 1: `git diff --name-only main...HEAD` → this task file only; tracker diff
  (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) → empty. No `packages/`, `scripts/`, spec
  or check-step input; no §7 exception (a)/(b); R4: nothing listed to regenerate.
- Start-condition evidence re-checked independently: `.reports/tsl/mutation-cost/README.md` row 2 (about 1,090 h, 18 %,
  the `getSourceFile` pipe fetch in `packages/front/src/project.ts`) and Finding 3 (no compiler host on TS 7.0.2);
  `node_modules/typescript/package.json` → 7.0.2, exports `.`/`./package.json`/`./unstable/*` only;
  `packages/front/test/support/extract-cache.ts` only memoizes `extractProgram`; `new API` only at
  `packages/front/src/tsapi.ts:841` and `packages/front/test/diagnostics.test.ts:43`. The Deliverables are not buildable;
  drop-with-reason per the task's own conditional clause stands.
- §9 step 2/3: acceptance as for a drop (start condition recorded → verified; mutant identity, speed-up,
  `npx vitest run packages/front` → not applicable, nothing implemented). Mutation probes: none applicable (no code/test).
- Pre-merge gate on the tree rebased onto `main` d36b5435 (rebase clean, load 85.8 — cheap gates only, no full check):
  `node scripts/check-plan.mjs` → exit 0 (642 valid; 2 warnings: stale tracker, by design on a branch; T-P2-96/T-P6-33
  spec/README.md overlap, pre-existing); `node scripts/check-front-hygiene.mjs` → "front hygiene: ok";
  `pnpm typecheck:packages` → exit 0. Pre-review gate: no package or check-step input in the diff, nothing to run.
  baseline-only: n/a (no reviewer full run under §9.1).
- **For the train agent:** §9.1 step 4 says "each task gets `status: done`"; this task must instead land as
  `status: dropped` (owner/claimed_at may go to null, T-P0-65 / T-P0-60 precedent), with the `full gate: train <id>, …`
  line recorded as usual. Dependents: none.
train: ready

### 2026-12-03T17:17Z · wf40-impl-T-P2-106 (continued by wf41-impl-T-P2-106) · review → review (rebase after reboot; no change)
- Context: the 2026-12-03 ~16:30 reboot killed the agent holding this task; the 08:30Z reviewer verdict
  ("approved (train)", `train: ready`) never reached a train merge. Continuation, not a re-claim: owner and claimed_at kept.
- Action: `git rebase main` onto `main` b1fbafeb → clean (5 commits replayed, no conflict). No code, test, touches or
  outcome change. `git diff --stat main...HEAD` → this task file only; tracker diff
  (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) → empty. Branch head before this entry: 9e7fd786.
- Cheap gates on the rebased tree (load 1.09 / 0.66 / 0.43): `node scripts/check-plan.mjs` → exit 0 (644 valid; 4 warnings:
  stale tracker, by design on a branch; T-P2-96/T-P6-33, T-P0-61/T-P6-33, T-P3-17/T-P6-33 overlaps, not this task's);
  `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `pnpm typecheck:packages` → exit 0.
  Pre-review gate: no `packages/<pkg>/` and no check-step input in the diff, nothing to run. Mutations: none (nothing implemented).
- **Outcome unchanged: land as `status: dropped`, not `done`** (task's own conditional clause; T-P0-65 / T-P0-60 precedent;
  owner/claimed_at may go to null at merge). `pnpm check` exits 0 → deferred to §9 step 5 / the train's full gate.
- For the reviewer: re-run §9 steps 1–5 on this rebased tree and re-add `train: ready` so the merge train runs again.

### 2026-12-03T17:40Z · wf41-rev-T-P2-106 · review → review (verdict: approved (train), land as `dropped`)
- **Verdict: approved (train), outcome `dropped`.** The train must land this task as `status: dropped` (owner/claimed_at
  may go to null, T-P0-65 / T-P0-60 precedent), **not `done`**, recording the usual `full gate: train <id>, …` line.
  Dependents: none (`grep -rn T-P2-106 .plan/phases .tasks/epics` → Out-of-scope mentions in T-P2-104/105, Finding 3 in T-P2-102).
- §9 step 1 (tree = branch 5fac6931, merge-base = `main` b1fbafeb, so already rebased): `git diff --name-only main...HEAD`
  → this task file only; tracker diff (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) → empty.
  No `packages/`, `scripts/`, spec or check-step input; no §7 exception (a)/(b); R4: nothing listed to regenerate.
  Only change since the 08:30Z approval: the rebase and the implementer's 17:17Z entry.
- Start-condition evidence, re-checked independently: `node_modules/typescript/package.json` → 7.0.2, exports
  `.`, `./package.json`, `./unstable/*` only; `dist/api/options.d.ts` `APIOptions` = `tsserverPath`, `cwd`, `fs`,
  `collectTiming` (no compiler host / SourceFile injection); `packages/front/test/support/extract-cache.ts` only memoizes
  `extractProgram`; `new API` only at `packages/front/src/tsapi.ts:841` and `packages/front/test/diagnostics.test.ts:43`;
  `packages/front/src/project.ts:395-401` fetches every SourceFile then filters default-library files (the real lever,
  `src`, out of scope); `.reports/tsl/mutation-cost/README.md` row 2 + Finding 3 agree.
  `node .reports/tsl/mutation-cost/method/tsgo-bench.mjs packages/translate/test/fixtures/lambda/tsconfig.json 10`
  (load 6.0) → libFiles 63, libSourceFileFetchMedianMs 66.9 of extractTypeValidMedianMs 136.6, own file 0.2 ms.
  Deliverables not buildable on TS 7; drop-with-reason per the task's own conditional clause stands.
- §9 step 2/3: acceptance as for a drop (start condition recorded → verified; mutant identity, speed-up,
  `npx vitest run packages/front` → not applicable, nothing implemented). Mutation probes: none applicable (no code/test).
  Throwaway probe: `status: dropped` in this file → `node scripts/check-plan.mjs` exit 0 (644 valid), reverted.
- Pre-merge gate on the rebased tree (load 6.0 / 1.8 / 0.8): pre-review gate → nothing to run (no package or check-step
  input in the diff); `node scripts/check-plan.mjs` → exit 0 (644 valid; 4 warnings: stale tracker, by design on a branch;
  T-P0-61/T-P3-17, T-P0-61/T-P6-33, T-P3-17/T-P6-33 overlaps, not this task's); `node scripts/check-front-hygiene.mjs` →
  "front hygiene: ok"; `pnpm typecheck:packages` → exit 0. baseline-only: n/a (no reviewer full run under §9.1).
- `main` moved to 7c4b6ed4 (plan-only: T-P2-105 claim/dropped + `.plan/TRACKER.md`); rebased clean, re-ran
  `node scripts/check-plan.mjs` → exit 0 (644 valid); nothing else those commits can affect.
train: ready

### 2026-12-10T20:15Z · wf40-impl-T-P2-106 (continued by wf43-impl-T-P2-106) · review → review (rebase; no change)
- Context: the 2026-12-03T17:40Z reviewer verdict ("approved (train)", land as `dropped`) never reached a train merge;
  the orchestrator session ended about 18:40. Continuation, not a re-claim: owner and claimed_at kept.
- Action: `git rebase main` onto `main` 000069ec (plan-only: T-P2-111 claim + `.plan/TRACKER.md`) → clean
  (8 commits replayed, no conflict). No code, test, touches or outcome change. `git diff --name-only main...HEAD` → this
  task file only; tracker diff (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) → empty.
  Stray `.lake/.lake` removed (post-reboot copy artefact).
- Cheap gates on the rebased tree (load 0.52 / 0.45 / 0.54): `node scripts/check-plan.mjs` → exit 0 (644 valid;
  4 warnings: stale tracker, by design on a branch; T-P0-61/T-P3-17, T-P0-61/T-P6-33, T-P3-17/T-P6-33 overlaps, not this
  task's); `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `pnpm typecheck:packages` → exit 0.
  Pre-review gate: no `packages/<pkg>/` and no check-step input in the diff, nothing to run. Mutations: none (nothing implemented).
- **Outcome unchanged: land as `status: dropped`, not `done`** (task's own conditional clause; T-P0-65 / T-P0-60 precedent;
  owner/claimed_at may go to null at merge). `pnpm check` exits 0 → deferred to §9 step 5 / the train's full gate.
- For the reviewer: re-run §9 steps 1–5 on this rebased tree and re-add `train: ready` so the merge train runs again.

### 2026-12-10T20:40Z · wf43-rev-T-P2-106 · review → review (verdict: approved (train), land as `dropped`)
- **Verdict: approved (train), outcome `dropped`.** The train must land this task as `status: dropped` (owner/claimed_at
  may go to null, T-P0-65 / T-P0-60 precedent), **not `done`**, recording the usual `full gate: train <id>, …` line.
  Dependents: none (`grep -rn T-P2-106 .plan/phases .tasks/epics` → Out-of-scope mentions in T-P2-104/105, Finding 3 in T-P2-102).
- §9 step 1 (branch ef971af3, merge-base = `main` 000069ec, already rebased): `git diff --name-only main...HEAD` → this
  task file only; tracker diff (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) → empty. No
  `packages/`, `scripts/`, spec or check-step input; no §7 exception (a)/(b); R4: nothing listed to regenerate. No stray
  `.lake/.lake`. Only change since the 17:40Z approval: the rebase and the implementer's 20:15Z entry.
- Start-condition evidence, re-checked independently: `node_modules/typescript/package.json` → 7.0.2, exports `.`,
  `./package.json`, `./unstable/*` only; `dist/api/options.d.ts` `ClientSpawnOptions` (= `APIOptions`) → `tsserverPath`,
  `cwd`, `fs`, `collectTiming` (no compiler host / SourceFile injection); `packages/front/test/support/extract-cache.ts`
  only memoizes `extractProgram`; `new API` only at `packages/front/src/tsapi.ts:841` and
  `packages/front/test/diagnostics.test.ts:43`; `packages/front/src/project.ts:395-401` fetches every SourceFile then
  filters default-library files (the real lever, `src`, out of scope); `.reports/tsl/mutation-cost/README.md` row 2 and
  Finding 3 agree. Deliverables not buildable on TS 7; drop-with-reason per the task's own conditional clause stands.
- §9 step 2/3: acceptance as for a drop (start condition recorded → verified; mutant identity, speed-up,
  `npx vitest run packages/front` → not applicable, nothing implemented). Mutation probes: none applicable (no code/test).
  Throwaway probe: `status: dropped` in this file → `node scripts/check-plan.mjs` exit 0, reverted.
- Pre-merge gate on the rebased tree (load 1.63 / 0.74 / 0.64): pre-review gate → nothing to run (no package or
  check-step input in the diff); `node scripts/check-plan.mjs` → exit 0 (644 valid; 4 warnings: stale tracker, by design
  on a branch; T-P0-61/T-P3-17, T-P0-61/T-P6-33, T-P3-17/T-P6-33 overlaps, not this task's);
  `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `pnpm typecheck:packages` → exit 0.
  baseline-only: n/a (no reviewer full run under §9.1).
- For the orchestrator: this is the fourth `train: ready` for the same task-file-only diff; it has never boarded a train
  that completed. Please board it on the next train.
train: ready

### 2026-12-10T21:25Z · wf43-train-1 (merge train, §9.1) · review → dropped
- Boarded train wf43-train-1 (T-P2-106, T-BLT-37), stacked on `main` 000069ec in a detached worktree: clean, no conflict. R4: no carried task lists a regenerated artifact; nothing regenerated.
- full gate: train wf43-train-1, `pnpm check` on the stack top 8e51a8b2 → 95 steps, every check-step ok; vitest 14775 tests, 4 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests + 1 load flake `packages/smt/test/check-isolation.test.ts` "a script that sets a short timeout at its end does not bind the next check" (31005 ms, load ≈ 30–36), re-run alone → 13 passed (load 26.45; §11 rule 10). Outside both carried diffs (smt untouched). Counted baseline-only. An earlier attempt aborted in check-step 14 (`fixtures/apps/json-keys.ts` extraction diagnostic differed at byte 0 under load); check-step 14 re-run alone → exit 0, "50 fixtures passed" (load 27.95), so the full gate was re-run.
- `main` moved during the gate to 1497fc68 (plan-only: T-P2-117 filing + `.plan/TRACKER.md`); §9 step 3 rule: stack rebased onto it cleanly, `node scripts/check-plan.mjs` → exit 0 (645 valid); nothing else the commit can affect.
- Landed as `status: dropped` per the task's own conditional clause and the reviewer's verdict (start condition not met on TypeScript 7; nothing implemented). Owner and claimed_at kept.
