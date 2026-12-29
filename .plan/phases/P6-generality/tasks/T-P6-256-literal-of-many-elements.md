---
id: T-P6-256
title: "A list literal of some 1000 to 3000 elements is emitted and rejected by Lean (`maximum recursion depth`)"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-29T17:36Z
size: S
priority: normal
depends_on: [T-P6-227, T-P6-360]
human_gate: null
touches:
  - "lean/TsLean/List.lean"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/literal-size.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/fixtures/literal-of-many-elements/**"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-643.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "tests/import-layers-translate.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-643
---

# T-P6-256 — a long list literal is a term too deep for Lean

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf181-impl-T-P6-227, from its probes. Loud: the whole module fails in Lean.

## Goal
A list or object literal of any size is Node's value in Lean, or a located refusal.

## Why
Two recursions of Lean run along a list literal, each measured on Lean 4.34.0 with `maxRecDepth` 512:

| Where | Elements | Passes | Fails |
|---|---|---|---|
| a constant that is a pure term | numbers | 2000 | 3000, elaborator |
| the same | lists of one number | not measured below 3000 | 3000, code generator |
| a constant with a computation | numbers | 1500 | 1600, elaborator |
| the same | lists of 1 number | 1100 | 1200, code generator |
| the same | lists of 2, 4, 10 numbers | 900, 800, 500 | 1000, 890, 600, code generator |

The draft of T-P6-227 refuses the constant with a computation (`LITERAL_DEPTH`, `LITERAL_WEIGHT` in `funs.ts`). The pure constant is still emitted and rejected. A literal in a function body was not probed.

## Read first
- `packages/translate/src/expr.ts`: the `array` case; `packages/translate/src/print.ts`: `jsStringTerm`, which writes a long text in pieces for the same reason
- `packages/translate/src/funs.ts`: `emitConstant`, `literalDepth`, `literalWeight`

## Instructions
1. Record the pure constant and the function body red in Lean, with numbers, texts, pairs and records.
2. Prefer an emission Lean takes at any size (pieces, each a definition of its own or appended) to a limit. If a limit stays, it holds for every declaration, and the refusal is located.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/literal-of-many-elements.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A concatenation of many parts (T-P6-234).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/array.ts`, `expr/flat-chains.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-29T17:36Z · obj-O6 · todo → claimed
- Claimed on the coordinator's order. Branch `tsl/T-P6-256` on `main`.

### 2026-12-29T18:14Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` follow the change: the size of the literals has a module of its own (`literal-size.ts`), the scope says whether a declaration's lists are cut, the library has `TsLean.List.ofPieces`. `expr/flat-chains.ts` is not needed. `CCR-EL-643` is reserved: EL-COMP-008 names the old limit.

### 2026-12-29T19:07Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `tests/import-layers-translate.test.ts`: the new module `literal-size.ts` needs a layer (`text`: it imports nothing of the translator).

### 2026-12-29T19:28Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `builders.ts`, `effect.ts`, `facade.ts`, `expr/lib-call.ts`, `expr/rebinding.ts` and `splice-rebinding.test.ts`: the review found that the arguments of `push`, `unshift` and `splice` are a list too, and by the same look those of `Math.max`, `Math.min` and of a port operation with a rest parameter.

### 2026-12-29T19:05Z · obj-O6 · claimed → review
- Did: a declaration whose list literals weigh more than 1200 together has them written in pieces: `TsLean.List.ofPieces [fun _ => [..], fun _ => [..]]`, each piece 256 at most. Weight: 4 for a list or an object, 1 for any other value. Lighter declarations are written as before, so the corpus is byte-identical.
- Why functions: Lean 4.34.0 recurses twice. The elaborator recurses along the literal; `[..] ++ [..]` cures that. The code generator recurses along the values that one definition allocates, also over the appended pieces; a function of its own for each piece cures that.
- What is left is Lean's budget of 200000 thousand heartbeats, which is counted and is the same on every machine. Measured, thousand heartbeats for one unit of weight: a number 9 to 11, a text 9 to 10, a number at an optional type 11 to 14, a boolean 4, records, pairs and lists 2 to 5. Optional numbers: 10000 pass, 16000 fail. Plain numbers: 14000 pass, 20000 fail. So the limit is a weight of 10000 for a function or a pure constant (`TSL-E500`, `TSL-E502`, the weight and the limit in the text), and 4400 as before for a constant that is computed, whose value the kernel evaluates too.
- The limit of 1350 nested elements (`LITERAL_DEPTH`) is gone: a computed constant of 4396 numbers is accepted now, 1600 was refused.
- Rows: 19 exports, Node against Lean: numbers, texts, booleans, options, pairs, records, records of a union, lists of lists, beside a spread, in a map, in a function, in a lambda, in a computed constant, and the largest that is accepted (9996 elements). One past each limit is refused. The control emits a list far past the limit unchecked, and Lean stops at the heartbeats.
- Acceptance on 2c4922198 (base 6c8a686fd of `main`): `literal-of-many-elements` and `constant-kernel-budget` with 80 further files of `packages/translate/test` that hold lists, constants or builders: exit 0, 82 files, 1654 passed. `gen-corpus-lean --check`: exit 0, 161 files byte-identical. `record-tsir --check`: exit 0, 505. `lake build TsLean.List`: exit 0. `tsc`: exit 0.
- Mutants by hand: 14, all killed; one (`an object weighs like a list`) only with a new assertion. One of the kills is by time: with every element at weight 1 Lean does not come to an end.
- Red before: the measurements in *Why*; on `main` a pure constant of 3000 numbers is emitted and Lean rejects the module.
- Regenerated: the recordings of the two fixtures.
- Flakes: none.
- Deviations: 1. `files` differ from the filing (amendment above). 2. The whole suite of `translate` was not run, only the 82 files.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Open: none. A concatenation is T-P6-234, a large type T-P6-273.
- Next: review.

### 2026-12-29T19:07Z · obj-O6 · note
- The gate group `guards` was red on the first head of this branch: `literal-size.ts` had no layer. It is in `text` now. `static-steps`, `source-readers` and `source-rows` were green on that head.

### 2026-12-29T20:30Z · obj-O6 · claimed → review (second time)
- The review by a16a6959638695214 of f8514f51e found three gaps, all closed:
  1. The lists in a block inside a list (`[() => { return [ … ] }]`) did not count. `literalWeight` goes through statements now.
  2. `push`, `unshift` and `splice` write their arguments as a list of their own, whole. They, `Math.max`, `Math.min` and the rest list of a port operation go through the same `listTerm`. The arguments of a library call count as a list when they are more than 4.
  3. Many spreads in one literal were appended one after the other, whole. A spread is an item of a piece now and counts 4 beside its list.
- Red before: with the change undone at one place at a time (mutants `push`, `from`, `lib-pieces`, `port`, `max`, `min`, `arr`, `block`, `spread-own`) `literal-of-many-elements.test.ts` is red each time.
- The fixture is two programs now: `input.ts`, and `calls.ts` with `refused.ts`. In one program the front end took more than 7 minutes: `trustedKeys` in `packages/front/src/ownership/exact.ts` compares the arguments of each call two by two when a record of the program has an optional field, and a call here has up to 10000. That is not of this task; it is reported to the coordinator.
- Acceptance: 66 test files of `packages/translate/test` (facade, builders, effects, ports, constants, literals, arrays, corpus): exit 0, 775 passed. After the last test row: `splice-rebinding`, `facade*`, `literal-of*`, `import-layers*`, `check-test-types`: exit 0. `gen-corpus-lean --check`: exit 0, 161 files byte-identical. `record-tsir --check`: exit 0, 506. `tsc`, `check-test-types`: exit 0.
- Mutants by hand: 14 of the changed lines, all killed, `item-spread` only with a new assertion.
- Open: the whole suites of translate, cli and drt and the whole `throw-free` on the last head, as the new rule of the coordinator asks. They run once, when the content has its yes and the branch is rebased.
- Next: review of the content.

### 2026-12-29T20:54Z · obj-O6 · note
- a16a6959638695214 says yes to the content of fc6cc785d and asked for one limit more, which is in: the arguments of a library call that takes each as a parameter of its own (`xs.concat(0, 1, …)`) are not cut, and may weigh 1500 (`ARGUMENTS_WEIGHT`). A list of more than one piece among them counts 4, a function 1. Before, Lean refused the module.
- Measured, Lean 4.34.0: 2000 numbers pass and 2500 do not; 2500 texts pass; 1000 lists of two numbers pass and 1400 do not. A call of between 1500 and some 2000 numbers was taken before and is refused now.

### 2026-12-29T23:35Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/translate/src/expr/ext-call.ts`: the arguments of a call to a library function count in the limit too, and that module writes them.

### 2026-12-29T23:40Z · obj-O6 · note, the rebase and the whole suites
- a16a6959638695214 says yes to the content of c7727827e. The branch stands on main now. By `git range-diff` one commit differs from a7e154312, in the lines around its change (an import of main in `effect.ts`).
- Whole suites: in the gate (PROTOCOL §9.2; the coordinator puts the task into the small landing with T-P6-595, 603, 651 and 657). Which of them judge the change: translate, cli, drt and `throw-free`. front does not: no file of it changes.
- The run of packages/translate on a7e154312 was ended for a landing before its end. It counts as no run.
- Mutants by hand of the last limit: 3 of 3 killed (`no-limit`, `list-whole`, `below`), after the 14 before them.

### 2026-12-29T22:45Z · obj-O1-rev-262 · review → done
- **Read:** the whole change up to c7727827e, before the rebase. By `git range-diff` the rebase to 25cabc915 changed no code of the task; one import of main stands beside its lines in `effect.ts`.
- **The review before the rebase:** own programs in Lean around each limit, and five planted mistakes, all found. One finding, repaired: a library call with some 2500 arguments passed the limit, and Lean refused the module (`ARGUMENTS_WEIGHT`).
- **Ran on 25cabc915:** `static-steps`, `guards` (489), `source-readers` (316) and `source-rows`, green. By the author on it: the four touched test files, 232 passed; `gen-corpus-lean --check` and `record-tsir --check`, 0.
- **Whole suites: in the gate** (PROTOCOL §9.2): translate, cli, drt and `throw-free`. None of them has run on this head. front is left out: no file of it changes.
