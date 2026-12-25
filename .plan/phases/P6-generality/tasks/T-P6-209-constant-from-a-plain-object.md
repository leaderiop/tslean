---
id: T-P6-209
title: "A constant read from a string-keyed plain object (`const B = A[\"q\"]`) is emitted and rejected by Lean"
phase: P6
lane: translate
status: done
owner: wf176-impl-T-P6-209
claimed_at: 2026-12-25T12:26Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "lean/TsLean/Map.lean"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/model-run-forms.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-209 — a constant read from a string-keyed plain object does not elaborate

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf175-impl-T-P6-207: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
A module constant whose initialiser reads a string-keyed plain object is Node's value in Lean, or a located refusal.

## Why
```ts
export const A: Record<string, number> = { q: 2 }
export const B = A["q"]
```
`B` is emitted as the computation `TsLean.JsMap.ownGetM A "q"` with the proof `rfl` that it completes, and Lean rejects the `rfl` ("Application type mismatch"). The same for `A.q`, for an absent key, for a nil receiver type (`A?.["q"]`) and for a function that does the read (`const B = read(A)`). The reference run of the constant answers that it completes. A `Map#get` of the same content is right.

## Read first
- `lean/TsLean/Map.lean`: `ownGetM`, `isPrototypeKey`
- `packages/translate/src/model-run.ts`: `checkConstant`, `indexRead` and the read of a record field
- `packages/translate/src/funs.ts`: the emission of a constant with bindings

## Instructions
1. Record the Lean error red, for each form above, and find which definition `rfl` does not unfold.
2. Prefer a definition that evaluates (or a proof that needs no unfolding) to a refusal. If a refusal is all that is sound, `checkConstant` gives it, for every path that reaches `ownGetM`.
3. An existing theorem on `ownGetM` keeps its statement. A change under `lean/TsLean/` regenerates what PROTOCOL §7's generator map names.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-from-plain-object.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for an own key, an absent key and a function that reads
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The `?.` forms on a receiver with both nils (T-P6-207).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T13:17Z · wf176-impl-T-P6-209 · in-progress → review
- Did: the red forms (own, absent, `.q`, a receiver with nils, a function that reads) all fail for one reason that is not the read: `rfl` does unfold `ownGetM`; it does not unfold `JsMap.fromEntries`, whose `ownKeyOrder` was `List.mergeSort`, a well-founded recursion. Two causes, two fixes:
  - `lean/TsLean/Map.lean`: `ownKeyOrder` sorts by `sortByIndex`, a stable insertion sort by structural recursion (linear on an ordered list), with `sortByIndex_perm`, `sortByIndex_pairwise`, `sortByIndex_of_pairwise`. No existing theorem statement changed; the proofs of `ownKeyOrder_idem` and `fromEntries_nil` did.
  - The reference run answered `completes` for a constant that reads one it cannot evaluate, assuming that one is refused. It is not when it is a pure term (`fromEntries`, `["b", "a"].sort()`, `trim`): the reader was emitted unchecked (`X.length + 1` over a sorted list failed in Lean the same way). `model-run.ts` answers a new verdict `blocked` with the path; `funs.ts` hands the refusal to `translation.ts#withUnprovenReads`, which refuses the reader `TSL-E502` unless the link refuses it already or a constant on its path was refused (then `TSL-E507`, as before).
  - So that no reader Lean computes is lost, `model-run.ts` has rows for `Object.fromEntries`, `Object.entries`, `trim`, `trimStart`, `trimEnd` and for the own-property read, inherited keys included; `UNIT_COST` charges the units of a key or a trimmed text.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-from-plain-object.test.ts` → exit 0, 6 passed. Red before the fix: the same forms, elaborated on the base, gave 11 "Application type mismatch" (own, dot, absent, chained, orElse, sum, viaTemplate, same, word, called, calledAbsent).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates (rebased tree): `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `gen-loop-examples --check`, `gen-lean-tokens --check`, `node scripts/check-lean-axioms.mjs TsLean`, `check-plan --touches-diff T-P6-209` → exit 0 each.
