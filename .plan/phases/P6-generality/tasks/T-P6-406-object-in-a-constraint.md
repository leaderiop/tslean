---
id: T-P6-406
title: "`Object.freeze` of a literal that holds a list, a `Map` or a `Date` is refused TSL-E305"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T14:46Z
size: S
priority: normal
depends_on: [T-P6-344]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/object-in-a-constraint.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/input.ts"
  - "packages/translate/test/object-in-a-constraint.test.ts"
  - "packages/translate/test/fixtures/object-in-a-constraint/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-442.md"
kpis: [TSL-C3]
adrs: []
evidence: ["commit 864d3a98b"]
ccr: CCR-EL-442
---

# T-P6-406 — `object` in the constraint of a type parameter

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O5, on the coordinator's order, after a finding of the review of T-P6-344. Loud: a located refusal, older than T-P6-344.

## Goal
A value is not refused because a callee knows it as `object`. A constraint that names a real record shape still refuses what would lose a property there.

## Why
```ts
export const f = (us: readonly string[]): number => { const r = Object.freeze({ us }); return r.us.length } // TSL-E305
```
For a literal TypeScript takes the overload `freeze<T extends { [idx: string]: U | null | undefined | object }, U extends string | bigint | number | boolean | symbol>(o: T): Readonly<T>`. `libraryCallFlowRefusal` (`packages/front/src/lower/call-flows.ts`) relates the argument to the base constraint of `T`. The type mapper makes a record with no fields of `object`, so R1 finds that a list lands at a declared record. That record declares no field that the list could lose, and the value has the type `Readonly<T>` after the call: nothing is converted. Spec 007 §6 already says that `object` in a constraint is no finding. `Object.seal`, `Object.freeze<U>({ us })` and a record whose fields are records are accepted.

