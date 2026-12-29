---
id: T-P6-649
title: "The extraction of our own package translate, with its tests, ends, or says which file it cannot do"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/extract.ts"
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

## Acceptance criteria
- [ ] The file or function is named, with the measurement
- [ ] The extraction ends, and its time is written down; or a diagnostic names what it cannot do, with a test
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
