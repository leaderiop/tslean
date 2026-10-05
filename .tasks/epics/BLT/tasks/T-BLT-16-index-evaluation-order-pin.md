---
id: T-BLT-16
title: "Pin left-to-right evaluation of the two operands of an index read: `f(a)[g(b)]` with two failing or side-effecting operands, Node vs Lean"
phase: BLT
lane: translate
status: done
owner: impl-T-BLT-16
claimed_at: 2026-10-04T23:24:00Z
size: S
priority: normal
depends_on: [T-BLT-13]
human_gate: null
touches:
  - "packages/translate/test/index-eval-order.test.ts"
  - "packages/translate/test/fixtures/index-eval-order/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.17]
fulfils: []
relates: [T-BLT-13, T-BLT-15, T-FLOW-05]
---

# T-BLT-16 — Pin the evaluation order of an index read's operands

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-13 reviewer's mutation O4 (survivor). It is a new task, not a deliverable of T-FLOW-05: T-FLOW-05 is the translator's conversion point (flow positions and the non-null unwrap) and rewrites `emitIndex` only where a conversion is inserted; ordering of operand bindings is not a conversion and would be lost in that task's acceptance. This task adds tests only. It changes no `src`.

## Goal
A translator test, Node vs Lean, in which both operands of an index read are observable (each throws a distinct error, or each mutates shared state in a distinct way), so that swapping the order in which `emitIndex` concatenates the container's bindings and the index's bindings is caught. After this task mutation O4 is KILLED.

## Why
ECMAScript evaluates `a[b]` left to right: the container expression `a`, then the index expression `b`, then the lookup. `emitIndex` (`packages/translate/src/expr.ts`, the unchained read: `bindings = [...arr.bindings, ...idx.bindings]` at about `:1153`, and the `match` form of the chained read at about `:1164-1167`) emits the container's ANF bindings first and the index's second, which is correct. The T-BLT-13 reviewer swapped the two in the unchained read and the whole `packages/translate` suite (52 files, 450 tests) stayed green: nothing pins the order, and `main` had the same untested order before T-BLT-13. A reordering is a silent wrong behaviour whenever both operands can fail or have effects (which operand's error is reported; which state change is observed first), and it is exactly the kind of edit T-FLOW-05 (which rebases over `emitIndex`) and T-BLT-15 (which adds a flatten around it) can make by accident.

## Findings addressed
- **C03.17** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-03:** the translator is the single owner of how a built-in read lowers. Evaluation order of its operands is part of that lowering and is pinned by a differential test, not re-decided. Spec 012 section 4 and 014 section 3 (bracket read) are not changed.

## Read first
- `packages/translate/src/expr.ts#emitIndex` (both the unchained read and the chained `match` form) and the ANF header comment ("Bindings are emitted in LEFT-TO-RIGHT JS evaluation order").
- `packages/translate/test/index-semantics.test.ts` and `fixtures/index-semantics/` (T-BLT-13): the Node-vs-Lean row shape, the `lean()` helper from `support/lean-probe.ts`, `moduleText`, and how a Lean `error` row is asserted.
- `packages/translate/test/` for an existing evaluation-order test to copy the "two failing operands" pattern from (`rg -n "left-to-right|evaluation order|order of evaluation" packages/translate/test`), and for how a mutated parameter or a thrown error is compared (the T-BLT-13 `lean: "error"` rows do not compare the message; this task needs the message or the state).
- T-BLT-13's handoff, review entry, mutation list (O1 to O10).

## Deliverables
1. **`packages/translate/test/fixtures/index-eval-order/input.ts` (+ `tsconfig.json`):** small functions where both operands of an index are observable. At least:
   - `bothThrow(a: number[], b: number[]): number` = `first(a)[second(b)]` with `first` throwing `Error("A")` and `second` throwing `Error("B")` (helpers declared in the fixture and kept within the extractable subset); Node reports `A` first.
   - the same for a string container (`s[i]` path, `JsString.get`).
   - a state variant: both operands call a helper that appends a distinct marker to a shared array parameter (`log.push(1)` in the container operand, `log.push(2)` in the index operand), the function returns the log; Node gives `[1, 2]`, a swapped order gives `[2, 1]`.
   - the chained forms `o?.xs[g(b)]` and `xs?.[g(b)]` (`match` arm): with the receiver absent the index operand's effect must NOT happen; with it present, container effect then index effect.
   - a nested read `f(a)[g(b)][h(c)]` (order A, B, C).
2. **`packages/translate/test/index-eval-order.test.ts`:** the differential test. Each row runs the function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean through `lean()`. For the throwing rows the Lean result must be the error carrying the FIRST operand's error (compare the thrown value or the model's error payload, not just "is an error"); for the state rows the returned log must equal Node's.
3. **Mutation proof (recorded in the handoff):** O4 (swap `arr.bindings` and `idx.bindings` in the unchained read) KILLED; the same swap in the chained `match` arm KILLED; dropping the container bindings in the `match` form KILLED; moving the index bindings out of the `some` arm (evaluated even when the receiver is absent) KILLED by the absent-receiver row. Any survivor is justified or pinned.

