---
id: T-P6-685
title: "A program with a silenced error that Lean refuses or that Node cannot load gets a refusal with a code"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-30T20:46Z
size: M
priority: normal
depends_on: [T-P6-679, T-P6-682]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/silenced-errors.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/src/comments.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/lower/written-names.ts"
  - "packages/front/test/written-name.test.ts"
  - "packages/front/test/declared-twice.test.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "docs/unsupported-features.md"
  - "spec/changes/CCR-EL-685.md"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-685
---

# T-P6-685 — What else a silenced error lets through

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order: what the rules of T-P6-679 (a name declared twice) and T-P6-682 (a name that is written) do not cover.

## Goal
A program that `@ts-ignore` lets through is refused with a code and a place where Lean would refuse the emitted project or where Node does not load the file.

## Why
About 100 programs, each with one error of TypeScript under `@ts-ignore`, were extracted and run in Node for T-P6-679. No false theorem was seen in these, but:

- **The Lean build of the whole project fails**: `"3" === n` of a text and a number (TS2367; Node: `false`).
- **Accepted, though Node does not load the file**: two `default` in a `switch` (TS1113), a `const` without a value (TS1155), `const arguments` or `const eval` (TS1215), a setter with two parameters (TS1049), a rest parameter that is not the last (TS1014), a `return` in the module (TS1108), an import or an export of a name that is not there (TS2305, TS2307, TS1192, TS2304), an import of a type as a value.
- **Accepted, and the emitted Lean stops there**: a function that ends without its value (TS2366). Node gives `undefined`.

The list is one of programs tried, not of all errors that TypeScript has.

## Instructions
1. As in T-P6-679, read the program and not the diagnostic, so that it does not matter how the error is silenced.
2. The comparison gets a code, or its meaning (`false`) compared with Node.
3. Look for more forms: the errors of TypeScript with a number from 1000 to 1999 are those of the grammar.

## Acceptance criteria
- [ ] Each program above is refused with a code and its place, or has its meaning, with what Node does
- [ ] The price on the programs of `compare-outputs`
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T20:46Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-685`, on main. First the census that the coordinator asked for: which errors a comment or a setting hides, which of them give a false theorem today, each with a small program and the value of Node. The rules come after it.
