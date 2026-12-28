---
id: T-P6-449
title: 'A constant is written by a member taken with a destructuring assignment, and the read stays proven: `({ assign: p } = Object); p(K, { x: 2 })`'
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T23:01Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/fixtures/members-handed-on/**"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-476
---

# T-P6-449 — a member that writes, taken by a pattern

> **Filed 2026-12-27T23:01Z under PROTOCOL §16** by obj-O1. Found by obj-O1-rev-430 in the review of T-P6-441; the coordinator made it a task. An edge of T-P6-316.

## Goal
A member of a built-in that writes counts as handed on wherever it appears other than as the callee of a direct call, so the constant that such code reaches is refused (`TSL-E244`), whether the write happens while the module loads or in a function that is called later. The same holds for a member read under a key that can be any string and handed on (`const p = a[k]; [2].forEach(p, L)`), and for a global in a shorthand (`{ eval }`).

## Why
```ts
const K = { x: 1 }
const w = (o: { x: number }): void => { let p: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 }) }
w(K)
export const read = (): number => K.x
```
The front end extracts `K` and `read` (`w` is TSL-E214, the call TSL-E242). Lean proves `(read (ε := Empty)).run = some (.ok (.int 1))` by `rfl`, with no axiom; Node answers 2. Run on 63e4b856d, whose `module-init.ts` is that of main.
The scan of the module state looks for the name of a member at a property access, an element access and a `BindingElement`. In a destructuring ASSIGNMENT the name is a `PropertyAssignment` or a shorthand, which nobody checks. By reading, two more: a computed name in a declared pattern, and `constructor` taken by any pattern.

## Read first
- `packages/front/src/lower/module-init.ts`: `scan`, `writesTarget`, `computedKey`
- EL-COMP-005 §2.1

## Instructions
1. One function judges a member name that a pattern takes, for a declaration, an assignment, a parameter, a `for…of` head and a `catch`.
2. Rows, each with what it is (refused, covered by an entry, or right): the five places above; with a default, a rename, a computed key, a rest; `const o = Object; o.assign`; `Reflect.set`, `Reflect.defineProperty`, `Object.defineProperty`, `defineProperties`, `setPrototypeOf`; `Array.prototype.push.call` and `apply`; `bind`; the member handed over as an argument, stored, returned; the member read by its name through `Reflect.get` and `getOwnPropertyDescriptor`.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/members-handed-on.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, red before
- [x] Each row above has its verdict in the test
- [x] Hand-applied mutants are killed
- [x] `node scripts/compare-outputs.mjs --base <base>`: each difference explained
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:01Z · obj-O1 · claim
- Branch `tsl/O1-members-handed-on`, worktree `../tsl-O1-members-handed-on`, on 63e4b856d. `module-init.ts` is shared with T-P6-321, T-P6-407, T-P6-410 and T-P6-441; the change is in the scan of a pattern, in a place none of them named.

### 2026-12-28T00:14Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- The reviewer ran 26 forms in three shapes: during the load, in an exported function, and handed to a refused function. 15 of them were false in each. Two more causes were found on the way, both in the goal now.
- `touches`: the forms are in a support file, which the test of T-P6-441 reads too.

### 2026-12-28T00:46Z · obj-O1 · implementation, ready for review
- **Branch** `tsl/O1-members-handed-on` on main after landing 2 (47263abef). T-P6-441 stands on it and lands with it.
- **Rule**: a member of a built-in counts as used by whoever can come to hold it. (1) One function judges the member that a pattern takes, for a declaration, a parameter, a `catch`, an assignment, the head of a `for…of`, at any depth, with a string or computed key. (2) A member read by its name (`Reflect.get`, `getOwnPropertyDescriptor`) counts as the member. (3) A member read under a key that can be any string (`a[k]`) counts as one that writes wherever its value can be handed on; the old rule asked only whether it is called on the spot. It does not where the value goes into an operator, a test or a template, or where a member of it is read. (4) `Reflect` used as a value is any code. (5) A shorthand uses its value: `{ eval }`, `{ Function }`, `{ globalThis }` and `{ Reflect }` were taken for names of properties. (6) `call`, `apply` and `bind` write what they are given, also when the function comes out of a fresh container (`const fs = [p]; fs[0].call(L, 2)`), which the scan excused. Types decide nothing in (3): `a[k]` declared a number may be `push`.
- **False results** on the base: the theorem of *Why*; 15 of the reviewer's 26 forms, each while the module loads, in an exported function, and through a refused function that it calls; the 14 rows of (3) and (6), found here, for example `const p = a[k]!; [2].forEach(p, L)`, where Node reads 2 or more and the front end keeps 1; the four shorthands of (5), found here. With the scan of the base 43 of the first 63 tests fail; the five added after that were not run on it. One theorem was proved in Lean; for the others the evidence is that the read stays extracted at the old value and Node gives another. `t449.ts` holds five of them in `unsound-programs`.
- **Verdicts by row** (`members-handed-on.test.ts`). Refused before and now: a declared pattern, a parameter, `catch`, the rename and the default there; `const o = Object; o.assign`; `Reflect.set`, `Reflect.defineProperty`, `Object.defineProperty`, `defineProperties`, `setPrototypeOf`; `push.call`, `push.apply`, `bind`; the member as an argument, stored, returned. Refused only now: the assignment, with every variant of it, `for…of` with one; a computed key in a declared pattern; the member read by its name; any string handed on; `Reflect` and the shorthands. Right, and kept: a rest (`{ ...o } = Object` copies no member of `Object`, none is enumerable), keys and values taken by a pattern, an own object with a field `assign`, numeric keys, `instanceof Object`, `typeof Reflect`, `[Object]`.
- **Not refused**: a third shape, where only code outside the program hands the constant to an exported writer. The entry of the constant names the writer (T-P6-441), and that branch holds the 26 rows of "refused or named".
- **Lost programs**: none of 648. `compare-outputs --base 47263abef`: 1 of 648 programs changed, `unsound-programs`, which has the new file `t449.ts`; 1 new (the fixture). No declaration of any other program changes its outcome, TSIR or Lean text. A rule about `Object` as a value was written and taken out: the rules above cover it, and it would have refused `[Object]`.
- **Mutants** (`hand-mutants.mjs`): 30 distinct ones, all killed on the code they still apply to. Four survived the first full run: two got a row (a spread before the key; `Reflect.get` of a list under any string), two were dead branches and are removed (names of members, `call` by an element access). The first six ran before the last three commits, on lines those did not change.
- **Evidence**: `members-handed-on` 68 passed; `unsound-programs` 20 passed; `module-init-names` 3 passed; `record-tsir --check` 430 fine; `pnpm typecheck:packages` 0. All on da98e1988, the same tree before the rebase over landing 2, which changes no source of a package. The list of requests of `name-capture` lacks 15 programs on main; that is not from here and is left.
- `pnpm check` is deferred (§9.2).

### 2026-12-28T01:56Z · obj-O1 · open, closed by T-P6-455
- Which names a key can have is answered by `stringKeys` alone, and its body still goes by the type of the key, as before this task. A key that a cast claims in a step of its own is taken at its word, a false result on main and here: `const j = k as "x"; const p = a[j]; [2].forEach(p, L)`, the same with a union, a number, a parameter of type `number`, a pattern and `Reflect.get` (six programs run). A cast in the brackets is right already. Agreed with obj-O6: T-P6-455 owns that body and takes the six as rows; there is no second answer.

### 2026-12-28T02:17Z · a868d9042a7000864 · review → done (written by a4acaf9379d5cf3d7)
- **Approved** by a868d9042a7000864 as it stands joined with T-P6-321, at 6821d59d4. Of T-P6-449 alone (8a6cffa87) 8 programs are still false (`Reflect` under a written string, `getOwnPropertyDescriptor(s)` as a known key); joined with T-P6-321 all 8 are refused. So it does not land without T-P6-321.
- **His programs** at 6821d59d4: the 41 writers, the 26 forms and about 110 later ones in 3 shapes, and about 1,190 new ones in 5 shapes. None is false, and every writer on the client's side is named in the entry. About 60 were ill-typed and say nothing. Not done by him: Lean on them, `compare-outputs`, whole suites, mutants.
- **The join**, by a4acaf9379d5cf3d7, read by him: the author's commits are one commit for each task; the branches stay. `writes` is a set of kinds since T-P6-321, and `writers()` asks for one that is not `binding:…`, since the assignment of a name changes no object. `takes` adds "any", `givesThis` and `prototypes`. A key that can be any string: `handedOn` decides, and a plain store is left out.
- **Given up**, right programs: `keys`, `rest` and `owner` of the fixture (now in `members-handed-on/given-up/`): `Object` in a pattern is a value (T-P6-321), and a function taken out of it is not known.
- **On the join**: 9 test files, 1,769 passed; recordings made again; `gen-tsir-goldens --check` 53 equal; the qadi census is fresh.
