---
id: T-P2-39
title: "`throw 7` (a thrown non-record value) emits ill-typed Lean: `throwJs (JsNum.int 7)` against the `TslValue` error type"
phase: P2
lane: translate
status: claimed
owner: omp-translate-40
claimed_at: 2026-09-30T18:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/fixtures/throw-values/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-007]
evidence: []
ccr: CCR-EL-168
---

# T-P2-39 — A thrown non-record value emits ill-typed Lean

> **Found by:** the T-P2-32 review (omp-reviewer, 2026-09-30), reviewer probe on the rebased branch; the `throw` emission is unchanged from `main` 05c7131 (`stmt.ts`: `throwJs (<value>)`).

## Goal

A `throw` of a value whose type is not the function's error carrier is either coerced into it exactly (for the opaque carrier `TsLean.TslValue`, the value's `TslValue` encoding) or refused with a registered translator code — never an emitted `def` that fails to elaborate.

## Why

```ts
export const numThrower = (i: number): number => {
  if (i === 0) { throw 7 }
  return i
}
```

extracts (`status: extracted`), `errorTypeName` gives the opaque carrier `TsLean.TslValue` (no thrown record type), and the translator emits `throwJs (TsLean.JsNum.int 7)`:

```text
error: Application type mismatch: The argument JsNum.int 7 has type JsNum but is expected to have type TslValue in the application throwJs (JsNum.int 7)
```

Loud (the module does not elaborate), not silent — but one such function makes the whole emitted module fail, and a caller's `try { numThrower(n) } catch { … }` cannot be translated at all.

## Deliverables

- `stmt.ts` `throw`: when the error carrier is `TsLean.TslValue` and the thrown expression's type is not, emit the value's `TslValue` injection (the codec the oracle already uses for `tsl-value/0`), or refuse with a new `TSL-E509` row (EL-COMP-008, CCR) if no exact injection exists.
- A Node-checked row (`throw 7` caught and returned through a `catch (e)` whose handler inspects nothing, and one uncaught) in the real-Lean probe.

## Acceptance criteria

- [ ] the function above elaborates (or is a registered refusal line), and a caller that catches it agrees with Node
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Repro: the function above in a fresh fixture (same tsconfig as `packages/translate/test/fixtures/loops/`), `extractProgram` → `moduleText` (`packages/translate/test/support/lean-probe.ts`) → `lake env lean`: the error above.
