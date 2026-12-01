---
id: T-P2-60
title: "Lower `a[i]` / `s[i]` with bracket-index semantics, not `.at()` (a negative or NaN index reads an element where JavaScript gives undefined)"
phase: P2
lane: translate
status: done
owner: wf17-impl-T-P2-60
claimed_at: "2026-12-01T01:34:24Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/fixtures/index-semantics/**"
kpis: [TSL-S2, TSL-S3]
adrs: [ADR-EL-008]
evidence: []
---

# T-P2-60 — Bracket-index semantics for `a[i]` and `s[i]`

## Goal

`a[i]` on an array and `s[i]` on a string translate to a library call with ECMAScript property-access semantics (an integer index in `[0, length)` reads the element, every other index — negative, NaN, infinite, too large — is `undefined`), not to `TsLean.Array.atIndex` / `TsLean.JsString.atIdx`, which model `a.at(i)` (a negative index counts from the end; `at(NaN)` reads index 0).

## Why

Found by T-P4-07 (the DRT mutation check), 2026-09-30. `emitIndex` (`packages/translate/src/expr.ts`, "`a[i]`: `atIndex` yields an option") emits `TsLean.Array.atIndex arr idx` for every bracket index, and `atIndex` is documented and implemented as JS `a.at(i)` (`lean/TsLean/Array.lean`: "a negative `int` counts from the end. `nan` truncates to `+0`"). So `[1, 2, 3][-1]` is `undefined` in JavaScript but `some 3` in the model, and `xs[NaN]` is `undefined` in JavaScript but `xs[0]?` in the model — a translation defect that proofs about the Lean would inherit. `s[i]` has the same shape through `JsString.atIdx` (while `JsString.get` exists with bracket semantics). No corpus index can be negative or NaN today (`segments[segments.length - 1]` with a non-empty split, `flattened[0]`, `b[i]` with `i` from an index callback), so the DRT gate does not see it; the mutation check did (a `-1` index mutant in `SimplifyPolicy.simplify` read the only element instead of failing).

## Read first

- `packages/translate/src/expr.ts` `emitIndex`
- `lean/TsLean/Array.lean` `getIndex`, `atIndex`; `lean/TsLean/String.lean` `get`, `atIdx`
- EL-COMP-014 (the array/string facade rows)

## Deliverables

- `emitIndex` emits a bracket-index facade call (e.g. `TsLean.Array.getIndex`/`JsString.get` or monadic twins), `atIndex`/`atIdx` stay for `.at()` calls
- Node grid rows for `a[i]`/`s[i]` at negative, NaN, ±Infinity, fractional and out-of-range indices
- corpus Lean and goldens regenerated with their generators; FieldPathShape/SimplifyPolicy proofs re-checked

## Instructions

1. Add the bracket-index facade functions with grid rows against Node, then switch `emitIndex`.
2. Regenerate the corpus (`scripts/gen-corpus-lean.mjs`) and re-run `pnpm ts-lean drt --profile pr` and `node scripts/drt-mutation.mjs`: the `simplify:const-1:1`/`const-1:3` equivalence entries in `scripts/drt-mutation.mjs` rely on `.at()` semantics and must be revisited (they become killed or outside-only).

## Acceptance criteria

