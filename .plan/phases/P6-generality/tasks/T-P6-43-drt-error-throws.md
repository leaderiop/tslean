---
id: T-P6-43
title: "The DRT compares a Node-thrown `Error` (its constructor name and message) with the Lean error record `{ name, message }` that `new Error(m)` builds, instead of calling every such case a divergence"
phase: P6
lane: drt
status: done
owner: wf73-impl-T-P6-43
claimed_at: 2026-12-13T17:04:43Z
size: S
priority: normal
depends_on: [T-P6-17]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/error-throws.test.ts"
  - "packages/drt/test/fixtures/error-throws/**"
kpis: [TSL-C3]
adrs: [ADR-EL-007, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-43 — the DRT compares a Node-thrown `Error` with the Lean error record

> **Found by:** T-P6-17's implementer (wf54-impl-T-P6-17, 2026-12-13), PROTOCOL §6 step 5. Not on T-P6-17's path (its
> touches are the front end, the catalogue, the translator and `lean/TsLean/**`; the DRT harness is `packages/drt`).

## Goal

A function that throws `new Error(m)` or a NativeError (translated since T-P6-17: the value is the error record
`TsLean.JsError` carried as `.recV [("name", .str n), ("message", .str m)]` under the opaque carrier `TslValue`) is
judged by the DRT on what both sides throw: Node's thrown `Error` (`JsErrorInfo`: `ctor`, `name`, `message`, captured by
`packages/drt/src/tsrunner.ts`) agrees with the Lean thrown record when `name` and `message` are equal, and diverges
otherwise. A Node `Error` thrown where Lean returns, or a Lean record where Node returns, stays a divergence; an `Error`
of a class the model does not build (a user class that `extends Error`, `AggregateError`) stays a divergence.

## Why

`classify` (`packages/drt/src/compare.ts`) puts every case where Node threw an `Error` in the divergence bucket
("Node threw … (the model has no Error value)"). Before T-P6-17 no translated function could throw one; after it, every
DRT case on a path that throws an error constructor is a spurious divergence (`error/throw`), though the Node agreement
of `name` and `message` is checked in real Lean by `packages/translate/test/error-constructors.test.ts`.

## Instructions

1. In `classify`, when Node threw an `Error` and Lean threw a value, compare `{ name, message }` (from `JsErrorInfo`) with
   the Lean thrown value decoded as a two-field record `name`, `message` of strings; equal is `agree:throw`, anything else
   a divergence naming both.
2. Keep `ctor`: an error whose constructor is not `Error` or one of the six NativeErrors is a divergence as today.
3. Tests: Node-vs-Lean cases for `new TypeError("m")`, `new Error()`, a mismatched message, a user `class E extends Error`.

## Acceptance criteria

- [x] `pnpm vitest run packages/drt/test/error-throws.test.ts` → exit 0
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-13T18:20Z · wf73-impl-T-P6-43 · in-progress → review
- Claim: plan commit 5bc65d789 on main (status todo at claim; T-P6-17 done; no claimed/in-progress/review task touches `packages/drt/**`). The orchestration prompt framed this as "a reviewer requested changes", but the task file had no handoff entry and was `todo`: there were no review findings to fix, so this is the first implementation.
- Did:
  - `packages/drt/src/compare.ts`: `classify` sends a Node `Error` against a Lean `throw` to `classifyError` (Instruction 1). It agrees only when (a) the error's constructor is `Error` or one of the six NativeErrors (`NATIVE_ERROR_CONSTRUCTORS` from `@ts-lean/tsir/builtins`, so the DRT and the front end share one list; Instruction 2: a user `class E extends Error`, `AggregateError` and the rest stay `error/throw`); (b) the declaration's thrown type is `ERROR_VALUE_TYPE` (`isErrorValueType`) or `"opaque"`, so a declared data record that happens to have `name`/`message` never matches a real Error; (c) the Lean value is exactly the `JsError.toValue` record: two fields, `name` then `message`, both strings; (d) `name` and `message` are equal by UTF-16 code unit (`compareValues` on strings, so a lone surrogate never equals U+FFFD). Each failure is an `error/throw` divergence that names both sides and the reason (the differing code unit or length). A Lean return stays `error/ok`.
  - Soundness of the agreement: the old `error` capture carried no post-state and no violations (`captureNode` returned early on an Error), so agreeing there would have hidden a wrong post-state or an undeclared argument mutation done before the throw. `NodeCapture`'s `error` arm now carries `post` and `violations`, `captureNode` (`packages/drt/src/run.ts`) computes them exactly as on the throw path (bigint and erased argument facts, undeclared mutations, declared-mutated post-state), and `classifyError` applies `comparePost` and the `shape` check after the record check. `describeNode` prints the post-state and violations of an Error capture as it does for `throw`.
