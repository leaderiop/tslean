---
id: T-P5-11
title: "Wire Effect functions into the DRT gate"
phase: P5
lane: drt
status: done
owner: wf107-impl-T-P5-11
claimed_at: 2026-12-17T08:45Z
size: M
priority: normal
depends_on: [T-P5-03c, T-P5-03b, T-P5-14, T-P5-18]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/test/effect-gate*.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/effect-gate*.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "spec/invariants.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-334
---

# T-P5-11 — Wire Effect functions into the DRT gate

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P5-03c](T-P5-03c-effect-drt.md), [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

`pnpm ts-lean drt --profile pr` runs every translated Effect function of the corpus: the harness calls it through `TsRunner.runEffect` (T-P5-03c) with generated port stubs, asks the oracle for the same function under the same stubs, and compares the Exit channel by channel (success A / typed failure E / defect), with the recorded port calls.

## Why

T-P5-03c delivered the runner half (run an Effect export with `Effect.runSyncExit`, bind ports from module Layers or stubs, encode the Exit as success / failure / defect / interrupt / empty, record port calls) but could not wire it into `run.ts`: every Effect computation is withheld with `TSL-E400` until the translator emits `TsLean.Lib.Effect` (T-P5-03b), so there is no oracle answer to compare with, and `run.ts` belonged to the in-flight T-P4-13. Without this task the DRT gate stays green on the Effect corpus only because the Effect functions are not run (review I8).

## Read first

- `packages/drt/src/effect.ts` (the `EffectCall` / `EffectOutcome` contract, the stub and layer semantics)
- `packages/drt/src/run.ts` (`DrtFunction`, `nodeCall`, `captureNode`)
- EL-COMP-011 §2 (the three channels), §5 (ports by key), §10 (the services record); EL-COMP-009 (the oracle answer forms)
- T-P5-03b's oracle encoding of `EffM R E A` (how an Effect function's answer and its `R` argument are serialized)

## Deliverables

- `DrtFunction` marks an Effect function (from its TSIR result type `pkg:effect/Effect#Effect`) and carries its services record (port keys and operation result types);
- the arbitrary samples stub replies per port operation from the operation's declared result type; the same stub reaches Node (`EffectServices.stubs`) and the oracle;
- `captureNode` (or an Effect sibling) encodes an `EffectOutcome`: `success` at `A`, `failure` at `E`, `defect` as the defect channel, `interrupt`/`empty` and the Effect runner causes as harness verdicts; port calls compared with the oracle's;
- a gate test with at least the corpus service-port fixtures.

## Instructions

1. Read T-P5-03b's oracle encoding of an Effect function first; if it has none for the services argument, stop and follow PROTOCOL §10.

## Acceptance criteria

- [x] `pnpm ts-lean drt --profile pr` runs the corpus Effect functions (the report lists them as run, not refused) and stays green
- [x] a mutation that swaps the failure and defect channels on either side is a divergence the gate reports
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A port the stubs do not bind is the runtime's own defect (`Service not found`), not a divergence of the function: bind every key of `R`.
- A tagged error crosses the worker as the record of its fields plus `_tag` (T-P5-03c); encode it at `E` like any record.

## Out of scope

- The runner itself (T-P5-03c). Asynchronous effects (refused by the adapter; `async-effect` is a runner verdict).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T04:40Z · wf9-impl-T-P5-03c · (new) → todo
- Did: filed from T-P5-03c (PROTOCOL §6 step 5): the runner half is delivered there; the run.ts wiring needs T-P5-03b's oracle encoding and run.ts was in T-P4-13's touches. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: none
- Next: eligible once T-P5-03c and T-P5-03b are `done`.

