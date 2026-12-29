---
id: T-P6-647
title: "`analyze` says REFUTED with an object of a class that its constructor refuses"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T18:35Z
size: S
priority: critical-path
depends_on: [T-P6-639]
human_gate: null
touches:
  - "packages/front/src/export-names.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "packages/cli/test/fixtures/analyze-class-objects/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/010-smt-analyzer.md"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-644.md"
  - "packages/front/src/types/plain-types.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/plain-types.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/cli/src/plain-objects.ts"
  - "packages/cli/test/fixtures/analyze-derived-types/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-644
---

# T-P6-647 — A counterexample that holds an object of a class is not confirmed

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order, critical-path. Found by a868d9042a7000864 in the review of T-P6-639; it is older than that task.

## Goal
`analyze` does not say REFUTED with an object of a class that it wrote itself from the fields.

## Why
```ts
class V { readonly n: number; constructor(n: number) { if (n < 1) throw new RangeError("low"); this.n = n } }
//@ ensures result <= x
function vr(x: number, y: V): number { return y.n >= 1 ? 1 : x - 1 }
```
`vr` is REFUTED with `y = {n: -Infinity}`. No constructor call gives that object. T-P6-628 excluded only the object that a method is called on.

Price, 2026-12-29: of the functions that are extracted, none takes a class: compare-versions 4, std-semver 13, tempo 58, zod 4, qadi 88 (`tsconfig.whole.json`), corpus 249. luxon is refused as a project (JavaScript). The count does not see functions that are refused.

## Instructions
1. Red first: a class as a parameter, inside a record, a list, a union and an option; a derived class, one with a field initialiser, one with a static factory; one of another module.
2. The row is "not confirmed", with the reason and the name of the class. A model of the same query without such an object may still confirm.
3. Beside it in the same file: a counterexample that has nothing to do with a class stays REFUTED.
4. An annotation that holds only because of a constructor is not PROVEN by `verify`.
5. What a constructor call can confirm is T-P6-648.

## Acceptance criteria
- [ ] Each position of instruction 1 is "not confirmed"; red before the change
- [ ] The mirror row is REFUTED; the annotation of instruction 4 is not PROVEN
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T18:35Z · obj-O6 · todo → claimed
- Claimed with the filing. Branch `tsl/T-P6-647` on b4ac53e24 of T-P6-639; it lands after it. `CCR-EL-644` is reserved.

### 2026-12-29T19:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the row for further models stands in `packages/smt/test/precision.test.ts` (it needs a query with more than one model), not in `reify.test.ts`; `fixtures/README.md` gets the row of the fixture; `lean-comparison.ts` is not changed.

### 2026-12-29T19:28Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `analyze-lean-replay.test.ts` and its fixture `analyze-members`: three rows of T-P6-628 were REFUTED with an object of a class. Two take a record now, one is not confirmed.

### 2026-12-29T19:54Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- The rule is turned round, on the coordinator's order after the review: an input is run only if each object in it is of a type that is seen to be plain. An interface that extends a class and a class expression were two ways past the first rule. `touches` += the module that decides it, its call in the mapper, its test, the second fixture and the lists that a new front module is in; `class-objects.ts` becomes `plain-objects.ts`.

### 2026-12-29T22:45Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/front/test/support/lower-panic-sweep.ts`: its list `UNREACHED` names the queries that no fixture of the panic sweep reaches. The five of `plain-types.ts` are asked for `analyze` only.
