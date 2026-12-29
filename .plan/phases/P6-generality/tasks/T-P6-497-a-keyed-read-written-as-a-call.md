---
id: T-P6-497
title: "`Reflect.get(o, k)` and `Object.getOwnPropertyDescriptor(o, k)` with a key nobody knows can give Function, where the type of `o` hides a class"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-28T11:24Z
size: S
priority: critical-path
depends_on: [T-P6-461]
human_gate: null
touches:
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/support/members-given.ts"
  - "packages/front/test/fixtures/module-statements/fresh.ts"
  - "packages/front/test/fixtures/module-statements-proxy/**"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/**"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
---

# T-P6-497 — A read under a key nobody knows, written as a call

> **Filed 2026-12-28T11:20Z under PROTOCOL §16** by obj-O6. Found while the price of T-P6-461 in qadi was counted. **A known false result until it is closed**: on main at 7949002d3, and still with T-P6-461.

## Goal
A read under a key nobody knows is judged the same in every way to write it.

## Why
```ts
export const S: { v: number } = { v: 1 }
class C { v = 1 }
const c: string = ["con", "structor"].join("")
const box: { d: object } = { d: Object.create(C) }
Reflect.get(box.d, c)("return import('./a.ts').then((m) => { m.S.v = 2 })")()
export const read = (): number => S.v
```
Node gives 2 and `read` stays extracted, with 1. `Reflect.get(C, c)` is refused, for the type of `C` shows a class. Here the type says `object`, and it is believed: `module-init.ts` asks `mayBeCallable(args[0])`, and no more. For `o[k]` nothing believes that type any longer (T-P6-455, T-P6-461).

Seven forms, each at the top of a file and in a function, 14 programs, all false: the object in a field of type `object`; of type `Record<string, unknown>`, the result cast to `any` or to a function; a parameter; a function that reads, called twice; a list of `object`; and `Object.getOwnPropertyDescriptor(o, k).value` with `Object.getPrototypeOf(C)` in a field of type `Record<string, any>`. Refused already: a pattern `{ [c]: f }`, `Object.getOwnPropertyDescriptors`, `Reflect.get` under another name or through `call`.

## Instructions
1. The programs as rows of `function-keys.ts`, red.
2. One rule for the read and not a second one: such a call is a read under a key, and `KeyReads` judges where its value goes on, as for `o[k]`. The answer that asks the type of the first argument goes.
3. Its brothers, in one table: every built-in and every form of the syntax that reads a member under a key it is given, or gives members back, with "may give Function", yes or no, and a reason for each: `Object.values`, `Object.entries`, `Object.getOwnPropertyDescriptors`, `Object.assign`, `Reflect.apply`, the functions that `JSON` calls, a pattern with a computed key, a spread. The table decides, and no special case beside it.
4. A sweep over the ways to write the call × the ways to hide the class × where the value goes on.
5. Count the real projects. In qadi `Reflect.get(frame.container, …)` of `JsonHazard.ts` is one such read.

## Acceptance criteria
- [x] No program of the sweep keeps a theorem that Node refutes
- [x] `Reflect.get(o, k)` and `o[k]` get the same answer in every row that has both
- [x] Every "no" of the table has a program that shows it in Node
- [x] The refusal names the read and a way out that works, as a row
- [x] The loss in the real projects is counted (with T-P6-498, in its entry: tempo 0, zod 0, qadi 12 of 115)

## Handoff notes

### 2026-12-28T11:24Z · obj-O6 · todo → claimed
- Branch `tsl/O6-reflect-get`, on T-P6-461 (349928f97). Scope as the coordinator set it: the brothers too, in one table.

### 2026-12-28T23:59Z · obj-O6 · claimed → review
- **Did**: `Reflect.get`, the descriptions of members and their brothers are read as `o[k]` is; one table says of each built-in and each form of the syntax whether it can give Function, and each "yes" and "no" is run in Node (CCR-EL-507). A use of `Proxy`, and a definition that can show a hidden member, count as Function does.
- **Tree**: 8d514400be9414600aac2a76e14df25df9943278; base da2c48568 (tsl/O6-joint-1). Baseline-only: no. Branch `tsl/O6-joint-2`, commit dab30bcaf.
- **Evidence, one time for the three tasks, on the joined tree**: step 89 (`run-check.mjs --step 89-generality-proofs 89-unsound-programs`; the partial run passed, exit 3 is what it says of every partial run): SemverProofs 27 of 27 PROVEN, TempoProofs 82 of 82 PROVEN, 20 of them under the condition of the keyed reads; the unsound programs 22 of 22 tests. `compare-outputs` against da2c48568: 31 of 723 programs changed, 17 new, 0 gone. In 30 of the 31 no declaration that both sides have changes its status; what differs is the new entries, rows that moved to a program of their own, the bodies whose rows were rewritten, numbers of entries and one sentence of a message. The 31st is tempo's own `tsconfig.json`, 69 extracted before and 18 after: it takes in the test files, and `ts-lean` refuses that project whole (TSL-E001, no `@types/node`). `record-tsir --check`: 496 recordings are what the front end gives. tsc 0, front hygiene ok.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker (D-21), the whole suites.
- **Open**: `apply` taken out of `Reflect` and `Array.from.call`, both accepted by the reviewer; they are rows of T-P6-498's `GAPS`, with the entry.
- **Next**: `done` by the reviewer.

### 2026-12-29T01:30Z · obj-O6-rev-382 · review → done (head 0d21174ae)
- **Did**: compared the joined commits with the ones I approved. `git range-diff 0980d4e45..ab0b581b7 0af3fc2b7..0ba2028a3`: six of nine are the same; the other three differ in context lines of `module-init.ts`, `module-statements.test.ts` and the table of the panic sweep. 0ba2028a3 only gives the Node process of the test a limit of time. The criteria were met at the first review and no line that they rest on changed.
- **Tree**: ead6f019e, base da2c48568. The code is the one of 0d21174ae; only task files differ.
- **Commands**: vitest of `function-through-a-key.test.ts` and `unsound-programs.test.ts` on 0d21174ae: 579 of 579. My own programs of the review against Node, once more on that head: 370 programs in seven sets (keyed reads, reflect, panic and state), none false, each answer the same as at the first review.
- **Taken from the author, not run by me**: step 89 (27 of 27 and 82 of 82 PROVEN), `compare-outputs`, `record-tsir --check` (496 current), `tsc`.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker (D-21).
- **Mutants**: none new on this head; those of the first review stand, because no line of the rule changed.
- **Valid for**: this head, and one move of it if range-diff shows only "=" or context.
- **Baseline-only**: no. **Regenerated artifacts**: none by me. **Flakes**: none.
