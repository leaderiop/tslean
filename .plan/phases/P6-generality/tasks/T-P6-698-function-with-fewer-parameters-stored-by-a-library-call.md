---
id: T-P6-698
title: "A function with fewer parameters that a library call stores is converted to the type of its place"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-30T12:33Z
size: S
priority: normal
depends_on: [T-P6-291]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/test/converted-function-binders.test.ts"
  - "packages/translate/test/fixtures/converted-function-binders/**"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-698 — a function that a library call stores

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6. Found by the fixture of T-P6-291.

## Goal
A function with fewer parameters than its place asks for is adapted also where a library call stores it.

## Why
```ts
type Unary = (n: number) => number
export function a(v: number): number { const f = (): number => 1; const gs = new Map<string, Unary>(); gs.set("a", f); return gs.size + v }
export function b(v: number): number { const f = (): number => v; const gs = new Map<string, Unary>([["a", f]]); const g = gs.get("a"); return g === undefined ? -1 : g(4) }
```
The emitted Lean stores `f : Unit → …` where `TsLean.JsNum → …` stands, and Lean refuses the module (`Type mismatch`, `Application type mismatch`). It is loud, and every other declaration of the module fails with it. A `const`, a record, a tuple, a list literal and a map given to another name are converted (T-P6-291). `etaFunction` keeps the arity of the value for an argument of a library call, since a row picks its callback by that arity; a value that the call stores is no such callback.

## Instructions
1. Red first in real Lean: `set`, the entries of `new Map`, `push`, `unshift`, `splice`, `concat`, `fill`, each with fewer parameters, with none, and with a rest parameter, the stored function called and not called.
2. Adapt the function by what the call does with it: one that it stores takes the type of the place, one that it calls stays as it is.

## Acceptance criteria
- [x] Every function of the fixture gives Node's value in real Lean; it is red before.
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0, or each changed file is explained.
- [x] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T13:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- T-P6-291 and T-P6-698 are one change on one branch, `tsl/T-P6-291`. `fs.push(f)` with a function of fewer parameters passed Lean only because the untyped binder of `[f]` let Lean give the whole list the type `Unit → …`; with the binder's type, the missing conversion of T-P6-698 fails that program (`dropping`, a row of T-P6-270). Both have the same `touches`: `library-args.ts` and the calls of `emitArgs` for T-P6-698, and five tests that state the text of an adapted function.

### 2026-12-30T12:50Z · obj-O6 · claimed → review
- Did: T-P6-291 and T-P6-698 in one change. Each parameter of an adapted function is written with the type that a caller passes (`fun (p_1 : TsLean.JsNum) => f ()`, `bindersOf` in `convert.ts`), so no later use of the function need tell Lean. It has the type only where the target is the Lean type of the place (`calling`): a callback of a library row takes its types from the row, and the target can say another one there (`reduce` over an option). A function that a library call stores (`push`, `unshift`, `splice`, `Map.set`, the entries of `new Map`, `concat`) is adapted to its place like one in a list literal; the `valueArgs` of the catalogue say which argument that is (`storesArgument`), and an external is declared at that type.
- Acceptance: `converted-function-binders.test.ts` exit 0: 68 functions, each run in Node and in real Lean with three inputs; before the change at least 15 of them were rejected (`failed to infer let declaration type`, `Failed to infer type of binder`), and with them the module. 66 test files of the translator: 2069 passed and one row that stated the old text, corrected; that file and 27 more (externals, library calls, builders): 559 passed. `gen-corpus-lean.mjs --check` exit 0, 161 files byte-identical, so no proof changes. Gate groups on 4d2bae8ce: `static-steps` and `guards` green; `source-readers` red only for `same-calls.ts:170` and `source-rows` only for `random-recursive-types.test.ts`, both of T-P6-458, the base.
- Tree: cace1eaca7f21590063bb11b5913d137fde2656a; on b8dc45699 (T-P6-458, done)
- Baseline-only: no
- Probes: 10 mutants, all killed; the tenth after a row for `Array.from(xs, f)`, which stores its first argument and runs the second.
- Regenerated artifacts: one recording, of the new fixture
- Flakes: none
- Evidence: `const f = (): number => 1; const g: (n: number) => number = f; return v` failed the module; it gives Node's value. `gs.set("a", f)` with such a function: `Type mismatch` before.
- Deviations: T-P6-698 was filed as a task behind this one. It has to come with it: `const fs: Unary[] = [f]; fs.push(f)` (`dropping`, T-P6-270) passed Lean only because the untyped parameter let the whole list have the type `Unit → …`.
- Open: no target type was met that Lean cannot name. Not in the Lean fixture, since the front end refuses them: a rest function pushed into a list (`TSL-E214`), `fill` on a local list (`TSL-E313`). `map` with a callback that takes nothing is an external, as before.
- Next: T-P6-273 stands on this branch.

