---
id: T-P6-809
title: "A schema made from the fields of another without some of them (`mapFields` with `Struct.omit`) is refused TSL-E401"
phase: P6
lane: front
status: done
owner: obj-O1-rev-430
claimed_at: 2027-01-01T06:04Z
size: S
priority: critical-path
depends_on: [T-P6-806, T-P6-810]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/**"
  - "fixtures/provenance/*schema-load*"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-821.md"
  - ".plan/reports/P6-open-task-uses/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-821
---

# T-P6-809 — A schema made from the fields of another without some of them (`mapFields` with `Struct.omit`) is refused TSL-E401

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1-rev-430, on the order of the coordinator: qadi gets its schema constants back that T-P6-802 refuses. No open task in P6 to P15 has the form.

## Goal
A constant that takes the fields of a schema, leaves some out or keeps some, and makes a schema of the rest is schema wiring (`typeOnly`).

## Why
```ts
const Wire = Schema.TaggedStruct("Allow", { subjectId: Schema.String, at: Schema.Number })
export const Shown = Wire.mapFields((fields) => ({ ...Struct.omit(fields, ["subjectId"]), note: Schema.String }))
```
Node makes the schema with the fields `_tag`, `at` and `note`. The front says TSL-E401, `Struct.omit is not a row`. The refusal is wrong: `{ ...fields, note }`, `Struct.omit(Wire.fields, …)` and `Wire.mapFields(Struct.omit([…]))` are accepted today. The one difference is that `fields` is a name of the program, and a name is not handed to a function of Effect, which might run what it holds. `Struct.omit` and `Struct.pick` run nothing but the getters that `{ ...fields }` runs too.

In qadi five declarations hang on it, measured over the sources of core, http, react and audit: `AllowEntry` and `DenyEntry`, and by them `DehydratedEntryWire`, `DehydratedDecisionsWire` and `Envelope`. No project in `fixtures/generality` imports `effect`, so the count there is 0.

## Instructions
1. The first argument of `Struct.omit` and `Struct.pick` is judged as the operand of a spread is.
2. A getter, one that the type hides, and a value that goes on to a function that may run it keep their code.

## Acceptance criteria
- [x] The program above and its neighbour with `Struct.pick` are `typeOnly`, and Node makes both; red before the change
- [x] The same forms with a getter in the object, shown or hidden by the type, throw in Node and have a code
- [x] The five declarations of qadi are `typeOnly`, and no other outcome of the four packages changes
- [x] `npx vitest run packages/front/test/schema-load.test.ts` → exit 0
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T06:51Z · obj-O1-rev-430 · order
- The first commit of T-P6-810 (a part that is asked for has to be known) comes before this one in the branch. They land together.

### 2027-01-01T09:04Z · obj-O1-rev-430 · claimed → review
- Did: the first argument of `Struct.omit` and `Struct.pick` is judged as the operand of a spread (`COPIES_MEMBERS`, `isOnlyCopied` in `effect-types.ts`); their keys have to be a list that is known. Spec: EL-COMP-011 §6 (CCR-EL-821).
- Acceptance: see T-P6-810, whose branch it shares. Its own rows are `fields-makes` (9, Node makes each) and `fields-throws` (11, Node throws for each), in `npx vitest run packages/front/test/schema-load.test.ts` exit 0, 13 of 13 on 1250b63ca.
- On qadi, measured at fa3a31032: `AllowEntry`, `DenyEntry`, `DehydratedEntryWire`, `DehydratedDecisionsWire` and `Envelope` are `typeOnly`; no outcome of core, http, react and audit changes but these five and the twelve of T-P6-810.
- Tree: 0467094a898ebcc11c211d0017c35ed64bc5efda; head 1250b63ca (`tsl/T-P6-810`, three commits with T-P6-809 in the middle), base b2c94f04f (main + T-P6-806, 511, 804, 811, 812)
- Baseline-only: no
- Probes: in the handoff of T-P6-810.
- Regenerated artifacts: unchanged.
- Flakes: none
- Evidence: 71fd7caa0
- Deviations: none
- Open: none
- Review: a7fb9eca0ca867727 said yes at 1250b63ca.
- Next: lands together with T-P6-810. `pnpm check` is deferred to the sentinel.

### 2027-01-01T09:53Z · obj-O6 · review → done (code head 3c735fa4c)
- **Read:** the whole change, together with T-P6-810, whose branch it shares. The finding, my programs, mutants and test runs, and the numbers of the gate stand in the `done` of T-P6-810.
- **For this task:** the finding there concerned `Struct.pick` too, and is repaired from 322542bb0 on. The rows `fields-makes` and `fields-throws` are in `schema-load.test.ts`, which I ran on 3c735fa4c: 13 of 13.
- **Gate of landing place 1 on 222685c96, as the place reported it:** 28 checks, no red.
- **Not run by me:** the comparison on qadi with its five declarations (the author's numbers), and the whole suites. Nobody ran `pnpm check` or mutation tests by Stryker.
- **Open:** none beyond those of T-P6-810.