- [x] a translator test: `(xs: number[]) => xs[-1]` and `xs[NaN]` translate to calls answering `undefined` (none)
- [x] grid rows for the new facade functions agree with Node
- [x] `node scripts/drt-mutation.mjs` exits 0 (equivalence register updated)
- [x] `pnpm check` exits 0 (reviewer §9 step 5: exit 0, baseline-only)
- [x] (not applicable: no corpus TSIR change) `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- A `frac` index is never integral, so `a[frac]` is `undefined` exactly (no `nonIntegral` failure is needed, unlike `.at()`, which truncates it).

## Out of scope

- `.at()` calls themselves (already correct).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:40Z · wf17-impl-T-P2-60 · in-progress → review
- Finding (§10, the plan was stale, not blocking): the Goal was already delivered by **T-BLT-13** (done, reviewed 2026-10-05). `emitIndex` (`packages/translate/src/expr.ts`) emits `TsLean.Array.getIndex` / `TsLean.JsString.get` (pure `Option`, `canonicalIndex?`: negative, NaN, ±Infinity, fractional, out-of-range → `none`); `atIndex`/`atIdx` are reached only by the `Array.at`/`String.at` facade rows (`facade.ts`, pinned by `facade.test.ts` "at (T-BLT-14) … nothing else does"). The Lean grids (`GridArray.lean` getIndex section, `GridString.lean` `JsString.get` rows, `IndexSemantics.lean`) and the Node-vs-Lean probe `packages/translate/test/index-semantics.test.ts` already existed. No `expr.ts`, Lean, grid, corpus, golden or pin change was needed.
- Deviation (claim commit 4694784e, on `main`): `touches` narrowed to `packages/translate/test/index-semantics.test.ts` and `packages/translate/test/fixtures/index-semantics/**` (the only gap: a *literal* `xs[NaN]` / `s[NaN]` read was not pinned; `NaN` was covered only as a parameter value). The original touches (`expr.ts`, `packages/translate/test/**`) would have forced V10 `depends_on` edges onto T-FLOW-31, T-FLOW-32, T-BLT-37, T-VAL-08 and T-OUT-24 for no change. Precedent: the T-P2-42 claim narrowed its touches the same way.
- Did: fixture functions `nanLit(xs) = xs[NaN]`, `strNanLit(s) = s[NaN]`; four Node-vs-Lean rows (`[1,2,3]`, `[]`, `"abc"`, `""`), Node `undefined` asserted for the non-empty inputs, and an emission pin (`return TsLean.Array.getIndex xs TsLean.JsNum.nan`, `return TsLean.JsString.get s TsLean.JsNum.nan`).
- Acceptance:
  - translator test: `npx vitest run packages/translate/test/index-semantics.test.ts` → exit 0, 3 passed (rows `last([1,2,3])` = `xs[-1]`, `nanLit` = `xs[NaN]`, `at1` over -1/-3/NaN/±Inf/1.5/3, strings likewise, all `none` in Lean = `undefined` in Node).
  - grid rows: `scripts/check-steps/49-lean-grids.mjs` → exit 0 (GridArray/GridString up to date; 20 `getIndex` and 77 `JsString.get` guard lines generated from Node); the grids are compiled by check-step 51 in the reviewer's run.
  - `node scripts/drt-mutation.mjs` → exit 0: 344 mutants, killed 307, survived 0, equivalent 6, uncompared 28, outside-only 1, unreachable 2, errors 0; score 100 %, kill rate 91.37 %. `simplify-policy.ts#simplify:const-1:1` and `:const-1:3` (and `const+1:1`/`:3`) are **killed** (outside-drift `fail:unsupported 0 -> 11` / `0 -> 9`), so no equivalence entry for them exists or is needed (the register already had none: `grep -n 'simplify.*const-1' scripts/drt-mutation.mjs` → no match). The run rewrote `.reports/tsl/drt/mutation.json` (outside touches, not a criterion here); restored with `git checkout`, not committed.
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer).
  - `pr.json` re-pin: not applicable; the diff changes no corpus module, TSIR golden, Lean corpus or digest (`git diff --stat main...HEAD` lists only the test, its fixture and this file), so the pin's `{path, tsirHash}` set is unchanged; check-step 80 runs in the reviewer's full gate.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (551 tasks valid, 1 warning: stale `.plan/TRACKER.md` on the branch, by design); no generator output can change (no `--check` needed beyond 49).
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 96 files, 1155 tests passed (load 9.2); check-steps run one at a time: `12-fixture-types` exit 0, `84-translate-imports` exit 0, `85-extract-callers` exit 0. No TSIR/corpus/Lean-library input changed, so 71–76 are not affected.
- Implementer mutations (no guard/branch was added; the mutation proves the new rows pin the Goal): `emitIndex` plain branch made to read index 0 for a NaN index (`.at(NaN)` semantics, `raw("(TsLean.JsNum.int 0)")` in place of the index) → killed by "every row agrees with Node" (`nanLit([1,2,3])`, `strNanLit("abc")` guards fail, Probe.lean:392/396). Restored; `git diff --stat -- packages/translate/src` empty.
- `git diff --stat main...HEAD`: 3 files (the task file, `index-semantics.test.ts`, `fixtures/index-semantics/input.ts`), all inside touches; no tracker edited.
- Note for the reviewer: `.lake/.lake/` (untracked) is an artefact of copying `.lake` into an existing dir; not committed.
- Open: none.

### 2026-12-01T07:10Z · wf17-rev-T-P2-60 · review → done (approved)
- §9.1 diff: 3 files (task file, `index-semantics.test.ts`, `fixtures/index-semantics/input.ts`), all inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Deviations judged against the code, not the log: (1) touches narrowing accepted: `emitIndex` (`expr.ts` `fn = … "TsLean.JsString.get" : "TsLean.Array.getIndex"`) already has bracket semantics since T-BLT-13, `atIndex`/`atIdx` appear only in the `Array.at`/`String.at` rows of `facade.ts`, `lean/TsLean/Array.lean` `getIndex` goes through `canonicalIndex?`; widening touches would only have forced V10 edges for no change. (2)/(3) no expr.ts/Lean/grid/corpus/pin change: correct, the Deliverables already exist (check-step 49 reports GridArray/GridString up to date). (4) `.lake/.lake/` untracked, not committed: fine.
- Acceptance re-run: `npx vitest run packages/translate/test/index-semantics.test.ts` → 3 passed; check-step 49 (`49-lean-grids.mjs`) → exit 0; `node scripts/drt-mutation.mjs` → exit 0, 344 mutants, killed 307, survived 0, equivalent 6, uncompared 28, outside-only 1, unreachable 2, errors 0, score 100 %; `simplify:const-1:1` and `:const-1:3` killed (outside-drift `fail:unsupported 0 -> 11` / `0 -> 9`), no register change needed (`.reports/tsl/drt/mutation.json` rewrite restored, not committed); pr.json re-pin not applicable (no corpus TSIR change; check-step 80 passed in the full run).
- Reviewer mutations (independent): `expr.ts` `lit` null-NaN branch → `int 0`: survived, the branch is not the path of `NaN` (an identifier lowered to the `lib:es/NaN#value` constant, printed by `leanNumLiteral`), so not a gap; `print.ts` `leanNumLiteral` NaN → `(TsLean.JsNum.int 0)` → killed by "every row agrees with Node" (Probe.lean:392, the new `nanLit` guard; the pre-existing NaN rows pass NaN through the test's own `num()` and would not see this); fixture `s[NaN]` → `s.at(NaN)` with the strNanLit pins removed → killed (`not.toContain("atIdx")`). All restored; `git status` clean.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (551 valid, stale-tracker warning by design); `npx vitest run packages/translate` → 96 files, 1155 tests passed.
- §9.5: rebased onto main 50bb58d4 (no conflict); R4: no regenerated artifact listed, nothing to regenerate. Full `pnpm check` once on c742185b (load 23.9 at start, §14 guard) → exit 0, `run-check: all steps passed`, 3 failed / 12385 passed: only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes.
- Main moved after the full run (50bb58d4 → 90c61118: T-TRK-39 run-check `--step`, T-P6-01b generality fixtures, plan commits; none touches `packages/translate`). Rebased without conflict and re-ran what they can affect: `pnpm typecheck:packages` → 0; `npx vitest run packages/translate/test/index-semantics.test.ts tests/run-check-known-failures.test.ts` → 2 files, 34 tests passed; `node scripts/check-plan.mjs` → 0 (575 valid). Full gate not re-run (no shared package).
