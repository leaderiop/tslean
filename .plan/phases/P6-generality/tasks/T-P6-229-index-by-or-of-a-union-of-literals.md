---
id: T-P6-229
title: "An index read of a text typed as a union of literals, and a plain object read at such a key, are refused TSL-E214"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-228, T-P11-14, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/test/index-of-a-union-of-literals.test.ts"
  - "packages/front/test/fixtures/index-of-a-union-of-literals/**"
  - "packages/translate/test/index-of-a-union-of-literals.test.ts"
  - "packages/translate/test/fixtures/index-of-a-union-of-literals/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-229 — a union of string literals is a string at an element read

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf181-impl-T-P6-228: found by the probe of that task. Loud: a located refusal.

## Goal
A value typed `"abc" | "de"`, or a string `enum`, is read by index as a `string` is, and is a string key of a `Record<string, V>`.

## Why
```ts
export function a(s: "abc" | "de", i: number): string | undefined { return s[i] }
export function b(m: Record<string, number>, k: "abc" | "de"): number | undefined { return m[k] }
```
Both are refused `TSL-E214`: `a` by `recordElementKey` ("element access on a string-enum value"), `b` by `refusePlainObjectKey` ("a key that is not a string"). Both values are strings, and the forms with `string` and with one literal are accepted. The translator emits the reads since T-P6-228 (`baseTypeOf`).

## Read first
- `packages/front/src/lower/expr.ts`: `lowerElementAccess`, `recordElementKey`, `refusePlainObjectKey`
- `packages/tsir/src/decls.ts`: `baseTypeOf` (T-P6-228)

## Instructions
1. Red first: both examples, with a `?.`, a record field, an alias, a string `enum`, and `noUncheckedIndexedAccess` on and off.
2. Ask `baseTypeOf` of the receiver and of the key, not a third list of kinds. `recordElementKey` has other callers (a write, a destructuring): keep their refusals.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/index-of-a-union-of-literals.test.ts packages/translate/test/index-of-a-union-of-literals.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `T[k]` on a `const` object literal (T-P6-224).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/index-read.ts`, `expr/union-key.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
