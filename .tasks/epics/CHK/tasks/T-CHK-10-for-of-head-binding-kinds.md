---
id: T-CHK-10
title: "Decode the binding kind of a `for…of` head: `var` is TSL-E231, a mutable `let` head is modelled or refused"
phase: CHK
lane: front
status: review
owner: claude-impl-chk10
claimed_at: 2026-10-04T07:16:51Z
size: S
priority: critical-path
depends_on: [T-CHK-09]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/for-of-head.test.ts"
  - "packages/front/test/fixtures/for-of-head/**"
  - "tests/differential/for-of-head.differential.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-191
decision: [D-09]
findings: [C09.8]
fulfils: []
relates: [T-CHK-09, T-CHK-01]
---

# T-CHK-10 — Decode the binding kind of a `for…of` head

## Goal
`lowerForOf` decodes the head's binding kind through `bindingKind`, like `lowerDeclarationList`: `var` is refused as `var` (TSL-E231), and a `let` head is either proved faithful (the body's assignments to the binding agree with Node on the Lean oracle) or refused.

## Why
- **C09.8.** T-CHK-09 added the `using` / `await using` refusal to `lowerForOf` and found that the function reads `view.initializer.declarations` with no binding-kind decode. Probe on the T-CHK-09 branch: `for (var x of xs) { … } return x` is refused `TSL-E213` (the read of `x` after the loop does not resolve) — a refusal by accident, with the wrong code and a message about an identifier, not about `var`; `for (let x of xs) { x += 1; t += x }` is extracted. The IR's `forOf` carries a binding id and no mutability, so the translator's treatment of an assignment to the per-iteration binding decides whether that extraction is a silent wrong translation. Not decided by T-CHK-09 because it changes outputs for `let` heads (goldens, corpus).

## Findings addressed
- **C09.8:** closed in full.

## Decision
- **D-09 Rule 2:** the binding kind is read through `bindingKind` only.

## Read first
- `packages/front/src/lower/stmt.ts#lowerForOf`, `#refuseDisposal` (added by T-CHK-09).
- `packages/translate/src/` statement emission of `forOf`; how an `assign` to the loop binding is emitted.
- Spec 008 (`TSL-E231`), spec 016 (`ForOfStatement`).

## Probe (T-CHK-10, on main)
- `for (var x of xs) { t += x }` (never read after the loop): extracted, silently. `for (var x of xs) {…} return x`: refused TSL-E213 by accident. A mutated `for (let x of xs) { x += 1 }`: extracted; the translator already copies the binder into a `let mut` (`emitForOf`), and a closure reading the binding before a later write is TSL-E302. The Node-vs-Lean differential agrees on every shape, so a mutated `let` head stays **modelled** and no new code is registered.

## Deliverables
- `lowerForOf` refuses `var` with TSL-E231 (message names `var`), located at the loop.
- For a `let` head: the differential case (Node vs the Lean oracle) for a body that assigns the binding (`tests/differential/for-of-head.differential.test.ts`, fixture `packages/front/test/fixtures/for-of-head/differential/`) shows it agrees, so it stays modelled and the test is the regression guard. (It lives under `tests/`, not `packages/translate/test/`, because T-OUT-01 owns `packages/translate/test/**` with no ordering edge to this task.)
- `packages/front/test/for-of-head.test.ts` at `extractProgram`, red first.
- Spec: `TSL-E231` row of spec 008 names the `for…of` head (revision 1.28), CCR-EL-191 in `spec/README.md`. `spec/components/016-construct-coverage.md` is not touched (the `ForOfStatement` row is unchanged; T-BLT-08 owns that file).

## Instructions
1. Probe, red test, fix. 2. Goldens/corpus `--check` identical, or each change justified in the handoff. 3. Census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `for-of-head.test.ts`. **Kept unchanged:** `lower-stmt.test.ts`, `await-using-refusal.test.ts`.

## Acceptance criteria
- [x] `pnpm vitest run packages/front/test/for-of-head.test.ts tests/differential/for-of-head.differential.test.ts` passes (the front file red before the change).
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [x] `gen-tsir-goldens --check` and `gen-corpus-lean --check` identical, or each change justified.
- [x] `pnpm check` exits 0; `node .tasks/tracker.mjs` exits 0.

## Out of scope
- Destructuring heads (already TSL-E230). `for await`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T08:20Z · claude-impl-chk10 · in-progress → review
- Did: `packages/front/src/lower/stmt.ts#lowerForOf` decodes the head through `bindingKind` (after the `using` refusal): `var` is refused TSL-E231 ("`var` hoists across blocks…"), located at the loop, whether or not the variable is read after it; the head-count message now says `const` or `let`. A `let` head stays modelled (the translator already copies the binder into `let mut`; a closure reading a mutated binding is TSL-E302). Tests: `packages/front/test/for-of-head.test.ts` (fixture `packages/front/test/fixtures/for-of-head/`) and the Node-vs-Lean differential `tests/differential/for-of-head.differential.test.ts` (fixture `.../for-of-head/differential/`: compound/`x++`/plain assignment, branch-only, continue/break, shadowing an outer name, labelled break out of a nested loop through `Loop.run`, nested heads, array not written back; a control row proves the probe rejects the write-back answer). Spec: 008 row TSL-E231 names the head, revision 1.28; `spec/README.md` 1.192, CCR-EL-191. No new code; `diagnostics.ts` unchanged (the entry already says `var`). `touches` amended: diagnostics.ts dropped; spec 008, spec/README.md and the differential test added.
- Acceptance: front test + differential: 14 passed (front file 7 of 12 failed before the change: red first); `node spec/scripts/check-registries.mjs && check-links && check-ccr` exit 0 (188 registered/cited); `node scripts/gen-tsir-goldens.mjs --check` 48 byte-identical; `node scripts/gen-corpus-lean.mjs --check` 129 byte-identical (digest unchanged, no corpus fixture uses a `var` head); census `node scripts/tsl-census.mjs` with the old and the new stmt.ts: `cmp` identical (qadi.json restored, not committed); `node .tasks/tracker.mjs` valid; `pnpm check` in the worktree: exit 1 with ONLY the 3 baseline tests of tests/differential/evaluate-decision.differential.test.ts (196/197 files, 5154 passed); scripts/check-steps/49–82 each run individually: all exit 0.
- Evidence: branch tsl/T-CHK-10-for-of-head-binding-kinds, commit a96ab909 (+ handoff commit).
- Deviations: (1) the differential lives in `tests/differential/`, not `packages/translate/test/`: T-OUT-01 owns `packages/translate/test/**` and the tracker (V8) refuses an unordered overlap; it imports `packages/translate/test/support/lean-probe.ts` and two translate `src` modules (`funs.ts`, `layout.ts`) by relative path like `loops.test.ts` does, so T-OUT-01/T-OUT-02 must keep or migrate those imports when they move the helpers. (2) spec 016 not touched (the ForOfStatement row is still true; T-BLT-08 owns the file). (3) The mutated `let` head is modelled, so the task's "or refuse" branch was not taken: the differential agrees with Node on every row.
- Open: `for…of` over a string is extracted by the front but refused by the translator (TSL-E500, documented in spec 008) while spec 016 says "`forOf` over arrays and strings": pre-existing, not filed (016 is T-BLT-08's file); risk noted for T-BLT-08.
- Next: reviewer re-runs the generators after rebase (goldens, corpus, digest unchanged here), re-numbers CCR-EL-191 / revision 1.192 / 008 revision 1.28 on a Change History conflict.
