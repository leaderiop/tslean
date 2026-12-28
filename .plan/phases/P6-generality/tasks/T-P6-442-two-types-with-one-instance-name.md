---
id: T-P6-442
title: 'Two types that differ only in `Record<string, V>` against `Map<string, V>` give one instance of a generic, and `has(un(m()))` is proved true where Node gives false'
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T22:05Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/instance-names.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/instance-names/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "stryker.config.skip.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-474
---

# T-P6-442 — two types with one instance name

> **Filed 2026-12-27T22:05Z under PROTOCOL §16** by obj-O1, on the coordinator's order; found by obj-O1-rev-430 in the review of T-P6-430. An edge of T-P6-316.

## Goal
Two types get the same instance name only if every value and every operation of them mean the same in the model.

## Why
```ts
const m = (): Map<string, number> => new Map([["a", 1]])
const d = (): Record<string, number> => ({ a: 1 })
const un = <T>(x: T): unknown => x
export const i1 = (): boolean => "a" in (un(m()) as object)
export const i2 = (): boolean => "a" in (un(d()) as object)
```
`encodeTypeInstance` (`packages/front/src/mono.ts`) writes both types `map(str,num)` and drops `plain`. The two calls share one instance with the body of one of them. Lean proves the first `true`, Node gives `false`; in the other order an accepted program is refused.

## Read first
- `packages/front/src/mono.ts`: `encodeTypeInstance`, `planMonomorphization`
- `packages/front/src/types/structural.ts`: `instanceName`
- `packages/tsir/src/schema.ts`: `TsirType`

## Instructions
1. The encoding is injective over the whole structure of a type, by a test that generates types from the schema, so that a field added later is in it.
2. Look at every other place that turns a type into a key, and name each.
3. A generic throw of a `Map` and of a dictionary is a row. It is true only with T-P6-430, so T-P6-430 lands first.

## Acceptance criteria
- [ ] The programs of the review are rows, red before, in both orders
- [ ] Generated pairs of types that differ in the TSIR differ in their name, and one type has one name; each difference left out is a named row with its reason
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: each difference explained
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What a generic body does with a dictionary (T-P6-412).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:05Z · obj-O1 · claim
- Branch `tsl/O1-instance-names`, worktree `../tsl-O1-instance-names`. `mono.ts` is shared with T-P6-371 and T-P6-382, `packages/front/src/mono.ts` here only in `encodeTypeInstance`.

### 2026-12-27T22:28Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: `structural.ts` joins the arguments of a generic record by the same function (four lines, shared with T-P6-371, T-P6-382, T-P6-413 and T-P6-438); the rule is in EL-COMP-005 §2; no golden moves.
- A second false statement of one cause is in the task: a generic of a namespace got the instance of the module's own generic of its name (`import g = N.f`).
