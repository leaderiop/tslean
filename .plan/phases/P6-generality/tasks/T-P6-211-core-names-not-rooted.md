---
id: T-P6-211
title: "`xs?.[0]` is written `Option.bind` without `_root_`, so a sibling module `option.ts` that declares `bind` captures it"
phase: P6
lane: translate
status: in-progress
owner: wf176-impl-T-P6-211
claimed_at: 2026-12-25T20:51:20Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/fixtures/cross-module-ref/core-heads/**"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/test/nested-option.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-211 — Lean core names the translator writes without `_root_`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf175-impl-T-P6-207: found by the probe of that task. Loud where it was probed: Lean rejects the module.

## Goal
Every Lean core name the translator writes is `_root_`-qualified, as the rule of T-P2-55 asks.

## Why
Lean resolves `Option.bind` inside the enclosing namespaces first, so beside a module `option.ts` (`<Parent>.Option`) that declares `bind`, the `Option.bind` that `emitIndex` writes for `xs?.[0]` is that module's function ("Application type mismatch"). The field form writes `_root_.Option.bind`. The `core-heads` test checks the heads and has no element read. `Option.getDM` in the `Unknown.hasProperty` row of `facade.ts` is written the same way.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex`, and the comment on `_root_` in the `field` case
- `packages/translate/src/facade.ts`: the row whose `fn` is `Option.getDM`
- `packages/translate/test/cross-module-ref.test.ts`: the `core-heads` block

## Instructions
1. Red first: add the element read (and the other heads found) to the `core-heads` fixture.
2. Find every core head written bare in `packages/translate/src/**`, dot notation on a value apart, and qualify it; the test must fail for a new one.
3. The corpus text changes (three files hold the form today): regenerate the corpus and the digest, and follow D-22 M1 to M5 for the DRT mutation report.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/cross-module-ref.test.ts` → exit 0, red before the fix
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node scripts/drt-mutation.mjs --check-fresh` → exit 0 after regeneration; the digest's claims part is unchanged (PROTOCOL §8 R3)
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The `?.` forms on a receiver with both nils (T-P6-207).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
