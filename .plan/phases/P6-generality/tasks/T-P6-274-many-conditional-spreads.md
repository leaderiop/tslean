---
id: T-P6-274
title: "An object literal with 14 conditional spreads takes the translator minutes: each doubles the term"
phase: P6
lane: translate
status: claimed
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
- [ ] `npx vitest run packages/translate/test/many-conditional-spreads.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for 40 conditionals, pure and fallible, over required and optional slots
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rules are killed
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
