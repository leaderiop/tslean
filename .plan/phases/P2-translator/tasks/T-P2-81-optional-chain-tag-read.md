---
id: T-P2-81
title: "An optional-chain read of a union's tag (`u?._tag === \"Ok\"`, `u?.success === true` on `U | undefined`) is emitted as a projection on the `Option` that does not elaborate"
phase: P2
lane: translate
status: done
owner: wf37-impl-T-P2-81
claimed_at: 2026-12-03T00:49:48Z
size: S
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/optional-chain-tag.test.ts"
  - "packages/translate/test/fixtures/optional-chain-tag/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-81 — The tag of an optional union through `?.`

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P6-14 review (wf33-rev-T-P6-14, 2026-12-02), reproduced on `main` 5c61a995 by wf33-impl-T-P6-14.

## Goal

`u?.<tag>` on a value of type `U | undefined` (`U` a discriminated union) is the option of the union's tag (`Option.map tsTag`), so comparisons of it with a tag literal elaborate and agree with Node.

## Why

On `main` 5c61a995:

```ts
export type R = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }
export function pb(u: R | undefined): number {
  return u?._tag === "Ok" ? 1 : 0
}
```

is extracted, and Lean rejects the emission: "Invalid field `_tag`: The environment does not contain `Option._tag` … `u` of type `Option Union_R`". In `packages/translate/src/expr.ts` the `field` case reads the tag through `tsTag` only when `!expr.optionalChain`; the optional-chain spelling falls through to a plain projection. With T-P6-14, `u?.success === true` on a boolean-tagged union fails the same way. Loud, never silent.

## Read first

- `packages/translate/src/expr.ts`, the `field` case: the tag read (`tagged`, `narrowedTag`), the TSL-E500 guard for an option of a union, and how other optional-chain member reads are emitted (`Option.map`).

## Deliverables

- the optional-chain tag read emitted as the option of the tag; `===`/`!==` with a literal on it as JavaScript has it (`undefined === "Ok"` is false)
- a test with rows against Node in real Lean: string and boolean tags, `undefined` and each variant

## Instructions

1. Test first: red on `main`.
2. Emit it; keep the corpus byte-identical (`gen-corpus-lean --check`).

## Acceptance criteria

- [x] `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0 (rows agree with Node in real Lean)
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Narrowing after `u?._tag === "Ok"` also narrows `u` to the variant (not `undefined`): the narrowed reads then go through the option and the variant (`narrow` already handles `Option U` read at a variant of `U`).

## Out of scope

- A property path (T-P2-80); a narrowed member resolved to another union's variant record (T-P2-82).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf33-impl-T-P6-14 · created
- Reported by the T-P6-14 reviewer as pre-existing defect (b); reproduced on a detached worktree of `main` 5c61a995 with the probe above (`lean` exit 1, the error quoted).

### 2026-12-03T02:15Z · wf37-impl-T-P2-81 · in-progress → review
- Did: `packages/translate/src/expr.ts`, three emission sites, one helper (`optionTagUnion`: the union whose tag a `field` reads on an `option` of it):
  - `field` case: `u?.<tagField>` on `Option U` is `(_root_.Option.map Union_U.tsTag u)` (before the TSL-E500 refusal of a non-tag member, which is unchanged);
  - `typeTest tagEq` case: the front lowers `u?._tag === "Ok"` (string tag) to `typeTest tagEq` on the option itself, not to a `field`; on an `Option U` it is now `((_root_.Option.map Union_U.tsTag u) == (some "Ok"))`, so `undefined === "Ok"` is false; `!==` arrives as `not` around it;
  - `eq` case: a comparison with an optional tag read on either side (`s?.success === true`, `true === s?.success`, the boolean tag goes through `eq`, not `tagEq`) lifts the non-option side with an explicit `(some …)`. Placed after the number-option and tuple paths, so a number tag still goes through `JsNum.strictEq`.
  - Test `packages/translate/test/optional-chain-tag.test.ts` + fixture `packages/translate/test/fixtures/optional-chain-tag/` (8 functions: `===`/`!==`, literal left and right, string and boolean tags, `u?._tag === undefined`, the variant read in the branch narrowed by `?:` and by `if`). 34 rows (5 `R` functions × 5 arguments, 3 `S` functions × 3 arguments: `undefined` and each variant, two payloads per `R` variant) run in Node and become `#guard`s through the real Lean compiler; one structural test pins the emission; one control guard (claims `pb(undefined)` = 1) is rejected.
  - Red on `main` (test-first, fixture + test only): 2 of 3 failed, Lean `Invalid field \`success\` … Union_S` and `u._tag` on the `Option`.
