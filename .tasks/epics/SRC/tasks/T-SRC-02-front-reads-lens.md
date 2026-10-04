---
id: T-SRC-02
title: "Front ownership passes read the declaration lens: one primitive-kind set, one record and field lookup"
phase: SRC
lane: front
status: done
owner: claude-impl-src02
claimed_at: 2026-10-04T03:46Z
size: S
priority: normal
depends_on: [T-SRC-01, T-FLOW-01]
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/lower/call-flows.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C11.2, C11.3]
fulfils: []
relates: []
---

# T-SRC-02 — Front ownership passes read the declaration lens: one primitive-kind set, one record and field lookup

## Goal
The front end stops declaring its own primitive-kind sets and alias/record/field walkers. The four `PRIMITIVE_*` sets and the two duplicated lookup families (`exact.ts`'s `unaliased`/`recordOf`/`fieldValueType`, `call-flows.ts`'s `resolveDecl`/`recordsOf`/`fieldValue`) are replaced by `@ts-lean/tsir`'s declaration lens (T-SRC-01). The change is behaviour-preserving: TSIR goldens, the Lean corpus and the qadi census are byte-identical. The only admissible delta is an alias chain longer than 16 links that the old `depth > 16` cut-off gave up on; none is expected, and each one found is listed and explained.

## Why
- **C11.2:** the same eight-kind set is declared four times: `effects.ts:97` `PRIMITIVE_RESULT`, `local.ts:126` `PRIMITIVE_TYPES`, `exact.ts:211` `PRIMITIVE_KINDS` (plus its own `isPrimitiveType`, which goes through `option`), and `params.ts:279` `PRIMITIVE_TYPE_KINDS`. Adding a primitive kind means four edits, and forgetting one makes the analyses disagree about what "carries no reference" means.
- **C11.3:** `exact.ts` (`unaliased` 655, `recordOf` 440, `fieldValueType` 528) and `call-flows.ts` (`resolveDecl`/`fieldValue`/`recordsOf`, 204–224) are the same alias/record/field lookups with the same `depth > 16` give-up.
- D-09 SRC-01 (final id T-SRC-02, D-10 §12): "Migrates every front copy … Behaviour-preserving".
- It must land before T-FLOW-04 (which rewrites `exact.ts`) and T-CHK-02 (which rewrites `call-flows.ts`): D-10 §7.

## Findings addressed
- **C11.2:** closed. One `PRIMITIVE_KINDS`/`isPrimitiveType` (in `@ts-lean/tsir`) serves every front pass.
- **C11.3:** closed for the front copies. The `tsir/src/value.ts` and `translate/src/oracle.ts` copies named in C11.3 are replaced by T-VAL-03 and T-VAL-05 (C04.3).

## Decision
- **D-09 "SRC: Option X + Option T1":** `packages/tsir/src/decls.ts` is the one TSIR declaration lens for all packages.
- **D-10 §1:** T-SRC-01 created it; the front migration is this separate task.
- **D-10 §7:** the orders on `ownership/exact.ts`, `ownership/local.ts`, `ownership/params.ts`, `effects.ts` and `lower/call-flows.ts` place this task right after T-FLOW-01 (and before T-FLOW-04, T-SRC-03, T-CHK-02 and T-BLT-02).

## Read first
- `packages/tsir/src/decls.ts` (as T-SRC-01 left it): `PRIMITIVE_KINDS`, `isPrimitiveType(type, { throughOption })`, `unaliased`, `recordOf`, `recordsOf`, `fieldValueType`, `resolveDecl`, `DeclTable`.
- `packages/front/src/effects.ts:97` (`PRIMITIVE_RESULT`, used in `valueFlow`).
- `packages/front/src/ownership/local.ts:126-140` (`PRIMITIVE_TYPES`, `isPrimitiveExpr`).
- `packages/front/src/ownership/exact.ts`:
  - 211–219 (`PRIMITIVE_KINDS`, `isPrimitiveType`, which goes through `option`, hence `{ throughOption: true }`);
  - 440 `recordOf`, 528 `fieldValueType`, 655 `unaliased`;
  - every caller of the three.
