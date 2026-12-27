---
id: T-P6-290
title: "A built-in method called by a string key (`xs[\"join\"](\",\")`, `Math[\"floor\"](x)`) is refused TSL-E213"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-235, T-P11-10, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/member-symbols.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/test/library-call-by-key.test.ts"
  - "packages/front/test/fixtures/library-call-by-key/**"
  - "packages/front/test/math-computed-member.test.ts"
  - "packages/translate/test/library-call-by-key.test.ts"
  - "packages/translate/test/fixtures/library-call-by-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-290 — a built-in method called by a string key

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-235, from its probes. Loud: a refusal, at the call.

## Goal
A call whose callee is a member of a library value named by a key the program fixes has the verdict of the same call written with a dot.

## Why
```ts
export function a(x: string[]): string { return x["join"](",") }
export function b(x: string[] | undefined): string | undefined { return x?.["join"](",") }
export function c(x: Set<string>): boolean { return x["has"]("a") }
export function d(x: number): number { return Math["floor"](x) }
```
are each refused TSL-E213 (`callee does not resolve to a local or a collected declaration`; for `Math`, `a key the program's constants fix is not modelled`). With a dot each is emitted. T-P6-235 gave the read of a member one rule for both spellings; a call resolves its callee by another path: `lowerCall` asks `resolveOrigin` of the callee node, and the checker has no symbol there for a key.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerCall`, `lowerMathKeyedCall`, `memberRead`, `builtinRead`, `lowerKeyedMember` (T-P6-235)
- `packages/front/src/origin.ts`: `resolveOrigin` and its `member` argument (T-P6-235)

## Instructions
1. Red first: each form above, a `const` key, a template key, a method that mutates its receiver (`xs["push"](1)`, refused as with a dot), a member the program adds to a type of the library, and a key whose value is not its type's literal (`"size" as string as "length"`).
2. Resolve the callee by the one rule of T-P6-235, not by a second list of methods. The checks that ask the ownership of a mutating call must see the same method for both spellings.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/library-call-by-key.test.ts packages/translate/test/library-call-by-key.test.ts packages/front/test/math-computed-member.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each admitted form
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A key the program does not fix, and a function-typed field of a record.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-10, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-10 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-10. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/member-symbols.ts`, `expr/call.ts`, `expr/field.ts`, `expr/math-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
