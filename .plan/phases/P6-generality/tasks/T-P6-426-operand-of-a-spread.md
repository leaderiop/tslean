---
id: T-P6-426
title: "The operand of a spread in a list or in the arguments of a call has no place: a literal with an empty list there is refused TSL-E116, and the entries of a spread map TSL-E512"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T20:46Z
size: M
priority: normal
depends_on: [T-P6-334, T-P6-396]
human_gate: null
touches:
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/model-run/expr/array.ts"
  - "packages/front/test/operand-of-a-spread.test.ts"
  - "packages/front/test/fixtures/operand-of-a-spread/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/operand-of-a-spread.test.ts"
  - "packages/translate/test/fixtures/operand-of-a-spread/**"
  - "packages/translate/test/recorded/requests/translate/operand-of-a-spread.json"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/tuples/refused.ts"
  - "packages/translate/test/recorded/requests/translate/name-capture.json"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-463.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-463
---

# T-P6-426 — The operand of a spread is at the place of what it spreads into

> **Filed 2026-12-27T20:46Z under PROTOCOL §16** by obj-O5, from two lines "Found on the way" of O5, on the coordinator's order.

## Goal
One rule for `[...x]`, `f(...x)`, `new Set([...x])`, `new Map([...x])` and `{ ...x }`: the operand is demanded at the type of what it spreads into, and each element it gives lands there as an element written in place does.

## Why
```ts
const r: readonly F[] = [...fs, ...gs.map((g) => ({ ...g, kids: [] }))]   // TSL-E116, as [...(c ? [{ n, kids: [] }] : [])] and f(...[{ n, kids: [] }])
const m = new Map<string, V>([...entries])                              // TSL-E512, also where `entries` is a Map<string, V>
```
The checker gives the operand of a spread no contextual type. The rule of T-P6-334 finds the place of a callback's result, and stops at the spread.

## Read first
- `findPlace` in `packages/front/src/lower/expr/callback-place.ts`, and `checkerContextualType`
- `lowerRestArguments` in `packages/front/src/lower/expr/arguments.ts`
- `packages/translate/src/expr/array.ts`: a `Set` that is spread gives its elements, a `Map` gives no entries