- Rebased tree: 24 files (the task's, `constant-*`, `model-run*`, `mutation-model-run*`, plain objects, trim, translation, `tests/vitest-projects.test.ts`) → exit 0, 881 passed.
- Before the last rebase (the later diff is the condition of `withUnprovenReads` and test rows): 118 test files that hold constants, entries or `TSL-E502` → 1625 passed; check-steps 49, 50, 51, 52, 53, 71-census-freshness, 74, 75, 76, 80-lake-oracle, 81, 86, 88, 89 and the static steps 10 to 13, 60, 70, 82 to 85 → passed. `gen-lean-grids --check` → exit 0.
- Tree: the parent commit's tree c40fc84b7b56671c4b4ace5fc949aab31fa0aa32; base f4b9eaac3
- Baseline-only: yes (no failure seen)
- Probes: 36 distinct hand-applied mutants of the final code, all killed, after 4 survived a first round. Mutation → killing test:
  - `ownRead` (inherited key judged before the own one, or never; `unwrap` or the option type ignored; an absent value let through; either bind or the depth note dropped; keys of the object, or the key read, not charged; a key that is not a string; the call from a field read) → `mutation-model-run-exprs`
  - `keysDepth`, the depth of `fromEntries`/`entries`/`trim*`, their refusals, the index bound, the index pattern, the index order, a repeated key → `mutation-model-run-library`
  - the path of `Blocked` (known state, fresh state), a throw → `mutation-model-run-exprs`; `blocked` answered as `completes`, `UNIT_COST` 0, no `unproven` in `funs.ts` → `constant-from-plain-object`
  - `withUnprovenReads` (link refusal ignored, path ignored, no sort, no second link) → `constant-from-plain-object`
  - `Map.lean` (`indexLe` swapped, `mergeSort` back, insertion in the wrong place) → `constant-from-plain-object` (the library or the constants fail to build)
  - First-round survivors: the object's own keys not charged, no sort, and the reader's own link refusal ignored each got a row; the link test on the path was redundant (`link` closes over references) and is removed.
- Regenerated artifacts: unchanged
- Flakes: none. Two of my batches (12 check-steps in one command, 182 test files) ran into their time limit without a result; both were run again in smaller parts, as listed.
- Evidence: the commits of the branch
- Deviations:
  1. `touches` amended on `main` before the edits: `funs.ts`, `translation.ts` and four model-run tests. Three of those tests pinned what is fixed here (a read of a constant with no value completes; the five forms have no row).
  2. The budget is kept: an object of more than 15 keys, or with a key of more than 77 units, has readers refused `TSL-E502`, though Lean computes some of them (about 30 keys, 100 units). Same margin as `new Map([…])`.
  3. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8).
- Open: T-P6-222 filed (a constant that reads a text of 120 units or more is emitted and rejected by Lean; an older gap, of another cause). The filing script stopped before its commit once; the edits stayed uncommitted in the primary checkout until the commit under the lock right after.
- Next: the reviewer runs the whole `packages/translate` suite once.

### 2026-12-25T13:25Z · wf176-rev-T-P6-209 · review → in-progress (changes requested)
- Verdict: changes requested, one defect in the code (PROTOCOL §9.2 rule 2). Everything else is confirmed and needs no rework.
- [x] **F1. `Map#size` is evaluated as an own property of a plain object** (`packages/translate/src/model-run.ts`, the `field` case: `if (isMap(obj)) return this.ownRead(obj, e.name, …)`). An ES `Map` and a plain object share the `MapV` carrier; the row does not look at the receiver type, while the emission does (`expr.ts#plainObjectOf`, the `plain` marker; `.size` of an ES `Map` is `JsMap.size`). So the run gives `m.size` the value stored under the key `"size"`, or "absent". On the base these constants were refused `TSL-E502` (undecided); on the branch they are emitted and Lean rejects the module, which is the defect of this task:
  ```ts
  export const M = new Map<string, number>([["size", 5], ["b", 2]])
  export const bad = M.size === 5 ? 1 : 0.1 + 0.2 // Lean: Application type mismatch (rfl)
  export function at(xs: readonly number[], m: ReadonlyMap<string, number>): number { return xs[m.size]! + 1 }
  export const viaFn = at([1, 2], new Map([["size", 0], ["c", 3]])) // the same
  ```
  And with no `"size"` key, `new Map([["a", 1]]).size + 1` is refused with a wrong reason ("reading the absent property `size` …, where its type has no `undefined`").
  Wanted: `ownRead` only for a receiver whose type is the plain-object map, decided by the marker the emission reads, in both the `field` and the `index` case; `.size` of an ES `Map` is its number of entries, at the depth Lean needs for it (measure it), or stays undecided. Node-vs-Lean rows for `M.size` with and without a `"size"` key, read directly and through a function, and for a plain object that owns a key `"size"` (`B.size`, right today); a mutant that drops the type test must be killed.
