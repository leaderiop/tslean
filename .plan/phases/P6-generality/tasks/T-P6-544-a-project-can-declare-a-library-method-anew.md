---
id: T-P6-544
title: "A project can declare a library method anew, and its result type is believed"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-28T18:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-544.md"
  - "packages/front/test/library-signature.test.ts"
  - "packages/front/test/fixtures/library-signature/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-544 — A project can declare a library method anew

> **Filed 2026-12-28T18:28Z under PROTOCOL §16** by obj-O1-rev-262, found with the option programs of T-P6-542.

## Goal
A call of a library method is lowered as that method only if the signature the checker chose is the library's own.

## Why
An interface of the library merges with one that the project declares, in a `.d.ts` file or in `declare global`, and the checker takes the project's overload first. No option is needed and the checker reports nothing:

```ts
// own.d.ts
interface ReadonlyMap<K, V> { get(k: K): V }
interface String { charCodeAt(i: number): string }
interface ReadonlyArray<T> { at(i: number): T; includes(x: T): string }
interface Math { max(...n: number[]): string }
// a.ts
export const f = (m: ReadonlyMap<string, number>): number => m.get("x")
```

`f` is translated as a function whose result is a number, through the external `es/ReadonlyMap#prototype.get`; Node gives `undefined`. `charCodeAt` is the same, a number believed to be a text. For the methods that have a model (`at`, `includes`, `Math.max`) the Lean text does not type-check: we accept what Lean then refuses.

## Instructions
1. Decide by the declaration of the chosen signature, not of the member's symbol: it must be a file of the default library. Otherwise refuse, and name the declaration.
2. The same for a value that is no call: a property, an iterator, an index signature.
3. An added member of a new name (`interface String { shout(): number }`) is refused already (`TSL-E213`) and stays so.

## Acceptance criteria
- [ ] Each line of the example is refused at its use, a row each, red on main
- [ ] A project that adds an overload and does not use it loses nothing, a row
- [ ] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
