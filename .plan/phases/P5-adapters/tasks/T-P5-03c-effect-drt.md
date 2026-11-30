---
id: T-P5-03c
title: "DRT support for Effect functions"
phase: P5
lane: adapters
status: done
owner: wf9-impl-T-P5-03c
claimed_at: 2026-11-30T04:07:56Z
size: M
priority: normal
depends_on: [T-P5-02, T-P4-05, T-RUN-01]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/test/effect.test.ts"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
---

# T-P5-03c — DRT support for Effect functions

> **Status:** `done` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

The DRT TS runner executes Effect-returning functions with `Effect.runSyncExit`, supplying the port implementations from the fixture's Layer (or generated stubs), and encodes `Exit` as ok / fail(E) / defect.

## Why

The DRT gate must cover the Effect corpus (review I8).

## Read first

- `packages/drt/src/tsrunner.ts`

## Deliverables

- the runner support + tests

## Instructions

1. —

## Acceptance criteria

- [x] `pnpm ts-lean drt --profile pr` stays green including Effect functions (see deviation 1: green, the Effect functions are still withheld by TSL-E400 until T-P5-03b; wiring filed as T-P5-11)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (baseline-only: the 3 KNOWN-FAILURE tests plus one load flake that passes alone)

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-RUN-01` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): the Effect DRT adapter runs through the one real-TS runner (D-10 §12 maps D-06 RUN-01 onto T-RUN-01). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.

### 2026-11-30T05:45Z · wf9-impl-T-P5-03c · in-progress → review
- Did: `packages/drt/src/effect.ts` (new): the `EffectCall` / `EffectServices` (`layers`: module Layer exports, constants or builders with args; `stubs`: generated operations records by port KEY, scripted replies succeed/fail/die, last repeats) / `EffectOutcome` contract and the worker half. `TsRunner.runEffect(calls)` (`tsrunner.ts`) runs an Effect export in the same worker, queue, timers, isolation and fault discipline as `run`: it calls the export (or reads the constant), provides the layers (first listed innermost) inside the stubs (`Effect.provideContext(Context.makeUnsafe(stubs))`), runs `Effect.runSyncExit` of the `effect` runtime the module itself resolves (`createRequire(module).resolve("effect")`), and encodes the Exit as `success` / `failure` (typed E) / `defect` (a `Thrown`), plus `interrupt` and `empty` (never one of the three channels) and `others` (further cause reasons; the first decides). Stub operation calls are recorded (`portCalls`). A throw before an Effect exists is `threw`; a call-stack overflow is `stack`; runner causes `not-effect` (no Effect / not a Layer / builder threw), `async-effect` (an async boundary: its fiber is interrupted), `effect-runtime`. Tagged data (Data.Class/TaggedClass/Error/TaggedError, Schema.TaggedError) is read as the record of its fields plus `_tag` inside Effect runs only (an Error-based one is copied to a plain record before the clone, which would keep only its message; its runtime symbol keys are not facts). `run()` is unchanged; `TsOutcome` is unchanged (run.ts compiles untouched). Effect types are re-exported from `tsrunner.ts` (so `@ts-lean/drt` exports them without editing `index.ts`). 27 tests in `packages/drt/test/effect.test.ts` over the corpus fixtures `fixtures/apps/service-port.ts`, `class-service-port.ts`, `signature-history.ts` (stubs, class-form key, Layer constant, Layer builder, layer-over-stub precedence) and an edge module written under `.tmp/`.
- Acceptance:
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 27 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 328 passed (before the last 1 test was added; effect.test.ts re-run alone afterwards: 27 passed)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`)
  - `node scripts/check-plan.mjs` → exit 0 (531 tasks valid; the stale-tracker warning is by design on a branch)
  - `pnpm check` (detached, full, at c546adef) → exit 1; ratchet: 11694 tests, 3 KNOWN-FAILURE (evaluate-decision.differential) + 1 unexpected: `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)" (fake lake reported an empty `lean --version`, the known load flake); every other step ok, including `80-drt-pr` (37.4 s, ok) and the generator steps 72/74/77
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` alone → exit 0, 22 passed (loadavg 13.47 before, 11.10 after; during the full run ~22)
  - `pnpm ts-lean drt --profile pr` → ok as check-step 80 in the full run above
  - `git diff --stat main...HEAD` → only `packages/drt/src/effect.ts`, `packages/drt/src/tsrunner.ts`, `packages/drt/test/effect.test.ts` and this task file; no tracker change