- Acceptance re-run on a0fb97a95 (`main` is its ancestor, f4b9eaac3):
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/constant-from-plain-object.test.ts` → exit 0, 6 passed; with the four model-run files, 462 passed
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 290 files, 4102 passed
  - `check-plan --touches-diff T-P6-209`, `check-front-hygiene`, `pnpm typecheck:packages` → exit 0; no tracker in the diff
- Mutations: 17 of 17 killed (index bound, `trim` cost and member, both paths of `Blocked`, the option test and `unwrap` of `ownRead`, the own key before the inherited one, the key order, the longest key, the four parts of `withUnprovenReads`, `unproven` in `funs.ts`, the insertion and the sort of `Map.lean`). No test covers F1.
- Probes: about 90 more constants compared with Node in Lean (filtered and inverted objects, nested objects, a field of a record, an element of a list, 15 index keys in random order, 14 keys of 34 and 40 units, texts trimmed up to 80 units): all right or refused, apart from F1.
- Deviations 1 to 5: accepted. The refusal of a reader past the budget is loud and located; T-P6-222 is another cause (texts, not keys).
- Pre-merge gate: not run (no approval). Next: fix F1; the next review repeats steps 1 to 4 for the new diff.

### 2026-12-25T13:45Z · wf176-impl-T-P6-209 · in-progress → review (F1 fixed)
- Did (F1), all in `packages/translate/src/model-run.ts`:
  - `Run.plainObject(value, type)` is the one test, used by the `field` and the `index` case: the carrier is read as a plain object only when the receiver's type, without its nils and with aliases followed, is the `map` marked `plain` (what `expr.ts#plainObjectOf` reads).
  - `.size` of an ES `Map` is its number of entries (`sizeRead`). A `Set` had the same gap (refused as undecided) and has the same row. Any other property, and any index read, of an ES `Map` is undecided.
  - Its depth is `keysDepth`: `ELEMENT_COST` per entry plus `UNIT_COST` per unit of the longest key. Measured in Lean on maps and sets of 0 to 45 entries and keys of 20 to 120 units, read below 0 to 30 binds: with this estimate the smallest one Lean rejects, among the carriers the translator can emit, is 308; the budget is 250. The units are needed: two keys of 100 units already fail in a block of their own, and a count by entries alone would have emitted them. (A carrier of 30 short keys fails at 240, but its own constant is estimated at 489 and refused.)
