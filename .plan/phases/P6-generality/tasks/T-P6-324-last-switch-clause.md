---
id: T-P6-324
title: "The last clause of a `switch` with no `break`, and `case 2: default:`, are refused as fall-through (TSL-E235)"
phase: P6
lane: front
status: done
owner: wf196-impl-T-P6-324
claimed_at: 2026-12-26T17:18Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/last-switch-clause.test.ts"
  - "packages/front/test/fixtures/last-switch-clause/**"
  - "packages/translate/test/last-switch-clause.test.ts"
  - "packages/translate/test/fixtures/last-switch-clause/**"
  - "fixtures/README.md"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/switch-default-fallthrough.test.ts"
  - "packages/front/test/fixtures/switch-default-fallthrough/input.ts"
  - "packages/front/test/mutation-stmt.test.ts"
  - "packages/front/test/fixtures/mutation-stmt/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-422
---

# T-P6-324 — The last clause of a `switch` with no `break`, and `case 2: default:`, are refused as fall-through (TSL-E235)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A clause that has nothing to fall into, and labels that share a body, extract.

## Why
The last clause is tested like the others.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/stmt.ts`

## Instructions
1. Red first: a last `case`, a last `default`, `default` in the middle, grouped labels with `default` before and after.
2. Real fall-through stays refused here; it is P9's.

## Acceptance criteria
- [x] the forms equal Node for every label and for a value with no label
- [x] `npx vitest run packages/front/test/last-switch-clause.test.ts packages/translate/test/last-switch-clause.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T17:29Z · wf196-impl-T-P6-324 · in-progress → review
- Did: `packages/front/src/lower/stmt.ts` `lowerSwitchCases`: a clause is refused only when its body can reach its end **and** a clause below it has a body. Clauses without a body share the next body; when `default` is among them, the body is the default slot and their labels are in no case, a repetition of one below included (JavaScript takes the first). A run without a body at the end does nothing. An empty block or `;` counts as no body. `diagnostics.ts`: the hint of `TSL-E235`. Spec: EL-COMP-008 row, EL-COMP-016 row, CCR-EL-422. No accepted program is lost.
- Pinned rows moved: `refusedEmptyDefaultAbove` is now `emptyDefaultAbove`, extracted, with 3 Node-vs-Lean rows in `loops.test.ts`; `defaultAfterCase` and `lastCaseFallsOut` of `mutation-stmt.test.ts` are extracted.
- Acceptance:
  - forms equal Node: `packages/translate/test/last-switch-clause.test.ts` (29 exported functions, each label and a value with none, in the real Lean compiler) and `packages/front/test/last-switch-clause.test.ts` (all 1420 layouts of one to three clauses: 376 refused, exactly those that fall into a body; the lowered switch of the other 1044 evaluated against Node on three values)
  - `npx vitest run packages/front/test/last-switch-clause.test.ts packages/translate/test/last-switch-clause.test.ts` → exit 0, 6 passed; with the `stmt.ts` of `main`: 5 failed, 1 passed
  - `npx vitest run --maxWorkers=4` on the two above, `front/test/{switch-default-fallthrough,switch-clause-exits,switch-labels,switch-negative-label,mutation-stmt,lower-stmt}`, `translate/test/{switch-default-only,loops,unsound-programs,false-theorems}`, `tests/{vitest-projects,check-plan}` → exit 0, 14 files, 404 passed (before one test was added to the front file)
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-324` → exit 0
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, each `--check` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 71-census-freshness, 88-census-generality-fresh, 89-unsound-programs → exit 0 each
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tree: base bb327fa54 (the claim)
- Baseline-only: no failing test in the runs above
- Probes: 17 mutants of `lowerSwitchCases`, killed by `front/test/last-switch-clause.test.ts` alone. Two survived the first run (the lone empty last `default` not kept as an empty slot; the labels of a closed run kept for the next case) and are killed by the test that was then added.
  - filter of the default's labels removed, labels not recorded, no close at the end, close at the end only for `default`, `withDefault` not reset → "gives Node's value"
  - case without a label kept → "every case of a lowered switch holds a label"
  - a fall into empty clauses refused, a fall never refused, grouping removed, completion ignored, completion inverted → "refused exactly when"
  - refused body not reported as the fall-through, message swapped, located at the next clause, label refusal ignored → "a fall-through is located"
  - close at the end only for labels, labels not reset → "holds each clause's own labels"
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: `touches` extended in the claim commit (pinned tests, spec, `diagnostics.ts`).
- Open: `return s.len` where two variants are left (`case "bar": case "box":`, or a `default` for both) is refused `TSL-E500`, before and after this change; added to T-P9-19 on `main` (102d200f5). `let r: number` set in every clause stays `TSL-E508` (T-P9-07). The title of `TSL-E235` still says "fall-through" for a label that is no literal (T-P6-330).
- Next: real fall-through, and labels that are no literals, are T-P9-02.

### 2026-12-26T18:20Z · wf196-rev-T-P6-324 · review → done (approved, merge first, §9.2)
- Diff: matches the task; no path outside `touches` on `main`, no tracker edit. The rule is general (reach the end, and a body below), not a case for the examples. Deviations accepted: the extended `touches` are the pins the change moves; an empty block or `;` as "no body" is JavaScript's meaning. `completesNormally` of a nested `switch` whose last clause completes says "completes", and the SMT encoder and the evaluators take a case body that completes, so no reader relied on a jump at its end.
- Defect found and fixed here (test only): `packages/front/test/last-switch-clause.test.ts` extracted in a `beforeAll`, which `packages/front/test/memo-in-tests.test.ts` refuses (red in the front suite). The sweep is now read inside the tests through `extractCached`; the hook only writes the files.
- Rows added: two layouts of four and five clauses. They kill "only the first label grouped with `default` is recorded", which survived every front test, and "a case is dropped when one of its labels is taken", which only the Lean rows could kill.
- Acceptance: the two test files → exit 0; with the `stmt.ts` of `main` → 5 failed, 1 passed. `unsound-programs`, `false-theorems` → exit 0.
- Mutations: 11 of `lowerSwitchCases`, 11 killed (after the two rows). Not in the implementer's list: a fall seen only from the adjacent clause; a refused body below not counted; only `default` falls; only a `case` falls; the default's labels also kept as a case; labels before `default` dropped; a last `default` without a body forgets its slot; a last run without a body dropped; a body not scoped (killed by `scope.test.ts`).
- Probes: 24 throwaway functions, 19 extracted and 5 refused (`-0`/`0` repeated, `null` with `default`, narrowing after a switch whose `default` returns or is empty, `typeof`, an optional tag, labelled `break`/`continue`, a `try`, a lambda, a scrutinee assigned in a case), 114 rows equal to Node in the real Lean compiler; `case 1: switch (y) { … default: r = 2 } case 2: …` stays refused `TSL-E235`.
- Pre-merge gate on the rebased tree:
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 11096 passed (record 85972e056d238f57), before the rebase onto T-P6-340; after it, `last-switch-clause`, `memo-in-tests`, `switch-default-fallthrough`, `mutation-stmt` and the front files that name the built-ins → exit 0
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4604 passed (record fb79282fc839c21d)
  - static steps of §9.2 rule 3 → exit 3 (their pass); source guards; `verify.test.ts` digest; `scale-bound`, `pipeline`; the eight pinned files of the wave → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `gen-tsir-goldens`/`gen-corpus-lean`/`gen-loop-examples --check` → exit 0
  - check-steps 53, 71 (both), 72, 73, 75, 88-census, 89-unsound-programs → exit 0; `check-registries`, `check-links`, `check-ccr` → exit 0
- Rebase: `spec/README.md` (entry kept above the others, revision bumped again) and `fixtures/README.md` (both rows kept), append-only.
- R4: no regenerated artifact listed; none changed.
- Baseline-only: yes (no failing test). Full check: deferred to the sentinel (§9.2).
- After `main` moved again (T-P6-315 and plan commits; nothing in front, tsir or translate): `spec/README.md` conflict resolved the same way (revision 1.423); typecheck, `check-plan`, `--touches-diff`, the spec checks, the static steps, the source guards, `vitest-projects`, the task's two test files and the digest of `verify.test.ts` → exit 0. The commits after that are plan-only.
