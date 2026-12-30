---
id: T-P6-674
title: "Our own packages open as projects of their own, so that a count of programs has our own code in it"
phase: P6
lane: front
status: review
owner: obj-O6
claimed_at: 2026-12-30T01:51Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/tsconfig.json"
  - "packages/drt/tsconfig.json"
  - "packages/front/tsconfig.json"
  - "packages/smt/tsconfig.json"
  - "packages/translate/tsconfig.json"
  - "packages/tsir/tsconfig.json"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/package-configs-guard.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-674 — Our own packages are in no count

> **Filed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order. Seen in the count of T-P6-521.

## Goal
Each of the six `packages/*/tsconfig.json` type-checks alone, or is not there. A count over all programs of the repository then has our own code in it.

## Why
A count of T-P6-521 opened every `tsconfig.json` of the repository. The six of our packages are refused, `TSL-E001`, and so is our own code left out. The front end is right: `tsc -p packages/<name>/tsconfig.json` refuses each of them too (69dab77e8 with T-P6-521: cli 852 errors, drt 234, front 2386, smt 67, translate 1380, tsir 42).

The repository has no `@types/node`. What it uses of Node is declared by hand in nine files that are spread over the packages (`packages/cli/src/node-cli.d.ts`, `packages/tsir/src/node-crypto.d.ts`, `packages/front/test/support/node-stubs.d.ts` and others). Only `packages/tsconfig.json`, which the gate checks, has all of them at once. The configuration of `front` and `translate` also takes the fixtures below `test`, some of which are wrong on purpose.

## Instructions
1. Decide: one file with the declarations of Node that each configuration names, or no configurations below `packages/`. Editors use them, so look who else does.
2. A test type-checks each one that stays, or says that there is none.
3. Say in the tasks that count programs how our own code is measured. T-P6-521 has a configuration for it.

### 2026-12-30T02:23Z · obj-O6 · claimed → review
- Did: the six `packages/<name>/tsconfig.json` are gone. `packages/tsconfig.json` has the code of every package and all declarations of Node at once, and the gate checks it (`static-steps`). An editor finds it from every file below. `tests/package-configs-guard.test.ts` says that no package gets one of its own, and that no source or test file is left out of the one. `scripts/lib/declared-inputs.mjs` no longer names the pattern.
- Acceptance: `npx vitest run tests/package-configs-guard.test.ts tests/ts-canary-modules-guard.test.ts` exit 0, 3 passed; with `tests/declared-inputs.test.ts` and `tests/gate-table.test.ts` exit 0, 70 passed; `node scripts/check-test-types.mjs` exit 0.
- Tree: 74a6a26e5f074e6bb9282e2d98b02cc7174c6ce3; on 0a30ada2e
- Baseline-only: no
- Probes: none (no code of a package changes)
- Regenerated artifacts: none
- Flakes: none
- Evidence: only the test and the guard of the gate read the six files; no script, test or workflow opened one.
- Deviations: (1) One file of declarations of Node, named by six configurations, was the other way. It keeps six files that say the same thing and that nothing opens. (2) Instruction 3: a count over the sources of our packages uses the configuration in T-P6-521 (sources and declaration files only). `packages/tsconfig.json` opens too, but it has every test: its extraction was stopped after 17 minutes on the busy machine and gave no number.
- Open: none
- Next: a package that needs an option of its own has to get it in `packages/tsconfig.json`, for all.
