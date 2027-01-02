---
id: T-P6-867
title: "One function makes every run of the compiler on a user's project, and no run writes into it"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T01:08Z
size: M
priority: normal
depends_on: [T-P6-860]
human_gate: null
touches:
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/compiler-runs.ts"
  - "packages/front/src/index.ts"
  - "packages/front/src/node-reads-child.ts"
  - "packages/front/src/node-reads.ts"
  - "packages/front/test/compiler-runs.test.ts"
  - "packages/front/test/node-reads.test.ts"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/pipeline/emitted-form.ts"
  - "packages/cli/src/pipeline/own-calls.ts"
  - "packages/cli/test/emitted-form.test.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "scripts/tsl-census-generality.mjs"
  - "tests/compiler-runs.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/tsapi/compiler-program.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/written-export.test.ts"
  - "packages/front/package.json"
  - "packages/cli/test/pipeline.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/src/clean-start.ts"
  - "packages/drt/src/without-runner.ts"
  - "packages/drt/test/one-throw.test.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/program-runs.test.ts"
  - "vitest.config.ts"
  - "tests/drt-mutation-key.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-868.md"
  - ".plan/mutation-scope.json"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-868
---

# T-P6-867 — One function makes every run of the compiler on a user's project, and no run writes into it

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by the word of the coordinator after the red of T-P6-860.

## Goal

Whoever starts the compiler on a project of the user says what the run is for, and one function makes the command. The options of the project that are not about that are taken away by the one table of options.

## Why

The compiler does what the project's tsconfig says. With `generateTrace` it writes a folder into the project, also when it is asked for something else. T-P6-860 had that fault, and a test found it by chance. Two older runs still have it: `against-node.ts` and `own-calls.ts` (shown on main). `emitted-form.ts` has a list of its own of such options, which grows old alone.

## Plan

1. One module makes the command for each kind of run: the JavaScript that Node is to read, the JavaScript that runs, the files and options of a project, and its type errors. What is taken away comes from `compiler-options.ts`.
2. All four runs on foreign projects go through it: `node-reads-child.ts`, `against-node.ts`, `own-calls.ts`, `emitted-form.ts`, and the type count of `tsl-census-generality.mjs`.
3. A full search of `packages/` and `scripts/` for what starts the compiler.

## Acceptance

- [ ] For each kind of run a project that sets every option with which the compiler writes a file: nothing is new in the project
- [ ] The JavaScript of each run is the same as before, byte for byte, on the projects of the repository
- [ ] `emitted-form.ts` gives the same with older compilers
- [ ] A test is red when code starts the compiler and does not go through the function; the runs on projects of our own are a closed list with their reasons

## Handoff log