## Instructions
1. Red first: list, `Map` and `Date` fields, a mapped list beside a nested record.
2. Only in the reading of a constraint, `object` finds nothing, and the instantiated parameter type decides afterwards. `object` as the type of a parameter stays refused.
3. A constraint that has `object` beside a record shape refuses a value that would land at the shape and lose a property.
4. Say what generic functions of the program with `T extends object` and `T extends Record<string, object>` do.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/object-in-a-constraint.test.ts packages/translate/test/object-in-a-constraint.test.ts packages/front/test/call-flows.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each kind of field
- [x] Refused as before: `object` as a parameter type, a record shape beside `object`, a write into a frozen list
- [x] `node scripts/record-tsir.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- A call of a function of the program whose parameter has the type `object`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:34Z · obj-O5 · handoff (claimed → review)
- **Branch** `tsl/O5-object-in-a-constraint`, worktree `../tsl-O5-object-in-a-constraint`, code commit 64781719f, tree 3d55e42d902e8d1f8f4d02a8506281d9c0ddca8f; on top of slice 3 of O5 (7bcc29db7: T-P6-344, T-P6-299). The first commit of the branch only adds this file as it is on `main`.
- **Rule:** the constraint of a type parameter is what a callee knows of a value that keeps its own type. A type that names no property there (`object`, an interface with no member) finds nothing, at any depth; the instantiated parameter type decides last, as before. `Walk.bound` in `call-flows.ts` says that the relation reads a constraint, and `nonRecordFlow(…, bound)` in `ownership/exact.ts` reads it.
  - Only there: `object` as the type of a parameter, as a parameter of a function in the argument, or as what the call gives for another type parameter is refused as before.
  - Beside a record shape it hides nothing: a member of a union that is related only because it names no property does not decide for the union. An array at `Len | object` is a flow into `Len`.
- **Nothing is converted:** the external of the call is `freeze {α} (p0 : α) : JsResult ε α`. `packages/translate/test/object-in-a-constraint.test.ts` runs 16 functions in Node and in real Lean at 0, 1, 2 and 30 with that external defined as its operand: list, `Map`, `Set`, `Date`, lists of lists, the program of the review, a spread of the result, and generic functions of the program with `T extends object`, `Record<string, object>`, `{ a: { b: object } }` and `Len | object`. One changed answer is rejected.
- **Generic functions of the program** needed no change: each is extracted per instance at the type of its argument, and its body is judged there. `function f<T extends Len>(x: T) { return { ...x }.length }` with a list is refused `TSL-E305` in the instance.
- **Frozen and written stays refused** (`refused.ts`, each with what Node does): a field of the frozen record (`TSL-E314`), a frozen list inside it (`TSL-E313`), and, as `Object.freeze` is shallow, a list, a `Map` or a `Date` inside it that is written through either name (`TSL-E313`).
- **New refusal, one form:** an external whose constraint is a type the mapper refuses, with a record shape beside `object` in a field (`T extends { a: Len | object }`, a list at `a`), was accepted and is refused. `Len | object` itself and `Record<string, Len | object>` were refused already.
- **Outputs:** `node scripts/record-tsir.mjs --check`: 420 recordings are what the front end gives; none was made again, one is new. No program recorded before changes.
- **Red first:** 14 accepted rows of `call-flows.test.ts` were run on the code before, and each was `TSL-E305`; the rows added later (`boundTextOrList`, `boundTaggedList`, `boundAnyTagList`, `boundListedNumbered`, `boundFieldDateOr`) were not, but mutants of the rule fail four of them. Six frozen literals with a list, a `Map` or a `Date` were `TSL-E305` too.
- **Mutants** (`scripts/hand-mutants.mjs`, 23, green before and after): 19 killed. Four live and are equivalent: c8 and c11 (a type that stands for another type parameter, or the rest of a declared parameter, read as a constraint) change only the first reading, and the instantiated one refuses the same flow; x6 and x7 (`bound` not passed below an option that goes to no option, and into a union with a record member) need types that TypeScript does not assign or that the mapper refuses.
- **Checks:** steps 12, 60, 70, 71 (census), 72 and 85, and the three spec checks are green. 92 affected test files: 4046 passed, 7 failed. Five of them, in `nil-key-at-open-union.test.ts`, count the visits of a walk by whether a visit has a position; the walk now passes none outside a constraint, and that file, `call-flows`, `object-in-a-constraint` and the `recursive*` files of front pass (746). The other two are red on the base (7bcc29db7) and repaired below it, by 1f2a5fe9f of `tsl/O5-one-type-of-a-union` and a line of T-P6-352: `vitest-projects` (d) and `receiver-mutation`. The 92 files, the steps other than 60 and `record-tsir --check` were not repeated after that last edit, which changes only the text of a key.
- **Not run:** `pnpm check`, a whole suite, the DRT mutation run.
- **Not changed:** `T extends Len | {}` with a list is accepted by the relation, as before: `{}` is an opaque library type to the mapper, not a record.
- **Flakes:** none.
- **Reviewer:** agent a16a6959638695214, who found it.

### 2026-12-27T19:54Z · obj-O5-rev-406 · approved
- **Judged** at 49cc34827 (code commit 64781719f and the late edit of the visit keys), in a worktree of my own. No change asked.
- **Conversion:** none to the constraint's type is emitted. With the refusals switched off, an external at `{ a: Len | object }`, `{ a: Len }` or `Len` is `{α0} (p0 : α0) : JsResult ε α0`.
- **The new refusal at `Len | object`** is false for a callee that only gives `T` back, and stays all the same. It costs no program: a whole program with a package callee is refused anyway, `TSL-E309` or `TSL-E214` without a `deterministic` registry entry, `TSL-E500` when the external is handed an object. It is a second lock for a value that comes back at the constraint's type, as a result or in a callback's parameter: a list would be a `Len` record in Lean, and `{ ...l }.length` is undefined in Node.
- **Rule for later:** when a registry entry becomes `deterministic`, refuse at a constraint only if the result or a parameter of a callback names the record shape, and accept a callee that only gives `T` back.
- **Programs of mine:** 9 generic functions of the program (empty, merged and extended interfaces, `{}`, `unknown`, `U extends object, T extends U`, an all-optional interface, an empty class) and 7 more frozen literals agree with Node in real Lean. 17 programs that write a list, `Map`, `Set`, `Date` or record through either name are refused (`TSL-E313`, `TSL-E314`, `TSL-E217` for the caller). No wrong value found.
- **Older losses, not from this task:** `const xs = [1]; xs.push(n); const r = { xs }` (`TSL-E313`, with or without the freeze); `JSON.stringify` and `Object.keys` of a frozen literal (`TSL-E305`).
- **Late edit:** outside a constraint the visit keys are those of the base. `call-flows`, `object-in-a-constraint` (front) and `nil-key-at-open-union`: 735 tests green.
- **Mutants:** 12 of mine, 11 killed. n1 lives: the visit key of the origin without the position. It can matter only if one pair is met both inside a constraint and in a parameter of a function there; I found no such program, which is no proof that there is none.
- **T-P6-382:** no conflict of meaning; it changes `typeKey`, `reachesRecord`, `holdsOpenRecord` and `holdsRecord`, not the relation.
- In the train the change of `call-flows.ts` and `exact.ts` is line for line that of 49cc34827 (obj-O1-rev-401, who assembles it). The gate of the train follows.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O5-rev-406, in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