- Touches amended (§6.3, no active task touches either path, checked on main at 5bc65d789+): `packages/drt/src/run.ts` (the post-state and violations capture above: without it the agreement would be unsound on mutating declarations), `packages/drt/test/compare.test.ts` (two existing tests asserted the old rule: the `{ name: "TypeError", message: "boom" }` record against a `TypeError("boom")` was pinned as `error/throw`; it is now `agree:throw`, with a mismatched-message line added; the other literal gained `post`/`violations`). `vitest.config.ts`: one `SPAWNING_TESTS` entry for the new test (it imports `../src/run.ts`, which starts the oracle process; rule (d)), inside touches by the §8 rule. `packages/drt/test/fixtures/error-throws/**` stays unused: the fixture module and the fake oracle are written to a temp dir, as in `run.test.ts`, so no provenance row is needed.
- Tests (Instruction 3), `packages/drt/test/error-throws.test.ts`, 15 tests: classify cases `new TypeError("m")` agree, `new Error()` agree (message `""`), all seven constructors agree on their names, opaque thrown type, mismatched message (detail names both sides and code unit 5), mismatched name, lone surrogate vs U+FFFD (and the `{utf16}` form agreeing), user `class E extends Error` (diverges even with a matching record), `AggregateError`, seven non-record Lean values, three non-error declared thrown types, Lean return, post-state agree / `post/throw` / missing post (harness) / unexpected post (harness) / violation (`shape`). End to end with `runDrt`, the real Node runner on a fixture module and a fake oracle answering the `JsError.toValue` line: `typeErr`, `bareErr`, `bumpThenErr` (declared-mutated post-state) pass; `wrongMsg`, `userErr`, `aggregate`, `errorWhereLeanReturns`, `bumpThenErrWrongPost`, `mutateThenErr` each diverge with kinds `error/throw`, `error/throw`, `error/throw`, `error/ok`, `post/throw`, `shape`. Real-Lean agreement of the record with Node's `{ name, message }` stays in `packages/translate/test/error-constructors.test.ts` (T-P6-17); no corpus program constructs an error, so the DRT PR gate has no such case.
- Acceptance:
  - `npx vitest run packages/drt/test/error-throws.test.ts` → exit 0, 15 passed (with compare.test.ts and tests/vitest-projects.test.ts: 3 files, 65 passed)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: no `scripts/**`, `package.json`, lockfile, `lakefile.toml`, `lean-toolchain`, `schema.ts`; `vitest.config.ts` is a SPAWNING_TESTS membership line only)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 690 tasks valid (warnings only: stale trackers on a branch by design, and the T-P2-64 overlap warnings that are not this task's); `npx vitest run tests/vitest-projects.test.ts` → passed. No generator output can change (no TSIR, Lean or corpus input touched).
- Pre-review gate (§7): `npx vitest run packages/drt` → 15 files, 398 passed. Consumers of `NodeCapture` in cli (not a touched package, run anyway): `npx vitest run packages/cli/test/replay-target.test.ts packages/cli/test/drt.test.ts packages/cli/test/drt-gate.test.ts packages/cli/test/drt-post-state.test.ts packages/cli/test/analyze-lean-replay.test.ts tests/vitest-projects.test.ts` → 6 files, 151 passed. Check-steps whose input is the DRT harness, one per command with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`: `80-drt-pr` → all steps passed (pinned report unchanged); `90-report-claims` → all steps passed. Load 15-20.
- Implementer mutations (mutation → killing test), 13 run, 13 killed:
  - constructor guard removed → "a user class E extends Error stays a divergence…", "an AggregateError…", runDrt divergence test
  - thrown-type guard removed → "a declaration whose thrown type is not the error record never agrees…"
  - field-count guard `!== 2` → `< 2` → "a Lean value that is not exactly the two-string record…" (the `cause` case)
  - field-name/order guard removed → same test (swapped order)
  - string-kind guard removed → same test (detail "not the error record")
  - name comparison removed → "a mismatched name is a divergence"
  - message comparison removed → "a mismatched message…", compare.test "a JavaScript Error equals only the modelled error record…"
  - post-state check removed from `classifyError` → "an agreeing Error throw is still held to the post-state…", runDrt divergence test (`bumpThenErrWrongPost`)
  - violations check removed → same unit test, runDrt (`mutateThenErr`)
  - `captureNode` Error arm with `violations: []` → runDrt divergence test (`mutateThenErr`)
  - `captureNode` Error arm with `post: []` → runDrt pass test (`bumpThenErr` becomes harness)
  - the `lean.k === "throw"` dispatch removed → classify unit tests, compare.test
  - `rec`-kind guard weakened → "a Lean value that is not exactly…", compare.test
- Reviewer note (§9 DRT mutation sampling): the diff changes the DRT harness (`packages/drt/**`), which is an exception to sampling, so a `drt-mutation` full run is the reviewer's if they judge it applies; no acceptance line here names it.
- Open: none. A `catch (e)` read of the error stays refused in the front end (T-P6-17's Open).

### 2026-12-13T18:45Z · wf73-rev-T-P6-43 · review → in-progress (changes requested)
- Read the diff against Goal, Instructions and §7. Tracker diff vs main: empty. Touches amendments (`run.ts`, `compare.test.ts`) are justified: without the `run.ts` capture, an agreeing Error throw would skip the post-state and violation checks. The `vitest.config.ts` hunk is one `SPAWNING_TESTS` line (§8). `drt-mutation` full run: not required, because no acceptance line names it (the §9 exception applies only when one does).
- Acceptance re-run: `npx vitest run packages/drt/test/error-throws.test.ts` → exit 0, 15 passed.
- Cheap gates and pre-review gate (branch, before rebase): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (warnings only); `npx vitest run packages/drt tests/vitest-projects.test.ts` → 405 passed.
- Reviewer mutations (17 run). Runner: error-throws, compare, run tests; survivors were re-run against the whole `packages/drt` suite plus cli `drt`, `drt-gate`, `drt-post-state` and `replay-target`.
  - Killed (10): field-count guard `!== 2` → `< 1`; `"opaque"` not accepted; any thrown type accepted; message compared against `name`; ctor guard reads `error.name`; violations `> 0` → `> 1`; `error/ok` → `error/throw`; `comparePost` skipped when nothing is declared mutated; undeclared-mutation check skipped for an Error; Error returns before the post loop.
  - Survivors:
    - (M16, finding below) `captureNode`'s new guard `if (error === null) { …encode the value… }` → `if (true)`.
    - Not a finding: `resolveShared` dropped in `errorRecordOf`, because `JsError.toValue` never emits a shared node. `record.name` replaced by a `str`-guarded alias: equivalent.
    - Injected error-only branches in shared code: erased/bigint facts dropped, extra fields of a declared parameter ignored, unencodable post skipped. They add new code rather than removing the task's code, and the shared code they bypass is covered on the `throw` path.
    - `describeNode`'s error arm reverted to the old text (see nit 2).
- Findings:
  - [ ] **1 (blocking, §7 implementer mutations).** The `if (error === null)` guard that `captureNode` adds (`packages/drt/src/run.ts`, around the value encoding) has no killing test and is not listed in the handoff's mutation list. If you remove it (`if (true)`), the whole drt suite and the cli DRT tests still pass. Yet the behaviour changes and can be seen. Reviewer probe: a declaration with `throws: { k: "num" }` (or `{ k: "str" }`), and Node throws `TypeError("m")`. With the guard, `captureNode` returns `{ k: "error", … }` and the case is `error/throw` (main's behaviour). Without it, it returns `{ k: "unencodable", what: "thrown", message: "$: expected a number, got a undefined" }`, so the case becomes `unencodable/throw` with a misleading message. Fix: add a test (`captureNode` directly, or a `runDrt` case in `error-throws.test.ts`) where a declaration's thrown type is a non-error data type and Node throws an Error. Assert the capture is `k: "error"` / the verdict is `divergence:error/throw`. Then record `guard removed → <test>` in your mutation list.
  - [ ] **2 (nit, optional).** `describeNode`'s new error-arm suffix (post-state and violations) is not pinned by any test (reverting it survives). A one-line assertion on the divergence's node description in the `runDrt` divergence test would cover it.
- baseline-only: n/a (no full gate: changes requested before §9 step 5).

### 2026-12-13T18:45Z · wf73-impl-T-P6-43 · in-progress → review
- Findings of wf73-rev-T-P6-43 (both fixed; diff since eb8aa4e2f is `packages/drt/test/error-throws.test.ts` only, no source change, inside touches):
  - [x] **1 (blocking).** `captureNode`'s `if (error === null)` guard now has killing tests: (a) new `describe("captureNode: a Node Error is captured as the Error whatever the declared thrown type")`, test "a declared data thrown type (num, str) with a Node TypeError is k:error, not an unencodable thrown value": for thrown types `num`, `str`, `ERROR_VALUE_TYPE`, `"opaque"`, `null` and a Node `TypeError("m")`, the capture equals `{ k: "error", error, post: [], violations: [] }` and the verdict against a Lean `throw 0` is `divergence:error/throw`; (b) the `runDrt` divergence test gained `errWhereNumThrown` (declared `throws: { k: "num" }`, Node throws `TypeError("m")`, the oracle throws `0`): kind `error/throw`, detail contains `Node threw TypeError: "m"`, minimal node `threw TypeError: "m"`.
  - [x] **2 (nit).** `describeNode`'s Error-arm suffix is pinned: the `runDrt` divergence test asserts `mutateThenErr`'s minimal node matches `^threw Error: "m" [$arg0: argument mutated by the call`, and the new test "the Error capture carries the declared-mutated post-state and the undeclared-mutation violations, and describeNode prints them" asserts the exact text for both the post-state (`threw TypeError: "m" post [{"rec":[["a",{"int":"2"}]]}]`) and the violations suffix, plus the capture's `post`/`violations` directly.
- Implementer mutations added to the list (2 run, 2 killed):
  - `captureNode` guard `if (error === null)` → `if (true)` (guard removed) → "a declared data thrown type (num, str) with a Node TypeError is k:error…", runDrt divergence test (`errWhereNumThrown`)
  - `describeNode` error arm reverted to `threw ${ctor}: ${message}` (post-state and violations suffix removed) → "the Error capture carries the declared-mutated post-state…", runDrt divergence test (`mutateThenErr` node)
- Acceptance: `npx vitest run packages/drt/test/error-throws.test.ts` → exit 0, 17 passed. `pnpm check` exits 0 → deferred to §9 step 5.
- Pre-review gate: `npx vitest run packages/drt tests/vitest-projects.test.ts` → 16 files, 407 passed. Check-steps `80-drt-pr` / `90-report-claims` not re-run: their inputs (`packages/drt/src/**`) are unchanged since the previous entry (test file only).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 690 tasks valid (5 warnings: stale trackers on a branch by design, overlap warnings not this task's). Load 17-22.
- Open: none.

### 2026-12-13T19:10Z · wf73-rev-T-P6-43 · review → review (approved (train))
- Re-review after changes requested (§9 step 5, "after a change request"): diff since the review commit is `packages/drt/test/error-throws.test.ts` only (plus this file); no source change. Tracker diff vs main: empty. `vitest.config.ts` hunk is one `SPAWNING_TESTS` line (§8, counts as inside touches; not §7 exception (b)). No regenerated artifact listed, so R4 regenerates nothing. Not a solo exception (no §7 (a)/(b) diff, not an exit task, `priority: normal`): train.
- Findings: [x] 1 (blocking) fixed: `captureNode` called directly for thrown types num, str, `ERROR_VALUE_TYPE`, opaque, null gives `k:"error"`, and `runDrt` `errWhereNumThrown` gives `error/throw`. [x] 2 (nit) fixed: `describeNode`'s Error suffix pinned (exact text and `mutateThenErr` node).
- Acceptance re-run: `npx vitest run packages/drt/test/error-throws.test.ts` → exit 0, 17 passed.
- Reviewer mutations on `packages/drt/src/run.ts` (7 run, 7 killed, runner `error-throws.test.ts`): guard `if (error === null)` → `if (true)` → killed (direct captureNode test + runDrt divergence test); `describeNode` error arm reverted to `threw ctor: msg` → killed; violations suffix only removed → killed; post suffix only removed → killed (describeNode exact-text test); Error capture with `post: []` → killed; Error capture with `violations: []` → killed; Error capture returned as `throw` (the `error !== null` return disabled) → killed. Survivors: none.
- Rebased onto main b85f67d97 (main moved by plan commits only, no package/script change). Pre-merge gate on the rebased tree: `npx vitest run packages/drt tests/vitest-projects.test.ts` → 16 files, 407 passed; cli consumers of `NodeCapture` `npx vitest run packages/cli/test/{replay-target,drt,drt-gate,drt-post-state,analyze-lean-replay}.test.ts` → 5 files, 144 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → all steps passed; `--step 90-report-claims` → all steps passed.
- Cheap gates (rebased): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 692 tasks valid (7 warnings: stale trackers on a branch by design, overlap warnings not this task's). Load 17-24.
- `pnpm check` exits 0: left to the merge train (§9.1), which ticks it. baseline-only: n/a (train gate pending).
- Verdict: approved (train).
train: ready

### 2026-12-13T20:55Z · wf73-train-2 · review → done
- Merge train wf73-train-2 (§9.1), carrying T-P6-43 alone. Boarded at main b2f784c20, branch head 089e5c4f3; stack cherry-picked cleanly onto main b2f784c20. R4: no regenerated artifact listed, nothing regenerated.
- full gate: train wf73-train-2, `pnpm check` exit 0 on the stack top (0ea67ba2b over b2f784c20): run-check: all steps passed (96 steps); vitest 492 files passed, 1 failed: the 3 KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only). Load 15-30 during the run.
- Main moved during the gate (5fcc27477, 71e9741d4): plan-only commits (task files, .plan/TRACKER.md), no package or script change. Stack rebased onto 71e9741d4 cleanly; re-ran what they can affect: `node scripts/check-plan.mjs` → exit 0, 693 tasks valid (warnings only).