### 2026-12-30T13:08Z · obj-O6 · review → review (the gap that a16a6959638695214 found; on the repaired T-P6-458)
- Did: a function inside the parameters or the result of a callback that the library runs has the type of its place too (`etaFunction` plans both with `calling`); only the callback itself keeps its arity. `etaRestFunction` did so already and is unchanged. The branch stands on faf1a9c81, the head of T-P6-458 whose two guards are repaired.
- Acceptance: `converted-function-binders.test.ts` exit 0, now 81 functions, 13 of them of the review: 10 were refused by Lean before. On the new base: 66 test files of the translator, 2071 passed; 358 passed in those of externals, library calls, builders and containers; `gen-corpus-lean.mjs --check` exit 0, 161 files byte-identical; the gate groups `static-steps`, `source-readers`, `guards` and `source-rows` are all green.
- Tree: 125d192b899a15a65bc3ffc29c9175bcabf79b89; on faf1a9c81
- Baseline-only: no
- Probes: a mutant for each of the two places, both killed.
- Regenerated artifacts: one recording, of the fixture
- Flakes: none
- Evidence: the programs of the review stand in the fixture, but two that the front end refuses (`forEach` with a function that writes a captured local).
- Deviations: none
- Open: a function with one more optional parameter than its place has (`(n = 5) => …` stored as `() => number`) is refused with `TSL-E512`, before and after this change.
- Next: T-P6-273 stands on this branch.

### 2026-12-30T13:08Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change of T-P6-291 with T-P6-698 and approved it. In the first round I asked for one addition, a function inside the parameters or the result of a callback that a library call runs; a8a3a5f95 has it.
- **Own programs, run in Node and in real Lean with 0, 2 and 7:** 58 on f96c02477 that the front end takes (array literal, nested list, record, default value, return, tuple, `push`, `splice`, `Map.set`, `new Map` from pairs and from a map, `reduce`, `??`, a condition). Lean accepts all that are emitted, and those without an external give Node's value. On the base about half are refused by Lean. Of `concat`, `Array.from`, `Array.of`, `fill` on a list, `flatMap` and `reduceRight`, which are externals, only the types are judged.
- **Callbacks:** 13 programs, ten of them refused by Lean on f96c02477; they are rows of the fixture now. On a8a3a5f95 also deeper results, `flatMap`, `Array.from` and a rest function as callback: no failure, and `etaRestFunction` needs no change.
- **Refused as before, loudly:** a Set of functions (`TSL-E304`, `TSL-E205`), `fill` on `new Array(n)` (`TSL-E205`), and a function that has an optional parameter more than its place (`(n = 5) => …` stored as `() => number`, `TSL-E512`).
- **Run by me on a8a3a5f95:** the six touched test files with `externals` and `library-callback-flows`, 319 of 319; `gen-corpus-lean.mjs --check`, 161 files the same; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **By the author, not repeated by me:** the hand mutants and the wider test runs. No mutant by me.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Base:** faf1a9c81, two repairs of T-P6-458 after its `done`. I ran on it and did not review it.
- **Valid for:** a8a3a5f95, and a move of it whose range-diff shows only "=" outside of generated files.