- Pitfall (narrowing): handled by the existing `narrow` (`u.getDM` then `tsAs_<tag>`); the rows `narrowed`/`narrowedIf`/`bt`/`bf` read the variant after the test and agree with Node.
- Scope amendment (§8, owner decision 2026-12-01): `vitest.config.ts` SPAWNING_TESTS gains `packages/translate/test/optional-chain-tag.test.ts` (membership only, so not in `touches` and not §7 exception (b)). `npx vitest run tests/vitest-projects.test.ts` → 1 failed (rule (d): "reaches a child-process API via …/lean-probe.ts") before; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/optional-chain-tag.test.ts` → exit 0, 2 files, 10 passed after.
- Acceptance:
  - `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0, 3 passed (34 rows agree with Node in real Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → deferred to §9 step 5 (diff matches neither §7 exception (a) nor (b))
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 636 tasks valid (2 warnings: stale trackers on the branch, by design); `gen-corpus-lean --check` as above (the only generator the diff can change; TSIR untouched).
- Pre-review gate (final tree 4b9efd62 + the SPAWNING_TESTS line): `npx vitest run packages/translate` → exit 0, 136 files, 2568 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → ok (6.8 s); `--step 71-census-freshness` → ok (65 s). Load avg during the runs 24–34 (`cat /proc/loadavg`), no flakes seen.
- Implementer mutations (each run of the named file alone, all killed):
  - M1 field branch removed → optional-chain-tag structural test + "every row agrees with Node" (Lean: projection on the option)
  - M2 typeTest option-of-union branch removed → structural + rows
  - M3 typeTest literal not lifted to `some` → structural test (Lean's `==` (`binrel%`) inserts the `Option` coercion itself, so rows still elaborate: the explicit lift is a robustness choice, equivalent in value)
  - M4 eq lift removed → structural test (same coercion note)
  - M5 eq: right-side tag read not detected (`true === s?.success`) → structural test (same note)
  - M6 eq: lift wraps an option side too → structural test
  - M7 `optionTagUnion` tag-field name check removed → `literal-tag-unions.test.ts` "a read of the candidate tag the rule did not choose is refused TSL-E500 … through an optional chain"
  - M8 eq `!=`/`==` swapped for negate → structural + rows
  - M9 field: `Option.map tsTag` replaced by the old projection → structural + rows
- Diff: `git diff --stat main...HEAD` → task file, `packages/translate/src/expr.ts`, the test, the fixture (2 files), and the one SPAWNING_TESTS line in `vitest.config.ts`: inside touches (+ the §8 membership exemption). No tracker edits on the branch.
- Claim note: the claim commit 71cf695e also added T-P2-81 to T-BLT-37's `depends_on` (V10: T-BLT-37 touches `packages/translate/src/expr.ts`), as the earlier claims of this file did.
- Out of scope, observed: `u?._tag` on a NON-optional union (`?.` on a never-nullish value) still skips the `tagged` read (the `expr.optionalChain ? undefined` guards in the `field` case) and is not emitted as a plain tag; not exercised here, not in the corpus.
- baseline-only: n/a (no full run by the implementer).
- Open: none. / Next: reviewer §9 (train).


### 2026-12-03T03:10Z · wf37-rev-T-P2-81 · review (approved (train))
- Rebased onto `main` c5e96a5e (twice: past T-P2-74's merge a91c69c3, which adds translate tests, then past three plan-only claim commits). No conflicts. The diff is inside touches, plus the one `SPAWNING_TESTS` membership line (§8 exemption, not §7 exception (b)). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` printed nothing. R4: the task lists no regenerated artifact, and the corpus is byte-identical.
- §9.1 diff vs Deliverables, Out of scope and Pitfalls: all three emission sites are reached by the fixture. Out of scope is respected. The narrowing pitfall works through the existing `narrow` (`getDM`, then `tsAs_<tag>`). Deviations: (1) the SPAWNING_TESTS line: rule (d) needs it and the §8 owner rule allows it; accepted. (2) The V10 `depends_on` edge on T-BLT-37 in claim 71cf695e: required by check-plan; accepted. (3) The `typeTest tagEq` and `eq` sites: reproduced. The fixture's string tag test reaches `typeTest`, and the boolean one reaches `eq`. Accepted. (4) `u?._tag` on a union that is never undefined, read as a value: reproduced by a reviewer probe (`function nv(u: R): string { return u?._tag }`). It emits `Option.map (fun o => o._tag) u` and Lean rejects it. The failure is loud, it comes from the same path on `main` (pre-existing), and it is out of scope. Not a bounce; it is worth filing as a follow-up. A test of the same union that is never undefined (`u?._tag === "Ok"`) is already correct, through `tsTag`.
- §9.2 acceptance (re-run):
  - `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → for the merge train (§9.1)
- §9.3 independent probes: a throwaway fixture, deleted afterwards, checked in real Lean with 26 hand-computed `#guard`s, all true. A deliberately false control guard was rejected. The cases: `switch (u?._tag)` with a variant read in a case; `u?._tag === v?._tag` with both optional; `u?._tag === t` with `t: string`; `s?.success === b` with `b: boolean`; `s?.success` as a truth value; `u?._tag ?? "none"`; `return u?._tag`; `R | null`; a call receiver `mk(n)?._tag` (its bindings are kept); and `u?._tag === "Ok"` on a union that is never undefined. A numeric-tag union is not modelled as a tagged union, so it never reaches the new code. Note: `switch` compares `Option JsString` with a bare literal, using Lean's `Option` coercion. Its values are correct; it is pre-existing switch emission.
- Reviewer mutations (each run with the test file):
  - R1: the `typeTest` option branch `==` changed to `!=` → killed: all 3 tests fail
  - R6: the `typeTest` option branch made to accept an absent value (`Option.all`) → killed: structural test, rows and control
  - R4: `optionTagUnion` made to accept a receiver that is not an option → survives the whole `packages/translate` suite. Judged equivalent: it is reachable only through the out-of-scope deviation (4) path, which Lean already rejects on `main`.
  - T1: the test's expected Node value shifted on the `undefined` rows → killed: rows test
  - T2: the test's guard made always true, together with R6 → still killed: structural test and control
- §9.4 cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 636 tasks valid (2 warnings: trackers stale on the branch, by design); `gen-corpus-lean --check` → exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/optional-chain-tag.test.ts` → exit 0, 2 files, 10 passed.
- Pre-merge gate (rebased tree, after T-P2-74): `npx vitest run packages/translate` → exit 0, 143 files, 2746 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0; `--step 71-census-freshness` → exit 0. Load was 20–46 (`cat /proc/loadavg`); no flakes.
- Full gate: not run by the reviewer (the merge train, §9.1). baseline-only: n/a.
- Verdict: approved (train)
train: ready

### 2026-12-03T05:00Z · wf37-impl-T-P2-81 · in-progress → review
- Finding (merge train wf37-train-4): "reboard: its prefix passed the targeted step-84 rerun, but the one full gate ran on the whole stack, not on this prefix alone, so it is not merged". This is a train-procedure bounce (§9.1 step 5: a green prefix boards the next train), not a defect in the diff: no code, test or fixture change was needed or made.
  - [x] reboard: rebased onto `main` 8bc33769 (28 commits past c5e96a5e; the only change among them under `packages/` or `vitest.config.ts` is another task's `SPAWNING_TESTS` line), no conflicts; branch head before the rebase a1f2c580. `packages/translate/src/expr.ts`, the test and the fixture are byte-identical to the approved diff, so the earlier implementer mutations M1-M9 and reviewer mutations stand unchanged.
- Re-run on the rebased tree:
  - `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` (inside the suite below and with `tests/vitest-projects.test.ts`) → exit 0
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (§9.1)
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 143 files, 2746 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed; `--step 71-census-freshness` → all steps passed.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (2 warnings: trackers stale on the branch, by design); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/optional-chain-tag.test.ts` → exit 0, 2 files, 10 passed.
- Diff: `git diff --name-only main...HEAD` → task file, `expr.ts`, the test, the fixture (2 files), the one `SPAWNING_TESTS` line; no tracker edits. Load 4.7-9.8 (`cat /proc/loadavg`), no flakes.
- baseline-only: n/a (no full run by the implementer).
- Open: none. / Next: reviewer re-approval, then the next merge train boards this branch alone or with a prefix that is gated as its own stack.

### 2026-12-03T05:40Z · wf37-rev-T-P2-81 · review (approved (train))
- Re-review after the train wf37-train-4 reboard. Branch base = `main` 8bc33769, no rebase needed. The bounce record (T-P2-78 commit 0310523b) shows the train was red only in `84-translate-imports`, and that failure belongs to T-P2-78: its bisect found this task's prefix green. The implementer's account holds.
- §9.1: the `packages/` diff (main...HEAD) is identical to the earlier approved diff (merge-base(a1f2c580, main)..a1f2c580) once `index` lines are ignored. The only other change is the one `SPAWNING_TESTS` line (§8 exemption). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` printed nothing. Deviations: none new. R4: the task lists no regenerated artifact, and the corpus is byte-identical.
- §9.2 acceptance (re-run):
  - `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → for the merge train (§9.1)
- §9.3 new reviewer mutations (each run with the test file, `expr.ts` restored after each):
  - P2: `eq` site, right side never lifted → killed by the structural test
  - P3: `typeTest` option site compares `(Option.map tsTag u).getD lit` with `lit` (absent equals the literal) → killed: structural test, rows, control
  - P1: field site drops `objTag.bindings` → survives the test file. Judged loud, not silent: the receiver's bindings name fresh identifiers (for example a call receiver, `expr.ts` line 701), so dropping them leaves an unbound name that Lean rejects. The fixture has no binding-producing receiver. A test gap only, not a bounce.
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (2 warnings: trackers stale on the branch, by design); `gen-corpus-lean --check` → exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/optional-chain-tag.test.ts` → exit 0, 2 files, 10 passed.
- Pre-merge gate (tree bf5c8be2 on `main` 8bc33769): `npx vitest run packages/translate` → exit 0, 143 files, 2746 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0; `--step 71-census-freshness` → exit 0; `--step 84-translate-imports` → exit 0 (the step that turned the last train red). Load was 7.5–11.6 (`cat /proc/loadavg`); no flakes.
- Full gate: not run by the reviewer (the merge train, §9.1). This is not a solo exception: no §7 (a)/(b) path, not an exit task, priority normal. baseline-only: n/a.
- Verdict: approved (train)
train: ready

### 2026-12-03T05:50Z · wf37-impl-T-P2-81 · in-progress → review
- Finding (merge train wf37-train-5, record in T-P2-78 commit cd03b0a4): "reboard: its prefix is green on the failing test (17/17 passed), but the one full gate ran on the whole stack, not on exactly this prefix". Train-procedure bounce (§9.1 step 5), not a defect in the diff; the red was T-P2-78's (`tests/stryker-lean-skip.test.ts`, prefix T-P2-81 18eecd7c → 17 passed).
  - [x] reboard: rebased onto `main` 17fc573b (7 commits past 8bc33769: T-P2-78's bounce record and T-P2-95, which touches `scripts/**` and its tests, nothing under `packages/translate` or `vitest.config.ts`), no conflicts; branch head before the rebase 18eecd7c. `expr.ts` is byte-identical to the approved diff, so M1-M9 and the reviewers' mutations stand.
  - [x] closed the test gap the last reviewer recorded (P1, field site drops `objTag.bindings`, survived): fixture function `viaCall(n)` reads `mk(n)?.success === true` (a call receiver, bound before the tag read), 3 new Node-vs-Lean rows (`n` = 0, 1, 2: `undefined`, `true`, `false`). Commit b47d3897, inside touches (test + fixture).
- Implementer mutation (new): P1 field site `bindings: objTag.bindings` → `bindings: []` → killed by "every row agrees with Node" (Lean: `viaCall` "uses 'sorry' and/or contains errors"); `expr.ts` restored, `git diff --stat` empty.
- Acceptance:
  - `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0, 3 passed (37 rows agree with Node in real Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (§9.1)
- Pre-review gate (tree b47d3897 on `main` 17fc573b): `npx vitest run packages/translate` → exit 0, 143 files, 2746 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed; `--step 71-census-freshness` → all steps passed.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (2 warnings: trackers stale on the branch, by design); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/optional-chain-tag.test.ts` → exit 0, 2 files, 10 passed.
- Diff: `git diff --name-only main...HEAD` → task file, `expr.ts`, the test, the fixture (2 files), the one `SPAWNING_TESTS` line; no tracker edits. Load 3.0-8.7 (`cat /proc/loadavg`), no flakes.
- baseline-only: n/a (no full run by the implementer).
- Open: none. / Next: reviewer re-review of the new rows (P1 now killed), then a train that gates this branch as its own prefix.

### 2026-12-03T06:30Z · wf37-rev-T-P2-81 · review (approved (train))
- Re-review after the train wf37-train-5 reboard (record in T-P2-78 commit cd03b0a4: the red test `tests/stryker-lean-skip.test.ts` is T-P2-78's, and this task's prefix was green). Branch base = `main` 17fc573b, no rebase needed; the 7 commits since 8bc33769 touch only `scripts/**`, `stryker.config.gate.mjs`, `tests/**` and plan files, nothing this task reads.
- §9.1: `git diff 18eecd7c..HEAD -- packages/translate/src/expr.ts` is empty, so the emission is the approved one. The only new code change is b47d3897 (fixture `mk`/`viaCall`, test loop over `CALL_ARGS` = 0, 1, 2), inside touches. The `SPAWNING_TESTS` line is the §8 membership exemption, not §7 exception (b). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` printed nothing. Deviation (call-receiver rows): accepted, it closes the earlier reviewer's P1 survivor (reproduced below). R4: the task lists no regenerated artifact, and the corpus is byte-identical.
- §9.2 acceptance (re-run):
  - `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → for the merge train (§9.1)
- §9.3 reviewer mutations (each run with the test file, files restored after each, `git diff --stat` empty):
  - P1 repro: field site `bindings: objTag.bindings` → `[]` → killed by "every row agrees with Node" (the implementer's claim holds)
  - Q5: `eq` option branch ignores `negate` (always `==`) → killed: structural test, rows
  - Q8: field site maps a constant tag (`fun _ => tsTag default`) instead of `tsTag` → killed: structural test, rows
  - Q9: `typeTest` option branch reduced to `.isSome` → killed: structural test, rows
  - T6 (test): `viaCall` rows' expected value pinned to 0 → killed by rows (Node gives 1 for `n` = 1)
  - T7 (test): the `viaCall` row loop emptied, together with P1 → still killed by rows: `viaCall` itself fails to elaborate, so P1 is caught by the fixture function, the rows add the value check
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (2 warnings: trackers stale on the branch, by design); `gen-corpus-lean --check` → exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/optional-chain-tag.test.ts` → exit 0, 2 files, 10 passed.
- Pre-merge gate (tree 469caead on `main` 17fc573b): `npx vitest run packages/translate` → exit 0, 143 files, 2746 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0; `--step 71-census-freshness` → exit 0. Load 5.5–10.2 (`cat /proc/loadavg`); no flakes.
- Full gate: not run by the reviewer (the merge train, §9.1). This is not a solo exception: no §7 (a)/(b) path, not an exit task, priority normal. baseline-only: n/a.
- Verdict: approved (train)
train: ready

### 2026-12-03T05:32Z · wf37-train-6 · review → done
- Train wf37-train-6 (PROTOCOL §9.1): carried T-P2-81 then T-P2-78 (both handoffs ended `train: ready`); cherry-picked
  cleanly in that order onto `main` 7f481a8c in a detached worktree (only an auto-merge of the two `SPAWNING_TESTS`
  lines in `vitest.config.ts`); R4: nothing to regenerate (no D-11 regenerated artifact in either task's touches).
- full gate: train wf37-train-6, `pnpm check` → exit 0 ("run-check: all steps passed") on the stack top c0322dec;
  vitest 3 failed | 14630 passed (14633), 1 failed | 427 passed files, the 3 failures being the KNOWN-FAILURE
  `evaluate-decision.differential` tests; baseline-only: yes. Load at start 10.45, at end 3.42. `main` did not move
  during the gate.
- Ticks "`pnpm check` exits 0". Status done.
