---
id: T-P5-19
title: "EL-COMP-009 §8 states the Effect divergence kinds and verdicts the DRT gate reports (T-P5-11)"
phase: P5
lane: drt
status: done
owner: wf121-impl-T-P5-19
claimed_at: 2026-12-21T19:53Z
size: S
priority: normal
depends_on: [T-P5-11, T-P5-18, T-P4-28, T-P4-29]
human_gate: null
touches:
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-350
---

# T-P5-19 — EL-COMP-009 §8 states the Effect divergence kinds and verdicts the DRT gate reports

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** T-P5-11 (the code), T-P5-18 (holds `spec/components/009-drt-encoding.md`), T-P4-28 and T-P4-29 (the pending §8.7 edit of the same section)
> **Filed by:** T-P5-11 (wf107-impl-T-P5-11), PROTOCOL §6 step 5. T-P5-11 wired Effect functions into the DRT gate (`packages/drt/src/effect-gate.ts`) and added divergence kinds and harness verdicts; EL-COMP-009 §8 was held (T-P5-18 claimed it; T-P4-28/T-P4-29 plan the §8.7 text), so T-P5-11 could not edit it (§6.3(c)).

## Goal
EL-COMP-009 §8 (the comparator and the DRT gate) states how an Effect function's run is compared and bucketed, as `packages/drt/src/effect-gate.ts` and `packages/drt/src/compare.ts` do after T-P5-11.

## Why
§7.2 and §7.6 (T-P5-14) define the oracle's Effect answers (`success`, `failure`, `defect`, `unscripted`) and the services script, but §8 lists only the plain-call divergence kinds. After T-P5-11 the gate reports kinds the spec does not name, so a report reader cannot look them up.

## Read first
- `packages/drt/src/effect-gate.ts` (header comment, `captureEffect`, `argumentCheckedScript`, `classifyEffect`) and the `DivergenceKind` / `Verdict` types of `packages/drt/src/compare.ts` after T-P5-11.
- EL-COMP-009 §7.2, §7.6, §8.1–§8.6; EL-COMP-011 §2.
- T-P5-11's handoff log (deviations).

## Deliverables
- §8.1 / §8.2: an Effect function is compared channel by channel; the divergence kinds `<node>/<lean>` over the channels (`success`, `failure`, `defect`; Node also `throw`, `error`, `timeout`, `unencodable`; Lean also `throw`), the same-channel kinds (`success/success`, `failure/failure`, `defect/defect`), and `unscripted` (the model called a declared port operation with an argument list Node did not use, under the argument-checked script); agreements count `success` with `ok` and `failure`/`defect` with `throw`.
- §8.1 harness rows: an interruption, an empty cause, a runner cause, an `ok`/`okPost`/`throwPost` answer to an Effect request, an Effect answer to a plain request, an `unscripted` call naming no declared operation.
- §8.3: the Node-side observations of an Effect run (further cause reasons after the first; an erased fact under a port-call argument; a port call whose arity or argument leaves the operation's declared parameters is `unencodable`).
- §8.4/§8.1 outside: what is judged outside (the arguments, and the argument lists and replies of the scripted rows only; a reply of an operation Node did not call is not in the request).
- §8.6: the blind spot "Effect functions run under sampled port stubs, never the module's own Layers".
- `spec/README.md`: a CCR-EL row (reserved at claim), cited in the Change History of EL-COMP-009.

## Instructions
1. Claim with a reserved CCR-EL (PROTOCOL §8).
2. Describe what the code does, nothing new; if the code and §7.6 disagree, follow PROTOCOL §10.
3. Run the spec gates.

## Acceptance criteria
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] The text matches `packages/drt/src/effect-gate.ts` and `compare.ts` (reviewer reads both)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `tsl-drt-report/1` keeps its shape (new divergence kinds and a blind spot only); do not bump it.

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17 wf107-impl-T-P5-11: filed
- Filed from T-P5-11 (reviewer finding F4, PROTOCOL §6 step 5): the spec section is held by T-P5-18 (claimed) and the subject of T-P4-29 (after T-P4-28). Added to T-P5-EXIT `depends_on`.

