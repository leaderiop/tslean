---
id: T-P6-812
title: "A new object of a class counts as one without further keys: a method or a getter that the class has is read through an interface, and Lean gives the value of an absent field"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T07:48Z
size: S
priority: critical-path
depends_on: []
human_gate: null
ccr: CCR-EL-829
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/prototype-keys.ts"
  - "packages/front/test/exact-prototype-keys.test.ts"
  - "packages/translate/test/exact-prototype-keys.test.ts"
  - "packages/translate/test/fixtures/exact-prototype-keys/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/*exact-prototype-keys*"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-829.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-812 — A new object of a class is not exact at an interface

> **Filed 2027-01-01T07:48Z under PROTOCOL §16** (O1) by obj-O9, on the order of the coordinator. A false result on main. Found by ae7abec53ee039d37 in the review of T-P6-342.

## Goal

A conversion fills an optional field with "absent" only where a read of that name gives `undefined` in Node: the value has no such key of its own, and finds none on its prototype.

## Why

At e3e75649e:

```ts
interface N { readonly n: number }
interface P { readonly n: number; readonly m?: () => number }
class G implements N { readonly n: number = 1; m(): number { return 99 } }
const ask = (x: P): number => (x.m === undefined ? 7 : 8)
export const f = (): number => { const k: N = new G(); return ask(k) }
```

Accepted, and Lean does not give Node's 8. A getter `z` read as `x.z ?? 7` gives 99 in Node and "absent" in Lean. `new G()` counts as exact at `N`, since its class has the fields of `N` and no others. A method and a get accessor are no fields. T-P6-141 refuses the conversion where the value still has the type of the class; here its type is `N`.

## Plan

1. The cause, at every place that calls a value exact or fresh: a subclass, `implements`, a class expression, an object literal with a getter, a method or `__proto__`, `Object.create`, `Object.assign`, a spread of an instance (own keys only), an optional name of `Object.prototype` (`toString?`, `constructor?`, `valueOf?`), an array or a function where `{ length?: … }` or `{ name?: … }` is asked, an Error.
2. A question about own keys alone (`Object.keys`, a spread) stays as it is: the prototype gives none.

## Acceptance criteria

- [ ] Each form of the plan is shown against Node: the value of Lean is that of Node, or the program is refused
- [ ] Rows for the plain forms, red before the repair; a harmless conversion of an instance stays accepted
- [ ] What is newly refused in qadi and in `fixtures/generality` is counted
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T07:48Z · obj-O9 · claimed
