---
id: T-P6-230
title: "A module constant whose run loops over a text with `for…of` is refused as undecided"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2027-01-01T05:05Z
size: S
priority: normal
depends_on: [T-P6-228, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/test/constant-loops-over-a-text.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/fixtures/constant-loops-over-a-text/**"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-816.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-816
---

# T-P6-230 — the reference run iterates a text

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf181-impl-T-P6-228: found by the probe of that task. Loud: a located refusal.

## Goal
A constant that calls a function with `for (const c of s)` over a text is emitted when the run stays inside the model.

## Why
```ts
function count(s: string): number { let n = 0; for (const c of s) { n += c.length }; return n }
export const total = count("xyz") + 1
```
is refused `TSL-E502`: "`for…of` over a value that is neither an array nor a set". The function itself is emitted, over the code points of the text (`expr.ts#codePoints`). The reference run has a row for arrays and sets only. T-P6-203 counted 2 such refusals.

## Read first
- `packages/translate/src/model-run.ts`: the `forOf` case, `reference.elementCost`, the text budget of T-P6-222
- `packages/translate/src/expr.ts`: `iterableList`, `codePoints`

## Instructions
1. Red first, with pairs and lone halves of surrogates, an empty text, `break`, `return`, and a text of a literal type.
2. The elements are the code points as `codePoints` groups them. Measure what Lean's kernel takes for the fold over a text, and count it in the budgets the run already has.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-loops-over-a-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `for…of` over an ES `Map` in a constant, unless one row serves both.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/statements.ts`, `model-run/costs.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2027-01-01T06:05Z · obj-O7 · claimed → review
- **Still true on main** (3fefc6385): `total` was refused, "undecided". Nothing had closed it meanwhile.
- **Rule.** `for…of` over a text goes through its code points, as the emission does. The run counts the bytes of the text, a step for each unit, and the depth of a list for each unit, below what is put off on the text. It counts before it makes the elements: a text that doubles in each turn would fill the memory. One branch with T-P6-236. CCR-EL-816.
- **Measured** (Lean 4.34.0, texts of varied characters): a walk takes 0.54 thousand heartbeats a unit beside the reading. It nests like a `map`: 4000 units pass, 4300 are `(kernel) deep recursion`; the run admits about 2780. At the bottom of a `map` of 1400, over a text that a loop built, over two constants joined: each passes, up to a depth of 5433 of 5600.
- **Rows.** 25 constants against Node in Lean (pairs, lone halves, the empty text, `break`, `continue`, `return`, two loops, a union of literals, 2700 units), four refusals, and two of them given to Lean unchecked, which rejects both.
- **Against Node by generated programs:** 14 sets, 710 constants that the run admits (loops over texts with pairs and halves, nested loops, templates of up to 40 parts, texts of up to 2790 units): no value different, and no constant that Lean rejects. The control with wrong values is red in each.
- **Mutants by hand** (both tasks): 16, all killed; one of them by a row added for it.
- **Tree:** 54c912ad1b09b5641b82c67b060e3f666d1ff451. **Ran:** 65 test files of the translator that read the run or a concatenation (1928 tests), all guard files (537), `static-steps`, `source-readers`, goldens, corpus, the checks of the spec.
- **Not run:** the whole suites of the translator, cli and drt; `pnpm check`. They come from the landing place.
- **Evidence:** commits a9110feae, b47ceec02
- **Flakes:** none

### 2027-01-01T10:59Z · obj-O6 · review → done (code head f39e00641, where the branch stands on main with three others)
- **Reviewed together with T-P6-236,** whose branch it shares: my finding, my own programs, what I read and what I did not, and the numbers of the gate stand in the `done` of T-P6-236. The first version of both tasks, up to 2b842d945, was reviewed by ab8aa09ce4c03d8c2, who said yes.
- **Not run by me:** its test file, the 710 generated constants and the mutants; those numbers are the author's.
- **Open:** none beyond those of T-P6-236.
