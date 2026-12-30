---
id: T-P6-665
title: "The name of an instance of a generic record does not double with each level, and two instances never share one"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-29T23:51Z
size: M
priority: normal
depends_on: [T-P6-649]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/deep-types-cost.test.ts"
  - "packages/front/test/instance-names.test.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/structural.ts"
  - "spec/changes/CCR-EL-665.md"
  - "spec/components/005-tsir-v0.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-665
---

# T-P6-665 — The names of nested instances

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-649. To be taken after T-P6-371 and T-P6-658.

## Goal
The extraction of a program with nested generic records takes a time that grows with its types, and each instance still has a name of its own.

## Why
```ts
export interface Pair<A, B> { readonly a: A; readonly b: B }
type T0 = number
type T1 = Pair<T0, T0>
type T2 = Pair<T1, T1> // and so on
export function f(t: T, n: number): number { return n }
```
Measured by the reviewer on 71ddd7b25: 0.15 s at 12 levels, 0.6 s at 16, 2.4 s at 18, twice as much for each level, so at 30 levels it does not end. One function grows in the count of all calls: 696 at 7 levels, 98,162 at 14, in `mono.ts`. By reading, `instanceKey` writes the whole names of the arguments into the name of an instance, so the name is 2^n long. The same chain with a tuple in the place of the record stays at 0.15 s, for a shared tuple has a digest (`shared-types.ts`).

**A library type with several arguments does the same** (measured by obj-O7 on 71ddd7b25, `T1 = Effect.Effect<T0, T0>` and so on): 1.5 s at 8 levels, 2.0 s at 12, 5.1 s at 15; `Result.Result<T0, T0>` 1.4 s at 12 and 3.3 s at 15. `isShareable` (`packages/tsir/src/shared-types.ts`) knows only tuples and functions, so such a type is walked and written along each path. A map cannot double, for its key is a string, a number or a boolean (TSL-E113); nested `Exit` is refused (TSL-E401).

No wrong result, and no real program is known to show it.

## Instructions
1. Measure first: the longest name of an instance, and the time spent in `instanceKey`, over the 739 programs of `compare-outputs` and the eight projects. If a real program suffers, tell the coordinator: the task becomes critical-path.
2. Inside, one number or digest for each instance, shared between equal arguments. Outside, a readable name of limited length.
3. Two instances never get the same name: a clash is refused, not resolved in silence. A row makes one.
4. A name that is short today stays as it is, so that no golden moves without need.
5. Look at every other place that writes a type out in full: the output on the screen, the messages, the TSIR, the Lean text, the source maps. Else the doubling only moves there.
6. The library types with several arguments are T-P6-672 (coordinator, 2026-12-30): they change what a TSIR file can hold.
7. The name of a digest begins with the generic. The digest is SHA-256 of the whole name, all digits. No user can write such a name, and it is the same in every run and on every machine. Where the program holds the name for another type, it is refused (coordinator, 2026-12-30).