- Tree: dd62c98f8e5db650d3b985c4c9f30843ad8de171 (HEAD c546adef, before this entry); base f9d07c1a
- Baseline-only: yes (3 KNOWN-FAILURE + the oracle-build load flake, passed alone)
- Probes: 14 mutations of effect.ts / the worker walk, all killed by effect.test.ts (layers not provided; failure read as defect; no record copy of tagged errors; walk ignoring data classes; no stack verdict in a defect; stub reply not repeating; no fiber interrupt on async; others not counted; a sync throw read as a defect; port calls not recorded; data reading leaking into ordinary calls; symbol-key facts dropped for all objects; interrupt read as empty; the not-an-Effect check removed). Survivors: none (M12 survived once; the symbol-key test was added and kills it).
- Regenerated artifacts: unchanged (no input of the TSIR goldens, Lean corpus or digest is touched; steps 72/74/77 ok)
- Flakes: `packages/cli/test/oracle-build.test.ts` processProgramOracleAsync SIGTERM case, passed alone (loadavg 13.47)
- Evidence: commits 24690ebf (tests), 2a613ede (implementation), c546adef
- Deviations:
  1. The Goal is delivered as the runner primitive, not yet as the gate's run of the Effect corpus. Evidence: every Effect computation is withheld with TSL-E400 until the translator emits `TsLean.Lib.Effect` (T-P5-03b, `todo`; `packages/front/src/adapters/effect.ts` header), so the oracle has no Effect function to answer, and `packages/drt/src/run.ts` (where a `DrtFunction` would be routed to `runEffect`) is in the touches of the in-flight T-P4-13 and outside this task's touches. The acceptance "drt --profile pr stays green including Effect functions" holds (step 80 ok) because they are refused, not run. The wiring is filed as T-P5-11 (plan commit 544d89ff on main, depends on T-P5-03c and T-P5-03b; added to T-P5-EXIT depends_on). Reviewer: accept or bounce.
  2. The task's Instructions were empty ("1. —"); the design (port binding by key, stub reply scripts, layer-inside-stubs precedence, `interrupt`/`empty` encodings, the data-class record reading) follows EL-COMP-011 §2, §5, §6, §10; no spec text changed (no CCR).
  3. `TsRunner` gains a method (`runEffect`); no other implementation of the interface exists in the repo.
- Open: a port the services leave unbound is the runtime's own defect (`Service not found: <key>`), indistinguishable by channel from a defect of the function: T-P5-11 must bind every key of R (listed in its Pitfalls). `Option`/`Result` values in an Effect outcome are still `instance` facts: their encoding belongs with T-P5-03b/T-P5-11.
- Next: T-P5-11, once T-P5-03b lands: route Effect `DrtFunction`s to `runEffect`, sample stubs from the services record, compare the Exit with the oracle's `EffM` answer.

### 2026-11-30T05:55Z · wf9-rev-T-P5-03c · review → in-progress (changes requested)
- Reviewed: diff `main...tsl/T-P5-03c-effect-drt` at 76aa2f6f against Goal / Deliverables / §7. `git diff --stat main...HEAD` → only the 3 touches + this task file; tracker diff empty.
- Acceptance re-run (reviewer, from the branch worktree):
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 27 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 329 passed (loadavg 20.73)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (530 tasks valid, stale-tracker warning by design on a branch)
  - full `pnpm check` not run (bounce before §9 step 5, as the protocol orders)