- Rows (Node vs Lean): `M.size` with and without a `"size"` key, direct, in place and through a function; `xs[m.size]!`; a repeated `"size"` key; an empty map; number keys; a receiver with nils; a `Set`; two keys of 70 units; a plain object that owns `"size"`, by name, by index and through a function, and one that does not. Refused, located: both constants of the finding (`sizeIsEntry`, `sizeIndexOut`), and the size of a map and of a set with two keys of 100 units.
- Acceptance, on the tree rebased onto d71bb66c2:
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/constant-from-plain-object.test.ts` with `constant-initialiser-17` and `function-value-in-place` → exit 0, 21 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Affected files: `constant-*`, `model-run*`, `mutation-model-run*`, `translation*`, `plain*` of `packages/translate/test` and `tests/vitest-projects.test.ts` → exit 0, 16 files, 840 passed.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-209`, `gen-loop-examples --check` → exit 0 each.
- Check-steps 71-census-freshness, 74, 75, 76, 80-lake-oracle, 81, 88, 89 → exit 0 each.
- Mutations: 15 of 15 killed by `mutation-model-run-exprs`; those marked * also by `constant-from-plain-object`: no type test*, no `plain` mark*, the mark inverted*, an option receiver not seen*, the `field` case by carrier*, the `index` case by carrier, no `size` row*, `size` of a map only*, of a set only*, any name taken as `size`, `size` before the plain object, the count off by one*, no depth*, units not charged*, entries not charged.
- Probes: 25 more constants compared with Node in Lean, all right: `size` of a map in a record field (optional too), in a map, in a plain object under the key `"size"`, in a list, a tuple, a loop, a callback, a template and a comparison, of a copied map or set, below `m?.size ?? -1` with either nil, and `size` of a plain object in each such place.
- Tree: the parent commit's tree 673a7e970ee4a2ec0a127701564b8c9cc9b9093a; base d71bb66c2 (rebased without conflict)
- Baseline-only: yes (no failure seen). Regenerated artifacts: unchanged. Flakes: none.
- Deviations: none new; no `touches` amendment.
- Open: `Map#get` and `Set#has` by a long key still charge no units; that is T-P6-222, already filed.
- Next: the reviewer runs the whole `packages/translate` suite once.

### 2026-12-25T14:12Z · wf176-rev-T-P6-209 · review → in-progress (changes requested)
- Verdict: changes requested, one small defect in the code, found by the pre-merge gate (PROTOCOL §9.2 rule 2: code goes back). F1 is confirmed fixed. Everything else is green on the tree rebased onto 0a8745a3a.
- [x] **F2. `keysDepth` spreads an input-sized array into a call** (`packages/translate/src/model-run.ts`: `Math.max(0, ...keys.map(…))`). The source guard `packages/tsir/test/spread-calls.test.ts` (T-CHK-16) is red on the branch and green on `main` alone, so a merge turns `main` red. The keys follow the user's program, so a `BOUNDED` entry is not the fix. Wanted: `maxOf([0, ...keys.map(…)])` with `maxOf` of `@ts-lean/tsir` (`maxOf([])` is `-Infinity`, so the 0 stays). Tried and reverted by the reviewer: the guard, `mutation-model-run-*` and `constant-from-plain-object` pass with it.
- F1: `plainObject` reads the marker the emission reads, in both cases; `.size` of a `Map` and a `Set` is the count. Boundary probes: maps and sets of 1 to 14 keys of 35 to 74 units, `.size` read directly, two and three calls deep, below 1 to 6 binds: every constant the run emits elaborates in Lean, with Node's value. 28 other constants (a map in a record, in a map, in a plain object under `"size"`; an optional receiver; both carriers in one function): right or refused.
- Mutations: 14 of the new diff, 13 killed. Survivor: `sizeRead` without `fr.depth`; row added by the reviewer in `mutation-model-run-exprs` ("Below two binds of the block that reads"), which kills it.
- Commands:
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run` of the task's file, `model-run*`, `mutation-model-run*` → exit 0, 690 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4110 passed (and one probe of the reviewer, removed), before the added row and the rebase over a plan-only commit
  - static steps of §9.2 rule 3 → exit 3 (their pass); source guards `*guard*` → exit 0; `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-tokens`, `gen-lean-grids` `--check` → exit 0; `check-lean-axioms.mjs TsLean`, `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff` → exit 0
  - check-steps 49 to 53, 71-census-freshness, 74, 75, 76, 80-lake-oracle, 81, 86, 88, 89 → exit 0 each
  - the eight listed files (`vitest-projects`, `spread-calls`, …) → exit 1: 311 passed, 1 failed (F2)
- Baseline-only: no (F2). Regenerated artifacts: unchanged.
- Next: fix F2, run `spread-calls.test.ts` and the task's tests. The next review checks that diff and repeats the gate.

### 2026-12-25T14:17Z · wf176-impl-T-P6-209 · in-progress → review (F2 fixed)
- Did (F2): `keysDepth` in `packages/translate/src/model-run.ts` takes the longest key with `maxOf([0, ...keys.map(…)])` of `@ts-lean/tsir`. No `BOUNDED` entry. It was the only input-sized call spread of the file (the guard lists no other).
- Acceptance:
  - `npx vitest run` of `packages/tsir/test/spread-calls.test.ts`, `constant-from-plain-object`, `model-run`, `model-run-forms` and `mutation-model-run*` → exit 0, 8 files, 699 passed
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/constant-from-plain-object.test.ts` → exit 0, 6 passed
  - `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-209` → exit 0 each; the static steps of §9.2 rule 3 → exit 3 (their pass); the source guards `*guard*` and `tests/vitest-projects.test.ts` → exit 0.
