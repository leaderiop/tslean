---
id: T-P6-649
title: "The extraction of our own package translate, with its tests, ends, or says which file it cannot do"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-29T21:15Z
size: M
priority: critical-path
depends_on: [T-P6-652]
human_gate: null
touches:
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/deep-types-cost.test.ts"
  - "packages/tsir/src/shared-types.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-649 — The extraction of packages/translate does not end

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O1 on the coordinator's order. Found while the price of T-P6-609 was counted; not looked into.

## Goal
`extractProgram` on `packages/translate` ends in a time that is written down, or a diagnostic names the file or function that it cannot do.

## Why
On 2026-12-29 one run used 4 h 45 min of processor time (5 h 06 min on the clock, load 40 to 55) and had not ended; it was stopped by hand. On the same day and machine the packages cli and front ended after 212 s and about 2,000 s on the clock.

- **Code:** the front end of main, 7bbdbda60.
- **Program:** `packages/translate/src/**/*.ts` and `packages/translate/test/**/*.ts` without `test/fixtures/expression-chain-depth/**`, as they stand on b35e84f04 (branch `tsl/O1-exports-object`, which is 7bbdbda60 and T-P6-609). With that fixture the run ends after 3 s with one `TSL-E006` and no declaration.
- **Command:** `node --experimental-strip-types tr609.mts translate` in a worktree of 7bbdbda60. The script is one call: `extractProgram("<worktree of b35e84f04>/.tmp/tsconfig.translate.json", { repoRoot: "<worktree of b35e84f04>" })`. The config is `{ "extends": "../tsconfig.base.json", "include": ["../packages/translate/src/**/*.ts", "../packages/translate/test/**/*.ts"], "exclude": ["../packages/translate/test/fixtures/expression-chain-depth/**"] }`.
- **Where it stood:** not known. The call prints nothing before its end, and no profile was taken.

A second run, with the front end of b35e84f04, had not ended either after 54 min of processor time, when it was stopped.

## Instructions
1. Run it again with a profile or a line for each file, and say which file or function it stands at, and whether it makes progress at all.
2. Count `src` alone and the tests alone. The fixtures under `test/fixtures` are programs of their own; whether they belong in one program with `src` is a question of this task.
3. Repair what makes it slow, or refuse with a diagnostic that names the place. Correct `touches` when it is known.

## The cause (obj-O7, 2026-12-29)
`withListedReflection` (`ownership/exact.ts`, since T-P6-24) puts the list in the place of `Object.keys` of an exact constant, and copies the functions and constants of the program for it. Types are shared objects in memory, and it visits one once for each path to it. `test/fixtures/shared-types/deep.ts` has types of 30 levels that name the next one twice: 2^31 steps. The walk runs only if the program has an exact constant, so that fixture ends alone and not in one program with the others. In a small program the time doubles with each level (0.5 s at 16 levels, 1.0 at 18, 3.4 at 20) if it has an `Object.keys` of a constant, and stays at 0.3 s if not.

Order of the coordinator (2026-12-29), critical-path:
1. The result depends only on the node: no scope, bound name or constant in question goes into the walk, or it is part of the key. Nobody writes into a shared result afterwards, and the handoff says how that was checked.
2. The kind, not only this place: every walk over the program or over types that visits a shared object once for each path. A row counts the visits on types of 30 levels for the whole front end, with a constant, a record with an optional field, a class and a spec, and so finds the next one.
3. The same answers: none of the 739 programs changes. `test/fixtures` and all of `packages/translate` end, and both times are written down.

## Acceptance criteria
- [x] The file or function is named, with the measurement
- [x] The extraction ends, and its time is written down; or a diagnostic names what it cannot do, with a test
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T22:20Z · obj-O7 · claimed → review
- **Cause:** `withListedReflection` (see above), found with a profile. Two walks of the same kind beside it: `walkExternals` in the same file, which starts when the first one has replaced something, and `foreignWrite` (`lower/expr/lambda.ts`) for a function value with a body.
- **Did:** the first gives a tuple or function type back as it is (`isShareable`, now exported), without looking below it; the two others use `forEachNode`. After the review also `relocate` and `renameAssumptions` (`specs.ts`): they copied each type of an annotation without its shared parts, and some 30 more functions then went along each path.
- **Condition 1, the result depends only on the node:** only the types `tuple` and `fn` are left out, by their form. Checked in the schema (`packages/tsir/src/schema.ts`): a type holds types and no expression, and no expression node has the form of one of the two. A type has no `span` and no `assumption` either; its one part that is no type, the `origin` of `opaque`, has neither. So there is nothing below a type that one of the four changes. Each gives back the object it was given, and keeps no result for a second place, so nobody can write into a kept one. The reviewer checked this as well.
- **Condition 2, the kind:** `packages/front/test/deep-types-cost.test.ts` counts the calls of every function of `front` and `tsir`, as V8 counts them, on types of 7 and 14 levels that name the next one twice, with constants, optional fields, a class, function values, generics and a spec; then the program with 30 levels ends. On the old code it is red and names the first two walks, and `foreignWrite` when only those are repaired. A second row does the same for annotations that read such a type, at 5 and 10 levels; six functions still grow there, and the row names them: they write the type out as a text or read the syntax of that text, up to `WRAPPER_TYPE_MAX_NODES`. The rows cannot see a walk that their programs do not start.
- **Mistakes planted, 3, each found by name:** the test left out of `withListedReflection`, of `relocate`, of `renameAssumptions`.
- **Found by it and not repaired here:** `relate` (`lower/call-flows.ts`) goes along each path but stops at 8 levels: T-P6-663. Nested generic records, and library types with several arguments as `Effect<A, E>`, still double: T-P6-665 (a868d9042a7000864).
- **Condition 3, the same answers:** 0 of 739 programs changed (`compare-outputs --package front`, 6531fc2da to 6db040e3f, both sides run, exit 0). The comparison is made again for the commits of the review.
- **Times** on 6db040e3f, before the commits of the review, load 40 to 60, without `expression-chain-depth` as above:

