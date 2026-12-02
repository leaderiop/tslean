---
id: T-P6-38
title: "Merged and redeclared module declarations give several outcome rows with one id; then assert outcome ids unique program-wide"
phase: P6
lane: front
status: done
owner: wf34-impl-T-P6-38
claimed_at: 2026-12-02T01:41:40Z
size: M
priority: normal
depends_on: [T-P6-36]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/merged-declaration-outcome.test.ts"
  - "packages/front/test/fixtures/merged-declaration-outcome/**"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-38 — one outcome row per declaration id, asserted program-wide

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-36's implementer (wf31, 2026-12-01), instruction 3 of T-P6-36; filed per PROTOCOL §6 step 5.

## Goal

No two outcome rows of one program share a `DeclId`, for every input TypeScript accepts, and extraction checks it (an internal error otherwise). T-P6-36 removed the `v:<rel>#anonymous` collision of destructuring declarations; this task removes the remaining sources and lands the program-wide assertion T-P6-36 instruction 3 asked for.

## Why

`lowerModuleDeclarations` (`packages/front/src/lower/module.ts`) emits one outcome row per top-level statement (per declarator for a variable statement). TypeScript merges several statements into one declaration, so legal code gives several rows with one id. Probe on `main` 7aa4413e (extractProgram on a one-file project):

```ts
var v = 1; var v = 2                         // v:<rel>#v  refused TSL-E231, twice
export interface I { p: number }
export interface I { q: number }             // t:<rel>#I  typeOnly, twice
export enum E { A = 0 }
export enum E { B = 1 }                      // t:<rel>#E  refused TSL-E114, twice
export function f(n: number): number { return n }
export namespace f { export const k = 1 }    // v:<rel>#f  extracted AND refused TSL-E242
```

The last case is the worst: one id is both `extracted` and `refused`, and `closeOverRefusedDependencies` / `refuseAfterLowering` (`outcomes.findIndex((o) => o.decl === …)`) act on whichever row comes first. A program-wide internal-error assertion today would fire on all four (valid TypeScript), which is why T-P6-36 did not land it.

## Read first

- `packages/front/src/lower/module.ts`: `lowerModuleDeclarations`, `lowerTopLevel`, `lowerAmbient`, `lowerTypeOnly`, `closeOverRefusedDependencies`, `refuseAfterLowering`.
- `packages/front/src/extract.ts` `assertUniqueDeclIds` (T-P6-35: TSIR declaration ids; reuse its shape).
- T-P6-36 (handoff log): the destructuring id `v:<rel>#{a,b}@<line>:<column>`.

## Instructions

