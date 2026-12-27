---
id: T-P6-341
title: "The spread of a variant into a wider record (`const w: W = { ...a, w: 1 }`) is Lean that does not compile, and with a second spread the translator throws"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-27
size: S
priority: normal
depends_on: [T-P6-243, T-P6-360, T-P6-274]
human_gate: null
touches:
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/test/spread-of-a-variant.test.ts"
  - "packages/translate/test/fixtures/spread-of-a-variant/**"
  - "fixtures/README.md"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-341 — the tag a spread copies out of a variant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf189-rev-T-P6-243, from the probes of its review. Loud: no wrong value, but the second form ends the translation of the whole program.

## Goal
A record made by the spread of a variant has the variant's tag in its own Lean field, where it has one.

## Why
```ts
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
interface W { readonly _tag: "A"; readonly v: number; readonly w: number }
const tagOf = (u: U): string => u._tag
export function wider(v: number): string { const a: A = { _tag: "A", v }; const w: W = { ...a, w: 1 }; return w._tag + tagOf(a) }
export function inferred(v: number): string { const a: A = { _tag: "A", v }; const p = { ...a, z: 1 }; return p._tag + tagOf(a) }
export function merged(v: number): string { const a: A = { _tag: "A", v }; const p = { q: 1 }; const w = { ...a, ...p }; return w._tag + tagOf(a) }
```
The Lean record of `A` leaves its tag out, and that of `W` holds it. `wider` and `inferred` are emitted as `{ a with w := 1 }`, which Lean rejects: ``Fields missing: `_tag` ``. `merged` throws `ts-lean internal error: spreadMerge required field _tag has no source` out of `translate`. Measured on `main` at 3d001d7c3 and on the branch of T-P6-243. With the tag written (`{ ...a, _tag: "A", w: 1 }`) both are right.

## Read first
- `packages/translate/src/expr.ts`: the `spreadUpdate` branch, `emitSpreadMerge`, `mergeTerm`, `recordTags`, `heldRecord`

## Instructions
1. Red first: the three functions, a boolean tag, an optional source over the variant, a variant claimed by a predicate, a module constant, in Node and in real Lean.
2. The tag of a variant is a source of the field like any other: the value is the one the record type says. One rule for `spreadUpdate` and `spreadMerge`.
3. A spread whose result type is the variant itself is emitted as today.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/spread-of-a-variant.test.ts` → exit 0, red before the change
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The check of a tag where a record is made (T-P6-243).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/spread-merge.ts`, `expr/held.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T04:10Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- One branch, `tsl/O5-one-type-of-a-union`, and one handoff, in T-P6-279, for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341 (decision of the orchestrator after the review of slice 1).
- `expr/spread-merge.ts` is shared with T-P6-274, which changes `emitSpreadMerge` too: this branch starts from its branch, so it goes first (`depends_on`).

### 2026-12-27T14:09Z · obj-O5 · claimed → review
The handoff is in T-P6-279: one branch, `tsl/O5-one-type-of-a-union`, and one entry for the five tasks, with the results of this task's commands.

### 2026-12-27T17:28Z · obj-O5-rev-1 · review → done (approved)
The review and the gate of the slice are in T-P6-279.