### 2026-12-17T08:46Z · wf103-impl-T-P5-11 · claimed → blocked
- Did: claimed (orchestrator wave 103, a new claim: no branch, worktree or earlier review of T-P5-11 existed, contrary to the prompt's "a reviewer requested changes"). Followed Instruction 1 before any edit: T-P5-03b has **no** oracle encoding of an Effect function, neither for the services argument `R` nor for its Exit answer. Evidence: `packages/translate/src/oracle.ts#codecOf` throws `Refused(EFFECT_NO_CODEC)` for every type that mentions Effect (`packages/translate/src/types.ts:157`, "an Effect value … has no tsl-value/0 codec: it is modelled as `TsLean.Lib.Effect.EffM`, not as a value"); EL-COMP-011 §10: "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one"; the T-P5-03b handoff lists the 8 emitted Effect computations as DRT `notRun` "no oracle". There is therefore no oracle answer to compare `TsRunner.runEffect` with, and the acceptance (corpus Effect functions run, a failure/defect swap reported) cannot be met inside this task's touches (`packages/drt/src/run.ts`, `compare.ts`, the gate test).
- Per Instruction 1 and PROTOCOL §10 (no improvised architecture): filed T-P5-14 (the Lean oracle answers an Effect function: the services record as an oracle input, the Exit on its three channels, the port calls; it also must decide two semantic gaps, scripted reply sequences vs a pure `R`, and the port-call log), added it to `depends_on` here and in T-P5-EXIT, status `blocked`.
- Unblocking condition: T-P5-14 `done`; then rebase/branch from `main` and implement the Deliverables against T-P5-14's request/answer forms.
- Acceptance: none run (no code change). `node scripts/check-plan.mjs --check-trackers` → see the plan commit.
- Deviations: the orchestrator asked for `status: review`; PROTOCOL §10 and the task's Instruction 1 win (protocol over prompt), so the status is `blocked`.
- Open: none beyond T-P5-14.

### 2026-12-17T18:05Z · wf107-impl-T-P5-11 · blocked → in-progress
- Unblocked: T-P5-14 is `done` (train wf105-train-2, `ef64e38d1`); its request/answer forms are EL-COMP-009 §7.6 (CCR-EL-332), `OracleEntry.effect` in `packages/translate/src/oracle.ts`.
- Touches amended (§6.3, plan commit on `main`): +`packages/drt/src/effect-gate.ts` (new: the Effect case: stub-reply sampling, the services script built from Node's port calls, the Effect capture and classification), `packages/drt/test/effect-gate*.test.ts` (replaces the single file name), +`packages/cli/src/pipeline/drt-corpus.ts` (the corpus entry carries `effect`; the gate's view runs it), +`packages/cli/src/commands/drt.ts` (the gate asks for that view), +`packages/cli/test/effect-gate*.test.ts` (the gate on the corpus Effect functions against the real `tsl-oracle`). None is held by an active task.
- Not taken, held by the claimed T-P5-18: `packages/cli/test/effect-oracle-drt.test.ts` (it pins that `corpusFunctions` lists an answered Effect entry as not run with `EFFECT_NOT_WIRED`) and `packages/drt/src/effect.ts`. §6.3(c), finish without them: the plain-call view of `corpusFunctions` (SMT replay through the differential probe, which cannot run an Effect) keeps that refusal; the DRT gate asks for the Effect view. `.reports/tsl/drt/pr.json` (D-14, held by T-P2-158) is not needed: the newly run Effect declarations are unpinned (`outsideDrift`), which does not fail the gate, and no module TSIR changes.
- Owner: wf107-impl-T-P5-11 (was wf103-impl-T-P5-11).

### 2026-12-17T21:40Z · wf107-impl-T-P5-11 · in-progress → review
- Branch `tsl/T-P5-11-effect-drt-gate-wiring` (worktree `/home/yopu/Project/Perso/tsl-T-P5-11`), commits `abc56ede0`, `a64ce7e2d`, `7762fd492` on `d96211de8`.
- Done: `packages/drt/src/effect-gate.ts` (new). `DrtFunction.effect` (channels and ports of `R`, from the corpus oracle entry's `effect`, T-P5-14) marks an Effect function. A case samples one reply per port operation (succeed at the op's `A`, fail at its `E`, die; never a value at a `never` channel; §7.6 Decision 1). Node runs through `TsRunner.runEffect` with one-reply stubs for every key of `R` and no layer. The oracle is then asked with a services script built from Node's port calls: every operation argument-checked, its rows exactly Node's calls, no default (§7.6 Decision 2). The run is compared channel by channel. `success` is captured at `A`, `failure` at `E`, `defect` untyped (an `Error` by the error rule). A channel mismatch is a divergence `<node>/<lean>` (`failure/defect`, `defect/failure`, `success/throw`, `unencodable/<ch>`, `timeout/<ch>`). The model's `unscripted` call of a declared op is the divergence `unscripted`. `interrupt`, `empty`, a runner cause, an `ok` answer to an Effect request, and an Effect answer to a plain request are harness. Port calls are encoded at the op's parameter types; one outside them is `unencodable`, and erased facts under them are violations. Further cause reasons (`others > 0`) are a violation. Timeouts re-run on fresh processes like a plain case. One blind spot is added to the report. `corpusFunctions(…, { effects: "run" })` is the gate's view (`ts-lean drt` takes it); the default plain-call view still refuses with `EFFECT_NOT_WIRED` (analyze/SMT replay).
- `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `139 functions, 27004 cases: agree 24109 (ok 22794, throw 1315), outside 2895, divergences 0, flaky 0, harness 0`, PASS. The 18 answered corpus Effect entries run, and the new declarations are only `unpinned` (pr.json not re-pinned: held by T-P2-158, D-14; `pinHolds` fails only on rises). Only `Directory.findUser` (class member) and the T-P5-18-refused `optionRow`/`resultRow` are not run.
- `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0.
- `npx vitest run packages/drt` → 20 files, 452 tests passed. `npx vitest run packages/cli` → 39 files, 899 passed (before the last run.ts change). After it: `npx vitest run packages/cli/test/effect-gate-corpus.test.ts packages/cli/test/drt-gate.test.ts packages/cli/test/drt.test.ts packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → 5 files, 88 passed. Load 30–80 throughout (`/proc/loadavg`); no flake seen.
- New tests: `packages/drt/test/effect-gate.test.ts` (15: fake model of `service-port#activate`; per-channel agreement; failure↔defect swap on the Lean side and on the Node side → confirmed divergences; argument check → `unscripted`; retries; capture and classify units). `packages/cli/test/effect-gate-corpus.test.ts` (6, the real `tsl-oracle`: every corpus Effect function runs green; `ts-lean drt` runs one; a proxy swapping `failure`/`defect` answers → `failure/defect` and `defect/failure` confirmed; a Node module swapping the channels of `checkout` → both confirmed; a proxy altering scripted argument lists → `unscripted` confirmed). Both are in SPAWNING_TESTS (`vitest.config.ts`, membership only).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` 750 tasks valid; `node scripts/check-plan.mjs --touches-diff T-P5-11` all inside touches (`vitest.config.ts`: SPAWNING_TESTS membership only).
- Implementer mutations, hand-applied, each restored (mutation → killing test):
  - channel mismatch read as agreement → effect-gate.test.ts "a swap … in the oracle's answer" / "… on the Node side";
  - unscripted → harness → "a port call the model makes with an argument list Node did not use";
  - unscripted undeclared-op check removed → "classifies channel by channel";
  - script given a default → "the compared script is argument-checked";
  - gate asks with the default script → "a port call the model makes …";
  - interrupt not harness → "an interruption, an empty cause and a runner cause";
  - `others > 0` not a violation → same;
  - erased port argument not a violation → same;
  - port argument outside its type accepted → same;
  - reply at a `never` channel admitted → "Node runs the replies as one-reply stubs";
  - fail replies sampled at `never` channels → "agrees with a faithful model";
  - two-reply stub sequence → "Node runs the replies as one-reply stubs";
  - success counted as throw → "agrees with a faithful model";
  - plain classify accepting Effect answers → "the plain comparator reads an Effect answer as a protocol mismatch";
  - `success` answer not parsed → "agrees with a faithful model";
  - hasInputs ignoring ports → "samples one reply per port operation";
  - case probe running Effect cases as plain calls → "agrees with a faithful model";
  - reported input dropping the replies → "… the reported input carrying the replies";
  - agreement reported as ok/throw → "classifies channel by channel";
  - codec/oracle outside disagreement accepted → same;
  - replies / scripted rows not judged outside → "a reply or a scripted argument list the model cannot tell apart";
  - Effect Node timeout not retried → "a Node run that times out is re-run";
  - port calls dropped on a capture failure → "a swap … on the Node side";
  - defect typed at `E` → "agrees with a faithful model";
  - success not typed at `A` → "captures each channel at its type" (survived first; test added in `7762fd492`, then killed);
  - model throw agreeing with a Node channel → swap tests;
  - stubs binding a layer → "agrees with a faithful model";
  - gate view refusing Effect entries / plain view running them / `ts-lean drt` taking the plain view → effect-gate-corpus.test.ts "the gate's view carries every answered Effect entry", "`ts-lean drt` takes the gate's view".
  All 31 killed.
- `pnpm check` exits 0: deferred to §9 step 5.
- Deviations:
  - (1) The default `corpusFunctions` view still refuses an Effect entry (`EFFECT_NOT_WIRED`, reworded to say only the DRT gate runs it), and the gate passes `{ effects: "run" }`. `packages/cli/test/effect-oracle-drt.test.ts` is held by T-P5-18 and pins that refusal; its describe text "until T-P5-11" is now stale, a note for T-P5-18.
  - (2) EL-COMP-009 §8 (divergence kinds) is held by T-P4-28 and was not edited; the new kinds (`<channel>/<channel>`, `unscripted`) follow §7.2/§7.6, and a spec note is needed later.
  - (3) `.reports/tsl/drt/pr.json` was not re-pinned; the Effect functions are `unpinned`.
- Hubs: none.

### 2026-12-17T19:20Z · wf107-rev-T-P5-11 · review → in-progress (changes requested)
- Reviewed `49cfc2b11` (base `d96211de8`; `main` at `088ce50d3` moved by one plan commit only). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P5-11` → all 9 paths inside its touches on `main`; the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only.
- Acceptance re-run (clean worktree, load 24–36):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `139 functions, 27004 cases: agree 24109 (ok 22794, throw 1315), outside 2895, divergences 0, flaky 0, harness 0`, PASS; the corpus Effect entries run (only `Directory.findUser` and the T-P5-18-refused rows not run). Ticked line 1 confirmed.
  - failure/defect swap: `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts` → 2 files, 21 passed (the real-oracle proxy swap and the Node-side swap both confirmed). Ticked line 2 confirmed.
  - `npx vitest run packages/drt` → 20 files, 452 passed; `npx vitest run packages/cli/test/drt.test.ts packages/cli/test/drt-gate.test.ts packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → 4 files, 82 passed.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 750 tasks valid.
- Reviewer mutations (independent; each restored; tests: the two new files): others>0 → >=0 KILLED; compared script built with no Node calls KILLED; failure channel captured untyped KILLED; `die` reply arm removed KILLED; agreement always `success` KILLED; refused-entry guard of the gate view removed SURVIVED (equivalent: a refused entry carries no `effect` and is not run anyway); `never`-channel reply check removed KILLED; row de-duplication removed KILLED; `success` / `failure` parse swapped KILLED; unencodable port argument skipped KILLED; Effect retry run as a plain case KILLED; **per-call erased-fact filter widened to every `$port` SURVIVED; port-call arity check removed SURVIVED; `asThrown` root rename removed SURVIVED**. 11/14 killed, 1 equivalent, 3 survivors.
- Findings (checklist):
  - [ ] **F1 (correctness, spurious harness).** `makeEffectCase` folds `codec.outside` of EVERY sampled reply into `c.outside`, and `effectChunk` / `openEffectProbe` pass `c.outside ?? scripts[i].outside` to `classifyEffect`, but the request the gate compares (`argumentCheckedScript`) carries only the replies of the operations Node called. When a reply the model cannot tell apart (a number-keyed map/set with two fractional keys) belongs to an operation Node did not call in that case, the oracle never sees it, answers the run, and `classifyEffect` returns `harness` ("the codec says the input is outside: nonIntegral, but the oracle answered success"): a red gate with no fault in the program. Reproduced with a throwaway unit probe (port op `get: (n: number) => Effect<Map<number, number>>`, reply `new Map([[0.5,1],[1.5,2]])`, no Node call, Lean `{"success"}` → `bucket: "harness"`). Not reached by today's corpus. Fix: judge a reply's `outside` where it is scripted (in `argumentCheckedScript`, for each emitted row's reply as well as its args), and keep `c.outside` to the arguments for the compared request; adjust the test "a reply or a scripted argument list the model cannot tell apart…" accordingly and add an end-to-end case (called op → `outside`, uncalled op → agreement).
  - [ ] **F2 (§7 implementer mutations: untested guard).** `captureEffect`'s arity check (`call.args.length !== op.params.length` → `unencodable`) has no killing test: removed, an extra argument of a port call is silently dropped from the compared script. Add a test (more and fewer arguments than declared).
  - [ ] **F3 (untested branches).** (a) The per-call erased-fact filter (`x.path === \`$port${i}\` || x.path.startsWith(\`$port${i}.\`)`) survives widening to every `$port` path: with two port calls (as `activate` makes) an erased fact of call 1 is then reported twice and judged for admission against call 0's argument. (b) `asThrown` (renaming `$<failure>`/`$<defect>` to `$<thrown>`) survives as identity: an admitted record-class instance on the failure channel would be reported as a violation. Add a test for each (two port calls each with an erased fact; an admitted class instance at `E`).
  - [ ] **F4 (scope, §6 step 5).** Deviation (2) says the new divergence kinds (`<channel>/<channel>`, `unscripted`, `timeout/<channel>`, `unencodable/<channel>`) "need a spec note later", but no follow-up is filed: file it (plan commit on `main`, depends on T-P4-28, which holds EL-COMP-009 §8) and cite its id here. Likewise record where the re-pin of the newly run Effect declarations in `.reports/tsl/drt/pr.json` is tracked (after T-P2-158), and the stale "until T-P5-11" describe text of `packages/cli/test/effect-oracle-drt.test.ts` as a note to T-P5-18.
- Deviations (1) (plain-call view keeps `EFFECT_NOT_WIRED`) and (4) (`SPAWNING_TESTS` membership) accepted: reproduced, consistent with T-P5-18 holding the pinning test.
- `pnpm check`: not run (bounce, §9 step 5 only when approving). baseline-only: n/a.

### 2026-12-17T19:50Z · wf107-impl-T-P5-11 · in-progress → review
- Fixes for the review of `49cfc2b11`, commit `4c21517be` (branch `tsl/T-P5-11-effect-drt-gate-wiring`, worktree `/home/yopu/Project/Perso/tsl-T-P5-11`); touches unchanged.
  - [x] **F1.** `makeEffectCase` no longer folds the replies' `outside` into `c.outside` (it judges the arguments only). `argumentCheckedScript` judges the reply of every operation that has a row (the replies the compared request carries), with the rows' argument lists; an operation Node did not call puts no reply in the request and is not judged. `effectChunk` / `openEffectProbe` (run.ts) are unchanged (`c.outside ?? script.outside`). Tests: the unit test is now "a scripted reply or argument list the model cannot tell apart is outside …; a reply of an operation Node did not call is never judged" (case `outside` null for an outside reply, non-null for an outside argument; script `outside` for an outside argument list, for an outside reply with a row, and null with no row), and a new end-to-end case through `openCaseProbe` (real Node `runEffect`, a module `sizeOf(go)` calling `P.get(1): Effect<Map<number, number>>` only when `go`, reply `Map{0.5:1, 1.5:2}`, the fake oracle declining any request that carries a `frac`): called → `{bucket: "outside", reason: "fail:input:nonIntegral"}`, not called → `{bucket: "agree", outcome: "success"}` (was `harness` before the fix: the reviewer's probe).
  - [x] **F2.** Test "a port call with more or fewer arguments than its operation declares leaves the declared types (unencodable), never silently trimmed" (2 and 0 arguments for `Database.findUser(id)`; 1 → `ran`).
  - [x] **F3.** (a) Test "an erased fact under a port-call argument is judged against that call only": two port calls, an erased `$port1.arg0` instance reported exactly once; and an admitted `User` instance at `$port1.arg0` (call 1's parameter is `User`, call 0's is a string) → no violation. (b) Test "an admitted class instance on the failure channel is read at the thrown position, typed at `E`": `E = User`, erased `$<failure>` instance of `User` → no violation; of `Box` → the violation `$<thrown>: an instance of Box …`.
  - [x] **F4.** Filed **T-P5-19** (plan commit `5cb6ddbc3` on `main`: EL-COMP-009 §8 states the Effect divergence kinds and verdicts; depends on T-P5-11, T-P5-18 (holds `spec/components/009-drt-encoding.md`), T-P4-28 and T-P4-29 (the pending §8.7 edit); T-P5-EXIT `depends_on` += T-P5-19). Deviation (2) is tracked there. The `.reports/tsl/drt/pr.json` re-pin of the newly run Effect declarations (deviation 3): no separate task is needed. `pr.json` is re-pinned whole, by a full `--profile pr` run, which pins every run declaration, and the next re-pinning task after this merge carries them: **T-P5-12** (depends on T-P5-11; its acceptance re-pins `pr.json`), or earlier T-P6-46 / T-P2-138 / T-P6-72 (each lists `pr.json`; T-P6-46 and T-P6-72 depend on T-P2-158, the current holder). Until then they are `unpinned`, which `pinHolds` does not fail. **Note to T-P5-18:** the describe text "until T-P5-11" in `packages/cli/test/effect-oracle-drt.test.ts` (held by T-P5-18) is stale after this task: the DRT gate's view (`corpusFunctions(…, { effects: "run" })`) runs answered Effect entries; only the plain-call view keeps `EFFECT_NOT_WIRED`.
- Implementer mutations for the fixes (hand-applied, each restored; test file `packages/drt/test/effect-gate.test.ts`):
  - reply judged with no row (`if (rows.length > 0)` → `if (true)`) → "a scripted reply or argument list …", "end to end: …" KILLED;
  - scripted reply not judged (→ `if (false)`) → same two KILLED;
  - port-call arity check removed → "a port call with more or fewer arguments …" KILLED;
  - per-call erased-fact filter widened to every `$port` path → "an erased fact under a port-call argument …" KILLED;
  - `asThrown` rename as identity → "an admitted class instance on the failure channel …" KILLED.
  5/5 killed. (An `!c.illTyped` guard on the reply judgement survived as equivalent, `codec.outside` of the placeholder `undef` is `null` at every type and `classifyEffect` answers `harness` for an ill-typed case before reading `outside`, so the guard was removed rather than kept untested.)
- Pre-review gate (load 22–34, `/proc/loadavg`):
  - `npx vitest run packages/drt` → 20 files, 456 passed;
  - `npx vitest run packages/cli` → 39 files, 899 passed;
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `139 functions, 27004 cases: agree 24109 (ok 22794, throw 1315), outside 2895, divergences 0, flaky 0, harness 0`, PASS (unchanged).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 750 tasks valid (24 warnings, none for T-P5-11); `node scripts/check-plan.mjs --touches-diff T-P5-11` → 9 changed paths, all inside its touches on `main`.
- `pnpm check` exits 0: deferred to §9 step 5. baseline-only: n/a (not run by the implementer).
- Hubs: none.

### 2026-12-17T20:15Z · wf107-rev-T-P5-11 · review → in-progress (changes requested, round 2)
- Reviewed `3b3d73921` (fixes `4c21517be`), rebased onto `main` `2ac497d72` (new commits: T-TRK-43 and plan commits only, no overlap with this task's paths; branch now `7bcce76fd`). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P5-11` → 9 changed paths, all inside its touches on `main`.
- F1–F4 of round 1: the fix is correct in substance (`makeEffectCase` judges the arguments only; `argumentCheckedScript` judges each scripted reply). F2, F3 tests present and killing; T-P5-19 filed (`5cb6ddbc3`), the pr.json re-pin and the T-P5-18 note recorded. Deviation (`!c.illTyped` guard removed as equivalent) accepted: reproduced reasoning (`classifyEffect` returns harness for an ill-typed case before reading `outside`).
- Acceptance re-run on the rebased tree (load 14–20): `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0, `139 functions, 27004 cases: agree 24109 (ok 22794, throw 1315), outside 2895, divergences 0, flaky 0, harness 0`, PASS; `--step 90-report-claims` → exit 0. `npx vitest run packages/drt` → 20 files, 456 passed; `npx vitest run packages/cli tests/vitest-projects.test.ts` → 40 files, 906 passed.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 751 tasks valid.
- Reviewer mutations (independent; each restored; tests: `npx vitest run packages/drt packages/cli/test/effect-gate-corpus.test.ts`):
  - B `makeEffectCase` `outside: null` (arguments not judged) → KILLED ("a scripted reply or argument list …");
  - C `openEffectProbe` drops the script's `outside` (`c.outside ?? outside` → `c.outside`) → KILLED ("end to end: …");
  - E arity check `!==` → `>` (too few arguments accepted) → KILLED ("a port call with more or fewer arguments …");
  - F reply judged only with 2+ rows → KILLED;
  - **D `effectChunk` (run.ts, the gate's own path) drops the script's `outside` (`c.outside ?? scripts[i]!.outside` → `c.outside`) → SURVIVED** (whole drt suite and the corpus test green);
  - **A scripted reply judged at the success type whatever its kind (`replyType(op, reply.k)` → `replyType(op, "succeed")`) → SURVIVED**;
  - G per-call erased filter `x.path === $port${i} || startsWith($port${i}.)` → `startsWith($port${i})` → SURVIVED (differs only from 11 port calls in one case: `$port1` vs `$port10`; nit, no change required).
  4/7 killed, 1 nit, 2 survivors.
- Findings (checklist):
  - [ ] **F5 (F1 not covered on the gate path).** The new end-to-end test runs through `openCaseProbe` (`openEffectProbe`); the DRT gate itself runs `effectChunk` (`runDrt`), whose `c.outside ?? scripts[i]!.outside` is now the only place a scripted reply's `outside` is judged in the gate. Mutation D (drop `scripts[i]!.outside`) survives: in the gate, a case whose called operation's reply is a number-keyed map with two fractional keys would then be `harness` ("the oracle declined the input … but the codec says it is inside", `classifyEffect` line ~349), a red gate with no fault. Add a `runDrt` test (the `probe-map.ts#sizeOf` fixture and the fake oracle are already there) that shows, through the chunk path, a called operation's outside reply → `outside` `fail:input:nonIntegral` (harness 0), and an uncalled one → agreement; show it kills D.
  - [ ] **F6 (reply judged at its channel's type: untested).** Mutation A survives: no test scripts a `fail` (or `die`) reply whose outside answer depends on being judged at `E` (resp. the defect type). Add a unit case to "a scripted reply or argument list …": an op with `failure` a number-keyed map (`success` e.g. a number), a sampled `fail` reply with two fractional keys and a row → `outside: nonIntegral`; show it kills A.
- `pnpm check`: not run (bounce; §9 step 5 only when approving). baseline-only: n/a.

### 2026-12-17T21:10Z · wf107-impl-T-P5-11 · in-progress → review
- Fixes for round 2 (review of `7bcce76fd`), commit `1966db2e1` (branch `tsl/T-P5-11-effect-drt-gate-wiring`, worktree `/home/yopu/Project/Perso/tsl-T-P5-11`); test file only (`packages/drt/test/effect-gate.test.ts`), touches unchanged.
  - [x] **F5.** New test "in the gate (runDrt, the chunk path): a called operation's reply the model cannot tell apart is outside, never harness; an uncalled one's agrees": `runDrt` on `probe-map.ts#sizeOf` (60 cases, faithful fake oracle). The expected counts come from the gate's own cases (`generateCases(f, functionSeed(SEED, f.key), 60, …)`): it asserts the sample holds both a called (`go`) and an uncalled (`!go`) case whose `P.get` reply has two fractional keys, then `harness` `[]`, divergences `[]`, `outside` = `{"fail:input:nonIntegral": <called count>}` exactly, `ok + throw` = 60 − called, verdict `pass`. The two helpers `sizeOfFn` / `MAP_T` are now shared by this test and the `openCaseProbe` end-to-end test. Writing it found a flaw in the test's fake oracle: it declined any request containing a `frac` (a fractional value, or one fractional key), which the codec rightly says is inside (`checkDistinct` declines two `frac` keys in one map only), so random replies gave harness. The fake oracle now declines exactly a map with two `frac` keys (`twoFracKeys`). No product code changed.
  - [x] **F6.** Added to "a scripted reply or argument list …": an op `P.get(n: number)` with success `number` and failure a number-keyed map; a `fail` reply `Map{0.5:1, 1.5:2}` with a row → `outside: nonIntegral`; the integral map → `null`; the case is not ill-typed.
  - Nit (per-call erased filter `startsWith($port${i})`): no change, per the review.
- Implementer mutations (hand-applied, each restored; `npx vitest run packages/drt/test/effect-gate.test.ts`):
  - D `effectChunk` `classifyEffect(fn, c, c.outside ?? scripts[i]!.outside, …)` → `classifyEffect(fn, c, c.outside, …)` → KILLED by "in the gate (runDrt, the chunk path) …" (1 failed, 19 passed);
  - A `argumentCheckedScript` `replyType(op, reply.k)` → `replyType(op, "succeed")` → KILLED by "a scripted reply or argument list …" (`expected null to be 'outside: nonIntegral'`);
  - C (re-check after the fake-oracle change) `openEffectProbe` `c.outside ?? outside` → `c.outside` → still KILLED by "end to end: …".
  3/3 killed.
- Pre-review gate (load 10–19, `/proc/loadavg`):
  - `npx vitest run packages/drt` → 20 files, 457 passed;
  - `npx vitest run packages/cli` → 39 files, 899 passed;
  - check-steps: none whose input this round changes (a test file only); `80-drt-pr` last run in round 1, unchanged product code.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 751 tasks valid (24 warnings, none for T-P5-11); `node scripts/check-plan.mjs --touches-diff T-P5-11` → 9 changed paths, all inside its touches on `main`.
- `pnpm check` exits 0: deferred to §9 step 5. baseline-only: n/a (not run by the implementer).
- Hubs: none.

### 2026-12-17T20:20Z · wf107-rev-T-P5-11 · review → review (approved (train))
- Reviewed `02a9c2749` (round-2 fixes `1966db2e1`, test file only), on `main` `2ac497d72` (no rebase needed: `main` has not moved). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P5-11` → 9 changed paths, all inside its touches on `main`; the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only (2 entries), so not §7 exception (b).
- F5 and F6 of round 2: fixed. The fake-oracle change (decline exactly a map with two `frac` keys, `twoFracKeys`) is accepted as a correction of the test double, not a weakening: it matches the codec's rule (`checkDistinct`: two fractional keys in one map/set; run.ts `outside` doc), the earlier `openCaseProbe` end-to-end test still sees its two-key reply declined, and the probes T1/T2 below show the new `runDrt` test depends on it. No product code changed in this round.
- Acceptance re-run (load 12–26, `/proc/loadavg`):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `139 functions, 27004 cases: agree 24109 (ok 22794, throw 1315), outside 2895, divergences 0, flaky 0, harness 0`, PASS. Line 1 confirmed.
  - failure/defect swap: `npx vitest run packages/cli tests/vitest-projects.test.ts` (includes `effect-gate-corpus.test.ts`) → 40 files, 906 passed; `npx vitest run packages/drt` → 20 files, 457 passed (includes `effect-gate.test.ts`, 20 tests). Line 2 confirmed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0.
- Reviewer mutations (independent; each applied by script, restored and checked with `git diff --quiet`; test `npx vitest run packages/drt/test/effect-gate.test.ts`):
  - D `effectChunk` drops `scripts[i]!.outside` → KILLED ("in the gate (runDrt, the chunk path) …");
  - A scripted reply judged at `replyType(op, "succeed")` → KILLED ("a scripted reply or argument list …");
  - T1 (test) fake oracle declines one `frac` key (`>= 2` → `>= 1`) → KILLED (runDrt test: spurious harness detected);
  - T2 (test) fake oracle never declines → KILLED (end-to-end and runDrt tests);
  - I1 `classifyEffect` "oracle declined but codec inside → harness" removed → KILLED ("classifies channel by channel");
  - I2 `classifyEffect` "codec outside but oracle answered → harness" removed → KILLED (same).
  6/6 killed, 0 survivors.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 751 tasks valid (25 warnings, none for T-P5-11).
- Pre-merge gate (§9 step 5, §9.1): the whole vitest suites of `packages/drt` and `packages/cli` (above), check-steps `80-drt-pr` and `90-report-claims` (above), and the cheap gate set: green. R4: the task lists no regenerated artifact; nothing to regenerate. Hubs: none.
- `pnpm check` exits 0: not run here (merge train §9.1 runs the full gate); baseline-only: n/a until the train's run.
- Verdict: approved (train). Status stays `review`.
- train: ready

### 2026-12-17T20:36+01:00 · wf107-train-1 · review → in-progress (changes requested: train red)
- Merge train wf107-train-1 (§9.1) boarded T-P5-18 (`71f06c20f`) then T-P5-11 (`ade92d092`) on `main` `2ac497d72`; the stack applied cleanly (T-P5-11 cherry-picked onto T-P5-18, top `62b9803d0`). R4: `gen-tsir-goldens --check` byte-identical, `gen-corpus-lean` no change.
- Full gate on the stack top: `pnpm check` → exit 1; the only failing step is `80-drt-pr` (every other step ok, no vitest failure).
- Bisect (targeted `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr`, load 48-50):
  - prefix `main + T-P5-18` (`71f06c20f`) → exit 0: 122 functions, 23604 cases, divergences 0, PASS.
  - prefix `main + T-P5-18 + T-P5-11` (`62b9803d0`) → exit 1, reproduced on a second run: 141 functions, 27404 cases, divergences 79, FAIL.
  - T-P5-11 alone on `main` passed this step in its review (139 functions, 0 divergences): the failure is the interaction with T-P5-18, which answers `optionRow`/`resultRow` on Effect channels; T-P5-11's gate now runs them.
- Failure (seed 1592606800):
  - `DIVERGENCE v:apps/workflow-effect-rows.ts#resultRow [success/success] confirmed, 79 case(s)`; minimal input `[{"int":"0"},{"rec":[]}]`: `success: $.failure: rec vs variant`
  - node: `success {"rec":[["_tag","Failure"],["failure",{"rec":[["_tag","NotFound"],["key",{"int":"0"}]]}]]}`
  - lean: `{"success":{"rec":[["_tag","Failure"],["failure",{"variant":["NotFound",{"rec":[["key",{"int":"0"}]]}]}]]}}`
  - replay: `pnpm ts-lean drt --profile pr --seed 1592606800 --cases 200 --only v:apps/workflow-effect-rows.ts#resultRow`
- Changes requested:
  - [ ] Rebase onto `main` once T-P5-18 has landed (or onto `tsl/T-P5-18-effect-option-result-channel`) and make `80-drt-pr` pass with both: the Node side of the Effect gate encodes the tagged error inside a `Result` failure payload as a plain record (`_tag` field) where the oracle encodes the declared variant. Encode the captured Effect success at its declared type (T-P5-18's `encodeEffectChannel`, nested payloads included), and add a test that fails on this `rec vs variant` mismatch.
  - [ ] Re-run the pre-merge gate (`80-drt-pr`, the `packages/drt` and `packages/cli` suites) on the rebased tree.
- The task leaves this train; T-P5-18 is not merged by it (its full gate was not green on its own prefix alone) and stays `train: ready` for the next train.

### 2026-12-17T20:22Z · wf107-impl-T-P5-11 · in-progress → review
- Fix for the train bounce (wf107-train-1, `5eb8c10be`). Branch `tsl/T-P5-11-effect-drt-gate-wiring` (worktree `/home/yopu/Project/Perso/tsl-T-P5-11`) **rebased onto `tsl/T-P5-18-effect-option-result-channel` (`b70d0eaf5`, itself on `main` `eda54e1e3`)**, as the train's changes-requested line allows: the fix uses T-P5-18's `encodeEffectChannel`, so T-P5-18 must merge first. Plan commit `8b9bfb308` on `main`: `depends_on` += T-P5-18 (`--check-trackers` exit 0). Fix commit `c7e60e6ee`. A train boards T-P5-18 then T-P5-11; T-P5-11's own commits are `b70d0eaf5..HEAD`.
- Cause: `captureEffect` encoded the Effect success (and failure) with `codec.encodeAt` at the declared type. For `resultRow` (`Effect<Result<number, LookupError>>`) the runner (T-P5-18) captures the `Result` as its tagged record, and `codec.encodeAt` at the `pkg:effect/Result#Result` lib type encoded the payload structurally, so the tagged error inside the failure came out as `{rec: [_tag, key]}` where the oracle answers the declared `LookupError` variant. Reproduced: `pnpm ts-lean drt --profile pr --seed 1592606800 --cases 200 --only v:apps/workflow-effect-rows.ts#resultRow` → 79 divergences `success: $.failure: rec vs variant`, FAIL.
- [x] Done: `captureNode` (run.ts) takes an optional value encoder (default `codec.encodeAt`; the arguments and post-state stay `codec.encodeAt`'s). `effect-gate.ts` adds `encodeChannelAt(codec)` (`encodeEffectChannel`, its `TslValueError` as `{ok: false, path, reason}`) and `captureEffect` passes it for the success and failure channels (a defect stays untyped). The same replay → `agree 137, outside 63, divergences 0`, PASS; `optionRow` → divergences 0, PASS.
- Tests (`c7e60e6ee`):
  - `packages/drt/test/effect-gate.test.ts` new "an Effect Result/Option on a channel is captured at its declared type, as the oracle answers it …": resultRow's types (`Result<number, LookupError>`, LookupError a `_tag` union), Node's `{_tag: "Failure", failure: {_tag: "NotFound", key: 0}}` → exactly the oracle's `{rec: [["_tag","Failure"],["failure",{variant:["NotFound",{rec:[["key",{int:"0"}]]}]}]]}`, and `classifyEffect` against that Lean answer → agree (the train's `rec vs variant` case); an undeclared tag → `unencodable`; `Success` payload at `A`; the failure channel at `E = Option<string>` (`Some` encodes; a `Result` record there → `unencodable`, what `thrown`).
  - `packages/cli/test/effect-gate-corpus.test.ts` (real `tsl-oracle`): "the gate's view …" now pins that `optionRow`/`resultRow` are run (refused null, an Effect success type), replacing the pre-T-P5-18 assertion that they are refused (it failed on the stack: the reason the train's step would also have gone red here); "every corpus Effect function runs …" asserts both rows agree on `ok > 0`.
- Implementer mutations (hand-applied, each restored and checked with `cmp`/`git diff --quiet`):
  - success captured with `codec.encodeAt` (no `channelAt`) → KILLED by the new unit test, and by effect-gate-corpus "every corpus Effect function runs …" (real oracle: resultRow divergences);
  - failure captured with `codec.encodeAt` → KILLED by the new unit test;
  - `captureNode` ignoring the encoder (`encodeValue` → `codec.encodeAt`) → KILLED (same unit test, and the corpus test);
  - `encodeChannelAt` rethrowing a non-`TslValueError` instead of `{ok:false}` → SURVIVED, equivalent on every input the gate reaches: it mirrors `codec.encodeAt`'s own fallback (value.ts), and a runner value is a structured clone (plain data, no accessors) that `bigintPaths` and the erased-fact walk read before the encoder, so a faulting read faults there first (tried a throwing getter: it faults in `bigintPaths`). Kept for parity with `encodeAt` (a `RangeError` from a value nested past the stack).
  3/3 non-equivalent killed.
- Pre-review gate (load 7–15, `/proc/loadavg`):
  - `npx vitest run packages/drt` → 22 files, 471 passed;
  - `npx vitest run packages/cli tests/vitest-projects.test.ts` → 40 files, 906 passed;
  - `npx vitest run packages/translate` (in `main...HEAD` through T-P5-18's commits) → 198 files, 3292 passed;
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `141 functions, 27404 cases: agree 24377 (ok 23062, throw 1315), outside 3027, divergences 0, flaky 0, harness 0`, PASS (the train's failing configuration: main + T-P5-18 + T-P5-11);
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0. (The steps rewrote `.reports/tsl/drt/pr.json` and `divergences.json` in the worktree; restored, not committed: pr.json is not in touches.)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 752 tasks valid. `node scripts/check-plan.mjs --touches-diff T-P5-11` lists T-P5-18's 8 paths (its commits are under this branch until it merges); `git diff --name-only tsl/T-P5-18-effect-option-result-channel...HEAD` → 9 paths, all inside T-P5-11's touches on `main` (`vitest.config.ts`: SPAWNING_TESTS membership only). After T-P5-18 merges, `--touches-diff` on the rebased branch is clean.
- `pnpm check` exits 0: deferred to §9 step 5 (the train). baseline-only: n/a.
- Deviation: the branch is stacked on T-P5-18's branch (not on `main`); if T-P5-18 changes before it merges, rebase T-P5-11's own commits (`git rebase --onto <new T-P5-18> b70d0eaf5`).
- Note to T-P5-18 (unchanged from round 1): its `packages/cli/test/effect-oracle-drt.test.ts` describe text "until T-P5-11" is stale.
- Hubs: none.

### 2026-12-17T20:32Z · wf107-rev-T-P5-11 · review → review (approved (train))
- Reviewed `f4f7335d8` (train-bounce fix `c7e60e6ee`), stacked on `tsl/T-P5-18-effect-option-result-channel` `b70d0eaf5` (T-P5-18's train-ready head, on `main` `eda54e1e3`). Tracker diff on the branch (`main...HEAD`): empty.
- Diff read: `captureNode` takes an optional value encoder (default `codec.encodeAt`, unchanged for every plain case; arguments and post-state stay `encodeAt`'s); `encodeChannelAt` wraps `encodeEffectChannel` with `encodeAt`'s own error mapping (checked against `packages/tsir/src/value.ts` `encodeAt`); `captureEffect` uses it for success and failure, the defect channel stays untyped. Matches the train's changes-requested line and the Pitfall (a tagged error is encoded at `E`, now through the Result payload's declared type).
- Deviations judged:
  - Stacked base (T-P5-18's branch, not `main`): accepted; the fix needs T-P5-18's `encodeEffectChannel`, `depends_on` += T-P5-18 is on `main` (`8b9bfb308`), and a train must board T-P5-18 first. Not rebased onto `main`: `main` moved from `eda54e1e3` only by that plan commit (this task file's `depends_on`, already identical on the branch, and `.plan/TRACKER.md`); `git merge-tree --write-tree --name-only main HEAD` → clean; no code or generator input changed, so the gate below holds for the rebased tree. A rebase would rewrite T-P5-18's commits inside this branch.
  - `--touches-diff T-P5-11` against `main` lists only T-P5-18's paths (12 errors, each a T-P5-18 path); `git diff --name-only tsl/T-P5-18-effect-option-result-channel...HEAD` → 9 paths, all inside T-P5-11's touches; `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only (2 entries). Accepted.
  - Report files restored, not committed: confirmed (`git status` clean after each step; I restored them myself after the replay).
  - Corpus test assertion replaced (`optionRow`/`resultRow` now run and agree): accepted, it follows T-P5-18.
- Acceptance re-run (load 8–13, `/proc/loadavg`):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `141 functions, 27404 cases: agree 24377 (ok 23062, throw 1315), outside the model 3027, divergences 0, flaky 0, harness 0`, PASS (main + T-P5-18 + T-P5-11, the train's failing configuration). Line 1 confirmed.
  - The train's replay `pnpm ts-lean drt --profile pr --seed 1592606800 --cases 200 --only v:apps/workflow-effect-rows.ts#resultRow` → `agree 137, outside 63, divergences 0, harness 0`, PASS (was 79 divergences).
  - failure/defect swap: `npx vitest run packages/drt` → 22 files, 471 passed; `npx vitest run packages/cli tests/vitest-projects.test.ts` → 40 files, 906 passed (includes `effect-gate-corpus.test.ts`, real `tsl-oracle`). Line 2 confirmed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0.
- Reviewer mutations (independent; applied by script, restored, `git diff --quiet` checked):
  - R1 `encodeChannelAt` swallows a `TslValueError` as `{ok: true, undef}` → KILLED (effect-gate.test.ts: "an Effect Result/Option on a channel …", "captures each channel at its type …", "a swap … on the Node side");
  - R2 `captureNode` uses the encoder only on the return path (`thrown ? codec.encodeAt : encodeValue`) → KILLED ("an Effect Result/Option on a channel …");
  - R10 `encodeChannelAt` delegates to `codec.encodeAt` → KILLED (same);
  - R9 success captured without `channelAt` → KILLED by the real-oracle `effect-gate-corpus.test.ts` "every corpus Effect function runs … the report is green";
  - R8 `encodeChannelAt` rethrows a non-`TslValueError` → SURVIVED (the implementer's recorded survivor). Nit, no change required: the branch mirrors `codec.encodeAt`'s own fallback and the code is correct as written; only a pathologically deep value (past `bigintPaths`' depth cap 64) could reach it.
  4/5 killed, 1 nit survivor.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 752 tasks valid (24 warnings).
- Pre-merge gate (§9 step 5, §9.1): `packages/drt` and `packages/cli` suites, check-steps `80-drt-pr` and `90-report-claims`, cheap gates: green. (`packages/translate` and the Lean files in this branch's range are T-P5-18's, gated by its own review.) R4: the task lists no regenerated artifact. Hubs: none.
- `pnpm check` exits 0: not run here (the merge train §9.1 runs the full gate); baseline-only: n/a until the train's run. The train must board T-P5-18 before T-P5-11.
- Verdict: approved (train). Status stays `review`.
- train: ready

### 2026-12-17T21:15Z · wf107-train-2 · review → in-progress (changes requested: train red)
- Merge train wf107-train-2 (§9.1) boarded T-P5-18 (`b70d0eaf5`) then T-P5-11 (`2b15e4199`) on `main` `8b9bfb308`; the stack applied cleanly by cherry-pick (T-P5-18 top `bf94b7c25`, T-P5-11 top `071ee46e8`). R4: `gen-tsir-goldens --check` 53 byte-identical, `gen-corpus-lean --check` 157 byte-identical.
- Full gate on the stack top (load 20 at start, 6-15 during): `pnpm check` → exit 1; vitest ratchet: 17244 tests, 4 unexpected failures, 3 known failures (the baseline `evaluate-decision.differential` three); every check-step otherwise ok.
- Bisect (targeted `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts packages/tsir/test/spread-calls.test.ts`, load 5.5):
  - prefix `main + T-P5-18` (`bf94b7c25`) → 3 files, 46 tests passed.
  - prefix `main + T-P5-18 + T-P5-11` (`071ee46e8`) → 3 files failed, 4 tests failed. Every offending path is this task's.
- Failures:
  - `tests/t-p5-08-adapter-boundary.test.ts` "the adapter modules exist, and the import scan sees each adapter module's known importers": importers of `packages/drt/src/effect.ts` are now `[packages/drt/src/effect-gate.ts, packages/drt/src/tsrunner.ts]`, the test expects only `tsrunner.ts`.
  - same file, "only the closed list of core seams reaches Effect": `packages/drt/src/effect-gate.ts` and `packages/drt/src/run.ts` reach Effect and are not in the closed list `EFFECT_SEAMS` (18 seams, BEH-EL-025/INV-EL-021).
  - `tests/test-tree-purity.test.ts` "no test-side file writes a repository-relative path": `packages/cli/test/effect-gate-corpus.test.ts:102-103` and `packages/drt/test/effect-gate.test.ts:159-160` (`mkdirSync(join(REPO, ".tmp"))`, `mkdtempSync(join(REPO, ".tmp", ...))`).
  - `packages/tsir/test/spread-calls.test.ts` (T-CHK-16, C09.14): unlisted spreads `packages/drt/src/effect-gate.ts:100 fc.constantFrom(...DEFECTS)`, `:101 fc.oneof(...arms)`, `:107 fc.tuple(...effect.ports.map(...))` and `fc.tuple(...port.ops.map(...))`.
- Changes requested:
  - [ ] Add `packages/drt/src/effect-gate.ts` and `packages/drt/src/run.ts` to the INV-EL-021 closed seam set (spec and `EFFECT_SEAMS`, a §6.3 touches amendment for `tests/t-p5-08-adapter-boundary.test.ts` and the spec docs, with a CCR if the spec changes), or route the gate's Effect use through an existing seam.
  - [ ] Make the two test files write under the OS temp dir (`os.tmpdir()`), not a repository-relative path.
  - [ ] List the bounded spreads of `effect-gate.ts` in `spread-calls.test.ts`'s `BOUNDED` (touches amendment), or remove the spreads.
  - [ ] Re-run the pre-merge gate, including these three test files, on the tree rebased onto `main` (T-P5-18 must land first or stay stacked).
- The task leaves this train. T-P5-18 is not merged by this train (its full gate was not green on its own prefix alone) and stays `train: ready` for the next train.

### 2026-12-17T21:50Z · wf107-impl-T-P5-11 · in-progress → review (train wf107-train-2 findings fixed)
- Plan commit on `main` (under the §5 lock, primary checkout): `819ae4d1d` `plan(amend): T-P5-11 touches +tests/t-p5-08-adapter-boundary.test.ts +packages/tsir/test/spread-calls.test.ts +spec/invariants.md +spec/behaviors/007-p5-library-adapters.md +spec/traceability.md +spec/README.md, ccr CCR-EL-334`; no active task held any of them (T-P5-18 holds `spec/README.md`, the §8 append-only Change History cell, exempt); `--check-trackers` exit 0. CCR-EL-334 = max(register 333, reserved 333) + 1. The branch task file's front matter now equals `main`'s (status aside). Estimate miss: no (no `src` file added).
- Rebased this task's 17 commits (`git rebase --onto bf785df16 b70d0eaf5`) onto T-P5-18's current tip `bf785df16` (T-P5-18 rebased onto `main` `8b9bfb308`; `git diff b70d0eaf5 bf785df16 -- . ':!.plan'` is empty, so only plan files moved). No conflict. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. A train must still board T-P5-18 first.
- Changes requested (train wf107-train-2):
  - [x] INV-EL-021: `packages/drt/src/effect-gate.ts` (wholly Effect-specific: port-reply sampling, channel capture, classification) joins the adapter's closed set of modules (`EFFECT_ADAPTER_MODULES`; BEH-EL-025 requirement 2; INV-EL-021 Source; traceability BEH-EL-025 row), and `packages/drt/src/run.ts` (imports the gate's Effect bindings) joins the closed list of core seams (`EFFECT_SEAMS`, BEH-EL-025 requirement 3, INV-EL-021, traceability), nineteen seams. The importer check now pins `drt/src/effect.ts` ← `[effect-gate.ts, tsrunner.ts]` and `drt/src/effect-gate.ts` ← `[run.ts]`. CCR-EL-334 entries: `spec/README.md` 1.336, `spec/invariants.md` 1.16, EL-BEH-007 1.1, `spec/traceability.md` 1.11.
  - [x] Test-tree purity: `packages/drt/test/effect-gate.test.ts` and `packages/cli/test/effect-gate-corpus.test.ts` make their scratch dir with `mkdtempSync(join(tmpdir(), …))` and link the repository's `effect` package (resolved with `createRequire(join(REPO, "package.json")).resolve("effect/package.json")`) as `<dir>/node_modules/effect`, so the swapped modules, the runner's `require.resolve("effect")` and the corpus fixture load one runtime. No write names a repository path. (Note, not fixed, outside touches: `packages/drt/test/effect.test.ts:17-18`, T-P5-03c's, still writes under `<root>/.tmp` through a variable named `root` that the static tripwire does not know; harmless (`.tmp` is not a walked tree) but the same pattern.)
  - [x] Spreads: the four bounded spreads of `effect-gate.ts` are listed in `spread-calls.test.ts` `BOUNDED` with their bound (`fc.constantFrom(...DEFECTS)` a 2-entry constant table; `fc.oneof(...arms)` at most 3 arms; `fc.tuple(...effect.ports.map(` and `fc.tuple(...port.ops.map(` the ports of one function's `R` / the operations of one service interface).
  - [x] Pre-merge-gate inputs re-run on the rebased tree (below).
- Commands and results (load 9–29 1-min; `cat /proc/loadavg` before each):
  - `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts packages/tsir/test/spread-calls.test.ts` → 3 files, 46 passed (were 4 failed on the train).
  - With `TMPDIR` outside the repository (the scratchpad dir): `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts tests/test-tree-purity.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/tsir/test/spread-calls.test.ts` → 5 files, 73 passed; the temp dir is empty afterwards (cleaned).
  - Pre-review gate: `npx vitest run packages/drt` → 22 files, 471 passed; `npx vitest run packages/cli tests/vitest-projects.test.ts` → 40 files, 906 passed; `npx vitest run packages/tsir` → 33 files, 2079 passed; `npx vitest run packages/translate` (T-P5-18's, in the stacked range) → 198 files, 3292 passed; `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts` → 2 files, 37 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0 (`all steps passed`); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0. `git status` clean afterwards (no report file dirtied).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 752 tasks valid (25 warnings), exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`326 registered, 326 cited, coverage OK`).
  - `node scripts/check-plan.mjs --touches-diff T-P5-11` → 11 errors, each a T-P5-18 path of the stacked range (`spec/README.md` no longer among them); `git diff --name-only bf785df16...HEAD` → 14 paths, all inside T-P5-11's touches on `main` (`vitest.config.ts`: `SPAWNING_TESTS` hunk only).
- Implementer mutations (applied by script, restored, `git diff` checked):
  - drop the `node_modules/effect` link in `effect-gate.test.ts`'s scratch dir (TMPDIR outside the repo) → 4 tests of `packages/drt/test/effect-gate.test.ts` fail (the swapped/slow/map modules cannot load `effect`): KILLED;
  - remove `packages/drt/src/run.ts` from `EFFECT_SEAMS` → "only the closed list of core seams reaches Effect" fails: KILLED;
  - remove `packages/drt/src/effect-gate.ts` from `EFFECT_ADAPTER_MODULES` → same test fails: KILLED;
  - remove the `fc.oneof(...arms)` `BOUNDED` entry → spread-calls "every call that still spreads an array is listed as bounded" fails: KILLED;
  - remove the `fc.tuple(...effect.ports.map(` entry → same: KILLED.
  5/5 killed.
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train (§7; no exception (a)/(b): the `vitest.config.ts` change is `SPAWNING_TESTS` membership only). baseline-only: n/a. Hubs: none.

### 2026-12-17T22:10Z · wf107-rev-T-P5-11 · review → in-progress (changes requested, round 4)
- Reviewed `416f20d78`, rebased onto `main` `819ae4d1d` (`git rebase main`, 24 commits, no conflict; `git diff 416f20d78 HEAD` empty, so the tree is the reviewed one). The T-P5-18 range is unchanged (`git diff bf785df16 <rebased T-P5-18 top> -- . ':!.plan'` empty); a train must still board T-P5-18 first. Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P5-11` → only T-P5-18's 11 stacked paths; `git diff --name-only <rebased T-P5-18 top> HEAD` → 15 paths, all inside T-P5-11's touches on `main` (`vitest.config.ts`: `SPAWNING_TESTS` hunk only).
- Train wf107-train-2 findings: all three fixed as described (load 9–12).
  - `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts packages/tsir/test/spread-calls.test.ts packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts tests/vitest-projects.test.ts` → 6 files, 80 passed.
  - With `TMPDIR` outside the repository: `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts` → 2 files, 27 passed; the temp dir holds no leftover scratch dir.
  - `npx vitest run packages/drt` → 22 files, 471 passed; `npx vitest run packages/tsir` → 33 files, 2079 passed; `npx vitest run packages/cli` → 39 files, 899 passed.
  - `node spec/scripts/check-registries.mjs` / `check-links.mjs` / `check-ccr.mjs` → OK (`326 registered, 326 cited`); `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 752 tasks valid.
- Reviewer mutations (independent, applied by script, restored, `git status` clean):
  - drop the `fc.constantFrom(...DEFECTS)` `BOUNDED` entry → spread-calls KILLED;
  - drop the `fc.tuple(...port.ops.map(` entry → KILLED;
  - `effect-gate.test.ts` scratch dir back under `REPO/.tmp` → test-tree-purity KILLED;
  - `packages/drt/src/compare.ts` imports `./effect-gate.ts` (an importer outside the seams) → boundary test KILLED (2 tests);
  - drop the `node_modules/effect` link in `effect-gate-corpus.test.ts` → SURVIVED with `TMPDIR=$PWD/.tmp` (inside the repository Node finds `effect` by walking up), KILLED with `TMPDIR` outside it ("a swap … on the Node side"). Equivalent under a repository `TMPDIR`; no change needed.
  4/5 killed, 1 equivalent on that environment.
- Changes requested:
  - [ ] F1 (spec, stale normative text in a file this task now holds): `spec/behaviors/007-p5-library-adapters.md` BEH-EL-027, lines 207–220, still says "Two parts of this behavior are not kept today, and the P5 exit waits on both … The DRT gate does not yet run an Effect function: an Effect value has no `tsl-value/0` codec (`EFFECT_NO_CODEC`, …), so `ts-lean drt` lists every Effect declaration as not run with that reason (BEH-EL-021) … T-P5-14 gives the oracle an answer for an Effect function and T-P5-11 wires it into the gate." After this merge that is false: `ts-lean drt` runs the answered corpus Effect functions through `effect-gate.ts` and compares them channel by channel (acceptance line 1). Rewrite the paragraph so only the sequential-only gap (T-P5-17) remains "not kept today" ("One part …"), and state what the DRT gate now does for an Effect function (one sampled reply per port operation, Node through `TsRunner.runEffect`, the oracle's EL-COMP-009 §7.6 answer under the argument-checked services script, the run compared on its success / failure / defect channels) and what it still does not run (a class member such as `Directory.findUser`; an Effect `Option`/`Result` inside another value on a channel or on a port operation's channel, `EFFECT_DATA_NO_CODEC`). Cite CCR-EL-334 in the EL-BEH-007 1.1 Change History entry and the `spec/README.md` 1.336 entry (amend both entries; no new revision needed). Re-run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
  - [ ] F2 (filing, §6 step 5): the gap you noted, `packages/drt/test/effect.test.ts:17-18` (T-P5-03c) writing under `<root>/.tmp` unseen by `tests/test-tree-purity.test.ts` because its root variable is named `root`, is missing work: file it as a task (plan commit on `main` under the lock), or record why it needs none. It is outside this task's touches; do not fix it here.
- Not a finding: the rest of the fix (seam and adapter-module sets in the boundary test, BEH-EL-025, INV-EL-021 and the traceability row agree; the four `BOUNDED` entries and their bounds; scratch dirs under `tmpdir()`).
- Next review: steps 1–4 on the new diff, F1's spec gates, then the pre-merge gate on the rebased tree.

### 2026-12-17T22:50Z · wf108-impl-T-P5-11 · in-progress → review (round 4 findings fixed)
- Rebased onto `main` after T-P5-18 merged (train wf107-train-3, `1cbbdde0d`): `git rebase --onto main 44c197152` (the branch's stacked T-P5-18 tip; `git diff 44c197152 main` touched only T-P5-18's task file and `.plan/TRACKER.md`), 19 commits, no conflict; then onto `main` `6a3f465aa` (the filing below). The branch is no longer stacked: `git log main..HEAD` holds only T-P5-11's commits. `node scripts/check-plan.mjs --touches-diff T-P5-11` → `15 changed path(s), all inside its touches on main` (exit 0; `vitest.config.ts`: `SPAWNING_TESTS` hunk only). Tracker diff on the branch: empty. Front matter equals `main`'s (status aside; owner left as `main` has it, this agent is wf108-impl-T-P5-11).
- The orchestrator's prompt restated the train findings (wf107-train-1 `resultRow` `rec vs variant`, wf107-train-2 four vitest failures): both were already fixed in rounds 3–4 (entries above) and are re-verified below on the rebased tree; the side that was wrong in train 1 is Node's capture (the oracle's declared-variant encoding is EL-COMP-009 §7.6's), fixed with `encodeEffectChannel`.
- Changes requested (wf107-rev-T-P5-11, round 4):
  - [x] F1: `spec/behaviors/007-p5-library-adapters.md` BEH-EL-027: "Two parts … not kept today" → "One part … not kept today" (the sequential-only statement, T-P5-17); a new paragraph states what the DRT gate does for an Effect function the oracle answers (arguments and one sampled reply per port operation from its declared channels; Node through `TsRunner.runEffect` with those replies as stubs, port calls recorded; the oracle's EL-COMP-009 §7.6 answer under the services script with every operation argument-checked, rows exactly Node's calls; compared on the success, typed failure and defect channels, a cross-channel pair a divergence, EL-COMP-011 §2) and what it still does not run (a class member on its own, e.g. `Directory.findUser`; an Effect `Option`/`Result` inside another value on a channel or on a port operation's channel, `EFFECT_DATA_NO_CODEC`), listed as not run with its reason (BEH-EL-021). The CCR-EL-334 entries of EL-BEH-007 1.1 and `spec/README.md` 1.336 amended to say so (no new revision). Facts checked against `packages/drt/src/effect-gate.ts` (header), `packages/drt/src/run.ts:1222` (class member not run), `packages/translate/src/oracle.ts:161` (`EFFECT_DATA_NO_CODEC`), `packages/cli/test/effect-gate-corpus.test.ts:151` (notRun = `[Directory.findUser]`). Commit `fa7f0c2a6`.
  - [x] F2: filed **T-P5-20** (plan commit `6a3f465aa` on `main`, under the §5 lock, `--check-trackers` exit 0): `packages/drt/test/effect.test.ts` scratch under `os.tmpdir()` with a linked `effect`, and `tests/test-tree-purity.test.ts` recognising a repository-root variable by its value, not by the names `REPO`/`REPO_ROOT`; T-P5-EXIT `depends_on` += T-P5-20. Not fixed here (outside touches). It notes T-TRK-15 also lists `tests/test-tree-purity.test.ts`.
- Commands and results (load 9–12 1-min, `cat /proc/loadavg` before each run):
  - `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts packages/tsir/test/spread-calls.test.ts tests/vitest-projects.test.ts packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts` → 6 files, 80 passed (the train-2 failing files).
  - `TMPDIR=<scratchpad dir outside the repository> npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts` → 2 files, 27 passed; no scratch dir left behind.
  - Pre-review gate: `npx vitest run packages/drt` → 22 files, 471 passed; `npx vitest run packages/cli` → 39 files, 899 passed; `npx vitest run packages/tsir` → 33 files, 2079 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0 (`run-check: all steps passed`, 27404 cases); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0.
  - Train 1's replay `pnpm ts-lean drt --profile pr --seed 1592606800 --cases 200 --only v:apps/workflow-effect-rows.ts#resultRow` → `agree 137, outside the model 63, divergences 0, flaky 0, harness 0`, PASS. Report files it rewrote restored (`git status` clean).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 753 tasks valid (24 warnings, one the §8 append-only `spec/README.md` overlap with T-P6-72); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`326 registered, 326 cited, coverage OK`).
- Implementer mutations: none new (F1 is spec prose, F2 a filing; no guard, branch or fallback changed). Earlier rounds' mutations stand.
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train. baseline-only: n/a. Hubs: none (`spec/README.md` is the §8 append-only Change History cell: `git merge-tree --write-tree --name-only` against T-P6-72's branch to be checked by the train if it lands first).

### 2026-12-17T23:05Z · wf108-rev-T-P5-11 · review → review (approved (train))
- Reviewed `4161d5fcb`, rebased onto `main` `9cb7e7c66` (`git rebase main`, 21 commits, no conflict; `main` had moved by three plan commits only: the T-P6-44 claim and amend, the T-P5-21 filing). Top `641032ea5` before this entry. Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P5-11` → `15 changed path(s), all inside its touches on main` (`vitest.config.ts`: `SPAWNING_TESTS` membership only, two entries; no §7 exception (a)/(b)). Not an exit task, priority `normal`: the merge train applies (no solo run).
- Step 1 (diff): since round 4 (`4b5bd88b3`) the only non-plan change is spec prose (`spec/behaviors/007-p5-library-adapters.md` BEH-EL-027, `spec/README.md` 1.336). F1 fixed: BEH-EL-027 now keeps one "not kept today" part (T-P5-17) and states what the gate runs for an Effect function and what it does not (class member, `EFFECT_DATA_NO_CODEC`), checked against `effect-gate.ts` and the 80-drt-pr not-run list (only `Directory.findUser`). F2 fixed: T-P5-20 is on `main` (`6a3f465aa`) and in T-P5-EXIT `depends_on`. Code re-read (`effect-gate.ts`, the `compare.ts`, `drt-corpus.ts`, `drt.ts` hunks) against Deliverables and Pitfalls (every key of `R` bound by a stub; a tagged error at `E` through `encodeEffectChannel`): no finding. Note, not a finding: T-P5-21 (filed by T-P6-72) lists `packages/cli/src/pipeline/drt-corpus.ts`, which this task holds; it is `todo` and depends on T-P6-72, so it starts after this merge.
- Step 2 (acceptance, load 7.6–13):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0: `141 functions, 27404 cases: agree 24377 (ok 23062, throw 1315), outside the model 3027, divergences 0, flaky 0, harness 0`, PASS; the only Effect declaration not run is `class-service-port.ts#Directory.findUser` (class member). `git status` clean afterwards. Line 1 confirmed.
  - `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts packages/tsir/test/spread-calls.test.ts tests/vitest-projects.test.ts` → 6 files, 80 passed (the Lean-side and Node-side failure/defect swaps confirmed divergences). Line 2 confirmed.
- Step 3 (independent mutations, applied by script, each restored, `git status` clean; killing run `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/effect-gate-corpus.test.ts`):
  - `argumentCheckedScript` row dedupe removed → "the compared script is argument-checked …" KILLED;
  - the `die` reply arm sampled only when no other arm exists → 5 tests (swap tests) KILLED;
  - `onChannel` keeps the plain kind (no `<channel>/<channel>` rename) → "classifies channel by channel" KILLED;
  - `wireReply` payload field names of `fail`/`die` swapped → 10 tests KILLED;
  - `parseLeanLine` reads `failure` as `defect` → 10 tests KILLED;
  - `unscripted` declared-operation check weakened (`&&` → `||`) → "classifies channel by channel" KILLED;
  - test mutant: the Node-side swapped module re-exports the unswapped `activate` → "a swap … on the Node side is a confirmed divergence" KILLED (the test is not vacuous);
  - `captureEffect` skips a recorded call of an unbound operation (`o < 0` → `continue`) → SURVIVED, equivalent: `stubOf` (`packages/drt/src/effect.ts:250`) records only calls of the operations `effectCall` binds, which are exactly `fn.effect.ports`' (an unbound operation is a runtime defect, never a recorded call);
  - the failure channel compared untyped (`throws: "opaque"` for `E`) → SURVIVED, equivalent on reachable inputs: both sides are already encoded at `E` (Node by `encodeChannelAt`, unencodable otherwise; Lean by the oracle), so the type-guided rules that differ (undeclared field or tag, an optional field `undefined` on the Lean side only, which the Lean encoder never emits) cannot fire;
  - `makeEffectCase` drops the reply `inhabits` check → SURVIVED, equivalent: a generator-defect guard (replies come from `arbitraryFor` at the channel's own type), the same role as `makeCase`'s argument check.
  7 killed, 3 equivalent survivors.
- Step 4 / pre-merge gate on the rebased tree (load 13–20, one command at a time): `npx vitest run packages/drt` → 22 files, 471 passed; `npx vitest run packages/cli` → 39 files, 899 passed; `npx vitest run packages/tsir` → 33 files, 2079 passed; `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts tests/vitest-projects.test.ts` → 3 files, 44 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0 (above); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → exit 0; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 754 tasks valid, exit 0 (warnings: the §8 append-only `spec/README.md` overlap with T-P6-44 and T-P6-72, a stale tracker on the branch by design); `node spec/scripts/check-registries.mjs` / `check-links.mjs` / `check-ccr.mjs` → exit 0 (`326 registered, 326 cited, coverage OK`). No flake seen.
- R4: the task lists no regenerated artifact (no TSIR golden, Lean corpus or digest change); nothing to regenerate. Hubs: none (`spec/README.md` is the §8 append-only Change History cell; the train resolves an append-only stop).
- Deviations judged: the owner field left at `wf107-impl-T-P5-11` as on `main` (accepted; the handoff names the agent); `.reports/tsl/drt/pr.json` not re-pinned (accepted: held by T-P6-72, D-14; the run Effect functions are `unpinned`, which the gate does not fail); no new implementer mutations for prose and a filing (accepted).
- `pnpm check` exits 0: not run by the reviewer (merge train, §9.1); the train's full gate ticks it. baseline-only: n/a (train).
- Verdict: approved (train).
- train: ready

### 2026-12-18T02:50Z · wf108-train-1 · review → done
- Merge train wf108-train-1 (PROTOCOL §9.1), carrying T-P5-11 then T-P6-72; boarded at main d054fa4d1. T-P5-11 cherry-picked onto main with no conflict (position 1 of the stack).
- R4 on the stack top: `gen-tsir-goldens.mjs` → 53 goldens, no change; `gen-corpus-lean.mjs` → 158 files, no change; `pnpm ts-lean verify --gate --report … --digest …` → verdict pass (TSL-C3 271/335, 80.90 %), digest unchanged. No regeneration commit.
- full gate: train wf108-train-1, `pnpm check` on the stack top e2334cd2e → exit 0, `run-check: all steps passed` (36 steps ok, incl. 80-drt-pr, 90-report-claims); vitest 3 failed | 17261 passed (17264), the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes. Load at start 24.2, peak about 61 during the run.
- main moved during the gate (d054fa4d1 → f5b04da5a): two `plan(amend)` commits on T-P6-44's task file only; nothing the train touches; the stack was rebased onto f5b04da5a with no conflict (§9 step 3 rule: nothing to re-run beyond `check-plan`).
- Acceptance line "`pnpm check` exits 0" ticked from that run. Status: done.
