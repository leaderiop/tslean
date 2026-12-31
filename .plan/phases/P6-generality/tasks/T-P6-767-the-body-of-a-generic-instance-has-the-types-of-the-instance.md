---
id: T-P6-767
title: "The body of an instance of a generic function reads its values at the types of the instance: Lean accepts the text"
phase: P6
lane: translate
status: review
owner: obj-O6
claimed_at: "2026-12-31T05:39Z"
size: M
priority: normal
depends_on: [T-P6-741]
human_gate: null
touches:
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/instance-nils.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-767 — The body of a generic instance has the types of the instance

> **Filed 2026-12-31 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order for the next slice. No real program shows it: on 2026-12-31 Lean rejected no declaration of the nine packages of qadi, of its example `http-advanced` and of four generality libraries. The cases come from some 200 small functions of my own and from the list of O6 (`app<F extends (a: number) => number>`).

## Goal
Every instance of a generic function that we emit is accepted by Lean, and has the value of Node.

## Why
TypeScript checks the body of a generic function once, at the constraint of its type parameter. Our instance declares its parameters at the type argument. Where that is narrower than the constraint, a read in the body still has the type of the constraint, and Lean rejects the text:

- `app<F extends (a: number) => number>(f: F) { return f(1) }` at `() => number`: `f` stands without `()`
- `s1<T extends string | number>(t: T)`, `typeof t === "string" ? t.length : 2`, at `number`: a number read as a text in the branch that never runs
- `s2<T extends number | undefined>(t: T)`, `t ?? 5`, at `number` and at `undefined`
- `s3<T extends number | null | undefined>`, `t === null ? 0 : t === undefined ? 1 : t`, at `null`
- `r1<T extends { a?: number }>`, `t.a ?? 3`, at `{ a: number }`; `r2` with `a: number | string` and `typeof t.a`; `r3` with `a: number | undefined` and `t.a === undefined`

## Instructions
1. A local or a field that is read at a wider type than it is declared with is converted to it, as a value that is given to such a place is.
2. A read at a type that the declared one has nothing in common with stands in code that never runs. It fails the model there, and never gives a value.
3. The rows run every instance against Node: for each constraint a type argument that is equal, one that is narrower, and each kind of the union alone.
4. Go through the other places where the body asks for a type: a call of a type parameter, an element of a list, a property in a chain, `in`, a `switch` on the kind.

## Acceptance criteria
- [x] The functions above are accepted by Lean and agree with Node; red before
- [x] Rows for the places of instruction 4, or a sentence why they cannot happen
- [x] The recorded programs whose text changes are counted, with the reason
- [x] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T07:07Z · obj-O6 · claimed → review
- **Head:** the code is cb9aae2c3, on 54a92c662 (T-P6-731 and T-P6-741 on T-P6-740, T-P6-751 and T-P6-761), which lands first. It takes the place of 68fc06c66, which the reviewer did not approve.
- **Cause:** TypeScript checks the body of a generic function once, at the constraint. An instance has the type argument in its place, so a read in the body can be wider than the value that is stored, or of a kind the value never has.
- **Change, in instances only** (`TsirFunction.instanceOf`), in `claims.ts`:
  - `widening` takes a local, a field, a member of a tuple and the result of a called local from the type of its place to the type it is read at, by the one conversion that every flow site uses. The value then lands from its own type, once (`checkHeldRecord`, `namedType`).
  - `standing` says how the two types stand to each other. `apart`: no value of the place can be one of the type that is read. The read fails the model (`narrowing.ts#neverRead`); it stands in a branch that never runs. `boxed`: a primitive may be a value of the object type, as a text is a `{ length: number }`. The instance is refused, `TSL-E500`. A type that does not say its values is never apart.
