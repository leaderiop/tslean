---
id: T-P6-276
title: "A local named `rec` (`const rec = r.n`) is emitted `let rec := …`, which Lean reads as a recursive definition: Lean rejects the module"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-27T10:21Z
size: S
priority: normal
depends_on: [T-P6-254]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/src/lean-tokens.ts"
  - "scripts/gen-lean-tokens.mjs"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/local-named-rec.test.ts"
  - "packages/translate/test/fixtures/local-named-rec/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: ["commit 9ea1321e1"]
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
- [x] `npx vitest run packages/translate/test/local-named-rec.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2), not run

## Out of scope
- A field of that name (T-P6-254).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T10:21Z · obj-O6 · todo → claimed
- One branch with T-P6-358 (its own commit); handoff of the slice in the file of T-P6-358.

### 2026-12-27T12:44Z · obj-O6 · claimed → review
- The handoff of the slice, with the results of these criteria, is in the file of T-P6-358.

### 2026-12-28T10:47Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O6-rev-2, with T-P6-358 and in its log. It lands with the second train of O1.
- Green on the train at c177c4872: Lean build, source-readers, 35 test files (1,226 tests); goldens, corpus, census and the digest of the corpus unchanged. The gate follows.
