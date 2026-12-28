---
id: T-P6-448
title: "A type whose smallest value has a size exponential in its depth stops `drt` for lack of memory, and `verify` gives it to Lean, which does not end"
phase: P6
lane: drt
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T23:43Z
size: M
priority: normal
depends_on: [T-P6-382, T-P6-412, T-P6-435]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/test/shared-types.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-448 — The commands end on a type that many paths lead through

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O7, on the coordinator's order, from T-P6-435.

## Goal
`analyze`, `drt` and `verify` end on every program. A program is refused only for what stays exponential in Lean itself, not for a type that DRT or the replay of `analyze` cannot make a value of: there the report says what was not compared.

## Why
Since T-P6-382 a chain `type K0 = readonly [K1, K1]`, … is written once: 30 levels are about 31 nodes with 2^31 paths. T-P6-382 states that Lean's compiler reads a type as a tree and that no emission can change it. That was not taken apart, so it is a question here and not a premise. Measured 2026-12-27 on a busy machine, under `MemoryMax=8G`:

| Command | Program | What happens |
| --- | --- | --- |
| `arbitraryFor` and one sample | 14 / 18 levels of pairs | 0.2 s / 1.6 s |
| the same | 20 and 30 levels of pairs | out of memory (20: built in 4.8 s, no sample) |
| the same | 20 levels of records with two fields of the next | 1.7 s |
| the same | 30 levels of records | built in 6 ms, then out of memory at the first sample |
| `verify --project packages/translate/test/fixtures/shared-types/tsconfig.json` | `deep.ts`, 30 levels | Lean on `Shapes.lean` for more than 3 minutes with 5.4 GB; stopped after 4 minutes. T-P6-382 measured 12 s for 16 levels |

`analyze` had the same fault in `stringBound`, repaired in T-P6-435.

Not tried: `defaultOf` in `packages/smt/src/reify.ts`. By its text it builds the value of an unbound record input for each path, so a chain of records should do the same there.

## Instructions
Instruction 1 of the first text, the cause in Lean, is answered in the handoff of 00:40Z. The repair of the text is T-P6-450; here is what lets every command end until then (coordinator, 2026-12-28).
1. The translator refuses a declaration by name when a type in it is larger than a limit.
   - The limit counts what Lean writes out: the parameterised types and function types, each path; a structure of ours counts once.
   - It stands where Lean demonstrably does not end within a time that this task states, and not lower. No program that verifies today is refused.
   - The diagnostic names the type, its place and its size, says what the user can do today and names T-P6-450. If an interface with two fields for a level helps, it says so, and a test shows that it does.
   - `extract` and `analyze` still work on such a program.
2. `drt`: the generator stops at a size and the report says so ("not compared with Node beyond …"). The program is not refused for it. Every sample stays a tree (ADR-EL-014, EL-COMP-009 §8.7), so values with shared parts are no way out.
3. `smt`: try a chain of records as an unbound input of `defaultOf`. It may answer `unknown`, never hang.

## Acceptance criteria
- [x] Tests, red before, for `verify`, `drt` and `defaultOf`: a chain of 30 levels ends, and another function of the program is judged
- [x] A row just below the limit builds in real Lean; the time at the limit is stated
- [x] The way out that the diagnostic gives is tested in real Lean
- [x] `extract` and `analyze` on a program past the limit
- [x] The report of `drt` says what was not compared, and `analyze` answers `unknown` where it makes no input
- [x] `compare-outputs`: no program that verifies today is refused; each changed program is named, with the reason
- [x] Hand-applied mutants of each limit are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:40Z · obj-O7 · instruction 1, what makes Lean run without end
Hand-written files with a chain of pairs, `lean` 4.34.0 alone, one at a time, one measurement each on a busy machine. Times in seconds at 10 / 14 / 18 levels; a start of Lean takes 0.3.

| Form of a level | Used by | Time |
| --- | --- | --- |
| `abbrev` of a product, as we emit it | no function | 0.3 / 0.3 / 0.3 |
| the same | a `noncomputable` function, or a theorem | 0.3 / 0.3 / 0.3 |
| the same | a function that is compiled, `fun x => x` | 0.3 / 0.5 / 3.5 |
| the same | a structure with a field of it | 0.3 / 0.6 / 4.2 |
| `def`, `@[irreducible] def`, `Except`, a pair of our own with type parameters, a structure with one field | the same function | 0.2 to 0.3 / 0.4 to 0.6 / 3.3 to 5.0 |
| a structure without type parameters and with two fields | the same function | 0.3 / 0.3 / 0.4 |
| `abbrev` of a function type | the same function | 0.3 / 1.2 / error, heartbeats in `whnf` |

- The cause is the compiler of Lean (LCNF), not the elaborator. It writes the arguments of a type constructor out, through `abbrev`, `def` and a structure of one field, and stops only at the name of a type without parameters. So the text of T-P6-382 cannot work and another one can.
- A structure at each 8th level with products between is enough: 14 / 30 / 60 levels take 0.3 / 0.3 / 0.35.
- With structures, 10 / 14 / 30 levels: deriving `Repr` 0.4 / 0.5 / 0.6, `BEq` 0.3 / 0.4 / 0.5, `Inhabited` 0.3 / 0.3 / 0.4, a codec as a named function 0.3 / 0.4 / 0.5, build, swap, `Array.map`, `Option` and a proof by `rfl` 0.3 / 0.3 / 0.35. A codec as an instance of a class does not end: the compiler puts instances in line. We emit named functions.
- A function type behind a structure with two fields takes 0.2 / 0.2 / 0.3, but with one field 1.8 at 18 levels.
- Not tried: the text that the translator emits for a whole program with such structures.