- `packages/front/src/ownership/params.ts:279-290` (`PRIMITIVE_TYPE_KINDS`, `stringifiesWithoutUserCode`).
- `packages/front/src/lower/call-flows.ts:204-224` (`resolveDecl`, `fieldValue`, `recordsOf`) and their callers `suppliedElements` and `indexedValues`.
- Line numbers are on `main` @ 87316129. T-FLOW-01 moved `tsir-walk.ts` into `@ts-lean/tsir` first, so re-locate by name.

## Deliverables
- **`effects.ts`, `ownership/local.ts`, `ownership/params.ts`:** the local primitive set is deleted; each import is `PRIMITIVE_KINDS` or `isPrimitiveType` from `@ts-lean/tsir`.
- **`ownership/exact.ts`:** `PRIMITIVE_KINDS`, `isPrimitiveType`, `recordOf`, `fieldValueType` and `unaliased` are deleted. Callers use the lens: `isPrimitiveType(t, { throughOption: true })`, `recordOf(t, decls)`, `fieldValueType(f)`, `unaliased(t, decls)`.
- **`lower/call-flows.ts`:** `resolveDecl`, `fieldValue` and `recordsOf` are deleted. Callers use the lens: `recordsOf(t, decls)`, `fieldValueType(f)`.

## Interface
No new interface. The interface consumed is T-SRC-01's:
```ts
import { PRIMITIVE_KINDS, isPrimitiveType, unaliased, recordOf, recordsOf, fieldValueType, type DeclTable } from "@ts-lean/tsir"
```
The `decls` arguments stay what the callers pass today (`ReadonlyMap<string, TsirTypeDecl>`), which is a `DeclTable`.

## Instructions
1. **Record the baseline** from the claim point, before any edit. Use a baseline worktree of `main`:
   ```sh
   git worktree add ../tsl-T-SRC-02-base main && (cd ../tsl-T-SRC-02-base && pnpm install --offline --frozen-lockfile \
     && node scripts/tsl-census.mjs && cp .reports/tsl/census/qadi.json "$TMPDIR/T-SRC-02-census-base.json")
   ```
   The census needs the qadi checkout at `../qadi` (or `QADI_SRC`); record in the handoff which one was used.
2. **Replace the primitive sets.** For each of the four files:
   - delete the local set;
   - import from `@ts-lean/tsir`;
   - replace `SET.has(type.k)` by `PRIMITIVE_KINDS.has(type.k)`.
   
   `exact.ts#isPrimitiveType` becomes `isPrimitiveType(type, { throughOption: true })` at every call site: its local version goes through `option`. `params.ts#stringifiesWithoutUserCode` keeps its own option/array/tuple recursion and uses `PRIMITIVE_KINDS` for the leaf test.
3. **Replace the `exact.ts` lookups.** Delete `recordOf`, `fieldValueType` and `unaliased`, and call the lens. The local `recordOf` takes `(type | undefined, decls, depth)`; drop the third argument at every call site. Keep `nonRecordKind`, `typeKey`, `landing` and `slotType` (policy, not lookup), now calling the lens.
4. **Replace the `call-flows.ts` lookups.** Delete `resolveDecl`, `fieldValue` and `recordsOf`, and call `recordsOf`/`fieldValueType` from the lens. `isIndexKey`, `suppliedElements` and `indexedValues` stay.
5. **Prove byte-identity:**
   ```sh
   node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check
   node --experimental-strip-types scripts/gen-corpus-lean.mjs --check
   node scripts/tsl-census.mjs && cmp .reports/tsl/census/qadi.json "$TMPDIR/T-SRC-02-census-base.json"; git checkout -- .reports/tsl/census/qadi.json
   ```
   The census file is not in `touches`, so restore it. If any of the three differs, find the declaration.
   - **A >16-link alias chain the old cut-off gave up on:** list it in the handoff. The task then adds `fixtures/golden/tsir/**`, `lean/TsLeanCorpus/**` (if the corpus changes) and `packages/cli/test/golden/corpus.report.digest.json` to `touches` under PROTOCOL §6.3. They are regenerated artifacts (D-11): no ordering edge is needed, but run their generators and the digest claims comparison (D-11 R2/R3) and justify every change in the handoff.
   - **Anything else** is a bug in the migration: fix it.
