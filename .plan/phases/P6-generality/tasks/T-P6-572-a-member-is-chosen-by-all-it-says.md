---
id: T-P6-572
title: "A member of a union goes to the member that every one of its constants fits, not to the one that a single property names"
phase: P6
lane: translate
status: in-progress
owner: obj-O7
claimed_at: 2026-12-29
size: M
priority: critical-path
depends_on: [T-P6-398]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/test/contradicting-constants.test.ts"
  - "packages/translate/test/fixtures/contradicting-constants/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-572 — A member is chosen by all that it says

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O5): a false result on main, found by reading the landing of T-P6-398 (1075e5683).

## Goal
A value that no member of the target union fits gives no Lean value: the program is refused where the types show it, and the model fails where the value decides. Lean never gives a value that Node does not give.

## Why
```ts
type One = { readonly kind: "2"; readonly code: "1" }
type Two = { readonly kind: "1"; readonly code: "2" }
type Three = { readonly kind: "1"; readonly code: "3" }
export function byCast(c: One | Two | Three): string { const x = c as One | Two; return x.code }
export function byCastD(): string { return byCast({ kind: "1", code: "3" }) }
```
| | Node | Lean (main 9bf344040) |
|---|---|---|
| `byCastD()` | `"3"` | `"2"` |

The program is accepted with only the assumption `a:cast.1`. `unionIntoUnion` (`packages/translate/src/convert.ts`) looks for the target member by the one property that tells the target apart (`kind`) and does not see that another constant contradicts it (`code` "3" and "2"). Before T-P6-398 a conversion to a union told apart by another property was refused TSL-E512.

## Instructions
1. A source member whose constants contradict every target member has no target. Where the type alone shows that no value can fit, the program is refused; where the value decides, the model fails there.
2. The same question for every conversion that picks a member by one property: union into record, record into union, nested unions, optional or missing properties, constants under more than one tag, `satisfies`, a type predicate, an assertion function, `in` and `typeof` after such a cast, generics whose argument is such a union, lists and maps of these.
3. Generate the unions (2 to 4 members, 2 to 3 constant properties) and compare Node with Lean over all of them.
4. Each finding becomes an unsound program or a row with both sides. The 18 functions that went from refused to accepted in the landings of 2026-12-27 and have no comparison get one: `booleansApart`, `narrowedApart`, `variantsApart`, `variantsByType`, `bothKind`, `second`, `tagOther`, the eight `spread…` of `untagged-presence-test`, `arityMoreSome`, `arityMoreSort`, `throws#ext`.

## Acceptance criteria
- [ ] The program above and each way of step 2 is a row that runs in Node and in real Lean; the rows that were wrong are red before the change.
- [ ] The generated comparison gives no result in Lean that Node does not give; its number of programs, values and model failures stands in the handoff.
- [ ] The 18 functions of step 4 are compared with Node.
- [ ] Each changed recording, golden and corpus file has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
