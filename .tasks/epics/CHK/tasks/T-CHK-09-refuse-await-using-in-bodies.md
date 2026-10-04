---
id: T-CHK-09
title: "Refuse `await using` inside a function body instead of lowering it as `const`"
phase: CHK
lane: front
status: done
owner: claude-impl-chk09
claimed_at: 2026-10-04T06:34Z
size: S
priority: critical-path
depends_on: [T-CHK-01]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/await-using-refusal.test.ts"
  - "packages/front/test/fixtures/await-using-refusal/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".tasks/FINDINGS.md"
  - ".tasks/epics/CHK/README.md"
  - ".tasks/epics/CHK/tasks/T-CHK-10-for-of-head-binding-kinds.md"
  - ".tasks/epics/CHK/tasks/T-CHK-EXIT-chk-exit.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-189
decision: [D-09, D-10]
findings: [C09.7]
fulfils: []
relates: [T-CHK-01, T-P2-56]
---

# T-CHK-09 — Refuse `await using` inside a function body instead of lowering it as `const`

## Goal
`await using x = e` in a function body is refused with a located diagnostic (as `using` already is), not lowered as a `const` whose disposal the model silently never runs.

## Why
- **C09.7.** `lowerDeclarationList` (`lower/stmt.ts`) tested the declaration list's `NodeFlags` with `flags & 2` (Const). `await using` carries `Using | Const`, so it passes as `const`. Plain `using` (flag 4) fails both tests and gets TSL-E231. Module level refuses both (TSL-E242, `lower/module.ts`: "disposes its value when the module body ends, and the model does not run that").
- T-CHK-01 replaced the masks with `bindingKind`, which names the case (`"awaitUsing"`), and kept the old behaviour (`isConst = binding === "const" || binding === "awaitUsing"`, commented) because outputs had to stay byte-identical. This is a silent wrong translation (a skipped disposal and its `await`), so `critical-path`.

## Findings addressed
- **C09.7:** closed in full.

## Decision
- **D-09 Rule 2:** the binding kind is read through `bindingKind` only.
- **ADR-EL-012 (refuse what the model does not run):** a construct whose semantics the model drops is a located refusal.

## Read first
- `packages/front/src/lower/stmt.ts#lowerDeclarationList` and the `bindingKind` decode in `packages/front/src/tsapi.ts`.
- `packages/front/src/lower/module.ts` (the module-level `using` / `await using` refusal and its message).
- Spec 008 (`TSL-E231`, `TSL-E242`), spec 016 (statement coverage).

## Deliverables
- `lowerDeclarationList` refuses `"using"` and `"awaitUsing"` through one helper, `refuseDisposal`, with the new code **TSL-E245** (stmt block: spec 008 has no existing code whose text covers it; `TSL-E231` is the `var` row and `TSL-E242` is module level, so reusing either would give a wrong message and blur one code, one meaning). The message names the keyword (`using` / `await using`), never the `var` hoisting text. `lowerForOf` calls the same helper on its head (a `for (using x of …)` / `for (await using x of …)` head carries the same flags and was lowered as a `const` binding); a `for (using x = …;;)` initialiser reaches it through `lowerDeclarationList`.
- Spec 016's `VariableStatement` row is not edited here: T-BLT-08 owns that file and the plan has no order between the two (V8). The row is `modelled` and its text still holds; T-BLT-08 or the CHK exit may add the refusal to it.
- Registered: `TSL-E245` in `packages/front/src/diagnostics.ts` and spec 008 (new "Disposal block" section, revision 1.27); CCR-EL-189 in `spec/README.md`.
- `packages/front/test/await-using-refusal.test.ts` (fixture `fixtures/await-using-refusal/`), at `extractProgram`: five bodies (`await using`, `using`, a `using` head, an `await using` head, a `using` `for` initialiser) are refused declarations with a located TSL-E245, one per statement line, and removed from the program; `const`, `let` and `for…of` over a `const` are extracted and no TSL-E231 appears. Red first on the pre-change tree.
- Census: `node scripts/tsl-census.mjs` before and after: `cmp` identical (no declaration of the qadi core uses either form); the committed `qadi.json` was already stale against the current `../qadi`, so it is restored, not committed.

## Instructions
1. Red test, then the refusal. 2. Goldens/corpus `--check` identical. 3. Census `cmp`; list any delta. 4. Spec 008/016/README entries and the CCR; spec checks green.

## Tests replaced (deleted / moved)
- **New at the interface:** `await-using-refusal.test.ts`. **Kept unchanged:** `lower-stmt.test.ts`.

