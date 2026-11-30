---
id: T-CHK-45
title: "Lowering is linear in the number of declarations of a module: containFailure's whole-mapper checkpoint becomes a journal"
phase: CHK
lane: front
status: review
owner: wf12-impl-T-CHK-45
claimed_at: 2026-11-30T06:40:45Z
size: M
priority: normal
depends_on: [T-CHK-14, T-CHK-16, T-CHK-25, T-CHK-26, T-CHK-29, T-CHK-30, T-CHK-37, T-CHK-38, T-CHK-39, T-CHK-42, T-OUT-16, T-BLT-24, T-BLT-31, T-FLOW-23, T-P5-05, T-P0-53]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.48]
fulfils: []
relates: [T-CHK-16, T-CHK-14, T-CHK-02]
---

# T-CHK-45 — Lowering is linear in the declarations of a module

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-16 size sweep (`[impl-chk16]`).

## Goal
`extractProgram` on a module of N interfaces and M functions takes time linear in N + M, not N x M: a module of 20,000 `interface` declarations extracts in seconds, not in about 50 s.

## Why
`containFailure` (`packages/front/src/lower/module.ts`, around :603) takes `checkpointTypeMap(ctx.types)` before EVERY top-level declaration, and `TypeMapCaches.checkpoint()` (`packages/front/src/types.ts` :91) copies `decls`, `ids`, `aliases` and the three sets in full. With N registered declarations and M top-level declarations that is N x M entry copies. Measured on `main` (cold, loaded machine, the T-CHK-16 generator `manyTypes`): 5,000 interfaces 3.7 s, 10,000 13.6 s, 20,000 49.7 s; the CPU profile puts 10.3 of 12.8 s in `checkpoint`. Two smaller scans of the same kind in `lower/expr.ts` `plainObject`: `record.fields.some(...)` per key of an object literal (quadratic in the literal's width; 0.35 s at 20,000 keys) and the walk of every declaration per object literal to find a union's tag field.

## Findings addressed
- C09.48: closed.

## Decision
- D-09: the mapper owns what its state is (T-CHK-02); a checkpoint is a mapper concern, not a copy the caller pays for.

## Read first
- `packages/front/src/types.ts` (`TypeMapCaches.checkpoint`, `rollback`, every writer of `decls` / `ids` / `aliases`), `containFailure` and the other `checkpointTypeMap` callers in `lower/module.ts`.

## Deliverables
- `checkpoint()` records a position in an undo journal the mapper's writers append to (`decls`, `ids`, `aliases` as journaled maps, the sets likewise), `rollback()` undoes back to it; nested checkpoints and a rollback after a later checkpoint behave as the copy did (pin with a test that interleaves them).
- `plainObject` indexes the record's slot names once per literal and the tag fields once per program.
- Sweep cases: 20,000 interfaces in one module extract within a stated budget, and the `type-map-checkpoint.test.ts` rollback semantics are unchanged (the existing tests pass untouched).

## Acceptance criteria
- [x] a module of 20,000 interfaces extracts in under 20 s on a loaded machine (`scale-sweep.test.ts`); the mutation "copy the maps again" fails it
- [x] every existing test of `types.ts` and `lower/module.ts` passes untouched
- [x] goldens, corpus and digest regenerate byte-identical (no output changes)
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The native checker's own superlinear cost on a deeply nested type or a function of 20,000 locals (not ours; T-CHK-16 bounds the nesting that triggers the worst of it).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T07:50Z · wf12-impl-T-CHK-45 · in-progress → review
- Did:
  - `packages/front/src/types.ts`: `TypeMapCaches.checkpoint()` is a position in an `UndoJournal` (O(1)); `decls`, `ids`, `aliases` are `JournaledMap`s and `namedAliases`, `refusedEnums`, `unreadable`, `expanding` are `JournaledSet`s whose writes (`set`/`add`/`delete`/`clear`) append their undo step; `rollback()` replays back to the mark, in place (the live `declarations(ctx)` map is kept), and truncates `diagnostics` as before. An undone delete puts the key back at its insertion rank (later keys move behind it), so a rolled-back table iterates in exactly the order the copy restored. A rollback to an earlier mark kills the marks taken after it; rolling back to a killed mark throws `TypeMapCheckpoint was undone by a rollback to an earlier checkpoint` (see Deviation 1).
  - Same file: indexes kept in step with `decls`/`ids` by every write and every undo: union tag fields by variant record (`variantTagFields(ctx, record)`, exported for `plainObject`), the set of unions, records by field signature (`fieldSignature`: name, optionality, `shapeKey` per field, in name order) and a named-count per decl id. `namedRecordOf` reads the shape index (and stops at the second match: "ambiguous"), `variantRecordOf` and `namedUnionOf` iterate the unions only (`variantRecordOf` keeps the first claimant in declaration order by rank), and none builds `new Set(ids.values())` per call any more.
  - `packages/front/src/lower/expr.ts` `plainObject`: slot names indexed once per literal (`strayKey`), tag fields from `variantTagFields` instead of a walk of every declaration per literal.
  - `packages/front/test/scale-sweep.test.ts`: two cases, 20,000 interfaces < 20 s, and 10,000 interfaces each with an object literal of its record < 20 s.
  - `packages/front/test/type-map-checkpoint.test.ts` (new; the task names it, it did not exist): interleaved nested checkpoints (rollback to the innermost, repeated rollback, rollback past a later mark, the dead mark throws, two marks at one position, outermost rollback restores state and order, live map kept); a declaration the collection deletes (positivity TSL-E109) comes back at its own place; the union tag index through overwrite and rollback; a rolled-back collection leaves no named record for a same-shape anonymous object.
- Acceptance:
  - [x] 20,000 interfaces < 20 s: `npx vitest run packages/front/test/scale-sweep.test.ts -t "within 20 s"` exit 0, 2 passed (in the full run: 9,223 ms and 13,819 ms, load ~30). Mutation "copy the maps again" (every checkpoint also copies the 4 maps and 3 sets) → both cases FAIL (51,297 ms, 48,536 ms). Measured before on main (T-CHK-16 numbers): 20,000 interfaces 49.7 s; my probe on this branch before the record-shape index: 4,000 interfaces + 4,000 literals 26-30 s (quadratic in `namedRecordOf`).
  - [x] existing tests untouched: `git diff --stat main...HEAD` shows no change to any existing test except the two added cases in scale-sweep; `npx vitest run packages/front` exit 0, 94 files, 6,862 passed (incl. `types-detached.test.ts`, the T-CHK-02 rollback tests, unchanged).
  - [x] byte-identical outputs: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (51 goldens byte-identical); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (138 corpus files byte-identical); digest: `packages/cli/test/verify.test.ts` passed (33 tests) in the full run.
  - [x] `pnpm check` (detached, worktree) exit 0, `run-check: all steps passed`; vitest 3 failed / 11,908 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests.
  - [x] `node scripts/check-plan.mjs` exit 0 (534 tasks valid; 2 stale-tracker warnings, expected on a branch).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok).
