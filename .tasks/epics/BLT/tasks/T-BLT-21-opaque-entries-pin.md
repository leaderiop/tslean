---
id: T-BLT-21
title: "A catalogue-level pin that the formerly pinned opaque built-ins stay opaque: no form, an opaque external from the facade/translator, one real-Lean elaboration"
phase: BLT
lane: translate
status: in-progress
owner: wf16-impl-T-BLT-21
claimed_at: 2026-11-30T22:09:25Z
size: S
priority: normal
depends_on: [T-BLT-07, T-BLT-09, T-TRK-14, T-TRK-16, T-PIPE-07, T-OUT-16, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-CHK-46]
human_gate: null
touches:
  - "packages/translate/test/opaque-entries.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.19]
fulfils: []
relates: [T-BLT-07, T-BLT-08]
---

# T-BLT-21 — The formerly pinned opaque built-ins stay opaque

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-07 handoff ("Tests lost"). T-BLT-08 is not amended; this task depends on T-BLT-09, and `vitest.config.ts` is ordered after T-TRK-14, T-TRK-16 and T-PIPE-07 (V8).

## Goal
A test enumerates the registry entries `libcall-rows.test.ts` used to pin as `opaque` (`Array#prototype.join`, `Number#isFinite`, `Object#keys`, `String#prototype.trim` and every other entry that test listed; read the deleted file with `git show 3a1b1ae3^:packages/translate/test/libcall-rows.test.ts` or `git log --diff-filter=D -- packages/translate/test/libcall-rows.test.ts`) and asserts, per entry, that the catalogue row has no form, and that lowering plus the facade/translator emit an opaque external (`extCall`) for it, with at least one of them elaborated by real Lean.

## Why
T-BLT-07 deleted `libcall-rows.test.ts`. Its "this entry stays `opaque`" pins were dropped: status now derives from catalogue rows with no forms, and only `Number.isFinite` is still pinned (an `extCall` in `lower-expr.test.ts:337`). Giving one of these entries a form by accident (a row edit, a new form id) would move a call from the ASSUMED register to a modelled translation with no test failing.

## Findings addressed
- C03.19 (new, `.tasks/FINDINGS.md`): the opaque-status pins were lost with `libcall-rows.test.ts`.

## Decision
- D-03: status derives from forms; this task pins the derivation for the entries that were previously asserted opaque. It re-decides nothing.

## Read first
- The deleted `libcall-rows.test.ts` (its list of opaque entries); `packages/tsir/src/builtins/catalogue.ts` (`catalogueRows`, `builtinRow`), `packages/tsir/test/builtins-forms.test.ts`.
- `packages/translate/test/facade.test.ts` (the real-Lean `#check` probe via `support/lean-probe.ts`; a new test that reaches it goes in SPAWNING_TESTS, rule (d) of `tests/vitest-projects.test.ts`, which means `vitest.config.ts` is touched: check tracker V8 first and add the ordering edge).
- `packages/front/test/lower-expr.test.ts:330-345`.

## Deliverables
- `packages/translate/test/opaque-entries.test.ts`: a table of the formerly pinned entries (taken from the deleted file, not from memory). For each: the catalogue row (`builtinRow(builtinRef(id))`) has an empty `forms` set (or the field the catalogue uses for "no form"); a hand-built `extCall` for it translates (through `translate()` or the facade's public emitter) to the opaque-external shape, not a facade name; and one entry (`Array#prototype.join`) is emitted into a module that real Lean elaborates (`lean()` from `support/lean-probe.ts`), with a control that the same shape over a modelled entry differs.
- `vitest.config.ts`: the file is added to `SPAWNING_TESTS` if it spawns (edit only that list).

## Instructions
1. Recover the list; show each entry's row today.
2. Write the table test; run it green.
3. Mutations (report killed/survivors): give `Array#prototype.join` a form in the catalogue (kills the no-form assertion); make the facade resolve an opaque entry to a facade name (kills the emission assertion); drop one entry from the table (the count pin against the recovered list kills it).

## Tests replaced (deleted / moved)
- **New:** `opaque-entries.test.ts`. **Deleted:** none. **Kept:** `facade.test.ts`, `lower-expr.test.ts` untouched.

## Acceptance criteria
- [ ] `pnpm vitest run packages/translate/test/opaque-entries.test.ts` exit 0, with the three mutations above each turning it red.
- [ ] Every entry of the deleted file's opaque list appears in the table — the count is asserted in the test.
- [ ] `pnpm typecheck:packages`, `node scripts/check-plan.mjs` exit 0.

## Out of scope
- Re-adding `libcall-rows.test.ts`; changing any row or form.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
