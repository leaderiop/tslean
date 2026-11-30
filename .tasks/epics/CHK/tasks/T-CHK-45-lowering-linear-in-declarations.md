---
id: T-CHK-45
title: "Lowering is linear in the number of declarations of a module: containFailure's whole-mapper checkpoint becomes a journal"
phase: CHK
lane: front
status: done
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

### 2026-11-30T09:40Z · wf12-rev-T-CHK-45 · review → in-progress (changes requested)
- Reviewed head 02dd6f8e (base 5ab8c417), from the task worktree, clean tree; `pnpm install --offline --frozen-lockfile` exit 0. Load during the runs: 9-28 (`/proc/loadavg`).
- Diff vs Deliverables / Out of scope / §7: every changed path is inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. The journal, the in-place rollback, the insertion-rank restore of an undone delete and the indexes read correct. Deviations 1-5 accepted: every caller of `checkpointTypeMap` (`containFailure`, `olderCauseOrNonFinite`, `withDetachedMapper`, the union `preRegistration` transactions, the `collectTypeDecls` retry loop) rolls back LIFO, so the dead-mark throw (1) is unreachable from them; 2-5 are within `touches` and justified.
- Acceptance re-run (reviewer):
  - `npx vitest run packages/front/test/scale-sweep.test.ts packages/front/test/type-map-checkpoint.test.ts packages/front/test/types-detached.test.ts` → exit 0, 50 passed; the two new sweep cases 5,211 ms and 7,641 ms.
  - `npx vitest run packages/front` → exit 0, 94 files, 6,862 passed.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (534 tasks valid, 2 stale-tracker warnings, expected on a branch).
  - Full `pnpm check` not run (not approving).
- Mutations (reviewer, all reverted):
  - copy the 4 maps and 3 sets in `checkpoint()` → both sweep cases FAIL (43,646 ms, 37,410 ms): killed.
  - dead marks stay alive → killed (interleaving test); undone delete not re-ordered → killed (deletion-order test); shape index not undone → killed; union tag index not undone → killed.
  - `namedRecordOf` second match returns the first (M4) → survives the front suite, killed by `gen-tsir-goldens --check` (apps__payment-service stale).
  - `variantRecordOf` without the rank tie-break (`if (found !== undefined && found.rank < rank) continue` removed: the last claimant wins) → SURVIVES the front suite (94 files), the goldens and the corpus. Throwaway probe (deleted): `type U = {kind:"a";x:number}|{kind:"b";y:number}`, `type V = {kind:"a";x:number}|{kind:"c";z:string}`, `const o: {kind:"a";x:number}` and a parameter of that type: on the branch both ref `t:index.ts#UA`; under the mutation both ref `t:index.ts#VA`. A silent change of the TSIR type, unpinned.
  - `#namedCount` never drops a name (count 0 kept) → SURVIVES the front suite (decl named, then unnamed while it stays in `decls`: reachable only in contrived orders).
  - `unreadable` as a plain `Set` (not journaled) → SURVIVES the front suite (same gap as the copy on main: nothing rolls back past a set-aside).
- Findings (to fix):
  - [ ] F1 (required): pin the first-claimant rule of `variantRecordOf` that the rank tie-break preserves. Add a test (e.g. in `type-map-checkpoint.test.ts` or a front lowering test) where two collected unions have a variant of the same tag and fields and an anonymous object / parameter of that shape maps to the variant record of the union declared FIRST (`...#UA`, not `...#VA`); ideally also the order case the index can get wrong, a union overwritten after a later one is registered (its `#unions` insertion order then differs from `decls` order). It must fail under the mutation "remove `if (found !== undefined && found.rank < rank) continue`".
  - [ ] F2 (optional): a test that kills the `#namedCount` mutation (a record that stays in `decls` while its last name is removed by `ids.delete` or a rollback is no longer matched by `namedRecordOf`), or a note in the handoff why it cannot occur.
- Observation (no change required): marks are never released after a successful `containFailure`, so the journal keeps every write since the first checkpoint for the life of the context (memory linear in writes, two closures per `mapObject` for `expanding`). Fine at the sweep sizes.
- Baseline-only: n/a (no full run).

### 2026-11-30T10:25Z · wf12-impl-T-CHK-45 · in-progress → review
- Did (review findings of wf12-rev-T-CHK-45; only `packages/front/test/type-map-checkpoint.test.ts` changed, inside `touches`; `fixture` takes an optional source):
  - [x] F1: new test "an object of a variant shape two collected unions share is the variant of the union declared first, whatever order the index holds". Source: `type U = {kind:"a";x:number}|{kind:"b";y:number}`, `type V = {kind:"a";x:number}|{kind:"c";z:string}`, `declare const o: {kind:"a";x:number}` and a parameter `p` of that type. After collection both map to `ref …#UA`. Then U is overwritten after V is registered (it keeps its place before V in `decls`, while `#unions` now holds it after V), and both still map to `#UA`. The same holds after a checkpoint, a further overwrite of U and a rollback, which re-index U.
  - [x] F2: new test "a record that stays in the table after a rollback removed its last name is no longer a named record". The record `Plain` is registered unnamed before a checkpoint. The collection names it (and overwrites it with the same record), so the anonymous `{ readonly n: number }` maps to `ref …#Plain`. After the rollback the record is still in `decls` without its name, and the same object no longer maps to `#Plain`.