1. Test first: a fixture with each case above (var redeclaration, interface merging, enum merging, function + namespace, class + interface); assert one outcome row per id and the status a merged declaration should have (decide and document: e.g. refused if any part is refused, the union of codes, the span of the first statement).
2. Coalesce the rows of one merged declaration into one row in `lowerModuleDeclarations` (or refuse the merge, with a located diagnostic, where the model cannot represent it). Keep the TSIR consistent with the row (an `extracted` row's declaration is in the program; a `refused` one is not).
3. Add the program-wide check that outcome ids are unique (internal error otherwise), at the end of extraction, before any pass keys a table by id.
4. Regenerate the census files (`.reports/tsl/census/qadi.json`, the generality census) if a count moves, with the reason; amend touches per §6.3.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/merged-declaration-outcome.test.ts` → exit 0, and fails on main
- [x] the uniqueness check is mutation-killed (removing it fails a test)
- [x] `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, check-steps 71-census-freshness and 88 → pass
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Lowering namespaces, enums or destructuring (their own tasks).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf31-impl-T-P6-36 · created
- From T-P6-36 instruction 3: the program-wide outcome-id assertion is not safe to land until merged declarations give one row (probe above).

### 2026-12-02T03:10Z · wf34-impl-T-P6-38 · in-progress → review
- Did: `packages/front/src/lower/module.ts`. (1) `oneRowPerDeclaration` (called in `buildProgram` per module, AFTER `surfaceTypeRefusals`, which finds a row by its statement's exact span) gives one row per id. **Decided rule:** the status is the strongest part's (`refused` > `extracted` > `typeOnly` > `reexport`: refused when any part is refused); the codes are the union of the parts' codes (in order, each once); the span is the first part's (start, line, column) with `end` = the last part's end, so every part's diagnostic lies inside the row (the census's `ownerOf` attribution) and `module-init.ts` (which finds a statement's rows by its start) still finds the row at the first part. (2) The TSIR follows the row: a function/constant whose row is refused leaves its module with the externals only it used, and `closeOverRefusedDependencies` then refuses its users TSL-E217 (`export function f` + `export namespace f`: `v:#f` refused TSL-E242, not in the program, `useF` refused TSL-E217). (3) `assertUniqueOutcomeIds(outcomes)` (exported, internal error `the outcome id <id> names two rows (T-P6-38)`) runs once in `buildProgram` after every module is lowered and before `closeOverRefusedDependencies` (the first pass that finds a row by id); `extract.ts`'s `annotate` passes (`refuseAfterLowering`, the census, reports) all run after it. (4) **Deviation (local, keeps the Goal):** a re-export row (`export { a }`, `export * from`, `export default name`) is now named by its position, `v:<rel>#reexport@<line>:<column>`, instead of coalescing. Reason: every re-export of a module shared `v:<rel>#reexport`, which is also the id of a legal declaration named `reexport` (`export const reexport = 1; export { reexport as r }`); coalescing would have merged a declaration with re-exports, and it would have removed 105 rows from the generality census denominator (636 → 531, TSL-C3 4.09 % → 4.90 %, probed and reverted) — a measurement change near the H-15 hard gate that this task should not make. With positional ids no census count moves. Two module-level statements on one line (`v:<rel>#top-level@<line>`) are coalesced (one refused row per line; the id format is pinned by `packages/translate/test/module-statements.test.ts`, outside touches).
- Decision for class + interface (`export class C { x = 1 }` + `export interface C { y: number }`): the row `t:#C` is refused TSL-E121 (the class part). The type collection still maps the merged instance type `t:#C` (the interface's record) as a type of the program, as it maps any refused class's instance type (structurally); the row is about the declaration, the type about the values that have it. Documented on `oneRowPerDeclaration`.
- Fixture: `packages/front/test/fixtures/merged-declaration-outcome/` (`input.ts`: var twice, interface ×2, enum ×2, function+namespace, class+interface, namespace ×2 (values), namespace ×2 (types), two re-exports, two statements on one line, interface ×2 with an index signature (type-collection refusal at each part); `reexport.ts`: a constant named `reexport` beside two re-exports; `external.ts`: a merged function that alone calls `Math.hypot`). Touches amended (§6.3): `fixtures/README.md` (append-only provenance row).
- Acceptance:
  - `npx vitest run packages/front/test/merged-declaration-outcome.test.ts` → exit 0, 11 passed; on main (commit 357911bc, test before the implementation) → 8 failed / 1 passed (9 tests then).
  - uniqueness check mutation-killed: M1 (throw removed) → killed by "two rows with one id are an internal error naming the id"; M2 (call removed from `buildProgram`) → killed by "buildProgram runs the check … before any pass keys a table by id" (a source pin: no input reaches the throw now that the lowering gives one row per id, so the call cannot be killed by a fixture).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical.
  - check-step 71-census-freshness → exit 0 (qadi.json fresh, 49/986, qadi @ a3ac039a); check-step 88-census-generality-fresh → exit 0 (TSL-C3 26/636, 4.09 %, unchanged). No census file regenerated (instruction 4: no count moved).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, schema.ts or vitest.config change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (603 valid, warnings: stale trackers on the branch by design and the 3 pre-existing spec/README.md overlaps); generators `--check` as above.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 111 files, 7372 tests passed (load ~26-33). Check-steps one module at a time: 71-census-freshness 0, 88-census-generality-fresh 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0. 75/76 not run: the Lean corpus and proofs are byte-identical (74), so their input does not change.
- Implementer mutations (each → killing test in merged-declaration-outcome.test.ts): M1 throw removed → "two rows with one id are an internal error"; M2 call removed → "buildProgram runs the check …"; M3 no coalescing → "no two outcome rows of the program share an id" (+5); M4 rank `extracted` before `refused` → "a merged declaration has one row …", "the TSIR follows the row …"; M5 span end = first part's → "a merged row spans its parts …"; M6 refused values kept in the TSIR → "the TSIR follows the row …", "a refused merged function takes the external …"; M7 externals not pruned → "a refused merged function takes the external only it calls out of its module"; M8 re-export id without position → "a re-export is named by its position …"; M9 codes of the first part only → "a merged declaration has one row …"; M10 coalescing before `surfaceTypeRefusals` → "a merged declaration has one row …" (J stays typeOnly), "a merged row spans its parts …". 10/10 killed, no survivors.
- `git diff --stat main...HEAD`: 8 files, all inside touches (task file, fixtures/README.md, module.ts, the test and its fixture); no tracker edits on the branch.
- Open: `scripts/tsl-census-e2e.mjs` line ~103 has a comment saying re-exports share the id `v:<m>#reexport` (now false; outside touches, comment only), and `.reports/tsl/census/qadi-e2e.json` (not gated, regenerated only by `tsl-census.mjs --e2e`) carries old `#reexport` ids until its next regeneration. Neither is a gate.

### 2026-12-02T03:40Z · wf34-rev-T-P6-38 · review → review (approved (train))
- Verdict: **approved (train)**. Rebased onto `main` f8d623af (plan-only commit, T-P6-08 task file; no overlap with this task's touches); branch head after rebase carries this entry. Status stays `review`; the merge train runs the full gate (§9.1).
- §9.1 diff review: `git diff --stat main...HEAD` → 8 files, all inside touches (module.ts, the test, its fixture, `fixtures/README.md` (append-only, §6.3 amendment accepted), the task file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables 1-3 present; instruction 4 not triggered (no count moved, reproduced by check-step 88 and 71 below). Out of scope respected (no namespace/enum/destructuring lowering).
- Deviations judged: (1) positional re-export ids `v:<rel>#reexport@<line>:<column>`: accepted. Re-exports are not one declaration, so coalescing them would not follow instruction 2; reviewer probe on `main` reproduces the collision `v:<rel>#reexport` between `export const reexport = 3` (extracted) and `export {}` (reexport), which the branch separates; census counts unchanged (check-step 88 passes against the committed census). The only other consumers of the old id are the comment at `scripts/tsl-census-e2e.mjs:103` and the ungated `.reports/tsl/census/qadi-e2e.json` (outside touches, not gates; left for its next regeneration, as the implementer recorded). `packages/translate/test/module-statements.test.ts` (pins `top-level@<line>`) → 8 passed. (2) `fixtures/README.md` amendment: accepted (append-only). (3) source pin for the call site: accepted; no reachable input produces a duplicate now, and the unit test kills the throw's removal. (4) class + interface: the row `t:#C` is refused TSL-E121 while the merged record `t:#C` (fields x and y, reviewer probe) stays a program type; on `main` the same type was present with BOTH a refused and a typeOnly row, so the branch removes the contradiction and keeps the type for `useC`'s signature. Accepted as the documented decision on `oneRowPerDeclaration`.
- Acceptance re-run (reviewer, clean branch):
  - `npx vitest run packages/front/test/merged-declaration-outcome.test.ts` → exit 0, 11 passed; with `main`'s module.ts swapped in → 10 failed / 1 passed (fails on main). [x]
  - uniqueness check mutation-killed: confirmed via the unit test and the source pin (see probes). [x]
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical; check-step 71-census-freshness → exit 0 (qadi.json fresh, 49/986); 88-census-generality-fresh → exit 0. [x]
  - `pnpm check` exits 0: not run by the reviewer (merge train, §9 step 5 / §9.1); ticked by the train's full gate.
- Reviewer probes (independent, at extractProgram, branch vs `main`): function overloads (one row, unchanged), `declare global` in two files and twice in one file (per-module ids; the in-file pair now coalesces), `declare module "./a.ts"` in two files (distinct ids), `declare function d` + `declare namespace d` (v:/t: ids, no collision), class + namespace (t: refused, v: refused), function + type-only namespace / + interface (v: extracted, t: typeOnly, function kept), enum + namespace. No internal error thrown on any valid input probed.
- Reviewer mutations (module.ts unless noted): R1 STATUS_RANK `typeOnly` before `extracted` → survived, equivalent: no id can hold both an `extracted` and a `typeOnly` part (v: typeOnly rows come only from `const` declarators, which cannot merge; namespaces/interfaces/types give t: ids; re-exports are positional). R2 merged span starts at the last part → killed by "a merged row spans its parts". R4 constants of refused rows not pruned → survived, equivalent on valid TS: a lowered constant comes from a `const`/`let` declarator, which TypeScript does not let merge (the only redeclarable `var` is refused TSL-E231 per part, reviewer probe `var u = 1; var u = 2` → one refused row, no constant). R6 codes not deduplicated → killed by "a merged declaration has one row …" and "two module-level statements on one line …". R8 re-export id without column → killed by "a re-export is named by its position …".
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (ok); `node scripts/check-plan.mjs` → 0 (603 valid; warnings: stale trackers on branch by design, pre-existing T-P3-10/T-P6-08 overlap); generators `--check` as above.
- Pre-merge gate (rebased tree): `npx vitest run packages/front` → exit 0, 111 files, 7372 passed (load 19). Check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0 (348 assumptions, 0 undeclared), 74-corpus-lean 0, 88-census-generality-fresh 0. R4 (regenerated artifacts): the task lists none; goldens/corpus `--check` byte-identical, digest inputs unchanged.
- baseline-only: n/a (no full gate run by the reviewer; the train records it).
- Note (non-blocking): the stale comment at `scripts/tsl-census-e2e.mjs:103` ("they share the id `v:<m>#reexport`") is now false; worth fixing in the next task that touches that script.
train: ready

### 2026-12-02T04:20Z · wf34-train-1 · review → in-progress (changes requested, merge train wf34-train-1)
- Train wf34-train-1 (§9.1) carried T-P6-38, T-P3-10, stacked by cherry-pick on `main` f9c7ed59 (this branch applied cleanly; stack top 25d16321). One full gate: `pnpm check` → exit 1. Failures: the 3 known `evaluate-decision.differential` tests (baseline) and **1 unexpected**: `packages/tsir/test/spread-calls.test.ts > no input-sized array is spread into a call in a package source (T-CHK-16, C09.14) > every call that still spreads an array is listed as bounded, and every listed call still exists` → `unlisted` = `["packages/front/src/lower/module.ts:383: Math.max(...spans.map((s) => s.end))"]`. Every other step of the gate was ok.
- Bisect (targeted, `npx vitest run packages/tsir/test/spread-calls.test.ts`): `main` f9c7ed59 → 9 passed; prefix main + T-P6-38 (c5817053) → 1 failed / 8 passed (the same assertion). Deterministic, not a load flake; the guard predates this branch's base (T-CHK-16, 49e22c0d). The pre-review and pre-merge gates ran `packages/front` only; this guard lives in `packages/tsir`.
- **Findings (checklist):**
  - [x] `oneRowPerDeclaration` (`packages/front/src/lower/module.ts`, merged span end) spreads an input-sized array into `Math.max`. Use the bounded-stack helper `maxOf` from `@ts-lean/tsir` (`packages/tsir/src/bulk.ts`, same Math.max semantics) or a loop, not a spread and not a new `BOUNDED` entry (the parts of one merged declaration are input-sized). Keep the mutation "M5 span end = first part's" killed.
  - [x] Re-run `npx vitest run packages/tsir/test/spread-calls.test.ts` and the pre-review gate (`npx vitest run packages/front`), then hand back for review; the branch then reboards a train.
- full gate: train wf34-train-1, `pnpm check` exit 1 (1 unexpected failure above + 3 known baseline). baseline-only: no.

### 2026-12-02T04:58Z · wf34-impl-T-P6-38 · in-progress → review
- Did: train finding fixed. `oneRowPerDeclaration` (`packages/front/src/lower/module.ts:383`) now computes the merged span end with `maxOf(spans.map((s) => s.end))` from `@ts-lean/tsir` (`packages/tsir/src/bulk.ts`, same `Math.max` semantics, bounded stack); no spread, no new `BOUNDED` entry. Import added to the existing `@ts-lean/tsir` import. No touches change.
- Finding-specific:
  - `npx vitest run packages/tsir/test/spread-calls.test.ts packages/front/test/merged-declaration-outcome.test.ts` → exit 0, 2 files, 20 passed.
  - Mutation: restore `Math.max(...spans.map((s) => s.end))` → killed by `spread-calls.test.ts` "every call that still spreads an array is listed as bounded …" (1 failed / 8 passed, `unlisted` = module.ts:383). M5 re-run on the new code (span end = `first.end`) → killed by "a merged row spans its parts: it starts at the first, ends at the last, …" (1 failed / 10 passed).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 111 files, 7372 passed (load ~21); `npx vitest run packages/tsir` (the guard's package, not touched) → exit 0, 29 files, 1887 passed. Check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`, load ~8-16): 71-census-freshness 0, 88-census-generality-fresh 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; `node scripts/check-plan.mjs` → exit 0, 603 tasks valid (tracker-stale warnings only, by design on a branch); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- `pnpm check` exits 0: deferred to §9 step 5 (train).
- Open: none. The branch can reboard a train after review.

### 2026-12-02T05:30Z · wf34-rev-T-P6-38 · review → review (approved (train))
- Verdict: **approved (train)** (re-review after merge train wf34-train-1 changes requested). Rebased onto `main` f9c7ed59 (new commits: T-OUT-EXIT, T-P2-70, plan filings; none touches `packages/front`, `packages/tsir` or this task's touches; rebase clean). Status stays `review`.
- §9 step 1 (new diff e159aa3d): `oneRowPerDeclaration` merged span end is `maxOf(spans.map((s) => s.end))` from `@ts-lean/tsir` (`bulk.ts`: a loop over `Math.max`, `-Infinity` when empty; never empty here since `first` is defined); no spread, no new `BOUNDED` entry, no touches change. Whole-branch diff: `git diff --stat main...HEAD` → 8 files, all inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No other call spread in the added lines of `packages/front/src` (only an object spread). Deviations: none claimed for this round.
- Finding-specific: `npx vitest run packages/tsir/test/spread-calls.test.ts packages/front/test/merged-declaration-outcome.test.ts` → exit 0, 20 passed. Both train findings verified closed.
- Acceptance re-run (rebased tree): merged-declaration-outcome.test.ts → 11 passed [x]; uniqueness check mutation-killed: throw disabled → killed by "two rows with one id are an internal error naming the id"; call removed from `buildProgram` → killed by "buildProgram runs the check …" [x]; `gen-tsir-goldens.mjs --check` → 51 byte-identical, `gen-corpus-lean.mjs --check` → 138 byte-identical, check-steps 71-census-freshness and 88-census-generality-fresh → 0 [x]; `pnpm check` exits 0 → for the merge train (§9.1).
- Reviewer mutations (independent): restore `Math.max(...spans.map(...))` → killed by spread-calls.test.ts "every call that still spreads an array is listed as bounded …" (1 failed / 8); `maxOf` → `minOf` → killed by "a merged row spans its parts …" (1 failed / 10); end = last span's end (`spans[spans.length - 1]!.end`) → survived, equivalent: a module's rows are emitted in source order, so the last part's end is the maximum on every reachable input.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (605 valid; warnings: stale tracker on branch by design, pre-existing T-P3-10/T-P6-08 overlap); generators `--check` as above.
- Pre-merge gate (rebased tree, load 17-22 after waiting out a 38 peak): `npx vitest run packages/front` → 0, 111 files, 7372 passed; `npx vitest run packages/tsir` (the guard's package) → 0, 29 files, 1887 passed. Check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 88-census-generality-fresh 0. R4: the task lists no regenerated artifact; goldens/corpus byte-identical.
- baseline-only: n/a (no full gate run by the reviewer; the train records it).
train: ready

### 2026-12-02T05:40Z · wf34-train-2 · review → done (merge train wf34-train-2)
- Train wf34-train-2 (§9.1) carried T-P6-38 alone; boarded on `main` 37245440 (branch head fbc8c564, `train: ready` verified). Stacked by cherry-pick of f9c7ed59..fbc8c564 onto 37245440: applied cleanly (stack top 6028d7d8). R4: the task lists no regenerated artifact; nothing regenerated.
- One full gate on 6028d7d8 (detached, load 6-94 during the run): `pnpm check` → exit 0, "run-check: all steps passed"; vitest 3 failed / 13026 passed (380 files), the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE tests. baseline-only: yes.
- Main moved during the gate: bac36ac8 (plan(claim) T-P6-14; task files and both trackers only, no package or script). Per §9 step 3 the stack was rebased onto bac36ac8 (clean, top 6f17ff88) and the only affected check re-run: `node scripts/check-plan.mjs` → exit 0 (605 tasks valid; warnings: stale tracker on a branch by design, T-P3-10/T-P6-14 spec/README.md overlap, append-only).
- full gate: train wf34-train-2, `pnpm check` exit 0 (baseline-only: the 3 known evaluate-decision.differential failures). Ticks "`pnpm check` exits 0". Status done.
