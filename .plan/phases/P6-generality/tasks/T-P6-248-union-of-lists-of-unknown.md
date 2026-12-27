---
id: T-P6-248
title: "`Array.isArray` on a read that may give a field declared `unknown` or another one leaves a union of lists, and is refused"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-215, T-P6-224, T-P11-14, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/test/union-of-lists-of-unknown.test.ts"
  - "packages/front/test/fixtures/union-of-lists-of-unknown/**"
  - "packages/front/test/unknown-field-by-union-key.test.ts"
  - "packages/front/test/fixtures/unknown-field-by-union-key/refused.ts"
  - "packages/translate/test/union-of-lists-of-unknown.test.ts"
  - "packages/translate/test/fixtures/union-of-lists-of-unknown/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-248 — a union of lists that `Array.isArray` leaves

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-224: found by the probe of that task. Loud: a located refusal.

## Goal
A value of the carrier that `Array.isArray` found to be a list is read as a list of `unknown`, whatever union of lists the checker makes of it.

## Why
```ts
export function size(k: "a" | "b", v: unknown, s: string): number {
  const t: { readonly a: unknown; readonly b: string } = { a: v, b: s }
  return Array.isArray(t[k]) ? t[k].length : 0
}
```
is refused TSL-E101 ("the object of the property read `.length`"), and `t[k].map(…)` TSL-E100. The checker narrows each member of the union by itself: `any[] | (string & any[])` with `b: string`, `any[] | string[]` with `b: string[]`, `any[] | unknown[]` with `b: unknown[]`. With `b: readonly unknown[]` it gives `any[]`, and the read is admitted (T-P6-224). `unknownReadType` and `narrowedToAnyList` ask for one array type and no union.

No field need be `unknown` (added 2026-12-26 by wf186-impl-T-P6-257, from its probes). With T-P6-257 the member `string & any[]` is dropped wherever a union is mapped, so with `{ a: string[]; b: string }` the read `t[k]`, its `.length` and its landing are at `string[]`. What stays refused has `any` in the answer of the checker, not in a member of the union:
- `t[k].map((x) => …)`, `t[k][0]` (TSL-E100) and `for (const x of t[k])` (TSL-E215): the callback's parameter and the element are `any`, joined over both members.
- `{ a: readonly string[]; b: string }`: the checker leaves `any[] | (string & any[])`, so every read is TSL-E100.
- `{ a: string[]; b: Options }`: `string[] | (Options & any[])`, TSL-E103. That member may have values (an array with more fields), so it is not dropped.

## Read first
- `packages/front/src/lower/expr.ts`: `unknownReadType`, `narrowedToAnyList`, `literalUnionKeyedRead`, `memberReadType`

## Instructions
1. Red first: the three member types above, each with `.length`, an element, a callback and `for…of`.
2. Every part of the union must be a list, one of them `any[]`; `string & any[]` has no value. A user predicate that names other lists (`v is number[]`) stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/union-of-lists-of-unknown.test.ts packages/translate/test/union-of-lists-of-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field whose value has no conversion into the carrier (a record, a union of primitives): T-P6-218.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/narrowing.ts`, `expr/union-key.ts`, `expr/unknown-elements.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