- Check-steps 71-census-freshness, 74, 75, 88, 89 → exit 0 each. 76, 80, 81 and 86 not run again: the diff changes no Lean file and no emitted text.
- Tree: 7a484097b5e676b6e202f3570b58fbe248620cbf (93b259f3b, the code commit); base 0a8745a3a. Not rebased onto the current `main`, which has T-P6-204 since; `git merge-tree` against it reports no conflict.
- Baseline-only: yes (no failure seen). Regenerated artifacts: unchanged. Flakes: none.
- Probes: 4 mutations, 3 killed. The spread put back → `spread-calls`; the longest key dropped, and the shortest key taken → `mutation-model-run-exprs`, `mutation-model-run-library` and `constant-from-plain-object`. Survivor: without the `0`, equivalent. It differs only for an empty carrier, where the result is `-Infinity` and `note` records nothing, against `note(fr.depth)`; and `fr.depth` is already noted wherever a frame starts or grows (`bind`, `call`, `nested`, `branch`, `each`; a constant starts at 0). The `0` stays, so that `keysDepth` is a depth.
- Deviations: none new; no `touches` amendment.
- Open: none.
- Next: the reviewer rebases, checks this diff and repeats the gate.

### 2026-12-25T14:40Z · wf176-rev-T-P6-209 · review → done (approved)
- Verdict: approved, merged under PROTOCOL §9.2. F2 is fixed as asked: `keysDepth` takes the longest key with `maxOf([0, …])`, no `BOUNDED` entry, and nothing else of the code changed since the last review.
- Tree: rebased without conflict onto 7849b77fc (T-P6-204 included), tree 1bbf01b918d982ba3e6b1238d18da9e23e10b68a. The later commits of `main` change plan files only.
- Pre-merge gate on that tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 292 files, 4115 passed; RECORDED da95b4ee47096281
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run` of the task's file, `model-run*`, `mutation-model-run*` and `spread-calls` → exit 0, 699 passed
  - static steps of §9.2 rule 3 → exit 3 (their pass); source guards `*guard*` → exit 0, 259 passed; the eight listed files (`vitest-projects`, `spread-calls`, …) → exit 0, 312 passed
  - check-steps 49 to 53, 71-census-freshness, 74, 75, 76, 80-lake-oracle, 81, 86, 88, 89 → exit 0 each
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-tokens`, `gen-lean-grids` `--check` → exit 0 each (R4: nothing to regenerate)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-209`, `check-lean-axioms.mjs TsLean` → exit 0 each; no tracker in the diff
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Mutations: 7 of 7 killed. The spread put back → `spread-calls`; only the first key, only the last key, the object's keys not charged, `sizeRead` without `fr.depth`, the path of `Blocked` cut → `mutation-model-run-exprs`; the `plain` mark ignored → that file and `constant-from-plain-object`. The implementer's survivor (without the `0`) is accepted as equivalent.
- Probes: 18 more constants equal Node's value in Lean (nested objects, a list in an object, a sum over keys in a function, an inverted object, `Map#size` with a `"size"` key, an optional map, a trimmed key); `{}["valueOf"]` is refused `TSL-E502`, located.
- Baseline-only: yes (no failure seen). Regenerated artifacts: unchanged. Flakes: none. Deviations: none new.