6. Run the deletion checks and `pnpm check`, then hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** none. The lens is tested by T-SRC-01's `packages/tsir/test/decls.test.ts`.
- **Deleted:** none. No test targets the deleted private helpers.
- **Kept unchanged (regression guards), all green without edits:**
  - `packages/front/test/ownership-exact.test.ts`, `ownership-local.test.ts`, `ownership-params.test.ts`;
  - `effects-trust.test.ts`, `receiver-mutation.test.ts`;
  - the tsir walk guard T-FLOW-01 moved into `packages/tsir/test/`;
  - `translate/test/widening-flows.test.ts`;
  - the goldens and the corpus.

## Acceptance criteria
- [ ] One primitive-kind set in front: `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/front/src` → no file, and `rg -n "PRIMITIVE_(RESULT|TYPES|TYPE_KINDS)\b" packages/front/src` → no match. (The pattern is multiline because `local.ts`'s set spans lines.)
- [ ] The lookup copies are gone: `rg -nE '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|fieldValue|fieldValueType)\b' packages/front/src` → no match.
- [ ] Outputs are byte-identical:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "goldens byte-identical";
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "corpus files byte-identical";
  - the census `cmp` of Instruction 5 → exit 0, or each delta listed in the handoff as a >16-link alias chain.
- [ ] The analyses are unchanged: `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/ownership-local.test.ts packages/front/test/ownership-params.test.ts packages/front/test/effects-trust.test.ts packages/front/test/receiver-mutation.test.ts` → all pass, with no test file edited.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **`exact.ts`'s primitive test goes through `option`; the other three sets do not.** Passing `throughOption: true` everywhere, or nowhere, silently changes exactness or ownership. Keep each call site's reading.
- **The old `recordOf` returned `undefined` after 16 alias hops.** The lens resolves any chain, so a golden delta there is a *more precise* answer. Explain it; don't hide it.
- **Do not touch value-flow logic** (`valueFlow`, `contentsOf`, `isAllocation`, `flowExact`'s recursion). That is T-SRC-03, T-SRC-04 and T-FLOW-10.
- **Do not touch `call-flows.ts`'s `withScratch`/`scratchMap`** (T-CHK-02) or its checker calls (T-CHK-04).

## Out of scope
- `value-sources.ts`: T-SRC-03.
- The non-front copies (`tsir/value.ts`, `translate/oracle.ts`, drt, smt): T-VAL-03, T-VAL-04, T-VAL-05.
- `flowExact` on identity sources: T-FLOW-10.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T04:30Z · claude-impl-src02 · in-progress → review
- Did: `effects.ts`, `ownership/local.ts`, `ownership/params.ts` drop their local primitive sets and read `PRIMITIVE_KINDS`/`isPrimitiveType` from `@ts-lean/tsir` (`valueFlow` now calls `isPrimitiveType`, same eight kinds, no `option` step). `ownership/exact.ts` deletes `PRIMITIVE_KINDS`, `isPrimitiveType`, `recordOf`, `fieldValueType`, `unaliased`; call sites use the lens, with `isPrimitiveType(t, { throughOption: true })` at the three sites that went through `option` before; `recordOf` lost its unused depth argument. `lower/call-flows.ts` deletes `resolveDecl`, `fieldValue`, `recordsOf` and calls the lens's `recordsOf`/`fieldValueType`. 5 source files, +14/-80; no test file touched.
- Acceptance:
  - one primitive set: `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/front/src` → no file; `rg -n "PRIMITIVE_(RESULT|TYPES|TYPE_KINDS)\b" packages/front/src` → no match.
  - lookup copies gone: `rg -n -e '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|fieldValue|fieldValueType)\b' packages/front/src` → no match (exit 1).
  - `gen-tsir-goldens.mjs --check` → "48 goldens byte-identical"; `gen-corpus-lean.mjs --check` → "129 corpus files byte-identical".
  - census: baseline from a `main` worktree (@ a6e72b5d, qadi at `../qadi`) vs the branch, `cmp` → exit 0 (identical); `.reports/tsl/census/qadi.json` restored with `git checkout --`. No >16-link alias chain found, so no golden/corpus/digest delta and no `touches` addition.
  - the five regression files (`ownership-exact`, `ownership-local`, `ownership-params`, `effects-trust`, `receiver-mutation`) → 5 files, 2607 tests passed, none edited.
  - `pnpm check` in the worktree: every step before vitest green (STATIC_PRE, legacy chain, lake builds); the `pnpm check` chain stopped at vitest. Full `pnpm vitest run` under heavy machine load: 8 failures in 5 files. 3 are the known baseline `tests/differential/evaluate-decision.differential.test.ts` (`fiber.succeedWith is not a function`, `../qadi` has effect@4.0.0). The other 5 (`cli/cross-module-ref` x2, `translate/null-undef`, `translate/sourcemap`, `tests/tsl-census-e2e`) are load flakes: the 4 files re-run alone → 4 passed, 31 tests passed. Then every `scripts/check-steps/*` module outside the static band (49–82) run individually → all OK, bad: 0.
  - `node .tasks/tracker.mjs` → valid, one pre-existing warning (T-REF-01 / T-P2-34 overlap); its only error is "TRACKER.md is stale", which is the status flip: TRACKER is regenerated on `main` at merge (PROTOCOL §2), not on the branch.
- Evidence: commit cf01068f on `tsl/T-SRC-02-front-reads-lens`; logs under the session scratchpad (`src02-*.log`).
- Deviations: (1) the task's acceptance `rg -nE '…'` is invalid in ripgrep (`-E` takes an encoding); used `rg -n -e`. (2) `effects.ts#valueFlow` uses `isPrimitiveType(type)` rather than `PRIMITIVE_KINDS.has(type.k)`, because the lens set is typed over `TsirType["k"]`; the semantics are identical. (3) The claim command raced a long lock wait; the claim commit a6e72b5d carries `claimed_at: 2026-10-04T03:46Z`, which is the time the command started waiting for the lock.
- Open: none.
- Next: T-FLOW-04 (rewrites `exact.ts`) and T-CHK-02 (`call-flows.ts`) may now proceed from the lens; the reviewer should regenerate `.tasks/TRACKER.md` on `main` at merge.

### 2026-10-04T05:10Z · claude-review-src02 · review → done
- Verdict: approved. Behaviour preserved.
- Checked against `packages/tsir/src/decls.ts`: the lens `PRIMITIVE_KINDS` is the same eight kinds as all four deleted sets (num, bigint, str, bool, undef, null, void, lit). The three `isPrimitiveType` sites in `exact.ts` (`keysWithin`, `flowExact`, `nestedExact`) are the only old callers and all pass `{ throughOption: true }`, matching the old recursion through `option`. `effects.ts`, `local.ts`, `params.ts` read the non-option set, as before. `recordOf`/`recordsOf`/`resolveDecl`/`fieldValueType` are semantically identical to the deleted copies apart from the `depth > 16` cut-off (now any chain length) and alias cycles (old: gave up; new: unresolved, so `undefined`/`[]`). One theoretical difference: `unaliased` on an alias chain ending at an unknown id returned the dangling ref before and returns the original type now; only a dangling TSIR could show it, none exists in the corpus.
- Deviation judged: `rg -nE` is invalid in ripgrep; `rg -n -e` is the same pattern. The deletion checks also cover `effects.ts`, `local.ts` and `params.ts` (a broader sweep for `"bigint", "str"` and `"undef", "null", "void"` finds only `NIL_KINDS` in exact.ts, which is a different set). Accepted.
- Commands: `gen-tsir-goldens --check` → 48 goldens byte-identical; `gen-corpus-lean --check` → 129 corpus files byte-identical; census on `main`@a6e72b5d vs branch, qadi at `../qadi` → `cmp` exit 0; five regression files → 2607 passed; `pnpm check` (after rebase onto main, twice) → only the known 3 `evaluate-decision.differential` failures (4715 passed), no flakes in a clean run; `scripts/check-steps/49-82` run individually → all OK; deletion rg checks → no match.
- Merged ff-only after rebase onto current main.
