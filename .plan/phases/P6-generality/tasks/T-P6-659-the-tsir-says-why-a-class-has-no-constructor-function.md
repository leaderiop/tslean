---
id: T-P6-659
title: "The TSIR says why a class has no constructor function"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T03:21Z
size: M
priority: normal
depends_on: [T-P6-657, T-P6-456, T-P6-680, T-P6-694]
human_gate: null
ccr: CCR-EL-648
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/**"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/**"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/test/**"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-648.md"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P6-659 — why a class has no constructor function

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order, from T-P6-657.

## Goal
The record of a class in the TSIR says when no code gives its fields a value, and `drt` runs the members of such a class.

## Why
A class without the function `C.constructor` in the TSIR is one of two things: nothing in the class or its bases gives the fields a value (`readonly x!: number`), or there is such code and the front end does not model it. Only of the first may a comparison make an object by filling the fields with drawn values. T-P6-657 has `throw-free` read the source for that. `drt` cannot, since it works from the TSIR, and runs no such member.

## Instructions
1. The marker stands on the record, optional, and is refused in a document of an older version. It is written when neither the class nor a base has a constructor, an initialiser, a private name or an accessor named like a field.
2. It is a new schema version, and every recording holds the version: b4ee95bf6, the last one read for this, changed 469 files. So land it together with the next schema version that comes for another reason, not alone.
3. `throw-free` takes the marker in place of its reading of the source, which goes away.
4. The oracle and the runner of `drt` get the filled object: `Object.create` on the prototype, then the own fields in the order of their declaration. The report counts it as a kind of its own, "fields filled", never as made by `new`.

## Acceptance criteria
- [ ] The marker is on each class of the first kind and on none of the second; a row for each cause of the second.
- [ ] The reading of the source in `throw-free` is gone, and the same functions are filled as before.
- [ ] `drt` runs the members of `Point`, `Entity` and `Tag`, and a fault planted in one is found.
- [ ] The report of `drt` counts "fields filled" apart, and its reason that names this task is gone.
- [ ] A value that differs from Node goes to the coordinator at once.
- [ ] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30 · obj-O6 · plan amendment, by the coordinator's order
- Neither T-P6-680 nor T-P6-683 plans a new schema version (their author, 2026-12-30). So this task goes behind T-P6-456 as the last change of the recordings, on top of T-P6-694 and T-P6-680, which make recordings again. If another task takes a new version after all, the two share one number and land in one round.
