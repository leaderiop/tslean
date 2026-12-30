---
id: T-P6-732
title: "A variable that has no value yet is undefined, and the model says null"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-30T21:03Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/block-end.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/unassigned-local.test.ts"
  - "packages/translate/test/fixtures/unassigned-local/**"
  - "packages/translate/test/mutation-stmt-pure.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-732.md"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-732
---

# T-P6-732 — A variable that has no value yet

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. Found by the census of T-P6-685.

## Goal
A read of a place that may have no value yet gives what Node gives, `undefined`, or the declaration is refused with the reason. No assumption stands for it: the source shows it.

## Why
A false theorem today, and TypeScript reports no error:
```ts
export const f = (n: number): number => { let a!: number | null
if (n > 0) a = null
return a === null ? 7 : 8 }
```
Node gives 7, 8, 7, 8 for `n` = 1, 0, 2, -3, the model 7 each time. `emitStmt` starts every `let` of an option type at `none`, also where `none` stands for `null` only (`"none": "null"`); a `let a!: null` starts at the unit value and is wrong too (Node 8, model 7); `typeof a === "undefined"` on a `string | null` gives 8, Node 7. Without the `!` the error is TS2454, which a `@ts-ignore` silences.

## Instructions
1. A census first, each place with the value of Node and of the model: a local, a closure, a module `let`, `var`, a loop body that starts again, a `switch`, a `try`, a class field with `!`; the types with and without `null` (`number`, a text, a boolean, a record, a list); read by `===`, `==`, `typeof`, `??`, truthiness, a template, `JSON.stringify`.
2. A read that provably comes after a write stays as it is. One that may come first gives Node's `undefined` where the type holds it apart from `null`, or is refused with the reason.
3. Say what each of the two costs in the real programs and the fixtures before choosing.

## Acceptance criteria
- [x] The programs above are refused with a code and a place, or have the value of Node; each has a row that was red before
- [x] Every combination of the census that is accepted has the value of Node
- [x] The price in the real programs is written down, before and after
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T21:03Z · obj-O9 · filed, claimed
- Branch `tsl/T-P6-732`, on main. The census first.

### 2026-12-30T22:02Z · obj-O9 · claimed → review
- Head: 5b27aa731 on `tsl/T-P6-732`, on main 8b5bb4280. Full review asked: it repairs a false theorem.
- **The rule.** `undefinedAt` (`packages/translate/src/types.ts`) is the one place that says what `undefined` is at a type: `none` at `T | undefined`, the carrier's own at `T | null | undefined` and at `unknown`, `()` at `undefined` and `void`, and nothing at any other type, `T | null` and `null` among them. A `let` without an initialiser starts there. Where there is nothing, a write must come before each read on every way (`TSL-E508`).
- **The proof of the write** now also takes a `switch` that has a `default`, and a `try` whose body and handler both write or leave. A `switch` without a `default` counts as a way without a write, also where the types leave no other case.
- **Three more ways to a false `null`**, all under a silenced error, found by the census of T-P6-685 and repaired here: an empty `return;` at `T | null`, `null` or a number (TS2322; `TSL-E512`); the end of a body at `null` (TS2355, TS2366; the model fails there); an argument left out at `T | null` (TS2554; `TSL-E500`). At `T | null | undefined` and at `unknown` an empty `return;` is a correct program whose text Lean refused; it has the value of Node now.
- **Census**, 21,344 programs: 23 places, the types with and without `null`, each kind of read, each compared with Node. Before: 1358 false, and two of the places (a loop that starts again, a `finally` that reads) were not tested then, because my script wrote them wrongly. After: 0 false in all 23; 1356 of the 1358 are refused, 2 have the value of Node. A closure that reads before the write (`TSL-E302`), a module `let` and a `var` (`TSL-E231`) and a class field (`TSL-E121`) were refused by the front end already. Refused now though the value was the same before: 660, all at a type with `null` and no `undefined`, read in a way that does not tell the two apart. The census ran on 33ff3dd22. After it the only change of a source is that `undefinedAt` moved from `convert.ts` to `types.ts` (9e5790a11), which the price at 5b27aa731 and the rows cover; the census was not run again.
- **What Lean still refuses**, 12 programs: `a ?? 9` at a text or a boolean without `null`. Not of this rule; it is in T-P6-740.
- **Price**, f02eed203 against 5b27aa731: 0 of 771 programs of `compare-outputs` changed, 1 new (the fixture). So refusing costs nothing there, and no assumption stands for such a read.
- **Mutants by hand**, before that move: 25 of the changed places, 22 killed. The other three mean the same: the two halves of the condition on an empty body (`do` with its end gives the same `pure ()`), and `()` for `TsLean.JsVoid.dropped` in `effect.ts` (Lean's coercion makes it that). Of 25 mutants of the first commit 23 were killed; the two that lived were in code that is gone.
- **PROTOCOL §7 at 5b27aa731:** `static-steps`, `source-readers` (`--front first`), `source-rows`, `guards` (`--front whole`) and `check-gate-readers.mjs --any --since 0` 0. tsc 0, 579 recordings and the goldens unchanged, 586 of 586 tests in 26 files.
- **Rows on the old translator** (sources of 8b5bb4280): 4 of the 5 tests are red; the fifth says only what Node gives.
- Spec: the rows of `TSL-E508` and `TSL-E512`, CCR-EL-732. Whole suites: in the gate. Flakes: none.

### 2026-12-30T22:06Z · obj-O1-rev-262 · review → done
- **Did:** read the change, approved. `undefinedAt` is the one place that says what `undefined` is at a type; a type whose only nil is `null` has none, so nothing starts at, returns or passes `null` for it any more.
- **The proof that a write comes first** (`definitelyAssigned`, `pathsOf`), asked against a walk over every path of 300,000 random statement trees (`if`, `switch` with and without a `default`, `try` with a handler and a `finally`, loops, `break`, `continue`, `return`, `throw`; each statement may throw). 92,540 have a path that reads first, and none of them is accepted; 107,676 are accepted. 24,955 are refused though no path reads first, which is safe.
- **Control:** three faults planted in the proof are found, each with wrong acceptances: a `switch` without a `default` taken as whole (86 of 40,000), the handler not taken as a path (628), the `finally` not asked (560). A fourth, the breaks of a `switch` left in, is caught by the guard after it and only refuses more. The first form of this check used a weak generator and missed the first fault; its numbers do not count.
- **Not in that check:** closures, labels and loops with an own `let`. A local that a closure, a loop or a compound assignment names before the write is refused by the default of `pathsOf`, which I read.
- **By the author, not repeated:** the census of 21,344 programs, 1358 false before and 0 after, on 33ff3dd22; the price, 0 of 771 programs; 25 mutants, 22 killed and three equal in meaning, which I read.
- **Run by me** on 5b27aa731 with the task file of main: `unassigned-local` (with Lean), `mutation-stmt-pure` and `stmt`, 60 of 60; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not run:** `pnpm check`, whole suites. Whole suites: in the gate.
