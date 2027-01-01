---
id: T-P6-813
title: "A class with a getter is refused as a member of a union or of an intersection even where nobody reads the getter, while the class alone is accepted without it"
phase: P6
lane: front
status: review
owner: obj-O7-rev-421
claimed_at: 2027-01-01T09:06Z
size: M
priority: normal
depends_on: [T-P6-811, T-P6-812]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/getter-of-a-variant.test.ts"
  - "packages/front/test/getter-is-no-field.test.ts"
  - "packages/front/test/record-class-literal-extra-members.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-no-field/input.ts"
  - "packages/translate/test/getter-of-a-variant.test.ts"
  - "packages/translate/test/fixtures/getter-of-a-variant/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/*getter-of-a-variant*"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-832.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-813 — The variant of a class leaves its getter out

> **Filed 2027-01-01T07:48Z under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. Programs that T-P6-811 refuses and that can be accepted.

## Goal

A class with a getter is accepted as a member of a union with a tag, or of an intersection, as it is alone: the record has its fields, the getter is none of them, and a read of the getter is refused.

## Why

`class A { readonly tag = "a"; readonly v: number = 0; get twice(): number { return this.v * 2 } }`: `(r: A): number => r.v` is extracted, with the record `{ tag, v }`, and `r.twice` is refused TSL-E310. `(r: A | B)` was extracted with `twice` as a plain field, which is false in Node. Since T-P6-811 it is refused TSL-E310 even where nobody reads `twice`. No declaration of qadi or of the measured packages of `fixtures/generality` is lost by it; three older test rows had the form.

## Plan

1. The variant of a class, and the part of an intersection that is one, has the fields that the class alone has (`ownFields` in `types/collect.ts`).
2. A record that leaves the getter out is **not exact**: the object in Node has a further name on its prototype. It stands on the rule of T-P6-812, so no optional field of that name is filled with "absent".
3. An interface or an object type with a getter (`{ get x(): number }`) has no class that says what its value holds: it stays refused.

## Acceptance criteria

- [x] Each place where such a variant is converted, spread, compared or asked with `in` has a row against Node: the value of Lean is that of Node, or the program is refused
- [x] A read of the getter through the union and through the intersection is refused TSL-E310
- [x] `eitherTag` of `record-class-literal-extra-members.test.ts` is extracted again
- [x] The cost and the gain on qadi and `fixtures/generality` are measured
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T09:06Z · obj-O7-rev-421 · claimed

### 2027-01-01T11:09Z · obj-O7-rev-421 · claimed → review
- Did: a class that the lowering admits leaves its getters out as a variant of a tagged union and as a member of an intersection (`gettersOfClass` in `types/class-shape.ts`, asked in `types/map-type.ts`). Still refused: a getter that is the tag, one whose name another member of the intersection declares, an interface with a getter. A read through the union or the intersection is refused TSL-E310 (`refuseGetterRead` in `lower/expr/member-sources.ts`). Spec: EL-COMP-007 §10 and, for what the rule of T-P6-812 refuses too much, §6 (CCR-EL-832).
- Acceptance: each on 241b9c27c.
  - `npx vitest run getter record-class-literal wider-record exact-prototype spec-changes` exit 0, 278 tests in 9 files. In real Lean 18 functions give Node's value. Of the programs that ask for the getter or for the keys, 31 are refused by the front end and 4 by the translator; Node gives another value than a lost getter would in each.
  - `pnpm typecheck:packages` exit 0
  - guards (`walk-guard program-config source-readers front-hygiene provenance import-layers mutation-scope recorded class-shape record-class`) exit 0, 870 tests in 23 files
  - `node scripts/record-tsir.mjs --check` exit 0, 626 recordings
  - the four `lower-panic` files and `tests/random-numbers.test.ts` exit 0, 722 tests in 930 s
- Before the last source change, on the old base: 125 related files, 8,604 tests green; the 54 goldens identical.
- Tree: 9984b089c0b4bdcce4ef692b22fab30e74599407; base 0382def24 (the joined tree of place 2, with an older state of T-P6-575 in it: take the commits of this task alone)
- Baseline-only: no
- **The gain on real programs is zero.** No verdict changes in qadi or in the five projects of `fixtures/generality` (1,028 declarations). Of 13 programs that T-P6-812 refuses although their value was right for two arguments, none is accepted again: none has a union or an intersection with a class. Run for eight arguments, 7 of the 13 change their value, so they are refused rightly; 6 do not. What the task gives: programs that T-P6-811 had begun to refuse are accepted, as `eitherTag`.
- Generated programs: 243 accepted in four seeds, each with Node's value for two arguments. They, qadi and the projects were measured before the last source change, which concerns only a key that is a field and a getter of one class; the generator makes no such class.
- Probes: 11 hand mutants; "methods left out too" lived and is killed by an added row. After the repair, the old rule (a field does not count) turns three rows red. The reviewer's 11 are killed; three more of his live and change no answer.
- Found by the reviewer and repaired: a field that implements an abstract getter fell out of the record (no wrong value, lost programs); §10 did not say that the translator refuses the read by a generic function.
- Regenerated artifacts: one new recording, of the new fixture.
- Flakes: none
- Evidence: commits fa93694fe to 241b9c27c
- Deviations: none
- Open: none. Not run: the whole front, translate, cli and drt suites, and `pnpm check`; they come from the gate and the sentinel.
- Next: the gate of landing place 2; its reviewer writes `done`.
