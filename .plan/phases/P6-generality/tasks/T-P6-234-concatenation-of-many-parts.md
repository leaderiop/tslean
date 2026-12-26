---
id: T-P6-234
title: "A concatenation of 300 parts is emitted and rejected by Lean (`maximum recursion depth`)"
phase: P6
lane: translate
status: done
owner: wf182-impl-T-P6-234
claimed_at: 2026-12-26T00:21Z
size: S
priority: normal
depends_on: [T-P6-222]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/fixtures/concatenation-of-many-parts/**"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/fixtures/expression-chain-depth/input.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-234 — a template of many parts is a term too deep for Lean's elaborator

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222: finding F2 of its review. Loud: the whole module fails in Lean.

## Goal
A concatenation of any number of parts is Node's value in Lean, or a located refusal.

## Why
```ts
export function g(s: string): number {
  return `x${s}x${s}…`.length      // 300 parts
}
```
Lean answers `maximum recursion depth has been reached` and rejects the module. 250 parts pass and 300 fail (Lean 4.34.0, `maxRecDepth` 512); a module constant with such a template fails the same way. `expr.ts` nests the parts to the left, one `TsLean.JsString.append` per part, and Lean elaborates a term one level per nested argument. `funs.ts#elaborationDepth` counts the elements of a `do` block, not the depth of a term. A `s + s + …` chain does not reach it: the front end stops at 256 levels of source (`TSL-E006`), and a template is one level whatever its parts. Probed at 250 terms and accepted: `s + s`, `a && b`; at 600: the elements of an array.

## Read first
- `packages/translate/src/expr.ts`: the `strConcat` case
- `packages/translate/src/funs.ts`: `ELABORATION_BUDGET`, `elaborationDepth`

## Instructions
1. Find which other forms the front end reads as one level and the emission nests (a spread of many items, an object of many fields, a union of many tags). Record each red in Lean.
2. Prefer an emission whose depth does not grow with the parts to a refusal. A template of a few parts keeps its text (no corpus change).
3. If the emission changes, the run's count of the text a concatenation copies (`model-run.ts`, T-P6-222) follows it: amend `touches`.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/concatenation-of-many-parts.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for a function and a constant
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The text a constant reads (`TEXT_LIMIT`, `TEXT_BUDGET`): T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T03:10Z · wf182-impl-T-P6-234 · in-progress → review
- Did: a form TypeScript writes on one level, or as a chain, is a Lean term whose depth does not grow with its parts. No refusal was added; a form under its bound keeps its text.
  - Concatenation (`expr.ts#joined`, `appended`): more than 32 parts (`JOIN_RUN`) are split in halves. `a + b + …` is one list of parts (`concatenated`), so it is split too.
  - Labels of one `switch` clause (`someHolds`, called by `stmt.ts`): more than 32 are halves of `List.or` lists. Halves of `||` alone are not enough: Lean's compiler runs out of heartbeats at 2000 labels.
  - Optional spreads of an object that give one field: from 8 (`FLAT_CHAIN_MIN`) the value is the last one present in a list (`convert.ts#spreadPresentAt`). Past 32 `let`s a source is read where it is used.
  - `a ? x : b ? y : … : z`: from 8 conditionals, `flatConditional`. Pure terms are one list; fallible ones take the form of an `else if` ladder (T-OUT-23), with its compile bound. Chains of `typeof u === …` that read `u` included.
- Instruction 1, probed in Lean 4.34.0 (the module failed unless said otherwise):

| Form | Passes | Fails | Now |
|---|---|---|---|
| parts of a template | 250 (the task) | 300 | 3000 pass |
| labels of one clause | 250 | 300 | 3000 pass |
| optional spreads of one field | 120 | 300 | 3000 pass |
| pure conditionals | 60 | 100 | 240 pass (the front end stops at 256) |
| conditionals with a fallible term | not searched | 230: a located refusal (T-OUT-21) | 230 pass |
| spreads of lists; arguments of a call; `Math.max`; `push` | 1000 | | unchanged |
| fields of a record, members of a tuple, variants of a union, `!`, conditionals in the first arm | | | T-P6-273 |

- Acceptance:
  - `npx vitest run packages/translate/test/concatenation-of-many-parts.test.ts` → exit 0, 9 tests. Each of the functions and 5 constants is Node's value in Lean. Red before: with the nested emission Lean rejects exactly the rows marked `deep`, and two of the constants.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, byte-identical; `gen-tsir-goldens`, `gen-loop-examples` `--check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates:
  - 295 affected test files (every one of `packages/translate/test` that names a changed form, `mutation-expr-s*`, the guards, `vitest-projects`, `check-plan`) → exit 0, 4455 tests. After it: `anyOf` renamed to `someHolds` (front hygiene refused the name) and a rebase; then the task's test, `expression-chain-depth`, `conversion-point-guard`, `vitest-projects` → exit 0, 44 tests, and `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0.
  - 23 check-steps (10 to 13, 60, 65 to 67, 70, 71 both, 72 to 75, 77, 79, 82 to 86, 88), after the rename → exit 3, all ok. Step 53 → ok before it.
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-234` → exit 0
- Tree: fb94cd2074505ea317a2fc9d3ee2fbc00d137e9d before this entry; base af8113fb4
- Baseline-only: not run (no full check)
- Mutations: about 50, one or more for each guard, bound and order. Those that survived a first run got a row (a converted value, a claimed record, a chain that reads an `unknown` value, a field already optional, an absent value whose type only the conditional says, the compile bound) or had their condition deleted, and are killed now. Those killed in the first run were not run again after the later edits. Two are left, in `landsUnchanged`: `own.rebuild === undefined` and `asserted === undefined`. I found no input where either decides (6 forms of claimed tags, kinds, unions, casts and lists emit the same text without them): a tag that is checked also makes the conversion differ. They stay, because the function states when `emitExpr` returns the value as it is.
- Regenerated artifacts: unchanged.
- hub `packages/translate/src/expr.ts`: clean with T-P6-225 (`git merge-tree`); `fixtures/README.md` conflicts (append-only: keep both rows).
- Flakes: none.
- Deviations:
  1. Touches: `funs.ts` dropped at the claim (T-P6-227 holds it), then `stmt.ts`, `convert.ts`, `expression-chain-depth` (test and fixture), `conversion-point-guard.test.ts` added on `main` before they were edited, but for the guard: its two list entries were found red by the affected run, then amended, then edited.
  2. `expression-chain-depth.test.ts`: the operand of its refused row was a chain of 60 conditionals, which is a value now. It nests in the first arm instead and is still refused.
  3. Instruction 3 is not done here: `model-run.ts` is held by T-P6-227. The count of copies is never too low for the new form, so no constant is wrongly emitted; one of 1200 parts of a byte is still refused, located. T-P6-236 takes it (its Instruction 4, edge on this task).
- Open: T-P6-273 (types of some 250 members, terms nested to the limit of the source), T-P6-274 (each conditional spread doubles the term: 12 took 21 s, 14 did not end in 100 s). A chain of conditionals with more code than the compile bound is refused although Lean takes some of them (120 values of 7 factors).
- Next: the reviewer runs the whole suites of `packages/translate`. T-P6-227 should probe a constant with a long flat chain after its rebase: on `main` the run refuses it from about 30 conditionals.

### 2026-12-26T04:56Z · wf182-rev-T-P6-234 · review → in-progress (changes requested)
- Verdict: changes requested, for one defect in the code. Everything else is approved as it stands.
- [x] **F1, `expr.ts#concatenated`: `parts.unshift(...rest)` spreads an input-sized array into a call.** Two consequences:
  - `npx vitest run packages/tsir/test/spread-calls.test.ts` → exit 1: `packages/translate/src/expr.ts:2814: parts.unshift(...rest)` is not listed as bounded (T-CHK-16). It is green without this diff's line, so the sentinel would be red. The parts of a template have no bound, so an entry in `BOUNDED` would be false.
  - A hand-built `strConcat` of 130000 parts makes `translate` throw `RangeError: Maximum call stack size exceeded` (100000 are emitted), where the Goal is a value or a located refusal. The `unshift` also moves every part once per link of a chain.
  - Fix: gather the lists of parts and join them once, with no spread into a call, for example `groups.push(rest)` per link, then `groups.reverse().flat()`. Add a row to `concatenation-of-many-parts.test.ts` with 130000 parts or more that only translates. No touch is missing.
- Then: that guard, the task's test and `gen-corpus-lean --check`; the suite of `packages/translate` is the next review's.
- Deviations 1 to 5: accepted. The changed row of `expression-chain-depth` still pins its refusal; the two entries of `conversion-point-guard` are true.
- Run on the tree rebased onto 25f579eb6:
  - whole suite of `packages/translate` → exit 0, 4268 tests, 311 files (record 852e8922574bd7dd)
  - guards of the repository and the listed files (22 files) → 1 failed (F1), 578 passed
  - the 17 static steps of §9.2 rule 3 → exit 3, all ok; steps 53, 71 (both), 72, 73, 75 → ok
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`, `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff` → exit 0; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - before the rebase: the task's test, `expression-chain-depth`, `conversion-point-guard` → exit 0, 37 tests
- Probes (removed): some 40 functions and 50 constants, flat and nested, Node against Lean: chains over literal, mixed and nullable values, arrays, records, tagged variants, generics, narrowed reads, in loops, `try`, recursion and templates; Effect and async bodies compiled only; spreads of two fields and of calls. No wrong value, and no form accepted when nested is refused when flat.
- Mutations: 23 of mine, 20 killed (one of them, the last value read from the first conditional, by not ending in 900 s). Survivors: `landsUnchanged` without `rebuild` and `asserted` (as the implementer says: it only shortens a chain); `arg(raw(s.pure))` as `s.pure` (equivalent: every pure text of `stringPart` is an atom or in parentheses); the `option` test in `conditional` (moved code, not new).
- hub `packages/translate/src/expr.ts`: clean with T-P6-225; `fixtures/README.md` conflicts (append-only).
- Baseline-only: not run (no full check)

### 2026-12-26T05:13Z · wf182-impl-T-P6-234 · in-progress → review
- Did: F1. `expr.ts#concatenated` gathers one list of parts per link and joins them once (`[...groups, e.parts].reverse().flat()`): no part is an argument of a call, and none is moved once per link. The emitted text is the same.
- New row in `concatenation-of-many-parts.test.ts`, translate only: a template of 600000 parts, and one that starts with a template, give every part in order. 130000 was not enough: a thread of vitest has four times the stack of a plain Node process, and the old code passed there. The row first asserts that a call with 600000 arguments throws in its own thread, so it cannot pass for a larger stack. Red with the old `expr.ts`: `RangeError` at `concatenated`. It takes about 20 s.
- Acceptance, on this tree:
  - `npx vitest run packages/tsir/test/spread-calls.test.ts` → exit 0, 9 tests
  - `npx vitest run` of the task's test (10 tests, Lean rows included), `expression-chain-depth`, `conversion-point-guard`, `expr.test.ts` → exit 0, 65 tests
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates: `tests/*guard*.test.ts`, `packages/*/test/*guard*.test.ts`, `vitest-projects` → exit 0, 274 tests; the 17 static steps of §9.2 rule 3 → exit 3, passed; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-234` → exit 0.
- Mutations: no `reverse` → the new row; `slice(1)` as `slice(0)` → the new row; the last list left out → the new row; a first concatenation not taken apart → "only a form past its bound changes" (`plus`).
- Neighbours probed in a plain Node process, none throws: `someHolds` and the labels of one clause at 130000, a chain of 1000 concatenations, a concatenation of 130000 numbers (a located refusal), 8000 spreads of one field.
- Open: the time of the spreads grows faster than their number (4000 in 2.5 s, 8000 in 8.2 s; 130000 did not end in 5 min). I did not search the cause, nor whether `main` does the same. No task filed.
- Regenerated artifacts: unchanged. Flakes: none. Baseline-only: not run (no full check).
- hubs: not computed again; the lines changed are those of this task only.
- Next: the reviewer runs the whole suite of `packages/translate`. Not rebased: `main` moved by two plan commits only.

### 2026-12-26T05:57Z · wf182-rev-T-P6-234 · review → done (approved)
- Verdict: approved. F1 is fixed: no list of parts is spread into a call, and each part is moved once. `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Added by the review: a row for the order of the links of a chain, in the test of the 600000 parts. It kills `groups.unshift` for `groups.push`, which the row of two links let pass.
- Tree: rebased twice, the second time onto 8b17e7091 because T-P6-225 merged during the gate; everything below was run on that tree unless it says otherwise. `fixtures/README.md` conflicted both times (append-only: every row kept).
- Pre-merge gate:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4279 tests, 313 files (record 7662149c6bbc06a3)
  - the guards of the repository and the listed files, `spread-calls` included → exit 0, 22 files, 579 tests; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - the 17 static steps of §9.2 rule 3 → exit 3, all ok
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`, `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - steps 53, 71 (both), 72, 73, 75 → exit 0, on the tree before T-P6-225, not repeated: the corpus is byte-identical on the last one. A first run of them was cut by my own limit of 580 s.
- R4: nothing to regenerate.
- Mutations of F1: the groups in the order they are found, the parts given to `concat` as arguments, `slice(2)` for `slice(1)` → killed; `unshift` for `push` → killed by the new row. The mutants of the rest are in the first review.
- Probes with T-P6-225 (removed): 18 functions, chains of 3 and 20 conditionals and as many spreads, over lists, objects and functions that hold a claimed record. Each has the same outcome flat and nested; the 10 emitted are Node's value in Lean, the 8 refused name the field.
- The time of the spreads (Open, above) is the same on `main`: 4000 of one field in 3.3 s there, 3.2 s here. Not this task's, and no source has as many: no task filed.
- Deviation of the implementer (600000 parts for 130000): accepted, the row asserts that its own thread refuses that many arguments.
- Baseline-only: not run (no full check). Flakes: none.