### 2026-12-28T01:00Z · obj-O7 · split
- By the coordinator's decision the refusal, the bound of `drt` and `defaultOf` stay here, and the structures are T-P6-450. The refusal ends with it, for tuples.

### 2026-12-27T23:43Z · obj-O7 · claimed; the limit is measured
Branch `tsl/T-P6-448-large-types`, on T-P6-435. `lean` 4.34.0 alone, nice 19, one run at a time, on a busy machine, `def f (x : T) : T := x`. Parts: a pair, a list, an option and a leaf are one each, a tuple of n members is n - 1 pairs.

| Chain | Largest that builds | Smallest that fails |
| --- | --- | --- |
| pairs | 19 levels, 1,048,575 parts, 9.8 s | 1,179,647 parts, 9.7 s |
| triples | 12 levels, 1,062,881 parts, 8.8 s | 13 levels, 3.2 million, 11.9 s |
| tuples of five | 8 levels, 781,249 parts, 6.7 s | 9 levels, 3.9 million, 14.2 s |
| lists of pairs | 18 levels, 786,430 parts, 8.4 s | 1,179,646 parts, 11.2 s |
| options of pairs | 18 levels, 786,430 parts, 7.8 s | 19 levels, 1.6 million, 15.5 s |
| function types | 17 levels, 262,143 parts, 5.4 s | 18 levels, 524,287 parts, 9.8 s |

- Every failure is the error of the heartbeats of a declaration (200000), which count work and not time: the limit does not depend on the machine. The time to the error doubles for each level (24 levels of pairs: 2 minutes, 2.6 GB); 30 did not end in 4 minutes.
- So the limit is 1,179,645 parts: the smallest size that failed, less one. For a chain of function types between 524,287 parts and the limit it is Lean that gives the error, at the declaration, in about 10 s.
- With the refusal switched off and 20 levels, `verify` fails for a record field, a parameter and a list of the type, and passes for an alias that nothing uses; that one is not refused.
- Files outside `touches` that the branch changes, held by other tasks and amended when those land: `packages/translate/src/{codec,funs,translation,type-decls}.ts`, the new `packages/translate/src/large-types.ts` and its test, `packages/drt/src/run.ts`, `packages/drt/test/run.test.ts`, `tests/import-layers-translate.test.ts`.

### 2026-12-28T00:15Z · obj-O7 · implemented, head eb9270cb4 (CCR-EL-479)
- `translate`: `large-types.ts` counts the written-out parts, and a declaration past 1,179,645 is refused with its place, its size and the way out. Real Lean builds 12 levels of triples (1,062,881 parts, the largest that was measured to build) and 30 levels of pairs with the advised interface at two of them.
- `drt`: a value keeps to about 100,000 parts. A type that is only too large when drawn deep is drawn less deep; the report names the parameter and the depth (`shallower`, and a warning). One without a small enough value is in `notRun` with the size. No parameter of the corpus is drawn differently.
- `analyze`: not only `defaultOf`. Every query declared all records of its module, and Z3 ended out of memory after about 35 s for each function, also for those without such a record. A query declares now only the records it has values of. For 30 levels of records: 2 functions without an answer in 70 s before; 1 refuted and 1 "not replayed: … more than 100000 parts" in 0.8 s now. The report over the corpus (191 functions) is the same file as before. Four pinned hashes of `string-bound.test.ts` changed; the scripts differ only by the declaration that is left out.
- Commands, `nice -n 19` under `MemoryMax=8G`: `verify` on `shared-types` passes in 25 s; before, Lean did not end in 4 minutes. On 30 levels of pairs with two other functions `extract` takes 1.7 s, `analyze` 9 s, and `verify` passes with one function refused and two built.
- `compare-outputs --base 79a0b2fa9`: 0 of 660 programs changed, 1 without an end on both sides. That one is `shared-types`: `spell` in `scripts/lib/output-worker.mjs` writes a shared type once for each path. Compared by hand between the two checkouts: the same TSIR but for its hash; 37 declarations more refused, all in `deep.ts` with types of 10^8 parts and more; `input.ts` is as before. The comparison ran before the change of `encode.ts`, which it does not read.
- Mutants: 19, all killed at the end. `codec-made` survived first and has an assertion now. The kill of `no-size-limit` is by the time limit: without the bound the solver does not end.
- Targeted tests: `translate` 3 files, `drt` 4, `smt` 11, `cli/analyze`, the import layers; `typecheck:packages` and the front hygiene. No whole suite and no full check (PROTOCOL §9.2).
- Open: a query that does use a record of 14 levels or more can take Z3 longer than its own time limit (a comparison of two fields of 14 levels, written by hand, was stopped after 60 s). `spell` above. Neither is in this task.
- `touches` lacks these files too, for the amendment: `packages/smt/src/encode.ts` (T-P6-435 has it), `packages/smt/test/{encode,replay-inputs,string-bound}.test.ts` and `spec/`.