## Interface
```ts
// no source interface changes. Tests (index-eval-order.test.ts, Lean-compiled through lean()):
//  - bothThrow([..], [..])        Node: throws "A"   Lean: error carrying "A"
//  - bothThrowStr(..)             same for s[i]
//  - bothLog(log)                 Node: [1, 2]       Lean: [1, 2]
//  - chainAbsent(undefined, log)  index operand's effect does not run; log stays []
//  - chainPresent(o, log)         container effect, then index effect
//  - nested3(a, b, c)             A, then B, then C
```

## Instructions
1. Write the fixture and test against current `main`; they must pass (the order is correct today).
2. Apply the mutations of Deliverable 3 one at a time; each must turn the test red. Record the control per mutation in the handoff (command, failing row).
3. Revert each mutation. Run `pnpm exec vitest run packages/translate/test/index-eval-order.test.ts` and `pnpm exec vitest run packages/translate`.
4. If the rows cannot be written in the extractable subset (a helper that throws, or a shared-array push, is refused), say so in the handoff and use the nearest observable pair the subset admits (for example two `Result`-style failing arithmetic operands, `1 / 0`-like checked operations whose model errors differ); do not weaken the assertion to "is an error".

## Tests replaced (deleted / moved)
- **New at the interface:** `index-eval-order.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `index-semantics.test.ts` (T-BLT-13), `optional-length.test.ts`, the Node-vs-Lean suites, goldens, corpus.

## Acceptance criteria
- [ ] `pnpm exec vitest run packages/translate/test/index-eval-order.test.ts` -> passes; every `#guard` agrees with the Node value, including which error is reported.
- [ ] Mutation O4 (swap `arr.bindings` / `idx.bindings` in the unchained read) -> the test fails (KILLED), command and failing row recorded; the three further mutations of Deliverable 3 are each KILLED or justified.
- [ ] `git diff --stat main...HEAD` shows no change under `packages/*/src`, `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`.
- [ ] `pnpm exec vitest run packages/translate` -> exits 0.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- A thrown-error assertion that only checks "Lean is not `.ok`" passes under the swapped order; the test must compare WHICH error (or the log order). That is the whole point of the task.
- Do not call the helpers through an `extCall`/opaque path whose own evaluation order is not the subject; use functions declared in the fixture.
- Evaluation order of the arguments of a call, of binary operators and of object literals is the same class of defect but not this task; if the new test reveals a wrong order elsewhere, file it (PROTOCOL 6.5), do not fix it here.

