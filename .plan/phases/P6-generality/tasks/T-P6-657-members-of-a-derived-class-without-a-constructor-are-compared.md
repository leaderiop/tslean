---
id: T-P6-657
title: "No comparison runs a member of a derived class that has no constructor of its own"
phase: P6
lane: drt
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-610]
human_gate: null
ccr: CCR-EL-647
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/**"
  - "packages/drt/src/run.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-647.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P6-657 — members of a derived class without a constructor of its own

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order, who ranks it high: first among the normal ones. Found in the repair of `throw-free` for the landing of T-P6-610. Obj-O6 takes it after T-P6-647 and T-P6-256.

## Goal
The members of `class D extends B { … }` without a `constructor` run on an object that Node and Lean both make, in `drt` and in `throw-free`.

## Why
Neither compares them today: the TSIR has no constructor of such a class, so Lean has none to call. On the list `not-compared.json` 27 functions have the reason "no object: Lean has no constructor of its class": 5 of `Longer` (`drt-blind-spots`), 3 of `Wider` (`throw-free-compared`) and 19 old ones, which had "Node: not-callable" before. A fault of the translation in such a member is found by nobody.
JavaScript gives such a class a constructor that calls the one of its base with the same arguments, and then sets the fields of the derived class. So the object can be made on both sides.

## Instructions
1. In Node: `new D(…)` with arguments drawn for the parameters of the nearest constructor among the bases.
2. In Lean: the constructor of that base, then the field initialisers of each class between it and `D`, in the order of JavaScript. Look first whether the front end keeps these initialisers for a class without a constructor; where it does not, that is part of this task (amend `touches`).
3. A base that is a built-in or that the source does not show stays not compared, with that as its reason and not the general one.
4. Look at each of the 19 old entries: some may have no object for another cause (a constructor that is refused). Such an entry keeps its place, with its own reason.
5. Until this lands, the limit is named: the report of `drt` says "none runs where the model has no constructor (a derived class)" (`run.ts`), and spec 009 says the same. Change both texts with the code.

## Acceptance criteria
- [ ] The 27 functions leave the list; one that cannot is named in the handoff with its own reason.
- [ ] Rows, in `drt` and in `throw-free`: a base whose constructor has arguments, a field of the derived class that reads a field of the base, two levels, a constructor of the base that throws.
- [ ] A row for a base that is a built-in: not compared, with that reason.
- [ ] A fault planted in a member, in a field initialiser and in the constructor of the base is found through a member of the derived class, and was not before.
- [ ] A function compared for the first time that gives another value than Node goes to the coordinator at once.
- [ ] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
