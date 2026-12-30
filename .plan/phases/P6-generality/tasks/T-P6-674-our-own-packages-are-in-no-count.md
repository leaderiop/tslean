---
id: T-P6-674
title: "Our own packages open as projects of their own, so that a count of programs has our own code in it"
phase: P6
lane: front
status: claimed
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