- Mutations (all reverted; `git diff -- packages/front/src/types.ts` empty afterwards), run on `npx vitest run packages/front/test/type-map-checkpoint.test.ts`:
  - A (the reviewer's): `if (found !== undefined && found.rank < rank) continue` removed (the last claimant wins) → F1 test FAILS (1 failed / 5 passed): killed.
  - B: the rank check replaced by `if (found !== undefined) continue` (the first claimant in `#unions` order wins) → F1 test FAILS (it passes before the overwrite and fails after it: the index-order case): killed.
  - C: `#namedCount` never drops a name (`if (count === 0) delete` disabled, so the count stays 0) → F2 test FAILS: killed.
- Acceptance / cheap gates (load 12.6 17.4 22.0):
  - `npx vitest run packages/front/test/type-map-checkpoint.test.ts packages/front/test/types-detached.test.ts packages/front/test/scale-sweep.test.ts` → exit 0, 3 files, 52 passed.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (534 tasks valid, 2 stale-tracker warnings, expected on a branch).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical. The digest is unchanged because no source changed.
  - Full `pnpm check` not re-run: only a test file changed since the earlier full run, and §7 does not require one here. The reviewer runs it once on the final tree.
- Observation (journal marks never released after a successful `containFailure`, memory linear in writes): acknowledged and left as is, as the reviewer allowed. The sweep sizes stay within budget.
- Regenerated artifacts: unchanged. Flakes: none. Baseline-only: n/a (no full run).
- Open: none.

### 2026-11-30T10:05Z · wf12-rev-T-CHK-45 · review → done (approved)
- Re-reviewed head 747560f0 (fix of F1, F2), then rebased onto main f0209a5f (52 new commits incl. T-P0-64, clean rebase; main touched `packages/front/src/lower/expr.ts` and `adapters/effect.ts`, no conflict). Final tree: the rebased branch head. Tracker diff vs main: empty. Since the previous review only `packages/front/test/type-map-checkpoint.test.ts` (inside `touches`) and this task file changed; the fixture's optional `source` parameter is test-local.
- Findings: [x] F1 resolved (the new first-claimant test, incl. the overwrite-after-V order case and the checkpoint/rollback re-index). [x] F2 resolved (the record unnamed by a rollback is no longer a named record).
- Acceptance re-run (reviewer):
  - `npx vitest run packages/front/test/type-map-checkpoint.test.ts packages/front/test/types-detached.test.ts packages/front/test/scale-sweep.test.ts` (pre-rebase) → exit 0, 52 passed.
  - after rebase: `pnpm typecheck:packages` exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical; digest via `verify.test.ts` in the full run: passed.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` exit 0 (534 tasks valid, 2 stale-tracker warnings, expected on a branch).
- Mutations (reviewer, on `type-map-checkpoint.test.ts`, all reverted, `git status` clean afterwards):
  - A: `if (found !== undefined && found.rank < rank) continue` removed (last claimant wins) → F1 test FAILS: killed.
  - B: replaced by `if (found !== undefined) continue` (first in `#unions` index order wins) → F1 test FAILS: killed (the index-order case).
  - C: `#namedCount` never drops a zero count → F2 test FAILS: killed.
- R4: the task lists no regenerated artifact (byte-identity promised); goldens and corpus `--check` byte-identical after rebase, digest test green. Nothing regenerated.
- Full `pnpm check` (once, rebased tree, detached worktree): exit 1, 90 of 91 steps ok; vitest 5 failed / 11,969 passed. Failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus 2 in `tests/test-tree-purity.test.ts` (S04/S05 mutate->check path; mutation demo seam): the `fixtures/**` snapshot saw a transient `fixtures/.ts-lean-specs-<host>-<pid>-…/{specs.ts,tsconfig.json}` scratch directory that `packages/front/src/specs.ts` creates beside a fixture while another test file extracts in parallel (a cross-file race on the fixtures tree, unrelated to this diff; no such directory remains afterwards). Re-run alone per §11.10: `npx vitest run tests/test-tree-purity.test.ts` → 32 passed (load 6.81 12.70 15.74 before, 7.54 12.75 15.74 after). The new sweep cases in the full run: 9,188 ms and 13,084 ms.
- Baseline-only: no (3 baseline failures + 2 explained test-tree-purity race failures that pass alone).
- Observation kept from the earlier review (journal marks never released): accepted, no change required.
- Open: the test-tree-purity race with `specs.ts`'s transient fixtures/ scratch dirs may deserve its own task (not filed here).
