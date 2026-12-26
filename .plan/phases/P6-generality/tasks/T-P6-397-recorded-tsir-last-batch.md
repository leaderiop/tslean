---
id: T-P6-397
title: "Move translator tests onto recorded TSIR, the files other tasks held"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-293, T-P6-368, T-P6-370, T-P6-390]
human_gate: null
touches:
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/comments-and-checker-panic.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/last-switch-clause.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/literal-of-unknown-values.test.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
  - "packages/translate/test/nil-key-at-open-union.test.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/optional-tag-is-no-variant.test.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "scripts/check-extract-callers.mjs"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-397 — Move translator tests onto recorded TSIR, the files other tasks held

> **Filed 2026-12-26 by wf198-impl-T-P6-368**, as instruction 5 of T-P6-368 asked: a file that is still held goes to a new task that depends on its holder, so that none is lost ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
No test file of the translator starts the front end, apart from those in `endToEnd`.

## Why
Each moved file stops rerunning when only the front end changes.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work
- the handoff logs of T-P6-365 and T-P6-367: how a file that compares with a live function of the front end is split

## Instructions
1. Move each file with `recorded()`; the assertions do not change.
2. T-P6-293 held twelve files: `array-sort`, `array-to-sorted`, `claimed-element-types`, `container-of-a-claimed-record`, `flatmap-result`, `library-callback-flows`, `loud-emission-failures`, `nonnull-in-chain`, `optional-chain-calls`, `rest-params`, `tuples`, `uncalled-local-function`. It also brings `external-lossy-arguments`.
3. `literal-node-text` waits for `scripts/check-extract-callers.mjs`, whose list names it and which T-P6-390 held. Its option `keepEffectComputations` has had no effect since T-P5-03b: `fixture(true)` can read what `fixture()` reads (the types of `effect.ts` are equal, its functions are the same five), and its entry leaves the list.
4. The other six files are in the `arriving` part of `tests/translate-front-free.json`. Their tasks are done and the files are on main, and no batch names them. `spread-with-an-empty-array` is also in the touches of T-P6-277: judge that at the claim.
5. `false-theorems` and `unsound-programs` reach the front end through `support/unsound-programs.ts`, and no batch named them. T-P6-363 moved `unsound-programs` as a trial, green on its recordings (its handoff log). A task that adds a program to `fixtures/unsound-programs` must still see it run: a program without a recording fails.
6. A file that is held at the claim is named in the handoff and goes to a new task. A file whose subject is the front end goes to `endToEnd`, with its reason.
6. `packages/cli/test/reliance-id-collision.test.ts` is one more left-over (T-P6-370, 2026-12-27): T-P6-293 held it. When it reads the recording, take it out of `KEEP_FRONT` in `tests/translate-front-free-guard.test.ts` (T-P6-370).

## Acceptance criteria
- [ ] The same number of tests and assertions before and after, per file
- [ ] For five files of the batch, a hand-made fault in the translator is caught before and after
- [ ] `toMove` and `arriving` of `tests/translate-front-free.json` are empty, or the handoff names the task that holds each file left
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `arriving` files count as moved only when they leave the list: the guard test says which are left.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
