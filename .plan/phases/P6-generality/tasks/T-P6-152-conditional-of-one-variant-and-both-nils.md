---
id: T-P6-152
title: "A conditional whose arms are a variant of a tagged union, `null` and `undefined` is refused at `U | null | undefined` (TSL-E512)"
phase: P6
lane: translate
status: in-progress
owner: wf152-impl-T-P6-152
claimed_at: 2026-12-25T00:38Z
size: S
priority: normal
depends_on: [T-P6-139, T-P6-140]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/fixtures/nilable-union-conditional/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-152 — a conditional of one variant and both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-139`, which met it in a fixture. It is loud, never a wrong value.

## Goal
A conditional that gives a variant of a tagged union, `null` or `undefined` at `U | null | undefined` is emitted and agrees with Node.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export const t = (n: number): U | null | undefined => (n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined)
```

`TSL-E512`, "self at body[0].value.else: U | null | undefined → UA | null | undefined": the inner conditional is asked for at the option of the variant record, not of the union. The same function written with `if` and `return` is emitted, and so is the same conditional over `number | null | undefined`.

## Read first
- the conditional case of `packages/translate/src/expr.ts`; T-P6-56 (the option of both nils), T-P6-140 (an option of a union narrowed to one variant)

## Instructions
1. Record the failure red through the real compiler, for the example, the nils in the outer arm and an alias of the type (T-P6-139).
2. Ask for the arms at the declared option of the union. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-union-conditional.test.ts` → exit 0, red before the fix: Node-vs-Lean rows for the variant and each nil
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a union narrowed to one variant (T-P6-140).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