| Program | Modules | Declarations | Extracted | On the clock | Processor |
|---|---|---|---|---|---|
| `test/fixtures` | 833 | 23,107 | 5,250 | 262 s and 357 s | 255 s and 319 s |
| `src` | 181 | 2,367 | 186 | 83 s | 43 s |
| all of `packages/translate` | 1,444 | 33,549 | 47 | 250 s and 259 s | 148 s and 152 s |

  Before: all of the package had not ended after 4 h 45 min of processor time. In the third row nearly everything is refused: two test files reach `node:inspector` through `packages/front/test/support/calls-made.ts`, and TSL-E248 refuses what is beside them. The package without those two files is being measured; it is not known yet whether it ends in a similar time. One run was broken off for a landing after 11 min.
- **Whole suites:** in the gate.
- **Next:** a868d9042a7000864. It stands on T-P6-653.

### 2026-12-29T23:16Z · obj-O1-rev-430 · review → done (head 8f4e48adf)
- **Did:** read the code and the handoff; the review asked for a row in which an annotation keeps its types and for the true reason in a comment, both are in.
- **Acceptance:** met but for `pnpm check` (the sentinel). Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate itself is the whole run for this stack (PROTOCOL §9.2).
- **Commands:** by me on 6db040e3f: `deep-types-cost` and `program-config` 28 of 28, static steps and test types passed.
- **Mutants:** one by hand, killed by the row's name.
- **By the author, not repeated by me:** compare-outputs, bce65328e to 71ddd7b25: 0 of 741 programs changed; after it only a comment. On 4d5395764 the touched tests 814 of 815; the red row, `same-node-guard` for a line of T-P6-574, is green on 49e52256d, run by me.
- **Open, no condition for this entry:** the time of packages/translate without the two test files that reach `node:inspector`. The author adds it to this file.
- **Limits:** the names of instances of nested generic records double (T-P6-665), and so does `relate` (T-P6-663).
- **Not run by me:** the whole suites, a full check.
- **By the author on 49e52256d, not repeated by me:** the four lower-panic files with the three changed-built-in files 1801, 23 guard files 514, the other touched files 922, what `affected-tests.mjs` names beyond them 186, static steps exit 0. The two commits after it change task files and the report digest only; every generator ran, and no golden, corpus file or recording moved.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the report digest: 254 declarations with proven theorems for 253, by T-P6-635; 956 theorems proven as before. No flakes. Baseline-only: no.
- **Valid for:** this head with the other five tasks of the stack, and one move in which range-diff shows only "=".

### 2026-12-29T23:35Z · obj-O7 · the open comparison and the open time
- **Comparison with the commits of the review in it:** 0 of 741 programs changed (outcome, TSIR, Lean), `compare-outputs --package front`, bce65328e to 71ddd7b25, exit 0. After that only the comment on `isShareable` changed.
- **All of `packages/translate` without the two test files that reach `node:inspector`** (`mutation-convert.test.ts`, `recursive-function-given-to-another.test.ts`) and, as above, without `expression-chain-depth`, once, on 4d5395764, beside other work: it ends in 1,072 s on the clock, 858 s of user time, 6.8 GB of memory at most. 1,445 modules, 33,553 declarations, 6,388 of them extracted, 23,936 refused.
- **What this says:** the earlier 250 s were of a program with nearly everything refused, so they are no time of the package. Before this task the package had not ended after 4 h 45 min of processor time.
- **Not known:** what takes the 858 s. No profile was made of this run. `trustedKeys` (T-P6-658) may be a part of it.
