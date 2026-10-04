---
id: T-BLT-16
title: "Pin left-to-right evaluation of the two operands of an index read: `f(a)[g(b)]` with two failing or side-effecting operands, Node vs Lean"
phase: BLT
lane: translate
status: claimed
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
