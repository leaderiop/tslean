---
id: T-P6-276
title: "A local named `rec` (`const rec = r.n`) is emitted `let rec := …`, which Lean reads as a recursive definition: Lean rejects the module"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-254]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/test/local-named-rec.test.ts"
  - "packages/translate/test/fixtures/local-named-rec/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-276 — a local that has the name of a word Lean reads only in one place

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-254, from a fixture of T-P6-254. Older than that task. Loud: Lean rejects the module.

## Goal
A local may have any name a JavaScript binding can have.

## Why
```ts
export const taken = ({ rec }: { readonly rec: number }): number => rec
```

is emitted with `let rec := …`: "'let rec' expressions must be named". Measured. `rec` is no token of Lean's token table (`lean-tokens.ts`, from which `isPlainLeanIdent` decides): it is a word that Lean reads specially only after `let`, so the generated list does not hold it. A parameter named `rec` was accepted, and so was `let «rec» := …`.

## Read first
- `packages/translate/src/names.ts`: `isPlainLeanIdent`, `mangleIdent`
- `scripts/gen-lean-tokens.mjs`: how the token list is made, and why a non-reserved symbol is not in it

## Instructions
1. Red first: a local named `rec` bound by a `const`, a `let` that is reassigned, a destructuring, a `for…of`, a `catch`, a parameter, a lambda parameter, and read in each.
2. Measure which other words Lean reads specially at a place where the emission writes a name, without a token for them (`nonReservedSymbol` in Lean's parsers), and give all of them one home beside the token list.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/local-named-rec.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field of that name (T-P6-254).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
