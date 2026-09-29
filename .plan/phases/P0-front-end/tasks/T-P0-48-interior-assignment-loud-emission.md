---
id: T-P0-48
title: "Interior assignment (`p.f = v`, `xs[i] = v`, `xs.length = 0`) on a parameter or a `const` local extracts and emits `x := …` on an immutable binder: refuse or translate before an emitter change makes it silent"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P0-47]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/**"
  - "fixtures/golden/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-48 — Interior assignment is loud today; keep it from becoming silent

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 · **Related:** T-P0-36 (whole-parameter assignment), T-P3-05 (backward functions)

## Why (probed 2026-09-29 by T-P0-47, scratch fixture, `extractProgram` then `translateProgram`)

```ts
type Bag = { items: number[]; n: number }
export const paramFieldAssign = (b: Bag): void => { b.n = 1 }        // extracted; Lean: `b := { b with n := 1 }` on the parameter binder
export const paramIndexAssign = (xs: number[]): void => { xs[0] = 1 } // extracted; Lean: `xs := TsLean.List.set xs 0 1`
export const paramLength = (xs: number[]): void => { xs.length = 0 }  // extracted; Lean: `xs := { xs with length := 0 }` (also ill-typed)
export const localFieldAssign = (): Bag => { const b: Bag = { items: [], n: 0 }; b.n = 1; return b } // `let b := …; b := …`
```

Every one is LOUD today (Lean: `Variable b cannot be mutated`), so nothing silent ships, but it is the same class as the receiver mutation T-P0-47 refuses (TSL-E313): the caller-visible update of a parameter's interior cannot be carried by the value semantics, and the moment the emitter declares such binders `let mut` (or T-P3-05's backward functions land partially) the parameter form would type-check and DROP the update the caller observes.

## Deliverables

- an assignment to a place rooted at a PARAMETER (field, index, `length`), and to a place of a local that is not declared with `let`, is refused at lowering with the ownership code that fits (`TSL-E313` reworded to cover it, or `TSL-E312` for a borrowed parameter), unless T-P3-05 translates it;
- an assignment to a place of a `let` local stays extracted only if the emission is a `let mut` rebinding (probe with the real-Lean probe `packages/translate/test/support/lean-probe.ts`);
- probes for each of the four shapes, corpus census (0 changes expected: `fixtures/apps` has no such assignment).

## Acceptance criteria

- [ ] the four probes are refused with a registered code, or elaborate in Lean and `#guard`-evaluate to the ECMAScript value
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
