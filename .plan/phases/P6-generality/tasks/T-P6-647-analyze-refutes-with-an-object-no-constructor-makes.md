---
id: T-P6-647
title: "`analyze` says REFUTED with an object of a class that its constructor refuses"
phase: P6
lane: drt
status: review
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
- [x] Each position of instruction 1 is "not confirmed"; red before the change
- [x] The mirror row is REFUTED; the annotation of instruction 4 is not PROVEN
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T18:35Z · obj-O6 · todo → claimed
- Claimed with the filing. Branch `tsl/T-P6-647` on b4ac53e24 of T-P6-639; it lands after it. `CCR-EL-644` is reserved.

### 2026-12-29T19:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the row for further models stands in `packages/smt/test/precision.test.ts` (it needs a query with more than one model), not in `reify.test.ts`; `fixtures/README.md` gets the row of the fixture; `lean-comparison.ts` is not changed.

### 2026-12-29T19:28Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `analyze-lean-replay.test.ts` and its fixture `analyze-members`: three rows of T-P6-628 were REFUTED with an object of a class. Two take a record now, one is not confirmed.

### 2026-12-29T19:33Z · obj-O6 · claimed → review
- Did: before an input is run, `classObjectIn` asks whether one of its values holds an object of a class. If so nothing runs, neither Node nor Lean, and the row is `unconfirmed`: "the parameter `y` holds an object of the class `V` by its fields, and whether its constructor makes one is not known". Further models are asked for, after an exact one too.
- What counts is the value: `[]` for a list of the class and `null` for `C | null` are run. In a union, and in a map or a set that is not empty, the type decides.
- Which types are classes comes from the front end (`classTypes`, every class declared at the top level of a module). TSIR writes a class and an interface the same way.
- Red before, `unconfirmed` now: `param`, `atLeast`, `closed` (private constructor, static factory), `fixed` (field initialiser), `derived`, `inRecord`, `inList`. REFUTED before and now, in the same file: `mirror`, `plain` (an interface with the fields of the class), `empty` and `either` (the empty list).
- Not shown by `analyze` itself: an option, a union with `null` and a class of another module are `unknown` to the solver, before and now. Unit rows of `classObjectIn` cover the option and the union. For the class of another module only the rule stands, that every class of the program is in the set.
- PROVEN: the claim `atLeast(y) >= 1` cannot be proven. Lean proves the opposite, that the object with n = 0 gives 0, and that no call of the constructor with 0 gives a value. A theorem ranges over every record of the fields, so it can be too weak and not false.
- Changed rows of T-P6-628: `Low.from(low: Low, …)` was REFUTED with an object of `Low` and is not confirmed now. `Point` of that fixture is an interface now, so that `Low.of` and `field` still show a record that is REFUTED.
- Price: 0 of the functions of the corpus and the five libraries take a class. The `analyze` report of the corpus is the same, 249 rows.
- Acceptance on dc5e3483f (on 137215563, the head of the landing stack): `analyze-class-objects` and `analyze-lean-replay`, 43 passed. `record-tsir --check`: exit 0, 505. On the commit before it, whose code is the same: static-steps, source-readers, guards, source-rows exit 0; all of `packages/smt/test`, `packages/cli/test/analyze*`, `drt-blind-spots`, `export-names`, `check-test-types`, `import-layers*`: 572 passed and one red, the row of `Low.from`, which this head corrects.
- Mutants by hand: 26, all killed; two of them (`alias`, `record`) only with two new rows.
- Flakes: none.
- Deviations: `files` as in the amendments.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Open: a real fault is not confirmed either when its input holds an object of a class: T-P6-648. `drt` still passes a record of drawn fields for such a parameter (its instruction 6).
- Next: review by the finder. It lands after T-P6-639.
