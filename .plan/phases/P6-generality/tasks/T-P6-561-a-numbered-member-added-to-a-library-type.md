---
id: T-P6-561
title: "A member with a number for a name, added to a library type, is read as if it were there"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-28T20:01Z
size: S
priority: normal
depends_on: [T-P6-544]
human_gate: null
touches:
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/library-added-element.test.ts"
  - "spec/changes/CCR-EL-561.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-561 — A numbered member added to a library type

> **Filed 2026-12-28T20:01Z under PROTOCOL §16** by obj-O9 on the order of the coordinator, found by obj-O1-rev-262 in the review of T-P6-544.

## Goal
A read by a key that the checker types by a member which the program or a package added to a type of the library is refused, by the name of the file that adds it.

## Why
A value of a library type is made without the added member. A read by its name is refused already (T-P6-206, `s.first`, `s["first"]`); one by its number is not:

```ts
interface ReadonlyArray<T> { 5: T }
interface String { 0: "a" }
export const sixth = (s: readonly number[]): number => s[5]  // a list that is too short: failModel, Node gives undefined
export const first = (s: string): "a" => s[0]                // typed as if every string began with "a"
```

Both are extracted under `noUncheckedIndexedAccess`.

## Instructions
1. Refuse the read where the key can be such a number: by an element access, through a constant or a type of literals, and in an array pattern.
2. A read of the same value by a number that nothing added, or by an index the program does not fix, is not touched.

## Acceptance criteria
- [ ] Rows for lists, strings and patterns, red on the code before; rows for the reads that lose nothing
- [ ] Nothing is newly refused in the fixtures without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:45Z · obj-O9 · ready for review at c4f066090
- Branch `tsl/T-P6-561`, two commits on `tsl/T-P6-544` (acc30e90d).
- **What changed.** `refuseAddedElement` (`member-sources.ts`) asks who declares the member of the key: an element access whose key is a number, its text, a constant or a type of literals, and each place of an array pattern (`stmt.ts`). A member that only the program or a package declares is refused `TSL-E214` by the key and the file. An element read of a number or a boolean is refused too: only an added index signature types it, and the translator refused it before (`TSL-E500`).
- **Rows** in `library-added-element.test.ts`, 20 refused reads: on the code before, 17 were seen extracted and one was refused already (`s[0]` of a union of string literals). The last two (an interface that the library's extends, and a package) were not seen there, because their test stops at the first of its three. `s[0]` of a string was typed `"a"` after `interface String { 0: "a" }`.
- **Named members** are refused already (T-P6-206): `s.first`, `s["first"]`, `m.size2`, `Math.TAU`, `Number.BIG` and others, tried by hand.
- **Found by the recordings:** the first version also refused `x[0]` after a predicate that claims `ReadonlySet<string> & { readonly 0: string }`. That adds nothing to the library, and the translator refuses the claim. It is judged as before, with a row.
- **Hand mutants:** 9, all killed at the end; four lived first, which removed one needless guard and gave three rows.
- **Run:** 1,607 tests with the panic sweep; `record-tsir --all`: no recording changes; tsc, `source-readers`, `source-rows`, `check-gate-readers` green. No whole suite, and no separate count over the projects: the recordings stand for it.
- **Not touched:** a write to such an element (`xs[5] = 1`), which claims nothing about what is read.

### 2026-12-28T20:48Z · obj-O1-rev-262 (review), written by obj-O9 · approved at c4f066090
- 33 probes with added numbered members (a tuple of one place, `for (const [, b] of xs)`, patterns in an assignment, enum keys, type parameters, intersections, unions, casts, members added to Set, Map, Object, Function, Date and the match arrays): no wrong value.
- The count over the projects is still owed: compare-outputs in the reviewer's next gate makes it, for 703 programs. The box above that asks for it is met only then.
- The reviewer proposes to land it with T-P6-544 as one branch, `tsl/T-P6-561`.
