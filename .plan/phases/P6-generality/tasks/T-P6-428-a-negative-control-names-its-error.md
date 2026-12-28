---
id: T-P6-428
title: "A negative control passes for any reason: about 148 tests ask only that Lean's exit code is not 0, which a missing module, a broken import or a wrong path gives too"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-27T22:01Z
size: M
priority: normal
depends_on: [T-P6-415]
human_gate: null
touches:
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/drt/test/**"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/**"
  - "scripts/check-lean-seam.mjs"
  - "scripts/lib/module-loads.mjs"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
  - "tests/differential/for-of-head.differential.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-473.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-473
---

# T-P6-428 — A negative control names its error

> **Filed 2026-12-27T20:54Z under PROTOCOL §16** by obj-O2, on the coordinator's order. Starts after T-P6-419.

## Goal
A test that says "Lean rejects this" passes only when Lean rejects the probed text, at the place and for the reason the test means.

## Why
Found in the review of T-P6-415: with a `lake` that kills itself, 103 such tests passed without a word from Lean. That task made a killed Lean an error. The same form still passes when the probe imports a module that is not there, does not parse, or names a declaration that was renamed.
Counted at the tip of T-P6-415 by a pattern (the enclosing test has `status … not 0` and no positive expectation about the output): 148 of the 200 tests with that assertion, in 137 files, 144 of them in `packages/translate/test`. The pattern reads the text, so the number is near, not exact.

## Read first
- `packages/translate/test/support/lean-probe.ts` and `isVerdict` in `lean-probe-cache.ts`, `packages/cli/src/lean/adapter.ts`, `scripts/check-lean-seam.mjs`.

## Instructions
1. One helper beside `lean()`: it takes the outcome, demands an error located in the probed file, and the text of the error where the test means one.
2. Every negative control uses it. Where the error found is not the one the test means, the test was wrong: repair it, and list these in the handoff.
3. A guard refuses the bare form, with no list of exceptions at the end.

## Acceptance criteria
- [x] The number of bare forms is 0, and the guard says so
- [x] With one import of the probe's header misspelled, no negative control passes
- [x] The controls that passed for another reason, by name
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:35Z — obj-O2 — status: review
- Branch `tsl/T-P6-428-on-422`, on T-P6-422 (7957a1aeb), which stands on T-P6-415.
- **Helper:** `expectRejected` (`packages/translate/test/support/rejected.ts`). Lean ends with 1, every error lies in the probed text and has a reason the test names, and each named reason is there. `FALSE_GUARD` is the text for a false `#guard`; `NOT_RUN` the one for a guard that Lean leaves out because of an error before it. 185 test files use it.
- **Guard:** rule L8 of the seam gate (merge-gate 37), with no list of exceptions: "not 0", "is 1", a comparison or an object with only the status, where a test can start Lean. It reads the exit code by its name, `status`: one that is copied to another name first is not seen, and neither is one of `lake build`. On the merged tree it found two bare forms that had come with main.
- **Controls whose guard Lean never judged, so that they passed for another reason (8):** `at-call`, `index-semantics`, `mono-defaults`, `nested-option`, `tuples`, `void-discards-option-void`, `optional-chain-calls` (two). The guard did not type-check: an error type left open, a numeral or a constructor of the wrong type, no `Inhabited`. Repaired; each is now rejected as a false claim.
- **Controls whose guard was judged, beside errors in the module (2):** `collection-constructors`, `fresh-shapes`. The text lacked the declarations of its externals. Repaired.
- Controls that mean another error than a false guard now name it, 14 of them: a type mismatch, an unknown name, a goal left open, no monotonicity, the budget of heartbeats, a recursion that is not positive.
- No repaired control showed a wrong model or a wrong translation: each wrong answer is rejected.
- **With `import TsLeen` before every probe:** 201 tests that hold a control → 201 failed, 0 passed.
- The run of all controls, the tests of the helper and of L8, and the files of cli, front and `tests/` that changed: 186 files → 420 of 422 passed; the two red ones are the two above. Those two files again after the repair, their controls → 5 of 5.
- Broken on purpose, each caught: 4 changes of the helper, 4 of the guard and its reader.
- `tests/vitest-projects.test.ts` found that the new test starts a process; it is on the list now → passed.
- Type check, seam gate and spec checks → exit 0. `pnpm check`: not run (PROTOCOL §9.2).
- **At the merge:** `spec/README.md` 1.455 and EL-PROC-02 1.127 are taken for the present stack; the numbers move with the landing. T-P6-419 adds texts too (`axiom-audit`, `cli`), which L8 judges on the merged tree.
- Next: rebase once after landing 3, then the review.

### 2026-12-28T03:00Z — obj-O2 — status: review
- The three points of the interim review (a23725fad9c9aea9e):
  1. `expectRejected` refuses an output with a panic (`PANIC at`, `Error: index out of bounds`, `backtrace:`): Lean goes on with a default value then. Two rows with recorded text, two in the real Lean.
  2. L8 also sees `expect.soft`, `toBeTruthy` and `not.toBeFalsy`, `r["status"]`, `toHaveProperty("status", 1)`, the name `exit`, and an object whose `output` is `expect.any(…)`. That a copy under another name is not seen stands in the rule's text now. No place in the repository broke the wider rule.
  3. `claimed-module-function.test.ts` names the four `unsolved goals`.
- Two `toContain("error")` that said nothing beside `expectRejected` are gone.
- The files of these changes, and the 8 whose guards call something that can panic: 13 files → 252 of 252 passed. Type check, seam gate and spec checks → exit 0.
- Next: rebase once after landing 3, then the final review.

### 2026-12-28T12:00Z · obj-O2 · review → done
- Rebased onto the second train (6f993aea7). Ten controls that came with the last trains name their error now: seven after landing 3, and callback-signatures, marked-optional-at-open-union and operand-of-a-spread. The seam gate finds no bare form.
- Run: those ten files with their tests; type check, seam gate. The other changed test files run in the gate that lands this, whose suites hold them.
- **review: approved** at 62425cfc8 by a23725fad9c9aea9e (range-diff read, the new commit whole); the final yes stands on the green gate.
