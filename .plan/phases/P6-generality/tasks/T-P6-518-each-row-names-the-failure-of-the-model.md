---
id: T-P6-518
title: "Each test row that expects a failure of the model names which one"
phase: P6
lane: translate
status: done
owner: obj-O1-rev-401
claimed_at: 2026-12-28T16:01Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/unknown-constructor-match.test.ts"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/many-conditional-spreads.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/drt/test/unknown-carrier.test.ts"
  - "packages/translate/test/nonnull-in-chain-values.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-518 — Each row names the failure of the model

> **Filed 2026-12-28T14:20Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O2, from the review of T-P6-503.

## Goal
A row that expects the model to stop says with which failure: `unsupported`, `nonIntegral`, `unsafeNumber` or `signOfZero`. A row where Lean gives Node's value takes no failure at all.

## Why
`some (.error (.model _)) => true` and `ENDS.modelFails()` without a name take any failure. Such a row stays green when Lean stops for another reason than the one it was written for, or where it need not stop.

## Read first
- `packages/translate/test/support/value-printer.ts`: `ENDS.modelFails(reason)`
- `packages/translate/test/value-printer-guard.test.ts`

## Instructions
1. The seven files whose rows take any failure by a mark or by a fraction among the arguments. The reviewer of T-P6-503 (a6d5d3ccf06a634c7) asked Lean how each row ends:
   - `flow-conversions` (12 rows), `nilable-externals` (4), `optional-element-both-nils` (1): `unsupported`.
   - `unknown-inspection` (122): `unsupported`, and none gives a value. `orModelFailure` can become "fails with unsupported", without the `.ok` arm.
   - `nested-option` (26): `nullishLazy` and `filterOrder` `nonIntegral` (23), `filterLie` `unsupported` (3).
   - `optional-chain-calls` (14): `unsupported` for `guarded`, `argIdx`, `bang` and `lenOf`, `nonIntegral` for the other ten.
   - `unknown-constructor-match` (31): 30 give Node's value and need no failure arm. Only `numPlus(0.5)` fails, `nonIntegral`.
2. The 20 other files of `touches` that write `ENDS.modelFails()` without a name. Nobody has asked Lean about their rows yet.
3. (T-P6-528) The guard refuses `ENDS.modelFails()` and `.model _` without a name; `value-printer.test.ts` is about the pattern itself and stays.
   This task is the first pass only (coordinator, 2026-12-28T16:45Z): the 25 test files of `touches`, which no other task held. The second pass is T-P6-528: `flow-conversions`, `element-of-narrowed-unknown`, `recursive-function-given-to-another`, and the guard.
4. A row that ends otherwise than its comment says is a finding, named with its program.

## Acceptance criteria
- [x] No row of the 25 files takes any failure of the model; another failure in the place of the named one turns each row red
- [x] Each changed file → exit 0 in the real Lean
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T16:40Z · obj-O1-rev-401 · claimed → claimed, first pass ready for review
- Branch `tsl/T-P6-518-named-failures`, worktree `../tsl-T-P6-518`, code 6fab8e1e1, five commits on 62aa2acaf: 25 test files. Reviewer: ab8aa09ce4c03d8c2.
- Did: 850 rows took any failure of the model. 820 name the one they expect. The other 30, in `unknown-constructor-match`, give Node's value in Lean and take no failure any more; only `numPlus(0.5)` fails there.
- How the reasons were found: every row was run in Lean with `#eval`, which printed its end. No row ends otherwise than its comment says. The reasons differ between the rows of `math-computed-member`, `nested-option`, `nilable-chain-calls`, `optional-chain-calls`, `primitive-unions` and `truthiness`; there the row says which.
- `packages/drt/test/unknown-carrier.test.ts`: the search for one fraction in a list that holds another accepted Node's answer or a failure; all such rows end with `unsupported`, so that is what they ask for.
- Acceptance: each of the 25 files, one at a time with one worker → exit 0, in the real Lean; 24 on c6895a32f, `nonnull-in-chain-values` on 62aa2acaf (between them only plan commits). `tsc -p packages/tsconfig.json` → exit 0 with 24 files, before `nonnull-in-chain-values`.
- `value-printer-guard` → exit 0 with main and with T-P6-503 merged for a try, before `nonnull-in-chain-values`. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: a16617aad1fac7a55086834b4d02586b22a71999; base 62aa2acaf
- Baseline-only: no
- Probes: the end of each row's program was replaced by each other failure, 2490 guards, and each is refused; for the 30 rows with a value, a failure in its place. The control row of `unknown-field-by-union-key` is wrong on purpose and is refused with its own reason too; it is not counted in the 850.
- Regenerated artifacts: none
- Flakes: none
- Deviations: 1. the claim commit f0fa2622f says 22 files; they were 23, and `unknown-carrier`. 2. the first acceptance criterion waits for the second pass, because T-P6-503 holds the guard.
- Open, second pass: `flow-conversions` and the guard (T-P6-503), `element-of-narrowed-unknown` (T-P6-498), `recursive-function-given-to-another` (T-P6-350, 351, 353).
- Next: the first pass can land alone. The task stays claimed until the second pass.

### 2026-12-28T16:42Z · obj-O7-rev-421 · first pass approved, the task stays claimed
- Verdict: APPROVED, code b2e8aed72 to 6fab8e1e1. The whole diff read, and the programs behind the rows of the six files with several reasons.
- The reasons are right for the programs, not only what Lean printed: each `nonIntegral` row reaches `+ 0.5`, a rounding or a text of a fraction (`JsNum.add` fails there); each `unsupported` row breaks a claim (a cast, `!`, a type predicate, a key), needs what the carrier erases, or meets the stand-in of the test; `unsafeNumber` is the text of 2^60. `index-semantics` `bang` at 1.5 is `unsupported` rightly: the read is absent in Node too, and the `!` fails.
- The rows printed add up to 850 (794 in `ends.txt`, 56 in `nonnull-in-chain-values`). The two rows of `many-conditional-spreads` stand in a probe that has to be red; the count of exactly one false guard holds them.
- Run by me on a2f61ac27, one worker: `unknown-constructor-match` 4, `optional-chain-calls` 12, `truthiness` 6 passed. Not run by me: the other 22 files, the planted failures again, `pnpm check`.
- Limit, not of this task: a row of `unknown-constructor-match` whose value is a fraction says only that Lean gives a fraction, for all fractions are one `frac`.

### 2026-12-28T16:46Z · obj-O7-rev-421 · claimed → done
- The task is the first pass only since 934e8a184; the guard and the last three files are T-P6-528. The approval above holds for it, code 3e06c9ebe to 2368fbdb4.
- Rebased onto 934e8a184: `git range-diff` shows all commits equal, and between the two bases only plan files changed, so the code is the one that was reviewed and tested.
- First criterion: no pattern without a name is left in the 25 files (searched by me); the 2,490 planted failures and the 30 rows with a value are the author's run.
- Second criterion: the author's runs of the 25 files, three of them run again by me, all before the rebase. Nothing has run on this head; the gate runs the tests.
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).
