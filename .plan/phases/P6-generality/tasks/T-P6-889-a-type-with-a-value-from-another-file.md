---
id: T-P6-889
title: "An interface to which another file adds a value of the same name hides that no JavaScript gives it: the importing file is accepted, and Node loads nothing of it"
phase: P6
lane: front
status: in-progress
owner: obj-O5
claimed_at: 2027-01-02T10:38Z
size: S
priority: critical-path
depends_on: [T-P6-826]
human_gate: null
touches:
  - "packages/front/src/unlinked-names.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "packages/front/test/syntax-against-node.test.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-889 — A type with a value from another file

> **Filed 2027-01-02 under PROTOCOL §16** (O5) by obj-O5: mutants of T-P6-826 showed the rule without a row, and the row showed the hole.

## Goal

A file that asks another for a name that no JavaScript gives is refused (`TSL-E016`), also where the other file exports an interface or a type of that name and a third file adds a value to it.

## Why

`i.ts` has `export interface w { q: 1 }`, `c.ts` has `declare module "./i.ts" { const w: number }`, and `a.ts` imports `w`, uses it as a value and has a function `f`. On main (612c098f7) `f` is extracted. Node says: The requested module './i.ts' does not provide an export named 'w', and loads nothing of `a.ts`.

The compiler drops an import only when no value is behind the name. `unlinked-names.ts` took each exported interface and type for a name without a value, and did not ask.

## Acceptance criteria

- [ ] Each form of such a type (exported, not exported, as the default) with each way to ask for it: refused exactly when Node does not join the files, with `isolatedModules`, `verbatimModuleSyntax` and neither, and with the errors of TypeScript under a comment
- [ ] Every comparison with Node of `unlinked-names.test.ts` stays equal
- [ ] Each mutant of T-P6-826 that lives has a row now or a reason here

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
