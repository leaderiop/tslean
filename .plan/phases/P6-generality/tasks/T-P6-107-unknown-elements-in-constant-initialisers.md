---
id: T-P6-107
title: "A constant whose initialiser binds an element of `unknown[]` that is `null` or absent is refused TSL-E502, though Lean completes it"
phase: P6
lane: translate
status: in-progress
owner: wf137-impl-T-P6-107
claimed_at: 2026-12-23T17:27Z
size: S
priority: normal
depends_on: [T-P6-100, T-TRK-47]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/fixtures/unknown-elements-in-constants/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-107 — elements of `unknown[]` in the reference run of a constant

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf136-impl-T-P6-100.

## Goal
The reference run of a module constant (`model-run.ts`) reads an element of `unknown` values as the emission does since T-P6-100: `null` and an absent element are values of the carrier.

## Why
Measured on the branch of T-P6-100, with `noUncheckedIndexedAccess` on:

```ts
function kind(xs: unknown[], i: number): string { const x = xs[i]; if (typeof x === "string") return x; if (x === undefined) return "undefined"; return "other" }
export const MISS = kind(["a"], 5)
export const NUL = kind([null], 0)
```

Both constants are refused TSL-E502 ("an absent value narrowed to its value type"). The `let` of `stmt` still gives the name an option type, and `indexRead` fails on an absent element. The refusal is loud and needless, never a wrong value. T-P6-100 did not fix it because T-TRK-47 held the file.

## Read first
- `stmt` (case `let`), `indexRead` and `narrowed` in `packages/translate/src/model-run.ts`; `readsCarrierElement` in `packages/translate/src/types.ts`; T-P6-100, T-OUT-17

## Instructions
1. Record the refusals red, then use `readsCarrierElement` for the `let` and the read.
2. A read at a kind the element does not hold stays a failure of the run.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-elements-in-constants.test.ts` → exit 0: constants over a string, `null`, `undefined` and an out-of-range element, Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Any other row of the reference run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
