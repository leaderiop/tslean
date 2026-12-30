---
id: T-P6-672
title: "A library type with several arguments is written once and walked once, as a tuple is"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-30T01:27Z
size: M
priority: normal
depends_on: [T-P6-665]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/deep-types-cost.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/test/shared-types.test.ts"
  - "packages/tsir/src/shared-types.ts"
  - "packages/tsir/test/shared-types.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "scripts/record-tsir.mjs"
  - "scripts/lib/check-slots.mjs"
  - "tests/check-slots.test.ts"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "spec/changes/CCR-EL-672.md"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/test/fixtures/shared-types/library/**"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-672
---

# T-P6-672 — Nested library types

> **Filed 2026-12-30 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. It was step 6 of T-P6-665, which lands with the names of instances alone.

## Goal
A program with nested library types of several arguments (`Effect<A, E>`, `Result<A, E>`) is extracted, written and translated in a time and a size that grow with its types, and not with the paths to them.

## Why
`isShareable` (`packages/tsir/src/shared-types.ts`) knows only tuples and functions as types that can double. A library type with two arguments doubles too: it is walked and written along each path. Measured by obj-O7 on 71ddd7b25, `T1 = Effect.Effect<T0, T0>` and so on: 1.5 s at 8 levels, 2.0 s at 12, 5.1 s at 15; `Result.Result<T0, T0>` 1.4 s at 12 and 3.3 s at 15.

No wrong result, and no real program is known to show it.

## Instructions
1. `isShareable` holds for a library type with two arguments or more. Then read each place that asks it, and each that tells a tuple from a function by what is left (`k === "tuple" ? … : …`).
2. The written form (EL-COMP-005 §3) names such a type once, as an alias with a name of its own beside `Tuple-<h>` and `Function-<h>`. This changes what a TSIR document can hold: a CCR, the decoder (`SHARED_NAME`, `openSharedTypes`), and the question whether the schema needs a new version, since an older reader would take the alias for a type of the user.
3. The Lean text: the translator writes a shared tuple or function as an `abbrev` in `Shapes.lean`; a library type needs one too, or a reason why not.
4. A type below 16 nodes, or one that repeats no part, keeps its text.

## Acceptance criteria
- [x] `deep-types-cost.test.ts` has a chain of `Effect` and of `Result`: no function goes along each path, and 30 levels end
- [x] Such a program goes through `verify`, and its TSIR and Lean text grow with the levels
- [x] None of the programs of `compare-outputs` changes, front end and translator, or each change is named with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-30T14:13Z · obj-O7 · claimed → review
- **Did:** branch `tsl/O7-port-371` on d10f77443 (`tsl/R3-291`, place 2: T-P6-684, 693, 699, 681, 458, 688, 291 and 698 on place 1's a18138b78), behind T-P6-371 and T-P6-663: c6a85a5dd, bdccf54b0, 58f307871, 651778f60, c1c1c6d57.
  - A `lib` type with two arguments or more is written once, as a tuple and a `fn` type are: `Library-<h>` in the TSIR, `Library_<n>_<h>` in `Shapes.lean` where its Lean type is made of its arguments (the Effect models).
  - `canDouble` (`packages/tsir/src/shared-types.ts`) is the one place that says which types can double. The walks in `map-type.ts`, `held-types.ts` and `type-relations.ts` named "tuple or fn" themselves and use it now.
  - `suppliedLater` (`packages/cli/src/caller-inputs.ts`), found by the real `verify` run: it walked each path of a type, and reads each type once now.
  - `verify` says for each declaration without Lean why the translator refused it, and the line of the verdict says how many were refused.
  - `scripts/record-tsir.mjs` takes 8 threads by default, and 3 where it runs at a low `CPUWeight`.
- **By hand, because T-P6-458 changed the same code** (c6a85a5dd):
  - `packages/translate/src/convert.ts`: the edit of this task fell away with the code it was in.
  - `packages/translate/src/shapes.ts`: `keptOf` is joined, and `Skeletons.#measure`, which is new there, asks `isWrittenWithParts` in place of "tuple or fn", so that a library type is compared by its parts too.
  - A row in `packages/translate/test/shared-types.test.ts` for that: 74,880 reads of the arguments at 12 levels with the old condition (red), 1,710 now. The rows that were there stayed green with it.
- **Two rows the reviewer asked for** (c1c1c6d57), each seen red with his mutant: `args.length > 0` in `isShareable`; `canDouble` alone in `isWrittenWithParts`.
- **Format:** no new TSIR version. `alias` was in the format already, as for T-P6-382 (CCR-EL-438). CCR-EL-672, spec 005 §3.
- **Numbers (measured on the older base):** `Effect` and `Result` chains of 2 to 30 levels: front 1.0 to 1.5 s at every level, 5.1 s and 3.3 s at 15 levels before. The TSIR at 30 levels has 37,755 and 42,127 characters.
- **`verify`, whole command:** 12 levels: verdict pass, 5 of 5 declarations extracted, translated and built, 42 s under load. 30 levels: 26.5 s (13.8 s of processor time); 2 min 32 s before the change in `caller-inputs.ts`, of which about 90 s were in that walk.
- **A limit that stays:** at 30 levels the translator refuses the three functions over these types with TSL-E500, by the guard of T-P6-448 (8,388,606 parts); `Point` and the function on a number are built. The verdict is still pass, and its line and the entries say what was refused.
- **Rows:** `Library` rows in both `shared-types.test.ts` (Lean accepts the program, and two `rfl` theorems over the named types), 7, 14 and 30 levels in `deep-types-cost.test.ts`, the count of reads in `proven-limits.test.ts`. The clash row of T-P6-665 now differs in the last argument alone, behind character 512 of the key, as its reviewer proposed.
- **Programs:** on the older base, 6ae366bdf to f65671fcb: 0 of 758 changed, 1 new (a fixture of this task). On the port: see the handoff of T-P6-371 of the same time.
- **Not run:** whole suites (in the gate), `pnpm check` (the sentinel's).
- **Next:** review. Lands with T-P6-371 and T-P6-663.

### 2026-12-30T14:15Z · obj-O1-rev-430 · review → done (head b43e5a125)
- **Did:** review of c6a85a5dd, bdccf54b0, 58f307871, 651778f60 and c1c1c6d57 on d10f77443, approved; the two places joined by hand in `shapes.ts` read apart.
- **Acceptance:** the first three criteria hold; the comparison of the programs is the author's. Whole suites: in the gate.
- **Tree:** b43e5a125, worktree /home/yopu/Project/Perso/tsl-O1-rev-448.
- **Probes, programs of my own through `verify` with real Lean:**
  - Nested `Result`, `Effect`, `Option`, functions, lists and tuples of 5 and 6 levels, and records of the user named `Library` and `Library_2`: all built, each type its own.
  - Casts that claim a tag or a field that is missing inside a library type, also in the last argument alone, and a wider record where a smaller one is asked: refused (`TSL-E512`), none passes.
  - 13 recursive records that differ only inside a library type (error and value exchanged, `never`, a deep last argument): only the two equal ones share a Lean type.
  - A type of 30 levels: `TSL-E500` with the type named; the counts of the summary are right.
- **Mutants of my own:** 9. Six were killed at once; two lived and are killed by the rows of c1c1c6d57 (`args.length > 0`, `canDouble` alone in `isWrittenWithParts`). One lives, see Limits.
- **Commands:** `deep-types-cost`, both `shared-types`, `large-types`, `proven-limits` and `verify` on 831d2b356: 507 passed; the shapes and types on 3d64516ff: 218; the three type files on c1c1c6d57: 62.
- **By the author, not repeated by me:** as in the entry of T-P6-371.
- **Not run by me:** `pnpm check`, whole suites.
- **Limits:** no row has two library types whose names clash in the front end (`withOwnName`; the mutant that asks tuples and functions only lives). By reading, the writer then ends with TSL-E108 (`closeSharedTypes`) and makes no one type of two.
- **Recordings, regenerated artifacts, flakes, baseline-only:** one new recording, of the fixture `library`, by the author; the rest none.
- **Valid for:** b43e5a125, and a move of it whose `git range-diff` shows only equal patches.