## Acceptance criteria
- [x] The measurement of step 1 is in the handoff log
- [x] `deep-types-cost.test.ts` has a chain of generic records, for an interface, an alias and a union, and no function goes along each path; 30 levels end
- [x] A clash of two names is refused, with a row
- [x] None of the 739 programs changes, or each change is named with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-30T00:30Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-665` on 035263628 (T-P6-658 `done`, behind the big stack). A key of more than 512 characters is `args(<h>)`, `h` the whole SHA-256 digest of that key; a shorter key stays as it is. `instanceKey` gives the whole key too, and a name that another whole key has is refused. EL-COMP-005 §2 and CCR-EL-665 say so.
- **Step 1, measured before the change:** the 743 recorded programs ask for 750 names, 10.6 ms together. The longest has 1,779 characters (fixture `mutation-mono`, `d16` with `Box` in itself 16 times, which is accepted), the next longest program 326 (`shared-types`), in the outside projects at most 135. Our own six packages (`src`): cli 417 names, front 226, translate 184, drt 127, smt 94, tsir 88; the longest has 118 characters, and no package needs more than 5.8 ms. No real program suffers.
- **The coordinator's conditions, each with its row** in `deep-types-cost.test.ts`:
  1. The digest is not cut, and a clash is refused: TSL-E108 for a type, TSL-E122 for a generic function. The row makes the digests equal, for nobody has two texts with one digest.
  2. No user can write the name, for it has a `(`. It is the same in every run (the row extracts twice) and on every machine (the row has one fixed value).
  3. The name begins with the generic: `Pair__args(…)`.
- **Cost:** an interface, an alias and a union at 7, 14 and 30 levels: no function goes along each path. 30 levels alone take 0.36 s, 0.73 s and 0.21 s. A generic class is refused at any depth (TSL-E107), as before.
- **Step 5, the other places that write a type out**, `verify` of a mixed program, exit 0, bytes at 7 → 14 levels: A.lean 72,133 → 125,989; TSIR 40,085 → 55,799; report 47,000 → 70,885; screen 11,367 → 18,508. At 30 levels: 271,562; 106,519; report 130,804; verdict pass, 30 s.
- **Same output:** 1 of 743 programs changed (035263628 to 6df9e48b5): `mutation-mono`. Its ten names of 596 to 1,784 characters are two digests and eight names after a digest; the longest is now 494. Apart from the names of instances its modules, diagnostics and outcomes are equal (compared by a script). `mutation-mono.test.ts`: 60 of 60. No golden holds these names.
- **Mistakes planted, all found:** no limit; a limit one less; the digest cut; the clash not asked for types; the clash not asked for functions.
- **Limits:** library types with several arguments (`Effect`, `Result`) still double: T-P6-672. The comment in `packages/tsir/src/shared-types.ts` still names T-P6-665 for them; T-P6-672 rewrites that place.
- **Commands:** 32 test files that name instances: 804 of 806; the two red rows were repaired, then the 4 files concerned 88 of 88, and `deep-types-cost` with `instance-names` 9 of 9. Type check of the packages ok. Static steps green on 6df9e48b5; after it only a comment, the CCR and this file changed.
- **Not run:** whole suites (in the gate), `pnpm check` (the sentinel's).
- **Next:** review.

### 2026-12-30T00:36Z · obj-O1-rev-430 · review → done (head 1fcc1bb39)
- **Did:** read both commits and approved them. Criteria 1 to 4 ticked by me, on the author's measurements and what is below.
- **Acceptance:** criteria 1 to 4 hold. `pnpm check` stays unticked. Whole suites: in the gate.
- **The three questions of the author:** (1) No legitimate program can be refused by the clash check. The name of a short key says the whole key, and two whole keys above the limit share a name only if their SHA-256 digests are equal, so a name that an undone mapping leaves in `sharedNames` always has the whole key that the next mapping gives. No clash found that gets past it: a nested instantiation is asked for before the one that holds it. (2) The replaced `createHash` is restored in `finally` before the next row runs, changes only texts that begin with `ref(` and hold the name of the row, and files of one worker run one after another. (3) See Probes.
- **Tree:** head 1fcc1bb39, base 035263628.
- **Probes:** 16 programs of mine, extracted by base and head: chains of 7 to 9 levels, two chains, generic calls, recursive and mutually recursive records, two modules, two modules with one name, unions, long names, literals, options, tuples and maps. With the names of the instantiations numbered, 13 differ in the content hash, three of these also in the digest that a structural record (`RecordAB-…`) makes of names it holds; nothing else differs, and the other three are equal. The longest name goes from 30,713 to 469 characters.
- **Mutants:** four by me. Killed: the first name is not kept, for a type and for a function; the short key stands for the whole one. Survived: the whole key cut at 512 characters, for the two keys of the clash row differ before that. Not a defect of the code; a row with the difference in the last argument would kill it.
- **Commands:** on 1fcc1bb39 `deep-types-cost`, `instance-names`, `program-config`, `id-grammar-guard`, `builtin-facts-guard`, `source-rows-guard`: 6 files, 151 tests, green. The static steps of the gate passed (partial run, exit 3).
- **By the author, not repeated by me:** the 743 programs of `compare-outputs`, `mutation-mono.test.ts` 60 of 60, `verify` of the mixed program, five mutants.
- **Not run by me:** whole suites; Lean on any of my programs.
- **Limits:** library types with several arguments still double, T-P6-672.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 1fcc1bb39, and a move of it whose range-diff shows only "=".
