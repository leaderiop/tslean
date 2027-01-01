---
id: T-P6-673
title: "A JavaScript file behind a declaration of the project that loads a file of the project refuses the state there"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T06:06Z
size: M
priority: normal
depends_on: [T-P6-521]
human_gate: null
touches:
  - "packages/front/src/lower/unread-code.ts"
  - "packages/front/src/extract.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/imported-files.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-823.md"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/tsapi.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-823
---

# T-P6-673 — A JavaScript file that loads the project

> **Filed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1. It is point 9 of T-P6-521, which allows it to be a task of its own.

## Goal
Where the project has a declaration (`x.d.mts`, `x.d.ts`, `declare module`) and the JavaScript file behind it can be found, the front end reads what that file imports. If it reaches a file of the project, the state of that file is refused, with the place.

## Why
Since T-P6-521 the assumption `a:unread-code` names such a file, so no claim is silent about it. But the source does show the write there: a reader has to look at the file himself, while `ts-lean` could. No real program is known to do it: 6 of 669 folders of our programs have such a declaration, none with a JavaScript file at the place.

## Instructions
1. Read the imports as text (`import`, `import()`, `require`), through further files that nobody read. A name that is computed reaches everything.
2. A file with `allowJs` is read already and is not meant. Where no file is found, the assumption alone stays.
3. One row for each, with the value of Node beside it.
