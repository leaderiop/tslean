---
id: T-P2-53
title: "`Array#toSorted` (comparator and comparator-less) lowers to the facade like `sort`; an imported alias element type reaches the comparator-less rows"
phase: P2
lane: translate
status: done
owner: wf43-impl-T-P2-53
claimed_at: 2026-12-11T10:46:13Z
size: S
priority: normal
depends_on: [T-P2-29]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/fixtures/array-to-sorted/**"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: [TSL-E3]
adrs: []
evidence: []
ccr: CCR-EL-292
---

# T-P2-53 — `Array#toSorted` through the facade

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-29 review (claude-reviewer-p229, 2026-09-30).

## Goal

`xs.toSorted()` and `xs.toSorted(cmp)` (ECMA-262 §23.1.3.34) lower to the same facade rows as `sort` (`sortDefaultStr`, `sortDefault`, `TsLean.Array.toSorted`). `toSorted` does not mutate its receiver, so no freshness condition applies (no TSL-E313). It also differs from `sort` in one row: holes are read as `undefined`, which is vacuous over the element types that are admitted.

## Why (measured on the T-P2-29 branch)

- `export const f = (xs: readonly number[]): number[] => xs.toSorted((a, b) => a - b)` in a fixture with `target: es2022` is refused TSL-E212, and there is no registry row `lib:es/Array#prototype.toSorted`. The Lean library already has an exact `TsLean.Array.toSorted` (T-P2-29 §7), so only the registry row and the translator row are missing.
- T-P2-29 admits a comparator-less sort only when the IR element type is literally `str`/`num`. A module-local `type S = string; S[]` is resolved (probe: `sortDefaultStr`), but the handoff reports that an alias the translator does not resolve (an imported alias) stays the opaque external. Measure that case, and resolve it or record why it cannot be resolved.

## Deliverables

- Registry row `lib:es/Array#prototype.toSorted` (and `ReadonlyArray`), with the same call-shape and element-type rules as `sort`: exactly 2 comparator parameters, no possibly-`undefined` elements, and comparator-less only over string/number. Translator rows by shape.
- A test like `packages/translate/test/array-sort.test.ts`: Node-computed `#guard` rows with the same failure justification (throws / frac / inconsistent), a `toSorted` on a parameter extracting (no TSL-E313), and the unmodelled shapes staying external. The test must be red on main.
- A probe for an imported alias element type: resolve it, or refuse it with a located reason.
- EL-COMP-014 §6.3 row, with a CCR.

## Handoff log

### 2026-12-11T11:15Z · wf43-impl-T-P2-53 · claimed → review
- Did:
  - Plan drift (the task predates the BLT epic): `packages/front/src/registry/es.ts` no longer exists; the registry is the built-in catalogue (`packages/tsir/src/builtins/es/array.ts`, call forms in `packages/tsir/src/builtins/forms.ts`) and the translator rows are `packages/translate/src/facade.ts` (keyed by `FormId`) plus the reference run `packages/translate/src/model-run.ts`. Touches amended per §6.3 to those files (none in any active task's touches; T-P2-92 had `translate/src/expr.ts` only as its mutation target, which this task no longer touches). Also measured on main: `toSorted` was no longer TSL-E212 but the opaque external `x:es/(Readonly)Array#prototype.toSorted` (a classified row without forms); a throwing comparator was refused TSL-E240.
  - `es/array.ts`: `toSorted` rows for `Array` and `ReadonlyArray` with forms `Array.toSorted:default`, `Array.toSorted:cmp` (ECMA-262 §23.1.3.34); facts unchanged (the catalogue's tables: fresh result, `unlessElementsPrimitive`, comparator flow at arg 0).
  - `forms.ts`: two new `FormId`s; `sort` and `toSorted` share `sortDefaultForm` / `sortComparatorForm` (same rules, member named in the reason); new exported `defaultSortKind(elem, types)`: `str` for a string or a string-carried enum declaration (string-literal union or string `enum`, T-BLT-36), `num` for a number, aliases followed through the resolver; literals, booleans, records, options, unknown refs stay unmodelled.
  - `facade.ts`: `defaultSortRow` (both default forms) emits `sortDefaultStr` / `sortDefault` by `defaultSortKind` with the call's `types` (one rule with the form); `Array.toSorted:cmp` → `TsLean.Array.toSorted` receiver last.
  - `model-run.ts`: the `toSorted` forms answer like `sort`'s (merge sort not unfolded by Lean's evaluator; comparator sort of ≤ 1 element answers), the member named in the reason.
  - Imported alias probe (deliverable 3): an imported `type Name = string` is erased by the checker (TSIR `str`), so `sort()`/`toSorted()` over `Name[]` were already/now `sortDefaultStr` (no work needed). The case that stayed external was a string-literal union or a string `enum` (local or imported: TSIR `ref` to an enum declaration): resolved through the declarations, now `sortDefaultStr` (checked against Node).
  - Tests: new `packages/translate/test/array-to-sorted.test.ts` (Node-computed `#guard` rows with the throws/frac/inconsistent justification; parameter receivers extract, no TSL-E313; unmodelled shapes stay external; side-effecting comparators TSL-E302/E313; imported string enum in its own module because `erasableSyntaxOnly` rejects `enum` in modules the test imports; the reference run of a constant), fixtures `packages/translate/test/fixtures/array-to-sorted/**`, classified in `SPAWNING_TESTS` (membership-only, §8); `builtins-forms.test.ts` (toSorted forms, `defaultSortKind`); `builtins-flow-facts.test.ts` expected table gains `ReadonlyArray#toSorted: [0]`; `catalogue.golden.json` regenerated with `TSL_UPDATE_CATALOGUE_GOLDEN=1` (diff: the two toSorted rows gain forms and clause §23.1.3.34, a new `ReadonlyArray#toSorted` row with the same facts the conservative probe answered before, that probe entry removed; no fact changes).
  - Spec: EL-COMP-014 rev 1.11 (§6.3 FormId table and `toSorted` row, `sort` row's element rule, §8), `spec/README.md` rev 1.292, CCR-EL-292.
  - Plan commit on main 5224d14f: T-BLT-EXIT depends_on gains T-P2-53 (V10: its touches `packages/tsir/test/fixtures/mutation-catalogue/**` overlap this task's golden; same as the T-P6-18 precedent 9a376e2d).
- Deliverables:
  - [x] registry rows (`Array` + `ReadonlyArray`) with sort's rules, translator rows by shape → `npx vitest run packages/tsir/test/builtins-forms.test.ts` exit 0, 26 passed; array-to-sorted.test.ts below.
  - [x] Node-computed test, red on main → `npx vitest run packages/translate/test/array-to-sorted.test.ts` exit 0, 5 passed; with `packages/tsir/src` and `packages/translate/src` reverted to main: exit 1 (`lowers every modelled shape…` fails: `toSortedThrowing` refused TSL-E240 and every call is the external).
  - [x] imported-alias probe → resolved (see Did); rows `toSortedNames`, `toSortedKeys`, `sortKeys`, `toSortedColors`, `sortColors`, `toSortedLocal` match Node in Lean.
  - [x] EL-COMP-014 §6.3 row with CCR-EL-292 → `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (5 registries, 261 links, 288 registered/288 cited).
  - [x] `pnpm check` exits 0 → train wf43-train-10 full gate on a5631dcd: exit 0, baseline-only (deferred to §9 step 5 by the implementer).
- Acceptance (cheap gates and pre-review gate, on the rebased tree):
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok)
  - `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (2 warnings: stale trackers, by design on a branch)
  - `npx vitest run packages/tsir` → exit 0, 31 files, 1941 passed
  - `npx vitest run packages/translate` → exit 0, 163 files, 3117 passed
  - `npx vitest run packages/front` → exit 0, 124 files, 7790 passed (not touched; run because lowering outcomes change)
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/array-to-sorted.test.ts` → exit 0, 11 passed (SPAWNING_TESTS rule (d))
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → all exit 0, one at a time: 12-fixture-types, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 83-builtin-ids, 88-census-generality-fresh
  - `npx vitest run packages/translate/test/mutation-expr-s10.test.ts` (new on main since the base) → exit 0, 10 passed
- Tree: 8a85b861 (code HEAD before this handoff commit); base main e8f217a6.
- Baseline-only: n/a (no full check run by the implementer, §7).
- Probes (implementer mutations, each reverted; script-driven, killing test(s)):
  - M1 default form accepts any element kind → builtins-forms (sort comparator-less), array-to-sorted (shapes stay external)
  - M2 `defaultSortKind` drops the enum branch → array-to-sorted (Lean rows), builtins-forms (resolver test)
  - M3 `defaultSortKind` reads the element unresolved → builtins-forms (alias)
  - M4 enum branch on `enumerates !== false` → builtins-forms (`defaultSortKind(enumRef, identity)` undefined)
  - M5 no `toSorted` row → builtins-forms, array-to-sorted
  - M6 `Array` owner only (no `ReadonlyArray` row) → builtins-forms, builtins-flow-facts, array-to-sorted
  - M7 facade string kind emits `sortDefault` → array-to-sorted
  - M8 facade kind read without the declarations → array-to-sorted (enum rows refuse)
  - M9 `Array.toSorted:cmp` emits `TsLean.Array.sort` (semantically equal in Lean; the emitted name is pinned) → array-to-sorted
  - M10 reference run: comparator toSorted of ≤ 1 element fails → array-to-sorted (reference run)
  - M11 reference run reason names `sort` for `toSorted()` → array-to-sorted (reference run)
  - M12 comparator form without the may-be-undefined guard → builtins-forms, array-to-sorted (`toSortedOptional` external)
  - M13 comparator form accepts any arity → builtins-forms, array-to-sorted (`toSortedOneParam` external)
  - M14 default form without the may-be-undefined guard → mutation-forms.test.ts (reason text; otherwise equivalent: `defaultSortKind` of an option or of a ref resolving to one is already `undefined`)
  - survivors: none
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, generality census: steps 72/74/88 green; no corpus fixture calls `toSorted` or sorts an enum array). `catalogue.golden.json` is a test golden, regenerated as above.
- Flakes: none (load 4.7–10.4 during the runs).
- Evidence: this branch; test `packages/translate/test/array-to-sorted.test.ts`.
- Deviations:
  1. Touches rewritten (§6.3) to the post-BLT homes of the registry and translator rows; justification above. Reviewer: accept or bounce.
  2. The comparator-less element rule is widened beyond literal `str`/`num` to string-carried enum declarations (string-literal unions, string enums), for `sort` as well as `toSorted`: this is the "aliases the IR does not resolve" case the T-P2-29 handoff left open, measured and checked against Node; number/boolean literal types stay excluded (the pinned `mutation-forms.test.ts` row `sort(arr(lit(1)))` is unchanged).
  3. No `fixtures/README.md` provenance row: package-test fixtures (`packages/*/test/fixtures/**`) have none (array-sort has none either).
- Open: none.
- Next: reviewer re-runs the deliverable commands; §9 step 5 / train full gate ticks the `pnpm check` line.

### 2026-12-11T11:26Z · wf43-rev-T-P2-53 · review → review (approved (train))
- Verdict: approved (train). Merge train §9.1 named by this wave; not a solo exception (no §7 (a)/(b) diff: `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry; not an exit task; `normal` priority).
- Step 1 (diff): against Deliverables, Pitfalls and §7. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Every changed path is in touches (plus the `SPAWNING_TESTS` membership hunk, §8). `toSorted` rows on `Array` and `ReadonlyArray` with sort's element and comparator rules; `TsLean.Array.toSorted` is the exact Lean row (`sort` is defined as `toSorted`, lean/TsLean/Array.lean:547-563). `enumerates` is true only for TSIR `enum` declarations, which the front creates only for string-literal unions and string-only `enum`s (packages/front/src/types.ts:1714-1733, 2885-2901; numeric/mixed enums are refused), so mapping them to `sortDefaultStr` is sound; the Lean carrier holds the enum VALUES (the `Color` rows check "Green" < "blue" < "red" against Node).
  - Deviation 1 (touches rewritten to the post-BLT homes, §6.3): accepted; `packages/front/src/registry/es.ts` no longer exists (registry dir holds effect.ts only), and the new touches are disjoint from the active tasks T-P2-97/98/99.
  - Deviation 2 (comparator-less rule widened to string-carried enum declarations, `sort` too): accepted; this is deliverable 3's "resolve it" for the case that actually stayed external, Node-checked, and refs without declarations stay unmodelled (builtins-forms resolver test).
  - Deviation 3 (plan commit 5224d14f: T-BLT-EXIT depends_on += T-P2-53, V10): accepted; matches the T-P6-18 precedent; check-plan exits 0.
  - Deviation 4 (no fixtures/README.md row): accepted; no `packages/translate/test/fixtures/**` has a row (0 matches), array-sort included.
  - Deviation 5 (no Acceptance section; deliverables ticked): accepted.
  - Nit (non-blocking): EL-COMP-014 §6.3 "Everything else" for `sort`/`toSorted` lists number/boolean literal types but not a single string-literal element type (`lit`), which `defaultSortKind` also leaves external (conservative, tested: `defaultSortKind({k:"lit",value:"a"})` undefined).
- Step 2 (acceptance, re-run on the branch rebased onto main a9e027a0, head 1b1a90e1 before this entry):
  - `npx vitest run packages/translate/test/array-to-sorted.test.ts packages/tsir/test/builtins-forms.test.ts packages/tsir/test/builtins-flow-facts.test.ts tests/vitest-projects.test.ts` → exit 0, 4 files, 70 passed
  - red on main: `packages/tsir/src` + `packages/translate/src` checked out from main → array-to-sorted.test.ts 3 failed / 2 passed (both Lean tests and the reference-run test); restored
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (288 registered, 288 cited)
- Step 3 (reviewer mutations, independent; each applied, tests array-to-sorted + builtins-forms + mutation-forms + array-sort, restored):
  - R1 `defaultSortKind` enum → "num" → KILLED (array-to-sorted Lean rows, enum test; builtins-forms resolver test)
  - R2 enum branch on `declares` instead of `enumerates` (records/unions as strings) → KILLED (array-to-sorted shapes stay external)
  - R3 facade `sortDefault` emitted non-monadic → KILLED (array-sort, array-to-sorted)
  - R4 `toSorted` row without the default form → KILLED (array-to-sorted, builtins-forms)
  - R5 model-run comparator `toSorted` answers only empty lists (`< 1`) → KILLED (array-to-sorted reference run)
  - R6 `toSorted` row lists `Array.sort:default` instead of its own default form → KILLED (array-to-sorted, builtins-forms incl. unreachable-form check)
  - R7 (test) enum expected values reversed → KILLED (the Lean guards are really evaluated)
  - R8 (test) faulty comparator rows expected to answer → KILLED
  - survivors: none
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (2 warnings: stale trackers, by design on a branch).
- Step 5 (pre-merge gate, rebased tree, load 1.1–6.0):
  - `npx vitest run packages/tsir` → exit 0, 31 files, 1941 passed
  - `npx vitest run packages/translate` → exit 0, 164 files, 3127 passed
  - `npx vitest run packages/front` → exit 0, 124 files, 7790 passed (not touched; lowering outcomes change)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → all exit 0: 12-fixture-types, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 83-builtin-ids, 88-census-generality-fresh
  - R4: the task lists no D-11 regenerated artifact (the catalogue golden is a test golden, checked by the tsir suite); steps 72/74/88 green → TSIR goldens, Lean corpus and generality census unchanged, so the digest inputs are unchanged; nothing regenerated.
- Full gate: not run by the reviewer (merge train §9.1); the `pnpm check` deliverable line is ticked by the train.
- Baseline-only: n/a (no full check run).
- Flakes: none.
train: ready

### 2026-12-11T12:55Z · wf43-train-10 · review → done
- full gate: train wf43-train-10, `pnpm check` on the stack top a5631dcd (main a9e027a0 + T-P2-53, no rebase needed) → exit 0, "run-check: all steps passed"; vitest 3 failed | 15347 passed (15350), the only failures the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; baseline-only: yes. Load 4.7 at start, up to ~21.7 during the run.
- R4: no D-11 regenerated artifact listed by the carried task; nothing regenerated.
- Main did not move during the gate (a9e027a0).
