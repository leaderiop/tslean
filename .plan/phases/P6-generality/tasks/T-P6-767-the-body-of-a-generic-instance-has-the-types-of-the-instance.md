---
id: T-P6-767
title: "The body of an instance of a generic function reads its values at the types of the instance: Lean accepts the text"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: "2026-12-31T05:39Z"
size: M
priority: normal
depends_on: [T-P6-741]
human_gate: null
touches:
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/instance-nils.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-767 — The body of a generic instance has the types of the instance

> **Filed 2026-12-31 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order for the next slice. No real program shows it: on 2026-12-31 Lean rejected no declaration of the nine packages of qadi, of its example `http-advanced` and of four generality libraries. The cases come from some 200 small functions of my own and from the list of O6 (`app<F extends (a: number) => number>`).

## Goal
Every instance of a generic function that we emit is accepted by Lean, and has the value of Node.

## Why
TypeScript checks the body of a generic function once, at the constraint of its type parameter. Our instance declares its parameters at the type argument. Where that is narrower than the constraint, a read in the body still has the type of the constraint, and Lean rejects the text:

- `app<F extends (a: number) => number>(f: F) { return f(1) }` at `() => number`: `f` stands without `()`
- `s1<T extends string | number>(t: T)`, `typeof t === "string" ? t.length : 2`, at `number`: a number read as a text in the branch that never runs
- `s2<T extends number | undefined>(t: T)`, `t ?? 5`, at `number` and at `undefined`
- `s3<T extends number | null | undefined>`, `t === null ? 0 : t === undefined ? 1 : t`, at `null`
- `r1<T extends { a?: number }>`, `t.a ?? 3`, at `{ a: number }`; `r2` with `a: number | string` and `typeof t.a`; `r3` with `a: number | undefined` and `t.a === undefined`

## Instructions
1. A local or a field that is read at a wider type than it is declared with is converted to it, as a value that is given to such a place is.
2. A read at a type that the declared one has nothing in common with stands in code that never runs. It fails the model there, and never gives a value.
3. The rows run every instance against Node: for each constraint a type argument that is equal, one that is narrower, and each kind of the union alone.
4. Go through the other places where the body asks for a type: a call of a type parameter, an element of a list, a property in a chain, `in`, a `switch` on the kind.

## Acceptance criteria
- [ ] The functions above are accepted by Lean and agree with Node; red before
- [ ] Rows for the places of instruction 4, or a sentence why they cannot happen
- [ ] The recorded programs whose text changes are counted, with the reason
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
