---
id: T-P6-497
title: "`Reflect.get(o, k)` and `Object.getOwnPropertyDescriptor(o, k)` with a key nobody knows can give Function, where the type of `o` hides a class"
phase: P6
lane: front
status: claimed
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
- [ ] No program of the sweep keeps a theorem that Node refutes
- [ ] `Reflect.get(o, k)` and `o[k]` get the same answer in every row that has both
- [ ] Every "no" of the table has a program that shows it in Node
- [ ] The refusal names the read and a way out that works, as a row
- [ ] The loss in the real projects is counted

## Handoff notes

### 2026-12-28T11:24Z · obj-O6 · todo → claimed
- Branch `tsl/O6-reflect-get`, on T-P6-461 (349928f97). Scope as the coordinator set it: the brothers too, in one table.