- Tree: 7de30c63d765ad2212cd09c145220f6013836fc2; base 5ab8c417 (the claim commit on main).
- Baseline-only: yes.
- Probes (mutations, all reverted): M1 undone delete not re-ordered → killed (deletion-order test); M2 rollback does not kill later marks → killed (interleaving test); M3 undo of a delete skips the index hook → killed (4 tests); M4 `namedRecordOf` second match returns the first instead of "ambiguous" → SURVIVED in type-map-checkpoint + types-detached (the ambiguity rule is the T-P2-09-F4 one, pinned elsewhere if at all; the front suite was not run under M4); copy-the-maps → killed (sweep); `namedRecordOf` back to a walk of every declaration → killed (10,000-literal case, 22.5 s); `plainObject` back to a walk of every declaration for the tag fields → SURVIVED (that walk alone is ~2e8 cheap steps at 10,000 literals, inside the budget).
- Regenerated artifacts: unchanged (goldens, corpus, digest).
- Flakes: none.
- Evidence: commits b2739467, 06bbd7a7 and f4cf276a on tsl/T-CHK-45-type-map-journal. `packages/front/src/lower/module.ts` needed no change: `containFailure` keeps calling `checkpointTypeMap`, which is now O(1).
- Deviations:
  1. A rollback to a checkpoint that an earlier rollback already undid (taken after the target, past its position) throws instead of re-establishing that later state, which the copy could do. No caller does this (the front suite and the full gate pass); the throw makes a misuse loud instead of silently wrong. Nested checkpoints and a rollback after a later checkpoint behave as the copy did (the Deliverable).
  2. Scope inside `touches`: besides the checkpoint and `plainObject`, `namedRecordOf` / `variantRecordOf` / `namedUnionOf` in `types.ts` walked every declaration (and built `new Set(ids.values())`) per mapped object type: the same N x M kind as the task's Why, and with it 20,000 interfaces + literals stayed quadratic after the journal. They read indexes now, with the matching rule unchanged (the signature selects candidates, the original check still decides).
  3. "the tag fields once per program" is an index kept in step with every write and undo of `decls` rather than computed once, because declarations are registered lazily and rolled back during lowering.
  4. The sweep's "20,000 interfaces" case uses distinct shapes (`a<i>`), since 20,000 same-shape interfaces are all candidates of one signature (handled by the early "ambiguous" exit).
- Open: none.
- Next: a reviewer may want a front-suite run under M4 to see whether anything pins the "two same-shape interfaces are ambiguous" rule.
