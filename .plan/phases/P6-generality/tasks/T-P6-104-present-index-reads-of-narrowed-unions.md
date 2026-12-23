---
id: T-P6-104
title: "A present element or tuple member narrowed to one kind of a union: `if (t[1] instanceof Date) …; return t[1]` emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf137-impl-T-P6-104
claimed_at: 2026-12-23T17:29Z
size: S
priority: normal
depends_on: [T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/present-index-narrowing.test.ts"
  - "packages/translate/test/fixtures/present-index-narrowing/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-104 — a present index read narrowed to one kind

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-97`. T-P6-97 narrows the value of a read that may still be absent; these reads are present, so they are outside its Goal.

## Goal
A read of a tuple member or an array element whose type is a union of primitive members (or with a `Date`), after the checker has narrowed it to fewer members and excluded every nil, emits Lean that compiles and agrees with Node, as the same read of a local or a record field does.

## Why
Measured on T-P6-97's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Type mismatch: `t.snd` has type `Sum_StringOrDate`"):

```ts
export function elem(xs: readonly (string | Date)[]): string { if (xs[0] === undefined || xs[0] instanceof Date) return "d"; return xs[0] }
export function member(t: readonly [number, string | Date]): string { if (t[1] instanceof Date) return "d"; return t[1] }
export function optMember(t: readonly [number, string | Date | null]): string { if (t[1] === null || t[1] instanceof Date) return "d"; return t[1] }
export function truthy(t: readonly [number, string | number]): number { if (typeof t[1] === "string") return 1; return t[1] ? 1 : 0 }
```

`emitIndex` and `emitTupleRead` unwrap an option but do not apply the union's `tsAs_<tag>`, which `narrow` (locals) and the `field` case do. The failure is loud (the module does not build), never a wrong value.

## Read first
- `narrow`, `narrowedPayload`, `heldType`, `storedType`, `emitIndex`, `emitTupleRead` of `packages/translate/src/expr.ts` (hub), T-P6-97, T-P6-08

## Instructions
1. Record the four failures red through the real compiler.
2. Narrow the present payload through `typeofNarrowing`, a wrong narrowing a model failure, never a wrong value.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/present-index-narrowing.test.ts` → exit 0: Node-vs-Lean rows for an element, a plain and an optional tuple member, a value, a truthiness and a type test of each
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Reads that may still be absent (T-P6-97).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
