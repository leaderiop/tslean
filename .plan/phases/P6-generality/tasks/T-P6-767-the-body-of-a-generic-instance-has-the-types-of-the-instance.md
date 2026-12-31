---
id: T-P6-767
title: "The body of an instance of a generic function reads its values at the types of the instance: Lean accepts the text"
phase: P6
lane: translate
status: done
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

### 2026-12-31T08:28Z · obj-O6 · review → review
- **Head:** the code is 8768ed8d5, now on main 1762f48b3, with T-P6-731, T-P6-741 and T-P6-774 below it. 5500693e7 holds the code of the two entries above as one commit; the reviewed commits stay as `tsl/T-P6-767-reviewed` (4b44fcb53).
- **Lists of only `undefined`** (found by the reviewer) are refused by name: the rule of T-P6-774 does it, for the index, `??`, a truth test, the variable of a loop and `R | undefined`. Its rows for them are in `fixtures/instance-nils/refused.ts`.
- **The refusal of T-P6-774 is narrower now** (`instance-nils.ts#lostNil`): it leaves out the reads that this task converts from the type of their place, which are a local, a field, a member of a tuple, a call, and an element that is not only a nil. It stays for the variable of a loop or a lambda, a read behind `?.`, an element that is only a nil, and it is new for a type assertion (`(t as I)[0]`), unless what is asserted is itself a nil.
- **Rows:** 15 more functions in `fixtures/instance-nils/input.ts` (34 in all) against Node: the ten that T-P6-774 refused and that are converted here, the three `slice` forms of the reviewer, and two type assertions. In `refused.ts`: the type assertion at `[undefined]`, and one of two nils lost in a loop and in a chain. The direct test of the rule is written anew.
- **Mutants of the changed rule:** 28 by hand, 27 killed at first; the last, an optional function held by a `let`, got a row and is killed. The 39 of the entries above were not run again; `claims.ts` has not changed since.
- **Ran:** gate groups `static-steps`, `source-readers`, `guards`, `source-rows` on d5224966b, the same commits before the move onto main: 0 each. On 8768ed8d5: both new test files, the layers, tsc: green.
- **Impact:** of 567 recorded programs only the texts of the two fixtures change against T-P6-774.
- **Still rejected by Lean, no wrong value; they go to T-P6-773:** the variable of a `for … of` over `number[]` tested for `undefined`, `t?.a` where the field is narrower, a payload that is narrower after a test for a nil (`string | number | undefined` at `number | undefined`), a union that lost a variant at a place of the whole union, a field of a variant that the instance lacks, a literal field at a wider place or under `===`, and `+` in a part that never runs. The last four were found by another agent's search, which found no wrong value.
- **For the hold (wide):** the whole suites, `lean-of-recordings`, throw-free, and the generators. None of them ran here.

### 2026-12-31T08:32Z · obj-O1-rev-262 · review → done
- **Approved:** 0e988870a; the code is 8768ed8d5.
- **Kind of change:** wide (PROTOCOL §9.2): it touches every read in an instance of a generic function. **Open when I write this:** the whole suites of translate, cli and drt, `lean-of-recordings`, the six throw-free shares and the generators. The landing merges only when they are green on the joined head.
- **Read:** 165bb9e05 and 8768ed8d5 whole. 5500693e7 changes `packages/` as the commits I had read up to 4b44fcb53 do, line by line.
- **The narrower refusal of `lostNil`:** I compared the reads it leaves out with `claims.ts#readInInstance`. A local, a parameter, a field, a member of a tuple, a call, and an element that is not only a nil are converted from the type of their place. A loop or lambda variable, a read behind `?.`, an element that is only a nil, and a type assertion of what is no nil stay refused.
- **By me, 147 functions** in four sets, nearly all generic with a nil lost at the type argument (field, parameter, call, tuple, list, map, record in a record, closure, one instance that calls another, assertion, destructuring): 36 are refused by name, 111 are emitted and compared with Node in the real Lean compiler at 0, 1, 2, 3 and 30. 104 agree, 4 call an external member without a model (`Map.get`, `at`), 3 are rejected by Lean. No wrong value. Control: one expected value made wrong turns its line red. On main 1762f48b3 the second set had 15 functions emitted, here 30.
- **Rejected by Lean, two forms, no wrong value, for T-P6-773:** `t.find((u) => u !== undefined)` at `readonly undefined[]` (rejected on main too), and the default in `const { a: b = 6 } = t` where the constraint has both nils and the argument is `{ a: number | undefined }`.
- **By the author, not repeated:** both test files, tsc and the layers on 8768ed8d5; the four gate groups on the same commits before the move onto main; 28 mutants of the changed rule; the texts of 567 recorded programs.
