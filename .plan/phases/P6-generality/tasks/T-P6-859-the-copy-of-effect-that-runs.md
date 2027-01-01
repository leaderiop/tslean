---
id: T-P6-859
title: "Which copy of Effect a name belongs to is decided by the file that runs, and not by the name of a folder"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T19:51Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/adapters/effect-copies.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/front/test/effect-copies.test.ts"
  - "tests/fixtures/gate0/rows.mjs"
  - "tests/import-layers.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "vitest.config.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-859.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-859
---

# T-P6-859 — The copy of Effect that runs

> **Filed 2027-01-01** by obj-O9 on the order of the coordinator: finding G0-6 of the study of gate 0 (`t30-a-second-copy-of-effect`, T-P6-857). An edge of T-P6-316. Objective O9.

## Goal
The report never says that the installed Effect has the code of the published release while code of another copy runs.

## Why
A package `kit` holds a changed copy of Effect in a folder `fx`, with the name and the version of the real one. `second_2` is PROVEN and false in Node, and `a:installed-effect.1` says that the installed copy "has the code of the published release". In a folder called `effect` the same copy is seen.

## Decision (coordinator, 2027-01-01)
An assumption that reads as checked must be checked for the code that runs.
- Which copy a name belongs to is decided by the file that it resolves to, links followed, and by the package that this file lies in.
- Each copy that the rows are used for is compared with the published code. One that differs, or that cannot be compared, gets the words that it gets today in a folder called `effect`, at each theorem that uses it.
- An unchanged second copy needs nothing.
- The same question by the name of a folder is looked for elsewhere (other packages with rows, the look for unread code) and repaired in the one place.

## Acceptance criteria
- [ ] Rows: a folder of another name, an npm alias, a link, an unchanged second copy, two copies in one function
- [ ] `t30` of `tests/fixtures/gate0` is green for `second_2`, and `own_2` stays PROVEN
- [ ] EL-COMP-011 §1 no longer says that such a copy is not seen
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Whether the code of a package does what its declarations say.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T19:51Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-859-copy-of-effect`, reviewer a92d7a85af4dcdf1b.