## Instructions
1. The place of the operand is that of the list literal around the spread, or the list that the rest parameter packs. At a tuple there is none.
2. The spread of a `Map` in a list gives its entries, each converted to the element of the list.
3. A `Set` or a `Map` that is spread in the arguments of a call is packed as in a list literal.
4. Object spreads take their place from the checker already: rows, and code only where a row is red.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/operand-of-a-spread.test.ts packages/translate/test/operand-of-a-spread.test.ts` → exit 0, the front test red before the change
- [x] Each form equals Node in real Lean: a list from `map`, a conditional, a literal, a `Set`, a `Map`, several spreads, a key given twice in a map
- [x] An extra key, a tuple as the operand or at the place, and a value of no declared conversion stay refused
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `m.keys()`, `m.values()` and `m.entries()` as the operand (`TSL-E102`), and a `Set` of a union of primitives (`TSL-E205`): refused without a spread too.
- A spread argument of a port operation: T-P6-249.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:57Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the places that ask what an iterable gives share one function now, and a tuple parameter is related position by position.

### 2026-12-27T22:57Z · obj-O5 · handoff (on the first train; the entry below has the state on its rehearsal)
- **Tree:** `tsl/O5-operand-of-a-spread-on-train`, code 065302b05, tree 552852e4de6a0d84c60124d02dd91ac2982b02b2, on the train `tsl/train-308-to-334` at c1caadf02, for `callback-place.ts` of T-P6-334. It lands after that train.
- **The rule:** the operand of a spread is at the place of what it spreads into: in a list literal that list, without `null` and `undefined`; in the arguments of a call the list that the rest parameter packs; in an object literal the place of that object; at a tuple there is none. The elements of a list, a `Set` and a `Map` and the code points of a text land as elements written in place do. `spreadPlace` in `callback-place.ts`, `spreadListType` in `lower/expr/array.ts`, `iteratedElementOf` in `tsir/src/decls.ts`, which the flows, the emitter and the ownership checks now share.
- **Also repaired:** a tuple parameter was related by its index signature, the union of its positions, so `new Map<string, U>([["x", a], ["z", b]])` was refused `TSL-E305`. It is related position by position (`call-flows.ts`).
- **Accepted now:** `[...map]`, `[...text]`, a `Set`, a `Map` or a text spread into a call, a literal spread into a call, and a spread literal with an empty list. The row `mapSpread` of `tuples/refused.ts` is gone: it is accepted, and `sameType` runs it.
- **Changed for a program that worked:** one recording, `nonnull-in-chain`: `readonly` is true at one type, that of its place.
- **Refused, and stays so:** a tuple as the operand of a call, a rest parameter of tuple type, a value with a key too many, a `Map` at a `Map`. A built-in, a constructor or a method with a rest parameter: a line at O8.
- **Evidence:** 37 functions of the fixture equal Node in real Lean. The front test was red on the base (5 of 12). Mutants on the final sources: 22, all killed.
- **What the checks caught:** a simplification had dropped `nonNullable`, so the operand in `[...(x ?? [])]` at `number[] | null` had an optional type. No test of mine failed; the check of the recordings did. It is back, with the row `atNullable`. Another had overridden a `satisfies`; `literal-at-a-record.test.ts` found it.
- **Checks:** 9463 tests of the 164 affected files passed and 7 failed, before the last corrections. Two of the 7 are of the train and are repaired by 9500d606c; the others were mine, and the files with them pass now, the check of all recordings and the panic sweep included. The other files were not run again after these corrections. The five spec checks: exit 0.
- **Open before review:** the censuses. Step 71 reported 96 of 946 where 986 are committed, in a run of 792 s on an overloaded machine while I changed a source; 40 declarations are missing from it, so the number is not usable. Step 88 passed in the same run. Then the rebase onto main.
- **Not run:** `pnpm check`, a whole package suite, the DRT mutation run, Stryker.

### 2026-12-28T06:20Z · obj-O5 · on the rehearsal of the first train (d98cd7f18)
- **Tree:** the same branch, code 47fc3691a, recordings 112606683. Spec: `spec/README.md` 1.470, EL-COMP-007 1.66, to be numbered again on the final head.
- **One conflict with a meaning,** in `analyzeExactness` (`exact.ts`): T-P6-451 (CCR-EL-478) judges the left operand of `??` and `||` without its absence, and this task judges what an iterable gives as a list. `[...(s ?? [])]` needs both, in this order. Three rows are new for it (`setOrNoneAtRecord`, `excessInMapOrNone`, `excessInListOrNone`): with the absence left in, a key too many in a `Map` that may be absent was not seen. Two more functions run against Node.
- **compare-outputs against d98cd7f18:** 4 of 677 programs change. `tuples`: the row `mapSpread` is gone. `nonnull-in-chain`: `readonly` at one type. `comments-and-checker-panic`: `spread` is refused as before, at another node. `regex-match-all`: the wording of a refusal.
- **Recordings:** three were made new. Three stale ones (`module-state-doubt`, `derived-field-names`, `container-of-a-claimed-record`) belong to the train: the first two are the same made with the sources of d98cd7f18, the third was not made with them.
- **Checks:** 63 files nearest to the change, 3914 tests passed. Mutants: 24, all killed. Steps 60 and 70 and the five spec checks: exit 0.
- **Found:** `[...(s ?? [])]` where `s` is a `Set`, a `Map` or a text stays refused (`TSL-E512`), a line at O5.
- **The qadi census** (step 71): this task moves nothing. Two codes differ from the committed file, `OPAQUE_KIND_BY_BRAND` and `opaqueKindOf`, and T-P6-386 of the train moves both and says why.
- **Open:** step 88 on the final head, `pnpm check`.
- **Added after the review** (ab8aa09ce4c03d8c2, approved at bc36ea8b8): the row `recordInTuple`, a record at a dictionary inside a tuple. It is the program that needs what the tuple rule finds; without that finding the front end takes it and the translator refuses it. Their surviving mutant is killed by it.

### 2026-12-28T09:07Z · obj-O5 · on main after the first train (113b53c3c)
- **Tree:** the same branch; the last commit with code or recordings is b0112f97c. The five commits of the task were put on main; the train below them has landed. `spec-changes --proof d8e65022a95e`: nothing is missing. The history row is `spec/changes/CCR-EL-463.md`.
- **Two conflicts,** neither of a meaning: `emit.ts`, whose body T-P6-308 put into the log of the operations, and the list of programs in `name-capture.json`. The order of the two rules in `exact.ts` (the entry above) is kept.
- **Recordings** made again with `record-tsir --all`: one changed, two stale ones dropped.
- **compare-outputs against 874e3147a:** 4 of 685 programs change, the same four as in the entry above, for the same reasons; 2 are new.
- **Checks:** `tsc -p packages/tsconfig.json` exit 0. 41 test files nearest to the change: 1,503 passed, 0 failed, after `lake build TsLean`.
- **Open:** step 88 on the final head (it waits until landing 3 is on main), `pnpm check`.

### 2026-12-28T09:30Z · obj-O7-rev-421 · review → done
- **review: approved.** The code was read and probed at bc36ea8b8 and d8e65022a. The rebase after the first train (9df35851e) was compared with it: the same change, inside the log of T-P6-308. The rebase after landing 3 (594b80789) changes no commit, range-diff `=` for all seven.
- Tree: 0c947628dfece277d39c707df6b80fa0f84d2ab7; base 16b6b3337.
- Step 88, by the author on 594b80789: exit 0, its log read. TSL-C3 139 of 525.
- By the reviewer on 594b80789: `record-tsir.mjs --check`, 445 recordings are what the front end gives; the two test files of the task, 24 of 24.
- Not run again on this head: the 41 test files (1,503 passed on 9df35851e) and compare-outputs. Landing 3 changes no TypeScript source, only what three modules of the Lean library import. `pnpm check`: deferred to the sentinel (PROTOCOL §9.2).
- Regenerated artifacts: none
- Next: the gate.