- **One change outside instances,** in `call.ts`: a called local whose arguments are all dropped gets its `()`.
- **Three faults of earlier heads, repaired, each with rows:**
  - A text at `{ readonly length: number }` was called apart, so the model stopped in a branch that runs (found by the reviewer).
  - `undefined` read at `void` was called apart.
  - A record that goes on to a place of a union was converted twice, and Lean rejected it. Before this task it was refused by name.
- **Rows:** `generic-instance-types.test.ts` compiles 60 functions with Lean and compares each with Node at 0, 1, 2 and 30. `refused.ts` has 25 functions where a text, a number, a list, a tuple, a function, a set, a map, a library value or a union of these stands where an object type asks for one of its members. Each is refused by name, and the test shows that Node runs the branch.
- **Refused though the branch never runs:** a text or a list at `Sized | string` read after `typeof t !== "string"`. The rule does not look at the test before the read.
- **Still refused by name:** an instance of a tagged union at one of its variants, `&&` and `||` of two kinds, `===` between two kinds, `in`, `(T | null)[]` read by index, a record given to a wider record in a list, and a generic function that calls another generic one.
- **Mutants:** 21 by hand on 41a054446, 21 killed. Two that had survived showed missing rows, and one a condition that was not needed; it is gone. After that only rows, the rebase and the recording changed.
- **Real programs:** none shows the class. On the head of T-P6-741 of 2026-12-31 Lean rejected no declaration of the nine packages of qadi, its example `http-advanced`, compare-versions, std-semver, tempo and zod. They were not run again with this change.
- **Impact:** against 54a92c662 no text of the recorded programs changes but those of the new fixture (566 programs).
- **Ran on cb9aae2c3:** the new test, green; tsc and `check-test-types` ok; the gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0; `record-tsir --check`: 585 recordings unchanged.
- **For the hold (wide):** the whole suites, `lean-of-recordings`, and the generators. None of them ran here: the coordinator asked for the recordings check and the touched files only.

### 2026-12-31T07:42Z · obj-O6 · review → review
- **Head:** the code is 24c4af3d6, on 574b68a4f of the entry above and still on 54a92c662.
- **Fault (found by the reviewer):** `readInInstance` left out an element of a list read by index. `t[0]` of a `readonly (string | number)[]` parameter was emitted for an instance at `number[]` or `string[]`, and Lean rejected the text. The same text was wrong for `t[i]`, `t[0]!`, a destructured list, `at`, `slice`, `toSorted`, `concat` and a `reduce` without a start value.
- **Converted now:** an element read by index (the option of the element to the option of the type that is read), and what `at`, `slice` and `toSorted` give. `const u = t[0]` in a branch keeps its option through `stmt.ts#emitKeptIndex`, which had a path of its own. The row of the facade says which members give the elements of their list (`ownElements`).
- **Refused by name, `TSL-E500`:** `concat`, and `reduce` and `reduceRight` without a start value, where the elements are of another type than the result; an element read by index of a list of `null` only, where the read may also be `undefined`.
- **Rows:** 19 more functions against Node (79 in all), among them the two of the reviewer at both type arguments, and four more in `refused.ts` (29), with one fold that must stay accepted.
- **Correction:** the list of what is refused in the entry above was not whole: the members named here were emitted and rejected by Lean. I looked with about 70 small functions; that is no proof that none is left. `find` and `filter` with a callback at a wider type are refused by name, as before.
- **Mutants of this repair:** 18 by hand, 18 killed. Five had survived at first: each got a row. A sixth survivor was a condition that was never needed; it is gone. The 21 of the entry above were not run again.
- **Ran on 24c4af3d6:** the new test, tsc and `check-test-types`, green; the gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0. On 678ebb93b `static-steps` and `guards` were red: `claims.ts` spelled ids of the library. `record-tsir --check` ran on 678ebb93b, 585 recordings unchanged; after it only `claims.ts` and `facade.ts` changed.
- **Impact:** against 54a92c662 only the four texts of the new fixture change, in 566 programs.
- **For the hold (wide):** as above: the whole suites, `lean-of-recordings`, and the generators.
