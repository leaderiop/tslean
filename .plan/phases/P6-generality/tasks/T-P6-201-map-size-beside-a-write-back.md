---
id: T-P6-201
title: "A read of the size of a local map refuses its get-then-push update TSL-E313"
phase: P6
lane: front
status: review
owner: wf170-impl-T-P6-201
claimed_at: 2026-12-25T09:57Z
size: S
priority: normal
depends_on: [T-P6-195]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/test/map-size-write-back.test.ts"
  - "packages/translate/test/fixtures/map-size-write-back/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-201 — the size of a map beside a write-back

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf169-impl-T-P6-195`.

## Goal
The function below is extracted and gives Node's number, as EL-COMP-007 §4a already says.

## Why
EL-COMP-007 §4a and the comment of `desugarMapWriteBacks` list `m.size` among the uses of the map that keep the rewrite. `mapOk` allows only the receivers of `libCall` and `extCall` nodes; `m.size` is lowered to another node, so its map counts as an occurrence that can hand out a stored array:

```ts
export function sizeAfter(xs: readonly string[]): number {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [0])
    else h.push(2)                          // TSL-E313; extracted when the last line is `return 0` or reads `m.has("a")`
  }
  return m.size
}
```

## Read first
- `mapOk` in `packages/front/src/lower/receiver-mutation.ts`; EL-COMP-007 §4a, *The write-back of a map entry*

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/map-size-write-back.test.ts` → exit 0: `sizeAfter` and a push whose argument is `m.size` run in Node and are `#guard`ed; an iteration of the map stays `TSL-E313`
- [x] the `--check` of the goldens, corpus and loop generators → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any other condition of the rewrite.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T10:06Z · wf170-impl-T-P6-201 · in-progress → review
- Did: `mapOk` in `receiver-mutation.ts` allows the map of `m.size`, which the IR holds as a field read and not as a call. Fixture `map-size-write-back`: `sizeAfter`, `sizePushed` (the push and the `set` read the size), `sizeBetween` (a local and a condition read it between the `get` and an `unshift`); refusals `iterated`, `visited` (`m.forEach`), `kept` (a second holder of the entry). No spec change: EL-COMP-007 §4a already lists `m.size`, so no CCR.
- Acceptance:
  - `npx vitest run packages/translate/test/map-size-write-back.test.ts` exit 0, 3 passed: 3 functions on 4 inputs each agree with Node; the 3 refusals are `TSL-E313`. Before the change the 3 functions were refused `TSL-E313`
  - `gen-tsir-goldens.mjs --check` (53 identical), `gen-corpus-lean.mjs --check` (158 identical), `gen-loop-examples.mjs --check`: exit 0 each
  - `pnpm check`: deferred to the sentinel (§9.2), not run
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-201`: exit 0 each
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `12-fixture-types`, `60-typecheck-packages`: exit 0 each
  - `npx vitest run --maxWorkers=4` over the `receiver-mutation`, `map-get-ownership`, `ownership-integration`, `t-trk-49-map-read`, `external-and-callback-mutation` (front), `local-builder-rebinding`, `lambda-builders`, `fresh-shapes`, `union-keyed-maps`, `map-size-write-back` (translate) tests and `tests/vitest-projects.test.ts`: exit 0, 11 files, 343 passed
- Tree: 9090c48ca33b1a17a1ddddfe9df9b4cf1f7bcee2 (before this entry); base 1bd65291f4d50629db2c33ca1803ef66b4d2acbe
- Baseline-only: not measured, no full check under §9.2
- Probes: 7 mutations of the new line over the new test file, 5 killed, 2 survivors:
  - the line removed; `k`, the name test and the map test each inverted (4 mutants) → `every row agrees with Node` and the control
  - the size read allows every occurrence of the map → `an iteration, a callback and a second holder … stay refused`
  - survivor, the name test dropped: a method read as a value (`const read = m.get`) was probed and is refused `TSL-E214` with and without it, and `size` is the only property read of a `Map` the translator emits. Kept as the narrow rule
  - survivor, the map test dropped: equivalent, `allowed` is asked only about occurrences of this map
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations: `vitest.config.ts` gains one `SPAWNING_TESTS` entry (§8, counts as inside)
- Open: none
- Next: none