## Acceptance criteria
- [x] `pnpm vitest run packages/front/test/await-using-refusal.test.ts` → pass (red before the change).
- [x] `rg -n "awaitUsing" packages/front/src/lower/stmt.ts` → only the refusal.
- [x] `gen-tsir-goldens --check` and `gen-corpus-lean --check` identical; the census delta listed.
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [x] `pnpm check` exits 0 (on main only `evaluate-decision.differential.test.ts` fails, environment); `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- `await using` also appears in `for (await using x of …)` heads; check `lowerForOf` and any caller of `lowerDeclarationList` (done: `lowerForOf` and the `for` initialiser; `lowerForOf` does not decode `var` / `let` heads at all, filed as C09.8 / T-CHK-10).

## Out of scope
- Modelling disposal. This task only refuses.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T06:58Z · claude-impl-chk09 · in-progress → review
- Did: `lower/stmt.ts`: one helper `refuseDisposal` refuses `using` / `await using` in `lowerDeclarationList` (body and `for` initialiser) and in the `lowerForOf` head with the new **TSL-E245** (no existing code fits: E231 is `var`, E242 module level, E239-E244 taken); `isConst` no longer includes `awaitUsing`. Registered in `diagnostics.ts` and spec 008 (rev 1.27, "Disposal block"); CCR-EL-189 in `spec/README.md` (rev 1.190). New `await-using-refusal.test.ts` + fixture at `extractProgram` (5 refused bodies located one per line and removed; const/let/for-of-const unchanged, no E231). Task file fleshed out (touches, deliverables, acceptance).
- Acceptance: `pnpm vitest run packages/front/test/await-using-refusal.test.ts` → 8 passed; on the pre-change tree 7 of 8 failed (red first). `rg -n awaitUsing packages/front/src/lower/stmt.ts` → only the refusal (line in refuseDisposal). `gen-tsir-goldens --check` → 48 byte-identical; `gen-corpus-lean --check` → 129 byte-identical. Census (`node scripts/tsl-census.mjs`) before vs after the change → `cmp` identical, delta none (no qadi declaration uses either form); the committed qadi.json was already stale against the current ../qadi, restored not committed. `check-registries`/`check-links`/`check-ccr` → OK. `node .tasks/tracker.mjs` → valid. `pnpm check` → exit 1, ONLY failure is the 3 baseline tests of tests/differential/evaluate-decision.differential.test.ts (4786 passed, 190/191 files; effect@4.0.0 in ../qadi), so later gates did not run inside it; every scripts/check-steps module numbered 49-82 was then run individually → all 19 ok.
- Evidence: commit f9b54737 (implementation), logs in the implementer scratchpad (chk09-check.log, chk09-steps.log).
- Deviations: (1) Spec 016 `VariableStatement` row NOT edited: T-BLT-08 also touches that file and the plan has no order between the tasks (V8); the row's text still holds, T-BLT-08 or the CHK exit may add the refusal. (2) `.tasks/TRACKER.md` regenerated on the branch so the validator passes (it also lists the filed T-CHK-10); the reviewer regenerates after rebasing. (3) New code instead of reusing an existing one, see Did.
- Open: filed finding C09.8 and **T-CHK-10** (for-of head binding kinds: `for (var x of xs)` is refused only by accident with TSL-E213; a mutable `for (let x of xs)` head is extracted though the IR `forOf` binding has no mutability), depends on T-CHK-09; added to the CHK README, FINDINGS.md and T-CHK-EXIT depends_on.
- Next: reviewer re-runs the acceptance commands, rebases, regenerates TRACKER; T-CHK-10 becomes eligible after merge.

### 2026-10-04T09:30Z · claude-reviewer-chk09 · review → done
- Verdict: approved. Reviewed against Deliverables, Out of scope and Pitfalls; no files outside `touches`.
- Completeness probes at `extractProgram` (throwaway fixture, removed): `using`/`await using` in a nested `if` block, `while`, `do…while`, labelled `for`, `try` block, `finally` block, a `switch` case block and a bare case clause, an arrow body (sync and async), a multi-declarator list (one diagnostic), a destructuring `using { id } = …`, a `for` initialiser, and `for (using|await using … of …)` heads: every one refused with a located TSL-E245 and the function absent from the program. `const`, `let` (including a mutated `let` for-of head) and `for (const …)` still extract, no TSL-E231. Class methods/static blocks, nested function declarations and `for…in` are refused earlier by their own codes (TSL-E121/E232/E233), so no path reaches a body with a disposal. Module level stays TSL-E242.
- Spec 016: the `VariableStatement` row says "modelled | `let` with initializer; compound assignment desugars…" and never claims `using`/`await using`, so it is not stale; adding the refusal there is optional (T-BLT-08 owns the file). Accepted as a deviation.
- T-CHK-10 / C09.8 verified true by probe: `for (var x of xs) { … } return x` is TSL-E213 (accident); `for (var x of xs)` with no later read EXTRACTS (so `var` is accepted silently, worse than the filing says); a mutated `let` head extracts. Well-formed, depends_on T-CHK-09, in the CHK README, FINDINGS and T-CHK-EXIT depends_on; tracker valid. Note for its claimer: its `touches` lacks spec 008/README, add them and reserve the CCR at claim if a new code is registered.
- Commands: `pnpm vitest run packages/front/test/await-using-refusal.test.ts` 8 passed. `rg awaitUsing stmt.ts` only the refusal. `gen-tsir-goldens --check` 48 byte-identical; `gen-corpus-lean --check` 129 byte-identical. Census with and without the stmt.ts change: `cmp` identical. `check-registries`/`check-links`/`check-ccr` exit 0 (187 registered/cited). `check-plan` 280 valid. After rebase onto 5b2d0338 (spec/README.md conflict kept both, bumped to 1.191, CCR-EL-189 kept): full `pnpm check` only fails the 3 baseline tests of evaluate-decision.differential.test.ts (5140 passed); all 25 scripts/check-steps/*.mjs exit 0 individually.
- Merge: fast-forward onto main, TRACKER regenerated.
