---
id: T-P6-572
title: "A member of a union goes to the member that every one of its constants fits, not to the one that a single property names"
phase: P6
lane: translate
status: review
owner: obj-O7
claimed_at: 2026-12-29
size: M
priority: critical-path
depends_on: [T-P6-398]
human_gate: null
ccr: CCR-EL-572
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
  - "packages/translate/test/support/random-unions.ts"
  - "packages/translate/test/support/union-answers.ts"
  - "scripts/random-unions.mjs"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/changes/CCR-EL-572.md"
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

### 2026-12-28T23:56Z · obj-O7 · ready for review: `tsl/T-P6-572-all-constants`, one commit ba54bdc38 on 37782cace
- **The change.** `claimsTag` (`type-relations.ts`) counts a source member that contradicts every member of the target as a claim, so the paths that check claims take it (`tagsApart`). `variantsNarrowing` (`narrowing.ts`) skips the target variants that no variant of the value fits. `s as Circle`, one variant taken out of a union, keeps its text.
- **Since when.** On d0f8433c9, before the landing series, no hand program was false. On be45a8bc9, inside it, 13 were. The cause is aea81cb17 (every constant leaves the Lean record), on main with 1075e5683 since 2026-12-27 19:24 +0100.
- **By hand:** 22 functions fail in the model, 24 are refused, 2 with a true claim give Node's value. Four false programs (cast, list, field, function) and one true one are unsound programs (`t572.ts`).
- **Generated:** seed 7, 12 pairs, 1,122 functions: 507 as Node, 158 fail in the model, 457 refused; 0 false, 0 true claims that fail. By hand also seeds 7/14 pairs (74 false before the change), 11/60, 23/40, 5/2: 0 and 0. `node --experimental-strip-types scripts/random-unions.mjs [<pairs>] [<seed>]` prints its seed.
- **Refused though true:** 247 of the 457. The two forms that users write are T-P6-576.
- **The 18 functions of step 4:** 15 are compared in 29 calls, all as Node; `arityMoreSort`, `arityMoreSome` and `throws#ext` hold an external function that Lean does not compute and are unsound programs.
- **Mutants by hand:** 11. Ten were killed at once; one survived for want of a target without a record, and a direct test of `claimsTag` kills it now.
- **compare-outputs** 37782cace → ba54bdc38: 2 of 706 programs changed, 1 new (the fixture of this task). `unsound-programs`: only additions, all from `t572.ts`. `unknown-field-by-union-key`: `tagOther` reads `t[k]` after `code === "3"` has returned; the member "3" now fails in the model there instead of being read as "2". It was not false, the test before it returns; its 18 calls over all arguments give Node's value.
- **Checks:** `source-readers`, `guards`, `static-steps`, `source-rows` green on ba54bdc38; the 125 near files were green but for `variant-cast`, repaired and green since. The whole suites have not run.
- **Landing:** by a small gate of its own, after a16a6959638695214's.