## Out of scope
- Any change to `expr.ts` (this task adds a test; if a mutation survives because the code is wrong, stop and file it).
- Evaluation order outside the `index` node (calls, operators, literals).
- T-BLT-15's flatten and T-FLOW-05's non-null unwrap: when those merge, this test is a regression guard for them.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T00:00Z · impl-T-BLT-16 · claimed → review
- Did: `packages/translate/test/fixtures/index-eval-order/{input.ts,tsconfig.json}` and `packages/translate/test/index-eval-order.test.ts` (Node-vs-Lean through `lean()`, 2 tests: all rows; a control that the wrong operand's error is rejected and the right one accepted). `index-eval-order.test.ts` added to `SPAWNING_TESTS` in `vitest.config.ts` (rule (d)). No `src` change: no ordering defect found; `emitIndex` is correct today.
  Rows (every one compares WHICH error: Node's thrown value as the DRT's `encodeUntyped` JSON against `TslValue.toJson v`, or the returned value): `f(a)[g(b)]` array (`bothThrow`) and string (`bothThrowStr`), all four failure combinations; chained `f(a)?.[g(b)]`, `f(o)?.xs[g(b)]`, `f(o)?.s[g(b)]` with absent and present receiver (absent receiver + throwing index must return `undefined`); nested `f(a)[g(b)][h(c)]` (all 8 subsets); `f(a)?.[g(b)]?.[h(c)]` (absent receiver, present, present with an absent middle link: later operands skipped); one-operand-observable rows (`pureIdx`, `pureIdxChain`, `pureContainer`, `pureContainerChain`). The test also states the expected order independently (`reported(row)`) and checks Node against it, and asserts that A, B and C each get reported by some row.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/index-eval-order.test.ts` exit 0, 2 passed
  - `pnpm exec vitest run packages/translate` exit 0, 53 files / 452 tests (run before the one-operand rows were added; the new file alone re-run after: exit 0)
  - `git diff --stat main...HEAD`: only the 2 fixture files, the test, `vitest.config.ts` (+1 line) and this task file; nothing under `packages/*/src`, `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (280 tasks); `pnpm exec vitest run tests/vitest-projects.test.ts` exit 0, 7 passed
  - `node .tasks/tracker.mjs` exit 1 on the branch ONLY because `.tasks/TRACKER.md` still says `claimed` (it is edited on `main` only, PROTOCOL §5); it exited 0 at claim time on `main`
  - `pnpm check` (vitest.config.ts changed, full run required): exit 1, 3 KNOWN-FAILURE lines (the evaluate-decision.differential tests) plus ONE unexpected failure, `packages/drt/test/tsrunner.property.test.ts > openTsRunner: totality ... (1000 sequences)`: `call 0 (diamond) gave timeout: expected [ 'returned' ] to include 'timeout'`, a timing assertion. Load average during the run was 120 to 135 (other agents). Re-run alone, same load (about 124): same failure. See Flakes. Every other step green, including the generators' `--check` steps (goldens, corpus, digest unchanged).
- Tree: `git rev-parse HEAD^{tree}` recorded by the reviewer; base e09260f7 (claim commit on main 53994234).
- Baseline-only: no (one load-induced timeout in a file this task does not touch; see Flakes)
- Probes (each applied to `packages/translate/src/expr.ts#emitIndex`, test run, reverted with `git checkout`; failing rows are Lean `#guard` errors in the probe, or a compile error where the mutation leaves an unbound name). Command for each: `pnpm exec vitest run packages/translate/test/index-eval-order.test.ts`, exit 1 for every mutant.
  - O4: unchained `bindings = [...idx.bindings, ...arr.bindings]` KILLED (2 tests fail: the bothThrow/bothThrowStr rows with both operands failing, and the control `bothThrow ... true true` expecting "A")
  - M2: chained `match` form, index bindings hoisted BEFORE the container's KILLED (chainArr/chainObj/chainStr/nestedChain both-fail rows report "B")
  - M3: chained `match` form drops `arr.bindings` KILLED (compile error: container call result unbound)
  - M4: chained form evaluates `idx.bindings` before the `match`, i.e. also when the receiver is absent KILLED (absent-receiver rows with a throwing index: Node `undefined`, Lean error)
  - M5: swap applied only on the unwrapped (non-option result) path KILLED
  - M6: chained form with a pure index drops `arr.bindings` (`bindings = []`) first SURVIVED (fixture's index always had a binding); added `pureIdxChain`, then KILLED. Not a listed mutation, found by my own extras.
  - M7: unchained read drops `arr.bindings` KILLED (compile error)
  Survivors after the final test: none.
- Regenerated artifacts: unchanged (no generator input changed).
- Flakes: `packages/drt/test/tsrunner.property.test.ts` fails with the diamond timeout assertion, in the full run and alone, with load average 120 to 135 (machine saturated by concurrent agents, PROTOCOL §14). Not re-passed alone because the load never dropped; the file and everything it imports are untouched by this branch. Reviewer: re-run it alone on a quiet machine.
- Evidence: commit SHAs on branch `tsl/T-BLT-16-index-eval-order`.
- Deviations: (1) The state variant (`log.push(1)` / `log.push(2)` on a shared array parameter) is not expressible: a built-in that mutates a non-fresh receiver is refused TSL-E313 (verified: all helpers that pushed to a parameter were refused). Per task Instructions step 4 the observable is the thrown string, compared by value (not "is an error"). Accepted. (2) The error values are strings (`throw "A"`) rather than `Error("A")`: strings encode exactly under `TslValue` (T-P2-39), which makes the comparison a value comparison; accepted. (3) Fixture uses `noUncheckedIndexedAccess: false` so `f(a)[g(b)][h(c)]` type-checks without `?.`; the checked form is covered by `index-semantics.test.ts` and by the `?.[]` rows. (4) `vitest.config.ts` +1 line in `SPAWNING_TESTS`, as the task's `touches` omit it; no other in-flight task rewrites that array entry (T-FLOW-05 appends its own).
- Open: none. Not in scope and not investigated: argument/operator/object-literal evaluation order (task Pitfalls).
- Next: when T-FLOW-05 (non-null unwrap in `emitIndex`) and T-BLT-15 (flatten) merge, rebase and re-run this test: it is their regression guard. Rebase conflicts to expect: the `SPAWNING_TESTS` array in `vitest.config.ts` (keep both lines).

### 2026-10-05T02:20Z · rev-T-BLT-16 · review → done
- Verdict: APPROVED. Did: read the diff against Deliverables / Out of scope / Pitfalls; re-ran acceptance; mutation-tested; cheap gate; rebased onto main 550da0f6; one full `pnpm check`.
- Order oracle is independent of the Node run: `reported(row)` states the left-to-right answer (first failing operand; a chain stops at an absent link), Node's thrown value is asserted against it for every throwing row, and A, B, C must each be reported by some row. Matches ECMAScript (container, then key expression; for `a?.[e]`, `e` only when `a` is not nullish). Encoding: the thrown string goes through the DRT `encodeUntyped` to JSON and Lean's `TslValue.toJson v` must equal it, so "A" vs "B" vs "C" differ; the control test proves the probe rejects the wrong operand's error and accepts the right one. Vacuity: operands throw distinct tags, so a swap cannot be masked; no row has both operands throw the same value.
- Acceptance (real exit codes): `pnpm exec vitest run packages/translate/test/index-eval-order.test.ts` exit 0 (2 passed); after rebase the same file + `tests/test-tree-purity.test.ts` + `tests/vitest-projects.test.ts` exit 0 (23 passed); `git diff --stat main...HEAD`: only the task file, 2 fixture files, the test and `vitest.config.ts` (+1 line); nothing under `packages/*/src`, goldens, corpus. Cheap gate: `pnpm typecheck:packages` 0, `node scripts/check-front-hygiene.mjs` 0, `node scripts/check-plan.mjs` 0, `node .tasks/tracker.mjs` 1 only for the stale TRACKER (regenerated on main at merge, PROTOCOL 5).
- Mutations (each on `emitIndex`, command `pnpm exec vitest run packages/translate/test/index-eval-order.test.ts`): O4 KILLED; M2 KILLED; M3 KILLED; M4 KILLED; M7 KILLED; own X1 (swap only for strings) KILLED; X2 (chained, pure index: drop container bindings) KILLED; X5 (swap for non-strings only) KILLED; X3 (container bindings duplicated), X4 (index bindings duplicated), X6 (container bindings re-run inside the `some` arm) SURVIVED. M5/M6 not re-run (covered by X1/X5/X2). Survivors justified: a double evaluation is only observable through an effect, and the extractable subset has none besides throwing (probed: closure counter refused TSL-E302, `log.push` on a parameter refused TSL-E313; a repeated throwing call throws the same value). Not fixable by a test in this subset; revisit if effectful helpers become extractable.
- Full gate: after load fell to 21 (polled `uptime` every 60 s from 154), `pnpm check` on the pre-rebase tree (base e09260f7) exit 0, exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential), 220/221 files passed, 6990 tests passed; the tsrunner.property flake did not occur (load 17 to 34 at the end). main then moved to 550da0f6 (T-TRK-07: `features/`, `tests/test-tree-purity.test.ts`, task files; no packages/translate); rebased and re-ran the affected files above, green. baseline-only: yes.
- Notes: implementer's tsrunner.property failure under load 120-135 is the known flake (T-RUN-08); not reproduced here. No qadi writes.
