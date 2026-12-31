---
id: T-P6-627
title: "The comparison runs a file in the module form that the project states"
phase: P6
lane: drt
status: claimed
owner: obj-O1
claimed_at: 2026-12-30T22:57Z
size: M
priority: normal
depends_on: [T-P6-626]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/emitted-form.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-module-form.test.ts"
  - "packages/cli/test/drt-module-form.test.ts"
  - "packages/cli/test/emitted-form.test.ts"
  - "packages/cli/test/written-export.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/module-form.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-627.md"
  - "spec/components/009-drt-encoding.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-627
---

# T-P6-627 — The comparison runs the program that the user runs

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1, on the coordinator's word, found while T-P6-609 was built.

## Goal
A file that the project compiles to CommonJS runs as the emitted CommonJS in the comparison with Node, and not as the ES module that type stripping makes of it.

## Why
A pass speaks of a program that the user does not run otherwise. With an export that built code writes (`packages/cli/test/written-export.test.ts`), the comparison fails where the export stands in a `.js` file, and cannot fail where it stands in a `.ts` file with `export`.

## Instructions
1. Look for every difference between the two forms, and write a program for each that matters: `this` at the top of a file, strict mode, the order of imports, live bindings, `require` cycles, exports that are written.
2. Say for each whether the front end models the CommonJS form, the ES form or neither. A difference that gives a false result gets a critical-path task of its own.
3. Run the output of the TypeScript version of the project, with its options.
4. The blind spot of T-P6-626 then names only the files that still run in another form.

## Acceptance criteria
- [ ] The list of the differences stands in the handoff, each with its program, the answer of both forms and the answer of the model
- [ ] The program of T-P6-609 with a `.ts` file: the comparison fails; red without the rule
- [ ] The time of the comparison on the corpus before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Programs of a bundler.

## Handoff log