- Deviations judged: 1 accepted (reproduced on main: T-P5-03b `status: todo`; T-P4-13 `status: claimed` with `packages/drt/src/run.ts` in its touches; T-P5-11 filed by 544d89ff, depends on T-P5-03c + T-P5-03b, in T-P5-EXIT depends_on). 2 and 3 accepted.
- Interface probes (throwaway, deleted): `Schema.TaggedError` failure → `{_tag, id}` record, erased []; `Effect.fail(new Error)` → `instance Error` fact; a function success value → `runner: uncloneable`; Clock/Random/`Effect.logInfo` work under `provideContext` of stubs; a Data.TaggedError passed to a stub op arrives as a record; a module outside the repo without `effect` → `runner: effect-runtime`. All behave as documented.
- Mutations (reviewer's own, 22 run, effect.test.ts as the killer): killed 12 (stubs not provided; stubs innermost over layers; layers reversed; others = reasons.length; fail reason not recognised; not-callable check removed; fiber interrupt removed; port-call args dropped; Error defect read as value; Error-based data not copied; rest ignored; plus one malformed no-op). **Survivors 10:**
  - R1 `replies[Math.min(next, len-1)]` → `replies[next % len]` (cycle instead of repeat-last)
  - R3 port-call args not passed through `asRecords` (`args: c.args`)
  - R4 Effect-run `$arg<i>` erased walk removed
  - R5 `$port<i>.arg<j>` erased walk removed
  - R6 a `die` value not passed through `asRecords`
  - R7 `argsAfter` not passed through `asRecords` (`args: call.args`)
  - R19 a throwing layer builder escapes (becomes `uncloneable`, not `not-effect`)
  - R20 `effect-runtime` cause replaced by `load`
  - R21 stack overflow in the call before an Effect exists not mapped to `stack`
  - R22 `$arg<i>` erased walk removed on the `threw` path
- Findings (fix, then re-run the mutations above; each new test must kill its mutant):
  - [ ] F1 — "a stub answers its replies in order and repeats the last" cannot tell repeat-last from cycling (R1): with replies [1, 2] and 4 calls both give a last value of 2. Add a case whose observable result depends on the 3rd call's reply (e.g. replies [1, 2], `count(3)` sums or returns the 3rd reply, or record the replies seen).
  - [ ] F2 — the tagged-data record copy (`asRecords`) is pinned only for success and failure values. Add tests where a `Data.TaggedError` instance appears (a) as a stub operation's argument (`portCalls[i].args`, R3), (b) in an argument the effect leaves in `argsAfter` (R7), (c) inside a `die` value, e.g. `Effect.die({ e: new NotFound(...) })` (R6); each must come back as `{ ..., _tag }`, not a message-only Error.
  - [ ] F3 — the documented erased paths `$arg<i>` and `$port<i>.arg<j>` (EffectOutcome.erased doc) have no test (R4, R5), nor the `$arg<i>` walk on the `threw` path (R22). Add cases that pass/mutate an argument into a non-data class instance (e.g. `Plain`) and a stub op receiving one, asserting the exact erased paths; and a `throwsBefore`-style export that leaves a class instance in its argument.
  - [ ] F4 — three runner verdicts are implemented but untested: a Layer builder that throws → `runner: not-effect` with the builder's name (R19); a module whose `effect` cannot be resolved → `runner: effect-runtime` (R20; a module written outside the repository, e.g. under `os.tmpdir()`, with no `effect` import reproduces it); a call-stack overflow in the call itself, before any Effect exists → `{ k: "stack" }` (R21).
- Baseline-only: n/a (no full run on a bounce)
- Next: implementer adds the tests (effect.test.ts only, within touches), re-runs its 14 + these 10 mutations, sets `status: review`.

### 2026-11-30T06:00Z · wf9-impl-T-P5-03c · in-progress → review
- Did: review findings F1-F4 fixed, tests only (`packages/drt/test/effect.test.ts`, within touches; `effect.ts` / `tsrunner.ts` unchanged). 10 new tests (27 → 37) and new edge exports (`Sink` port, `putsTagged`, `putsPlain`, `leavesTagged`, `leavesPlain`, `diesTagged`, `throwsAfterPlain`, `overflowsBefore`, `throwingLayer`):
  - [x] F1: replies [1, 2] and `count(3)` returns the 3rd call's reply: 2 (repeat-last), 1 under cycling.
  - [x] F2: a `Data.TaggedError` as a stub op argument (`portCalls[0].args`), left in an argument (`argsAfter`), and inside a die value (`Effect.die({ e })`) each come back as `{ id, _tag: "NotFound" }` with prototype `Object.prototype`, not an `Error`.
  - [x] F3: exact erased paths `$arg1.p` (class instance left in the 2nd argument), `$port1.arg0` (class instance passed on the 2nd recorded port call; the 1st call's number argument is not erased), and `$arg0.p` on the `threw` path (`throwsAfterPlain`).
  - [x] F4: a throwing Layer builder → `runner: not-effect`, message names `throwingLayer` and its error; a module under `os.tmpdir()` with no `effect` import → `runner: effect-runtime` for a constant and a function run (a shadowing `node_modules/effect` that throws on load is written next to it, so the case is deterministic even when `TMPDIR` points inside the repository, as in these worktrees); a call-stack overflow while computing the call's argument (`Effect.succeed(deep(n))`) → `{ k: "stack" }`, and the worker serves the next run.
- Acceptance:
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 37 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 339 passed (loadavg 32.46)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`)
  - `node scripts/check-plan.mjs` → exit 0 (530 tasks valid; stale-tracker warning by design on a branch)
  - full `pnpm check` not re-run: the diff since the last full run (c546adef, baseline-only) is test-only in `packages/drt/test/effect.test.ts` (§7 does not require it; the reviewer's §9 step 5 run covers the final tree)
  - `git diff --stat main...HEAD` → only the 3 touches and this task file; no tracker change
- Mutations (scripted, effect.test.ts as the killer, source restored after each): the reviewer's 10 survivors R1, R3, R4, R5, R6, R7, R19, R20, R21, R22 → all KILLED (each by exactly 1 test); the 14 earlier mutations (layers not provided, failure as defect, no record copy, walk ignoring data, no stack verdict in a defect, reply index unbounded, no fiber interrupt, others = 0, sync throw as defect, port calls not recorded, data reading in ordinary calls, symbol-key facts dropped, interrupt as empty, not-an-Effect check removed) → all KILLED. Survivors: none.
- Tree: 4f4100328878fc1aacedbf931604b77d4fdc2b7a (HEAD b0ea38d7, before this entry)
- Baseline-only: n/a (no full run; see above)
- Deviations: none new (1-3 accepted by the reviewer).
- Open / Next: as in the 05:45Z entry (T-P5-11 after T-P5-03b).

### 2026-11-30T06:10Z · wf9-rev-T-P5-03c · review → in-progress (changes requested, round 2)
- Reviewed: diff `8a458fad..b0ea38d7` (tests only, `packages/drt/test/effect.test.ts`, +108) and `main...tsl/T-P5-03c-effect-drt` at 7e5e00c2. `git diff --stat main...HEAD` → only the 3 touches + this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `effect.ts` / `tsrunner.ts` unchanged since round 1. F1-F4 each addressed as described in the 06:00Z entry (read, not trusted: the mutants below confirm).
- Acceptance re-run (reviewer, branch worktree):
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 37 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 339 passed (loadavg 21.95)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (530 tasks valid, stale-tracker warning by design on a branch)
  - full `pnpm check` not run (bounce before §9 step 5)
- Mutations (reviewer's own, new set N1-N17, 15 run, effect.test.ts as killer, source restored and `git diff` clean afterwards). KILLED 10: nested tagged error not copied (depth 0 only); plain objects never rebuilt; `$port` index +1; `.arg` index +1; threw-path `$arg` index +1; depth cap 0; stack check in a defect removed; builder name dropped from the not-effect message; Effect-run arg walk without `isData`; `_tag` dropped from the record copy. **Survivors 5:**
  - N8 `replies[Math.min(next, replies.length - 1)]` → `replies[Math.min(next, 1)]` (every script in the tests has at most 2 replies, so "in order" is pinned only for the first two)
  - N2 `asRecords` array branch never rebuilds (`changed` never set): a tagged error inside an array is not copied
  - N10 same for the `Map` branch
  - N11 same for the `Set` branch
  - N12 `effectLib = null` removed after a runtime load failure (accepted as an equivalent survivor: an ES module that throws on evaluation stays errored in the module cache, so the retry is not observable deterministically; no finding)
- Findings (tests only, `packages/drt/test/effect.test.ts`; each new test must kill its mutant):
  - [ ] F5 — stub replies "in order" are pinned only for two replies (N8). Add a script of at least 3 distinct replies (e.g. [1, 2, 3] and `count(3)` → 3, or record the replies seen) so the 3rd call's reply is observable.
  - [ ] F6 — the `asRecords` container branches (Array, Map, Set) are untested (N2, N10, N11): a tagged error inside an array, a Map value and a Set member of a success (or failure / die) value must come back as `{ ..., _tag }` with prototype `Object.prototype`, not an `Error`. E.g. `Effect.succeed([new NotFound({ id })])`, `Effect.succeed(new Map([["k", new NotFound({ id })]]))`, `Effect.succeed(new Set([new NotFound({ id })]))`.
- Deviations: 1-3 remain accepted (round 1); nothing new.
- Baseline-only: n/a (no full run on a bounce)
- Next: implementer adds F5/F6 tests, re-runs N2/N8/N10/N11 (each killed) plus the earlier mutation sets, sets `status: review`.

### 2026-11-30T06:05Z · wf9-impl-T-P5-03c · in-progress → review
- Did: review round 2 findings F5-F6 fixed, tests only (`packages/drt/test/effect.test.ts`, within touches; `effect.ts` / `tsrunner.ts` unchanged). 4 new tests (37 → 41) and new edge exports `taggedInArray`, `taggedInMap`, `taggedInSet`:
  - [x] F5: a script of 3 distinct replies [1, 2, 3]; `count(1..4)` returns [1, 2, 3, 3] (the 3rd call gets the 3rd reply, then repeat-last).
  - [x] F6: a `Data.TaggedError` inside an array (`[1, new NotFound({ id })]`), as a Map value and as a Set member of a success value each comes back as `{ id, _tag: "NotFound" }` with prototype `Object.prototype`, not an `Error`; the container stays an Array / Map / Set.
- Acceptance:
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 41 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 343 passed (loadavg 17.40)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`)
  - `node scripts/check-plan.mjs` → exit 0 (530 tasks valid; stale-tracker warning by design on a branch)
  - full `pnpm check` not re-run: the diff since the last full run is test-only in `packages/drt/test/effect.test.ts` (§7 does not require it; the reviewer's §9 step 5 run covers the final tree)
  - `git diff --stat main...HEAD` → only the 3 touches and this task file; no tracker change
- Mutations (scripted, effect.test.ts as the killer, source restored after each, `git status` clean of src changes afterwards): the reviewer's round-2 survivors N8, N2, N10, N11 → all KILLED (each by exactly 1 test); the round-1 set R1, R3-R7, R19-R22 and the earlier M1-M14 → all KILLED. Survivors: none (N12 accepted by the reviewer as equivalent, not re-run).
- Tree: 2deb4a757a811b7c08465797af466aba32f1819e (HEAD c4214106, before this entry)
- Baseline-only: n/a (no full run; see above)
- Deviations: none new (1-3 accepted by the reviewer).
- Open / Next: as in the 05:45Z entry (T-P5-11 after T-P5-03b).

### 2026-11-30T05:33Z · wf9-rev-T-P5-03c · review → done (approved, round 3)
- Reviewed: diff `48055198..c4214106` (tests only, `packages/drt/test/effect.test.ts`, +38: F5 3-reply script, F6 `taggedInArray` / `taggedInMap` / `taggedInSet`) and `main...tsl/T-P5-03c-effect-drt`. `git diff --stat main...HEAD` → only the 3 touches + this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `effect.ts` / `tsrunner.ts` unchanged since round 1. Deviations 1-3 remain accepted; nothing new.
- Acceptance re-run (reviewer, branch worktree, before the rebase):
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 41 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 343 passed (loadavg 7.01)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (530 tasks valid, stale-tracker warning by design on a branch)
- Mutations (reviewer's own, 10 run, effect.test.ts as killer, source restored, `git status` clean afterwards): KILLED 9: N8 `Math.min(next, 1)`; N2 / N10 / N11 container `changed` never set (Array / Map / Set); Map value not recursed; Set adds the original member; Array branch removed; Array copy keeps `v[i]`; `Math.min(next, 2)`. **Survivor 1 (accepted, nit):** Q4 a Map *key* not passed through `asRecords` (a tagged error used as a Map key; exotic, and a key copy loses identity anyway; no finding).
- Rebase: onto main 6144a499 (36 commits since base f9d07c1a; they touch `packages/drt/src/run.ts`, `packages/drt/test/{run,mutation}.test.ts`, `spec/components/011-effect-adapter.md`, none of this task's files); clean, no conflict. `pnpm install --offline --frozen-lockfile` → no dependency change.
- R4: the task lists no regenerated artifact; nothing to regenerate (steps 72/74/77 ok in the full run).
- Full run (once, rebased tree b6525c58c7597399fa3377628689697a8bfe265c, HEAD feae3bf3 before this entry): `pnpm check` → exit 0, `run-check: all steps passed`; ratchet: 11767 tests, 0 unexpected failure(s), 3 known failure(s) (evaluate-decision.differential); `80-drt-pr` ok (30.7 s). Load during the run up to ~80 (loadavg 76.62 73.07 55.55 at the end); no flakes.
- Baseline-only: yes
- Next: merge (ff-only) from the primary checkout; T-P5-11 after T-P5-03b.
- Main moved before the merge (ff-only refused): 5 plan(claim) commits 484e1f69..749e7e02 (task files and trackers only: T-P4-14, T-FLOW-29, T-P5-07, T-P0-53, T-P2-33; no code, no file of this task). Rebased onto 749e7e02 cleanly; re-ran what they can affect: `node scripts/check-plan.mjs` → exit 0 (531 tasks valid; warnings: the stale tracker by design, and a T-P2-33/T-P4-14 spec/README.md overlap that is not this task's). Full run not repeated (no code change since it).
