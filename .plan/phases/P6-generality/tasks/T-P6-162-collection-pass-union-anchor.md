---
id: T-P6-162
title: "The collection pass still looks for the union of a refused `Object.prototype` field, which no longer reaches it"
phase: P6
lane: front
status: done
owner: wf153-impl-T-P6-162
claimed_at: 2026-12-25T00:31Z
size: S
priority: normal
depends_on: [T-P6-147, T-P6-148]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-162 — the union anchor of the `Object.prototype` pass

> **Filed 2026-12-25 under PROTOCOL §6 step 3(c)** by `wf151-impl-T-P6-147`: instruction 2 of T-P6-147 asks to remove what its fix leaves unreached, and T-P6-148 held `collect.ts`.

## Goal
The refusal pass of T-P6-144 in `collectTypeDecls` holds only what is reached.

## Why
Since T-P6-147 `mapDiscriminatedUnion` and `mapIntersection` refuse such a field while they map, so no variant record of a union reaches the pass with one. (`mapSchemaUnionMembers` also registers variants, but its fields are never optional and never admit `undefined`.) The search of the variant's union, its label and its anchor are dead. The pass itself is still needed: interfaces, classes and the type literal of an alias do not ask while they map.

## Read first
- the pass before "Transitive refusal" in `packages/front/src/types/collect.ts`; `inheritedFieldRefusal` in `packages/front/src/types/structural.ts`

## Instructions
1. Remove `union`, and label the refusal with `decl.name`; the span stays `declarationSpan(ctx, decl.id) ?? refusal.span`. Say in the comment which records reach the pass. T-P6-147 tried this change on its branch: `object-prototype-field.test.ts` gave the same results with and without it.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, unchanged
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Asking in the interface loop and in `mapAliasTargetNode` instead of in a pass.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T00:39Z · wf153-impl-T-P6-162 · in-progress → review
- Did: `packages/front/src/types/collect.ts`: the pass before "Transitive refusal" no longer searches the union of a variant; the label is `decl.name`, the span `declarationSpan(ctx, decl.id) ?? refusal.span`. The comment names the records that reach the pass (interfaces, classes, the type literal of an alias) and why variants and intersections do not. No test changed.
- Unreached, checked: before the removal, a `throw` where the pass found both a union and a refusal never fired in the 16 front test files that call `collectTypeDecls` or name this pass (779 passed). `mapSchemaUnionMembers`, read: its fields are `optional: false` and map to `str`, `num`, `bool`, `lit`, `array` or `ref`, none of which admits `undefined`.
- Acceptance:
  - `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, 21 passed, file unchanged (run together with the 15 other files above: 16 files, 779 passed, the same count as before the change)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `npx vitest run packages/front` → not run: the reviewer's pre-merge gate (§9.2 rules 1 and 3); unticked
  - `pnpm check` → deferred to the sentinel (§9.2); unticked
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0
- Tree: code commit e508ea265; base 41c2c54cf
- Baseline-only: not applicable, no full check run
- Probes (each run against `object-prototype-field.test.ts`), 3 run, 3 killed:
  - label emptied → 4 fail, among them "the field of the type is named and located, and its reader and caller are refused"
  - span left at `refusal.span` → 2 fail, "the field of the type is named and located, …" and "the alias of a union is refused at its statement, …"
  - pass disabled → 6 fail, among them "each name is refused, another is extracted: interface" and "… merged class"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none beyond the commands above
- Deviations: none
- Open: none.
- Next: the reviewer runs the front suite and the static steps (§9.2 rule 3), then merges.

### 2026-12-25T01:20Z · wf153-rev-T-P6-162 · review → done
- Verdict: approved, merged under §9.2.
- Diff: `collect.ts` only, as instruction 1 asks; no tracker change; `check-plan.mjs --touches-diff T-P6-162` → exit 0.
- Unreached, checked by reading: `inheritedFieldRefusal` depends on the field alone. Union variants are declared only by `mapDiscriminatedUnion`, which asks it of every field first, and by `mapSchemaUnionMembers`, whose fields are `optional: false` with types that never admit `undefined`.
- Differential probe (throwaway, removed): 10 sources (interfaces shared by several unions, records of the same shape as a variant, generic, recursive, self-referring, class, schema and nested unions) extracted with `collect.ts` of `main` and of the branch → identical diagnostics and outcomes. The schema source stops at TSL-E100, so that path rests on the reading above.
- Acceptance: `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, 21 passed, file unchanged; `gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical.
- Mutations against that file, 5 run, 5 killed: label from `decl.id` → 4 fail; span left at `refusal.span` → 2; no skip of a refused record → 1; first field only → 1; refusal not recorded in `refused` → 5.
- Pre-merge gate, rebased onto 125b19b6b:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 225 files, 10128 passed, record 77f2657cf9d173a4
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0
  - R4: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, each `--check` → exit 0, nothing to regenerate
  - `TSL_PARTIAL_OK=1 run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions` → exit 0
  - the static steps of §9.2 rule 3 → exit 3, its pass
  - the 8 cross-package test files of the wave prompt → exit 0, 312 passed
- Main moved during the gate by plan commits only (no path outside `.plan/` and `.tasks/`): rebased again, no code test re-run.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Baseline-only: not applicable, no full check run.
- Flakes: none. Deviations: none. Open: none.
