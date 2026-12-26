---
id: T-P6-218
title: "A list or object literal that holds an `unknown` value is refused at a place typed `unknown` or `unknown[]`"
phase: P6
lane: front
status: in-progress
owner: wf198-impl-T-P6-218
claimed_at: 2026-12-26T02:35Z
size: M
priority: normal
depends_on: [T-P6-204, T-P6-208, T-P6-263, T-P6-295]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/literal-of-unknown-values.test.ts"
  - "packages/translate/test/fixtures/literal-of-unknown-values/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/unknown-holder-records.test.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/unknown-record-entries.test.ts"
  - "packages/front/test/fixtures/unknown-holder-records/**"
  - "packages/front/test/fixtures/unknown-inspection/**"
  - "packages/front/test/fixtures/unknown-passthrough-params/**"
  - "packages/front/test/fixtures/unknown-record-entries/**"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/fixtures/array-of-nils-into-unknown/**"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/fixtures/unknown-elements-in-constants/**"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/**"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-403
---

# T-P6-218 — literal of unknown values at unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
A literal that holds an `unknown` value is that list or object where the place takes one.

## Why
With `x: unknown`, tested before or not:

```ts
show([x])          // show(v: unknown)             TSL-E101 "an element of an array literal (a stored `unknown` value)"
list([x, 1])       // list(p: readonly unknown[])  TSL-E101, the same; `[...ys, 1]` with `ys: unknown[]` too
show({ v: x })     // show(v: unknown)             TSL-E512 "an opaque type has no conversion"; TSL-E305 after a nil test of `x`
```

The arguments packed for a rest parameter are such a list (review of T-P6-204). With `rest(...p: readonly unknown[])`, `rest(x, 1)` and an untested `rest(xs[0], 1)` were always refused `TSL-E101`. `rest(xs[0], 1)` after a nil test of `xs[0]` was accepted, with the right value, until T-P6-204: the element was recorded at `{}`, which the check of stored `unknown` values does not see. It is refused like the others now, and this task admits it again.

`show({ v: 1 })`, a tuple `[x, 1]` at `readonly [unknown, unknown]` and `{ v: x }` at `{ readonly v: unknown }` are accepted.

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `array` case, `admittedShape`
- `packages/front/src/lower/expr.ts`: `atUnknownPlace`, `landsAtUnknown`, `landedListType` (T-P6-204), `stringKeyedLiteral`, `literalListContext`
- `packages/translate/src/convert.ts`: the conversion of a record to the carrier

## Instructions
1. Red first: each form above, nested, after a nil test and without one. The rest arguments too: an element, a name, a parameter, first and after a fixed parameter.
2. A member of a literal at an `unknown` place is itself at an `unknown` place. The checker gives it no contextual type, so the rule climbs the literal.
3. If the text of `TSL-E101` in the spec changes, reserve a CCR in the claim.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/literal-of-unknown-values.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An assignment of such a value to a `let` (`TSL-E101`, a stored value).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T10:36Z · wf189-impl-T-P6-218 · claimed → blocked
- Everything is done on the branch but one entry of `packages/front/test/support/lower-panic-sweep.ts`: an earlier target of the panic sweep now reads the parent at the lines `flag-dependent-types` alone reached, so its `parentOf` entry leaves the list. T-P6-208 holds the file.
- Unblocked when T-P6-208 is `done`. The owner stays and waits for it.

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T12:47Z · wf189-impl-T-P6-218 · blocked, the state of the branch
- T-P6-208 is `done`. While this task was blocked, its files were taken: T-P6-212 holds `lower-panic-sweep.ts`, T-P6-295 `literal-at-a-record.test.ts`, T-P6-263 `fixtures/literal-at-a-record/refused.ts`, and T-P6-263 and T-P6-301 fill the hub `packages/front/src/lower/expr.ts` (2/2). The amendment above blocks it on T-P13-03 as well, which is left as it is. If the orchestrator prefers to land the finished branch, it needs those three `done` and a place in the hub.
- The code and its tests are complete on `tsl/T-P6-218-literal-of-unknown-values` (94513970f, rebased past T-P6-208, T-P6-227 and T-P6-235). Left: remove `"parentOf"` from the row `flag-dependent-types` of `SWEEP` (an earlier target reads at those lines now, so they are still swept), rebase, run the gates again, hand off. No reviewer has seen it.
- On that tree: 119 files of affected tests, the two `packages/cli` files that pin what front and translate make included → 1635 passed, 1 failed, the row above. Before the rebase over T-P6-235: check-steps 71 (both), 72, 73, 88 → 0; the 17 static steps → 3 (their pass); typecheck, front hygiene, `gen-loop-examples --check` → 0.
- 564 fixture projects against `main` (before T-P6-235): no declaration that was accepted is refused; what changes is accepted now, or a list converted to the carrier item by item and no longer by a `map`.
- Mutants: 46, 44 killed. Survivors, equivalent: every list stored (`unknown-uses.ts`; what takes the list or makes the item checks the shape itself; no difference on the 564 projects or on six forms made for it), and the first member of a union for the list (a list of `unknown` beside another member has no type, `TSL-E103`).
- Added in this session: a row for the condition of a list, the `SPAWNING_TESTS` entry. Limits left: a literal assigned to an `unknown` place (T-P6-268), an operand of `??` and `||` or under an untested `as const` (T-P6-219), a spread (T-P6-285).

### 2026-12-26T16:13Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `depends_on` −= T-P13-03, += T-P6-263 and T-P6-295 (they hold two files of the last edit); back in the `depends_on` of T-P6-EXIT. The reason to wait was not to build it twice; it is built, tested and rebased, so it lands. T-P13-03 replaces it later by the general rule and keeps its rows.

### 2026-12-26T19:27Z · wf198-impl-T-P6-218 · blocked → in-progress
- Taken over from wf189-impl-T-P6-218 by assignment of the orchestrator: T-P6-263 and T-P6-295 are `done`. Hub `packages/front/src/lower/expr.ts` shared 2/2.
- `touches` += `packages/front/test/support/lower-panic-sweep.ts`, the last edit of the branch; no active task holds it.
