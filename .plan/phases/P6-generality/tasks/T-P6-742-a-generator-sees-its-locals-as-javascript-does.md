---
id: T-P6-742
title: "A generator that reads a local which is written later is refused, as a lambda is: every closure goes through the one place that asks TSL-E302"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: "2026-12-30T22:17Z"
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/closure.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/cli/test/**"
  - "tests/**"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-733.md"
  - ".plan/mutation-scope.json"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/components/016-construct-coverage.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-733
---

# T-P6-742 — A generator sees its locals as JavaScript does

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order, before all other work of O6. Found by T-P6-731. A wrong value on main.

## Goal
No function or delayed computation holds the value that a local had when it was made, where JavaScript reads the value it has when it runs.

## Why
`let n = 0; const e = Effect.gen(function* () { return n }); n = 5; return e` gives 5 in Node. Our text gives 0. `TSL-E302` refuses this for a lambda, and `lower/gen.ts` does not ask it for the generator of `Effect.gen`. A generator that writes a local of the function around it is the same gap; there Lean refuses the text.

## Instructions
1. Run the wrong value in Lean before the repair: a local read late, a parameter, a loop variable, an object whose binding is replaced.
2. Go through every place that makes a closure or a delayed computation: `Effect.gen` with `this` or with options, `Effect.fn`, `function*` outside of Effect, async functions, methods and getters of object literals, class members, hoisted function declarations, default parameters, `Effect.sync`, `suspend`, `promise`, callbacks given to externals. A row with the value of Node for each, or a sentence why it cannot happen.
3. One place through which all of them go, so that a new one cannot forget the question, with a guard that holds it.
4. A generator that is run where it stands (`yield* Effect.gen(…)`) may read a local that is written afterwards. Show that it runs at once: beside it a later `yield* e`, a pipe between, a fork, a `yield*` in a branch and in a loop.
5. The price: how many declarations of the recorded programs, the fixture projects and the corpus are refused now.

## Acceptance criteria
- [x] The wrong values of instruction 1 were run in Lean, and are refused with TSL-E302 now
- [x] The table of instruction 2, each row with a test or a reason
- [x] No other place of the front end can make a closure; a test is red when one does
- [x] The forms of instruction 4 that are accepted agree with Node in the DRT or in a row that runs both
- [x] The price is given
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T22:46Z · obj-O6 · claimed → review
- **Did:** the generator of `Effect.gen` goes through the same question as a lambda. `closure` in the new `packages/front/src/lower/closure.ts` is the one place of the front end that makes a `lambda` node, and it asks R-Capture (`lateCapturedWrite`) before it makes one. `lowerLambda` and `lower/gen.ts` both call it. A generator counts as run in place only when its `Effect.gen(…)` is, through parentheses, the operand of a `yield*`. Spec 007 says so (CCR-EL-733).
- **Shown first, in Lean, at the arguments 1 and 2** (Node / Lean before): a local written later 50 50 / 1 2; a parameter 51 52 / 1 2; a local written in a loop 8 9 / 1 2; an object whose binding is replaced 50 50 / 1 2; a write in a branch 1 50 / 1 2; a named effect with a later `yield*` 50 50 / 1 2; an effect given back by an effect 50 50 / 1 2. The variable of a `for (let …)`, written in the body after the closure 1 2 / 0 0. A generator that writes the local (two forms) was refused by Lean.
- **The table of instruction 2** is `CODES` in `packages/front/test/closure-capture.test.ts`: 47 forms, each reading or writing a local that is written later, each refused. By the rule itself (TSL-E302): 27, among them `Effect.sync`, `map`, `flatMap`, a field that holds an arrow, a default parameter, a function expression, a closure that gives a closure, a callback to an external. Before a closure is made: `.pipe`, `forkChild`, `Effect.gen` with `self`, `suspend`, `promise`, `try` and `Effect.fn` (TSL-E401); `Effect.fn("x")` and a `function*` outside Effect (E251); async functions (E406, E213) and `.then` (E407); methods, getters and class expressions (E214); a class with a field that reads it and a default in a pattern (E230); a hoisted function (E232); a named function expression that calls itself (E213); a function stored in a local that is written (E303). `Effect.succeed(n)` reads the local at once and is right.
- **The guard:** `tests/import-layers.test.ts` is red when another file of the front end makes a `lambda` node.
- **Price:** no program that was accepted before is refused, in the recorded programs, the corpus or the generality packages, so none of those was right before. How it was counted: only the lowering of an inline `function*` given to `Effect.gen` has a new question (`lower/expr/call.ts` calls it for nothing else; the question for lambdas is the same as before), so only a program with such a generator can change. The five generality packages (290 files) name neither `effect` nor a call of `gen`. The three files of `fixtures/corpus` that have one were extracted: no TSL-E302. The 45 fixture projects that have one (4,848 declarations, `fixtures/apps` with them) were extracted: the rule refuses nothing in them but the new fixture and `assignsOuter` of `mutation-stmt-gen`, a row of our own that writes a local from the generator; Lean refuses a text of that form, and the row expects TSL-E302 now. `record-tsir --check`: all 578 recordings are what the front end gave before. Hand mutants changed sources during the last part of that run, so it runs once more; the extraction of the fixture projects was on a still tree.
- **Refused though the values agree today**, when the local is written later: `yield* Effect.map(Effect.gen(…), f)`, `yield* (c ? Effect.gen(…) : …)`, `yield* (Effect.gen(…) as E)`, `yield* Effect.all([Effect.gen(…)])`, and `return Effect.gen(…)` in a branch before the write. It is the line that lambdas have.
- **Acceptance:** `generator-capture.test.ts` of `packages/translate` runs 8 accepted generators in Node and in Lean at two arguments each: in place alone, in a loop, a branch, a `while`, an element of a list, twice through a named effect, and two without a later write. The control is red.
- **Tree:** 8a891d2a3 on 1f5c63b08 (`main`). It does not need T-P6-722.
- **Regenerated artifacts:** none.
- **Probes:** 7 hand mutants, 7 killed. By the table: every generator in place; any parent counts as `yield*`; a `yield*` further out counts; no question for a generator. By `capture-read.test.ts`: every lambda in place. By the row of the accepted forms: no generator in place; parentheses not looked through.
- **Evidence:** the gate groups `static-steps`, `source-readers`, `guards` and `source-rows` are green on 8a891d2a3. The new tests, `capture-read`, `mutation-stmt`, `import-layers`, `mutation-scope` and `value-printer-guard` are green. The whole front suite was still running when this was written; the reviewer ran his own.
- **Flakes:** none seen.
- **Deviations:** `diagnostics.ts` and the spec files 004 and 016 stood in `touches` and did not need a change.
- **Open:** `pnpm check` is left to the sentinel (§9.2).
- **Next:** the next head of T-P6-722, then T-P6-731.

### 2026-12-30T22:47Z · obj-O1-rev-262 · review → done
- **Did:** read the change, approved. `closure` asks R-Capture for the generator of `Effect.gen` as for a lambda, and it is the one place of the front end that makes a `lambda` node. The code is 8a891d2a3; 84f5a4e6c changes only this file.
- **Other delayed forms than those of the table:** 114 small declarations, 35 of them TSL-E302, 22 accepted, the rest refused by other rules. Late or inside writes through an object, a list, a map, a set, a cast, `n!`; `this`; a `const` declared later; lazy iterators (E313, E314, E215, E213, E205 and others). An effect in a branch, a list, a record, a `catch` block, the head of a `for`, a `do…while`, before a `finally` or a `+=`; a rest, a destructured and a defaulted parameter; an in-place generator, a lambda and an array callback inside a delayed generator; a lambda that makes a generator (E302).
- **Before the change** nine of them, compared in Lean, gave another value than Node: 1 for 50 and the like.
- **The accepted ones:** 16 functions at three arguments, 48 comparisons of Lean with Node, all equal; a control for each is red. Among them `t += yield* Effect.gen(…)`, an in-place generator in the condition of an `if` and of a `while`, and closures over the variable of a `for`. Two more functions call an external without a definition, where a comparison says nothing; I read their text.
- **By the author, not repeated:** the price (nothing refused that was accepted), the seven mutants, the table of 47 forms in Node.
- **Run by me** on 8a891d2a3: 18 test files, 594 of 594 (`closure-capture`, `generator-capture`, `mutation-stmt`, `import-layers`, `mutation-scope`, two on the generator's emission, and each test file of the front end that names TSL-E302); `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Open when this was written:** the author's run of the whole front suite and the second `record-tsir --check`; the author says at once if one is red.
- **Not run:** `pnpm check`, whole suites. Whole suites: in the gate.