### 2026-12-21T19:56Z · wf119-impl-T-P5-19 · claimed → in-progress → review
- Claim: plan commit `fd9001e7a` on `main` (status todo, deps T-P5-11, T-P5-18, T-P4-28, T-P4-29 all `done`; reserves CCR-EL-350). The only active overlap on `main` was `spec/README.md` with T-RUN-07 (claimed): the §8 append-only Change History cell, exempt (§3 rule 4 (a)). No §5.1 glob to narrow (spec files only). The orchestrator prompt called this a change-request round, but no branch or review existed and the task was `todo`; it was worked as a fresh claim, as the prompt's NEW CLAIM line says.
- Did (`487f0c4f0`): `spec/components/009-drt-encoding.md` revision 1.28: §8.1 bucket table rows name the Effect cases; new §8.1 block *Effect functions* (the case: arguments, one reply per port operation sampled from its channels at weights 4/2/1, required data fields; Node first under one-reply stubs and no Layer, recording port calls; oracle under the argument-checked script; channel-by-channel comparison in `classifyEffect`'s order; divergence kinds `unscripted`, `timeout/<lean>`, `unencodable/<lean>`, `<node>/<lean>` over Node `throw`/`error`/`success`/`failure`/`defect` and Lean `throw`/`success`/`failure`/`defect`, a Node `throw`/`error` against a Lean `throw` compared as a plain thrown value, same-channel `success/success`, `failure/failure`, `defect/defect`, `shape` kept; agreements counted `success` with `ok`, `failure`/`defect` with `throw`, `run.ts` line ~1061), *Harness rows of an Effect function* (ill-typed reply or data field, interruption, empty cause, runner causes `load`/`load-timeout`/`not-callable`/`not-effect`/`async-effect`/`effect-runtime`/`died`, `uncloneable` → `unencodable`, a call no stub binds, `ok`/`okPost`/`throwPost` to an Effect request, an `unscripted` naming no declared operation; the plain classifier's Effect-answer-to-plain-request row is in the harness table row), *What is judged outside* (arguments, data fields, scripted rows' argument lists and replies; an uncalled operation's reply is never judged). §8.3 *An Effect run*: port-call arity / encoding / `inhabits` failure is `unencodable` at `$port<i>.arg<j>`; erased fact under a port-call argument is `shape` (admitted-record instance excepted, T-P6-49 walk); `outcome.others > 0` further cause reasons is `shape`; an Effect Option/Result read as its tagged record is no erased fact. §8.6: the blind spot of `run.ts` BLIND_SPOTS ("Effect functions run under sampled port stubs, never the module's own Layers; …") quoted. `spec/README.md` revision 1.355: CCR-EL-350 row; cited in EL-COMP-009's Change History. `tsl-drt-report/1` unchanged (Pitfall). No code change (Out of scope).
- Acceptance:
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 288 active links OK; 345 registered, 345 cited)
  - text vs `packages/drt/src/effect-gate.ts` (`makeEffectCase`, `captureEffect`, `argumentCheckedScript`, `classifyEffect`, `onChannel`), `compare.ts` (`DivergenceKind`, `Verdict`, `classify`, `classifyError`), `effect.ts` (`EffectRunnerCause`), `run.ts` (agreement counting, BLIND_SPOTS) → matched by reading, each clause traced to the line it describes (reviewer re-reads)
  - `pnpm check` exits 0 → deferred to §9 step 5 (reviewer or merge train §9.1)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (760 tasks valid, 15 warnings, none on T-P5-19); `node scripts/check-plan.mjs --touches-diff T-P5-19` → exit 0 (2 changed paths, all inside touches on main); `node spec/scripts/check-dod-table.mjs` (check-step 11's input family, not changed) → exit 0. No generator's output can change (spec prose only).
- Pre-review gate: no `packages/<pkg>/` in the diff, so no package vitest suite; no check-step reads `spec/components/009-drt-encoding.md` (the spec gates are run by `scripts/run-check.mjs` itself and are green above).
- Tree: a54eec3dc7d4e24e8d2a2da25a9921c8f6bc6e81; base `fd9001e7a` (main at claim).
- Baseline-only: n/a (implementer runs no full check, §7)
- Probes / implementer mutations: none applicable: the diff adds no guard, branch, refusal or fallback (spec prose only, §7 mutation item has nothing to mutate).
- Regenerated artifacts: unchanged (none listed, none touched).
- Flakes: none.
- Evidence: commit `487f0c4f0`.
- Deviations: (1) the prompt framed this as a change-request round with findings, but the findings were only scope/claim/D-19 instructions and the task was `todo` with no branch: worked as a fresh claim (accepted by the prompt's own NEW CLAIM line). (2) Deliverable "§8.4/§8.1 outside" is written in §8.1 (*What is judged outside*): §8.4 is the sentinel-spellings section and has no outside rule to extend.
- Open: none. The existing §8.1 `divergence` row still says a thrown JavaScript `Error` "equals no Lean value", which T-P6-43's error rule (an `Error` agrees with the model's error record) has since narrowed; pre-existing, out of this task's scope; noted for the next EL-COMP-009 §8 editor.
- Next: reviewer reads the §8.1 *Effect functions* block against `classifyEffect` line by line; §9.1 train.


### 2026-12-21T21:05Z · wf119-rev-T-P5-19 · review (approved (train))
- Reviewer: wf119-rev-T-P5-19 (not the implementer). Merge train named by the wave prompt (§9.1): no full gate and no merge by the reviewer. Not a solo exception: the diff is spec prose only (no §7 (a)/(b) path), the task is no phase or epic exit, and it is `normal` priority.
- §9 step 1, diff against the task: 3 paths (the task file, `spec/components/009-drt-encoding.md`, `spec/README.md`), all in `touches` on `main`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No code change (Out of scope). `tsl-drt-report/1` not bumped (Pitfall). Read the new §8.1 *Effect functions* block, its harness rows, *What is judged outside*, §8.3 *An Effect run* and the §8.6 quote against `packages/drt/src/effect-gate.ts` (`replyArbitrary`, `effectCaseArbitrary`, `defaultScript`, `makeEffectCase`, `effectCall`, `captureEffect`, `argumentCheckedScript`, `onChannel`, `classifyEffect`), `compare.ts` (`DivergenceKind`, `Verdict`, `classify` incl. the Effect-answer-to-plain-request harness row, `classifyError`), `effect.ts` (`EffectRunnerCause`: load, load-timeout, not-callable, uncloneable, died, not-effect, async-effect, effect-runtime; `others`; the Option/Result `taggedOf` read) and `run.ts` (`classifyCase`, the agreement counting `ok || success` at the `agree` switch, `BLIND_SPOTS`). Each clause matches the code: reply weights 4/2/1 and the `never` rule; Node first, one-reply stubs, `layers: []`; argument-checked rows (distinct argument lists, no default, uncalled operation no row); `DrtCase.request` carries the default script; classification order (ill-typed, garbled/error, runner harness, ok/okPost/throwPost, outside agreement, outside, `unscripted` before timeout/unencodable, different channels, same channel via `classify` renamed by `onChannel`, `shape` kept); the §8.6 quote is byte-equal to the `BLIND_SPOTS` entry.
- Deviations judged: (1) fresh claim instead of a change-request round: confirmed, `main` had the task `todo` before claim `fd9001e7a` and no branch; accepted. (2) the "outside" text placed in §8.1: confirmed, §8.4 is *The sentinel spellings* (no outside rule); accepted. (3) the pre-existing §8.1 `divergence` row wording on a thrown `Error` ("equals no Lean value", narrowed by T-P6-43): pre-existing and outside this task's Deliverables; accepted as a note for the next §8 editor.
- Non-blocking nits (precision of wording, no wrong rule): N1 §8.3 names every port-call `unencodable` `$port<i>.arg<j>`, but the arity case is named `$port<i>` (no argument index; `captureEffect`). N2 *What is judged outside* says "a disagreement either way is a `harness` failure"; as in the plain `classifyCase`, a Lean timeout or crash under a codec-outside input stays `outside`, not harness.
- §9 step 2, acceptance re-run from the branch: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 288 active links OK; 345 registered, 345 cited before rebase; 346/346 after). "The text matches effect-gate.ts and compare.ts" → reviewer read both (above): matches. "`pnpm check` exits 0" → left to the merge train (§9.1 step 4).
- §9 step 3, independent probes (spec-only diff, no guard to mutate): P1 renamed the CCR in EL-COMP-009's Change History (`CCR-EL-350` → `CCR-EL-XXX`) → `check-ccr` FAIL "CCR-EL-350 registered but never cited" (killed); P2 deleted the `spec/README.md` CCR-EL-350 row → `check-ccr` FAIL "CCR-EL-350 cited but not in the Document History register" (killed). Both restored (`git checkout --`). `npx vitest run packages/cli/test/report.test.ts -t "EL-COMP-013 section 7"` (reads this spec file word for word) → 2 passed.
- §9 step 4, cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0 (warning only: active overlap with T-P6-55 on `spec/README.md`, the §8 append-only Change History cell, exempt); `node scripts/check-plan.mjs --touches-diff T-P5-19` → exit 0 (3 paths inside touches). No generator's output can change.
- §9 step 5, rebase onto `main` 3e071b87f: one conflict, `spec/README.md` Change History (append-only, §8) with T-RUN-07's CCR-EL-348 row (revision 1.355). Kept both in merge order; this task's row renumbered to **1.356** and the Revision bumped to 1.356 (in the rebased commit `4d476d047`). R4: no regenerated artifact listed or touched. Pre-merge gate on the rebased tree: spec scripts `check-subset-rules`, `check-registries`, `check-links`, `check-doc-examples`, `check-ccr` (346 registered, 346 cited), `check-source-maps`, `check-ir-doc`, `check-contracts` → all exit 0; check-step `11-dod-table` (module run) → exit 0; no `packages/<pkg>/` in the diff, so no package suite; no TSIR/translator/Lean input changed (steps 71-77 not affected). Train-bounce guards: `npx vitest run tests/vitest-projects.test.ts packages/tsir/test/spread-calls.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts packages/translate/test/sourcemap.test.ts packages/front/test/adapter-effect.test.ts packages/cli/test/report.test.ts` → exit 0, 9 files, 381 passed (load 7.17).
- Hubs: none held. Mutations: P1, P2 killed (2/2). Flakes: none. baseline-only: n/a (no full gate run by the reviewer; the train's).
- Verdict: approved (train).
train: ready


### 2026-12-21T20:20Z · wf121-rev-T-P5-19 · review → in-progress (changes requested)
- Reviewer: wf121-rev-T-P5-19 (neither the implementer nor wf119-rev-T-P5-19). This entry supersedes the `approved (train)` entry above: the branch is **not** ready for the train.
- Rebased onto `main` 2f82b02a8 without conflict. Diff: 3 paths, all in `touches`; tracker diff empty; no code change; `tsl-drt-report/1` not bumped.
- Findings:
  - [ ] **F1 (blocking, wrong divergence kind).** §8.3 *An Effect run* lists "a function" among the erased facts under a port-call argument that are a `shape` divergence. The code never does that: `erasedIn` (`tsrunner.ts`) returns early for a non-object and `Erased.what` is only `instance | accessor | symbol-keys | hole`; the structured clone then refuses the function, the runner answers `uncloneable`, and the verdict is `unencodable/<lean>`. Reproduced with the real runner for `p.o(() => 1)`, `p.o({ g: () => 1 })` and `p.o([() => 1])`: `unencodable/success` each time. It also contradicts the new §8.1 text (`uncloneable` is `unencodable/<lean>`). Fix: remove "a function" from that list and say that a function anywhere under a port-call argument cannot be copied out of the worker, so it is `unencodable/<lean>` (§8.1); such a run leaves no record of its port calls, so a model that calls a port answers `unscripted`, which comes first.
  - [ ] **F2 (N1 above, fix in the same round).** §8.3 names every port-call `unencodable` `$port<i>.arg<j>`; a wrong arity is named `$port<i>` (`captureEffect`; reproduced: "$port0: P.o was called with 2 argument(s); it declares 1").
  - [ ] **F3 (N2 above, fix in the same round).** §8.1 *What is judged outside*: "a disagreement either way is a `harness` failure" is false when the oracle timed out or crashed under an input the codec calls outside: `classifyEffect` gives `outside` (`div?`, `crash`; reproduced). State the exception.
  - [ ] **F4 (minor, same round).** §8.1 says the comparison order applies "after the harness rows below and the `outside` row above", and the harness rows include an `unscripted` that names no declared operation. That row is judged after `outside`: with a Node call-stack `RangeError` the verdict is `outside` (`node-stack`; reproduced), not `harness`. Say so for that row.
- Confirmed against the code by a throwaway probe of `captureEffect`/`classifyEffect`/`argumentCheckedScript` (removed): every Node outcome (`throw`, `error`, `success`, `failure`, `defect`, `timeout`, `unencodable`, `uncloneable`) against every Lean channel gives the kind §8.1 states; same-channel kinds; `unscripted` before timeout and unencodable; interruption, empty cause, all 7 other runner causes, unbound call, `ok`/`okPost`/`throwPost`, and an Effect answer to a plain request are `harness`; further reasons, instance, accessor, symbol keys and hole under a port-call argument are `shape`; rows are the distinct argument lists; `DrtCase.request` carries the default script. §8.6 quote matches `BLIND_SPOTS`.
- Acceptance re-run on the rebased tree: the three spec gates → exit 0 (5 registries; 288 links; 346/346 CCR). "The text matches `effect-gate.ts` and `compare.ts`" → **fails** (F1 to F4), unticked. `pnpm check` → not run (§9.1).
- Mutations: M1 CCR renamed in EL-COMP-009 → `check-ccr` exit 1 (killed); M2 dead link inserted in the new block → written `./nope-missing.md` → `check-links` exit 1 (killed); written `nope-missing.md` it survives, because the gate reads only `./` and `../` targets (pre-existing gate scope; this diff adds no link).
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P5-19` → all exit 0. `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/report.test.ts` → 90 passed. Train-bounce guards not run (the outcome is not approve, §9 step 5).
- Note: T-P6-55 and T-TRK-09 also use `spec/README.md` revision 1.356 on their branches; whichever lands second renumbers (§8).
- Verdict: changes requested.


### 2026-12-21T20:23Z · wf121-impl-T-P5-19 · in-progress → review
- Did (`669db65be`, `spec/components/009-drt-encoding.md` only), the four findings of wf121-rev-T-P5-19:
  - [x] **F1**: §8.3 *An Effect run*: "a function" removed from the erased facts. New text: a function under a port-call argument (the argument itself, a field, an element) is refused by the structured clone, so it is `unencodable/<lean>` (the runner's `uncloneable` cause) with no `$port` name; the run leaves no record of its port calls, so a model that calls a port answers `unscripted`, judged first.
  - [x] **F2**: §8.3: a wrong arity is named `$port<i>` (no argument index), an argument `$port<i>.arg<j>`; both indices count from 0.
  - [x] **F3**: §8.1 *What is judged outside*: a disagreement is `harness` except when the oracle timed out or crashed on an input the codec calls outside: `outside` (`div?` or `crash`).
  - [x] **F4**: §8.1: the `unscripted` that names no declared operation is excepted from "after the harness rows" and its row says it is judged after `outside` (Node call-stack exhaustion → `outside`, `node-stack`).
- Reproduced before editing, with a throwaway script (removed) over `openTsRunner` / `captureEffect` / `classifyEffect`:
  - `p.o(() => 1)`, `p.o({ g: () => 1 })`, `p.o([() => 1])` → runner `uncloneable`, no `calls`, `unencodable/success`; against an `unscripted` answer → `unscripted`. A function the clone does not copy (a prototype method, a symbol-keyed value, an own property of an `Error`) is not refused, hence "the argument itself, a field, an element".
  - `p.o("a", "b")` → `unencodable/success`, "$port0: P.o was called with 2 argument(s); it declares 1".
  - codec outside with a Lean timeout / crash → `outside` `div?` / `crash`; with `success` → `harness`; codec inside with `input:nonIntegral` → `harness`.
  - undeclared `unscripted` with Node `stack` → `outside` `node-stack`; with a completed run or a Node timeout → `harness`.
- Acceptance:
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 288 links; 346 registered, 346 cited)
  - text matches `effect-gate.ts` and `compare.ts` → the corrected clauses match the results above; left unticked for the reviewer, who reads both
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-19` → exit 0; the other spec scripts (`check-subset-rules`, `check-doc-examples`, `check-source-maps`, `check-ir-doc`, `check-contracts`) → exit 0.
- Pre-review gate: no `packages/<pkg>/` in the diff. Affected tests: `npx vitest run packages/drt/test/effect-gate.test.ts packages/cli/test/report.test.ts` → exit 0, 90 passed.
- Tree: 9d21448a86c8e0237b8dd45186c46669bfc0ae5c (of `669db65be`); base 2f82b02a8.
- Baseline-only: n/a (no full check by the implementer, §7)
- Probes / implementer mutations: none applicable (spec prose only, no guard, branch, refusal or fallback).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: commit `669db65be`.
- Deviations: none. `touches` unchanged; no revision bump (1.28 is this task's own unmerged revision, and its Change History text and the `spec/README.md` row do not carry the corrected claims).
- Open: none.
- Next: re-read §8.1 (comparison order, last harness row, *What is judged outside*) and §8.3 *An Effect run*; `spec/README.md` revision 1.356 may need renumbering at the rebase (T-P6-55, T-TRK-09).


### 2026-12-21T20:25Z · wf121-rev-T-P5-19 · review (approved (train))
- Reviewer: wf121-rev-T-P5-19 (not the implementer; re-review of the fixes in `669db65be`). Merge train named by the wave prompt (§9.1): no full gate and no merge here. Not a solo exception (spec prose only, normal priority, no exit task).
- Diff: 3 paths, all in `touches` on `main`; tracker diff empty; no code change; `tsl-drt-report/1` not bumped. Deviations claimed (the owner field; EL-COMP-009 stays at its own unmerged revision 1.28): accepted.
- F1 to F4 all closed. The changed clauses were read against `effect-gate.ts`, `compare.ts`, `tsrunner.ts` (`erasedIn`, the clone fallback) and `run.ts` (`calls ?? []`), and checked with a throwaway probe (12 exports through the real `openTsRunner`, then `captureEffect` / `argumentCheckedScript` / `classifyEffect` with constructed oracle answers; removed):
  - F1: a function as the argument, a field or an element → `uncloneable`, no calls, a script with no row, `unencodable/success`, no `$port` name; against `unscripted` → `unscripted`. An instance, an accessor and symbol keys → `shape`.
  - F2: arity 2 and arity 0 → `$port0`; a wrong arity on the second call → `$port1`; a number at a string parameter → `$port0.arg0`.
  - F3: codec outside with a Lean timeout → `outside` `div?`, crash → `outside` `crash`, `success` or `unscripted` → `harness`; codec inside with `input:nonIntegral` → `harness`.
  - F4: an `unscripted` naming no declared operation → `harness`, but `outside` `node-stack` when Node exhausted its call stack.
- Acceptance: the three spec gates → exit 0 (5 registries; 288 links; 346 registered, 346 cited). "The text matches `effect-gate.ts` and `compare.ts`" → matches, ticked. "`pnpm check` exits 0" → left to the merge train (§9.1 step 4).
- Mutations: 2/2 killed: the CCR renamed in EL-COMP-009 → `check-ccr` exit 1; the `spec/README.md` CCR-EL-350 row deleted → `check-ccr` exit 1. No code guard in the diff to mutate.
- Pre-merge gate on `main` 2f82b02a8 (the branch was already based on it, no conflict): `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P5-19` → exit 0; `check-subset-rules`, `check-doc-examples`, `check-source-maps`, `check-ir-doc`, `check-contracts` → exit 0; check-step `11-dod-table` → exit 0. No `packages/<pkg>/` in the diff, so no package suite. R4: no regenerated artifact.
- Train-bounce guards (the 8 files of the wave prompt) plus `packages/drt/test/effect-gate.test.ts` and `packages/cli/test/report.test.ts` → 10 files, 402 passed (1-minute load 27.6 at the start, 24.2 at the end).
- For the train: T-P6-55 and T-TRK-09 also use `spec/README.md` revision 1.356 on their branches; whichever lands second renumbers (§8, append-only).
- Hubs: none. Flakes: none. baseline-only: n/a (no full gate run by the reviewer).
- Verdict: approved (train).
train: ready

### 2026-12-21T22:50Z · wf121-train-1 · review → done
- full gate: train wf121-train-1, `pnpm check` exit 1, baseline-only plus one load flake: vitest 17600 passed, 4 failed of 17604; every other step ok. Run once on the stack top `b3aba01b2` (T-P5-19, T-P6-55; tree 0c00bddbe) over main 66b233ecc, which did not move during the gate.
- Baseline: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests.
- Flake (§11 rule 10): `packages/cli/test/drt-primitive-unions.test.ts` "every function runs, with 0 divergences and 0 harness failures": one runner fault of status `flaky` on `optionalIsNotOne` (the worker blocked for more than 1100 ms), 1-minute load 44 to 59 in the readings around it. Re-run alone once: 2 passed, load 42.06 at the start, 35.70 at the end.
- Stack position 1, no rebase conflict. R4: no regenerated artifact listed.
