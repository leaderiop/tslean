---
id: T-P6-649
title: "The extraction of our own package translate, with its tests, ends, or says which file it cannot do"
phase: P6
lane: front
status: claimed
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
- [ ] The file or function is named, with the measurement
- [ ] The extraction ends, and its time is written down; or a diagnostic names what it cannot do, with a test
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
