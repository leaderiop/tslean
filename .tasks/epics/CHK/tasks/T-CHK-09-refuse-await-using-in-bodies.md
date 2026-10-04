---
id: T-CHK-09
title: "Refuse `await using` inside a function body instead of lowering it as `const`"
phase: CHK
lane: front
status: in-progress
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
- [ ] `pnpm vitest run packages/front/test/await-using-refusal.test.ts` → pass (red before the change).
- [ ] `rg -n "awaitUsing" packages/front/src/lower/stmt.ts` → only the refusal.
- [ ] `gen-tsir-goldens --check` and `gen-corpus-lean --check` identical; the census delta listed.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] `pnpm check` exits 0 (on main only `evaluate-decision.differential.test.ts` fails, environment); `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- `await using` also appears in `for (await using x of …)` heads; check `lowerForOf` and any caller of `lowerDeclarationList` (done: `lowerForOf` and the `for` initialiser; `lowerForOf` does not decode `var` / `let` heads at all, filed as C09.8 / T-CHK-10).

## Out of scope
- Modelling disposal. This task only refuses.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
