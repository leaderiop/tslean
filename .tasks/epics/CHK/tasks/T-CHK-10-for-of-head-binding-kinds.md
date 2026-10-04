---
id: T-CHK-10
title: "Decode the binding kind of a `for…of` head: `var` is TSL-E231, a mutable `let` head is modelled or refused"
phase: CHK
lane: front
status: done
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

### 2026-10-04T10:55Z · claude-review-chk10 · review → done
- Verdict: approved.
- Skeptic probes (extractProgram, then Node vs the real Lean compiler through a throwaway fixture, removed): `var` heads refused exactly TSL-E231 located at the loop in destructuring (`var [a,b]`, `var {k}`), nested loop, a `var` inside a `let`-mutating loop, a labelled loop, `for await`, an empty body and a braceless body, read after the loop or not. `for await (let …)` is TSL-E123 (unrelated). 11 mutated-`let`-head shapes emitted and agreed with Node on `#guard` rows (control `#guard (1 == 2)` fails the same probe, so it executes): closure created after the last write, `.map` lambda reading the mutated binding, write then `continue`, shadowing in an inner block and in an inner `for`, `switch` write, write inside a nested `for…of`, write inside a nested loop with `continue outer`, `while` write, write after read. Refusals (all loud, none silent): closure created before a write or writing the head (TSL-E302), closure stored and called later (TSL-E313), element mutation `o.v += 1`, `a[0] = 9`, `a.push` on a head element (TSL-E314/E313: no aliasing of the array's elements is expressible), `x++`/`(x = e)` with the value used (TSL-E215), `for (let [a,b] of …)` (TSL-E115 on the tuple type), `for (let {k} of …)` (TSL-E230), mutation in `try` (translator TSL-E505), `for…of` over a string (translator TSL-E500). No divergence. One pre-existing Lean compile failure found while probing, unrelated to heads (`xs[0]?.length ?? 0` on an array of arrays: `Nat` vs `JsNum`); loud, not silent, not filed here.
- Judgements: (3) the differential in `tests/differential/` is acceptable (same pattern as `loops.test.ts`) but it imports `packages/translate/src/{funs,layout}.ts` and `translate/test/support/lean-probe.ts`; added an Instruction to T-OUT-01 (item 9) and T-OUT-02 (item 8) that name the import and require keeping or migrating it. (4) The string `for…of` disagreement was NOT owned (T-BLT-08 edits spec 016 but its text did not mention it): added to T-BLT-08 Instruction 7 a sub-bullet making the `ForOfStatement` row true (arrays and sets, string refused TSL-E500, or implement it). (5) Spec 008 1.28 / README: the README revision was renumbered 1.192 -> 1.193 over T-FLOW-03's 1.192 (CCR-EL-190 kept, CCR-EL-191 kept); 189 registered/cited.
- Acceptance (re-run in the worktree): front test + differential 14 passed; `check-registries && check-links && check-ccr` exit 0; `gen-tsir-goldens --check` 48 byte-identical, `gen-corpus-lean --check` 129 byte-identical; census `cmp` identical with and without the change (committed qadi.json differs from a fresh run on both, restored); `node .tasks/tracker.mjs` 0. `pnpm check` before and after the rebase onto main 86d45f84..bfe801c8: only the 3 baseline tests of `evaluate-decision.differential.test.ts` fail (after: 200/201 files, 6447 passed); `scripts/check-steps/*.mjs` each exit 0.
- Next: T-OUT-01/02 and T-BLT-08 carry the new instructions.
