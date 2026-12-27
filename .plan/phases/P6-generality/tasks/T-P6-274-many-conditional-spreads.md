---
id: T-P6-274
title: "An object literal with 14 conditional spreads takes the translator minutes: each doubles the term"
phase: P6
lane: translate
status: review
owner: obj-O7
claimed_at: 2026-12-27T01:56Z
size: S
priority: normal
depends_on: [T-P6-234, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/test/many-conditional-spreads.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/fixtures/many-conditional-spreads/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-274 — each conditional spread emits the rest of the literal twice

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-impl-T-P6-234, from its probes.

## Goal
The text and the time of an object literal grow with its sources, not with a power of two of them.

## Why
```ts
return { a: x, ...(q ? { b: 0 } : {}), ...(q ? { b: 1 } : {}), … }
```
is how optional fields are given in ordinary code. `expr.ts#emitSpreadMerge` splits the rest of the literal at each conditional and emits it in both branches (`emitFrom` twice), so n of them give 2^n literals. The whole run (extraction, translation, Lean) takes 1 s for 8, 21 s for 12, and did not end in 100 s for 14.

## Read first
- `packages/translate/src/expr.ts`: `emitSpreadMerge`, its comment on the untaken branch

## Instructions
1. Record the size of the text for 4, 8 and 12 conditionals.
2. Emit each conditional once: for example as the optional values it gives to each slot, with the bindings of a branch run only when it is taken, and the order of JavaScript kept. A literal with few conditionals keeps its text, if the rule allows it.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/many-conditional-spreads.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for 40 conditionals, pure and fallible, over required and optional slots
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/spread-merge.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T01:56Z · obj-O7 · todo → claimed
- A slice of its own after T-P6-388: it changes the emitted Lean and needs another rule than the walks.

### 2026-12-27T01:56Z · obj-O7 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/translate/test/recorded/**`: the recorded TSIR of the programs of the test (D-33), only new files.

### 2026-12-27T02:20Z · obj-O7 · claimed → review
- **Rule:** a literal with nine or more ways through its conditionals (four plain ones) has each conditional once (`emitConditionals` of `expr/spread-merge.ts`). A conditional gives each slot an option of its value, and the last one given is the value. A conditional whose branches have lines is one `if` that runs the lines of the branch taken and returns what it gives; so is one before a line that writes a local. Any other is a term. A literal with fewer ways keeps its text.
- **Size of the text of one function** with n conditionals `...(p ? { b: … } : {})`, in characters:

  | n | value without lines, before | after | value with lines, before | after |
  |---|---|---|---|---|
  | 4 | 2,977 | 728 | 10,581 | 2,628 |
  | 8 | 44,257 | 960 | 224,507 | 4,772 |
  | 12 | 707,809 | 1,194 | 4,450,513 | 6,916 |
- **Evidence:**
  - `npx vitest run packages/translate/test/many-conditional-spreads.test.ts` → 7 passed. Before the fix the file did not end in 20 s (it holds literals of 40 conditionals).
  - Node against real Lean: literals of 40 conditionals, pure and fallible (some rows throw), over required and optional slots; nested, both branches, spreads of records with optional fields, overwritten slots, tagged variants. Two rows whose tag is a lie of a cast must be an error, and a control row must be rejected.
  - compare-outputs: 0 of 616 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone; 1 without an end on both sides; 1 with an error thrown on both sides; 3012d4ed8 → worktree. The one without an end is `nil-key-at-open-union/recursive` (T-P6-388).
  - `gen-corpus-lean.mjs --check` → 158 files byte-identical. `tsc` and `check-translate-imports` ok. Ten neighbouring translator tests and the front-free guard → 156 passed.
- **Mutants:** 32 applied by hand, 31 killed. The other is equivalent: without `Option.map some` around an optional field, Lean inserts the same conversion.
- **Not covered by a program of the front end:** a branch that writes a local that an earlier conditional reads. The front end refuses such functions today (TSL-E301, TSL-E314), so that test is TSIR by hand, with the expected values computed in Node.
- **Limit that stays:** a literal in which a conditional gives the *tag* of the record (`...(p ? { _tag: "A" } : …)`) is emitted as before, one literal for each way, because the tag is checked on each way. Many conditionals beside such a one still double the text. One line under O7.
- **Not done:** `pnpm check` (the sentinel, §9.2).
- **Merge:** independent of T-P6-388. T-P6-372 also names `spread-merge.ts`; the change here is in `emitSpreadMerge` and what follows it, and it adds the imports `tupleProjection` (`./tuple.ts`) and `fieldNames`.
