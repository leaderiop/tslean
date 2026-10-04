---
id: T-CHK-09
title: "Refuse `await using` inside a function body instead of lowering it as `const`"
phase: CHK
lane: front
status: claimed
owner: claude-impl-chk09
claimed_at: 2026-10-04T06:34Z
size: S
priority: critical-path
depends_on: [T-CHK-01]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/await-using-refusal.test.ts"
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
- `lowerDeclarationList` refuses `"using"` and `"awaitUsing"` with a message that names `using` (not the `var` hoisting text). Reuse an existing code if its spec text covers it (spec 008); if a new code or a spec edit is needed, reserve a CCR at claim.
- `packages/front/test/await-using-refusal.test.ts`: a function body with `await using` is refused with a located diagnostic; `using` likewise; `const`/`let` unchanged. Red first on the pre-change tree.
- Census: run `node scripts/tsl-census.mjs` before and after; the delta (declarations that used `await using` in a body) is listed in the handoff, and `qadi.json` is restored if not in `touches`.

## Instructions
1. Red test, then the refusal. 2. Goldens/corpus `--check` identical. 3. Census `cmp`; list any delta.

## Tests replaced (deleted / moved)
- **New at the interface:** `await-using-refusal.test.ts`. **Kept unchanged:** `lower-stmt.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/await-using-refusal.test.ts` → pass (red before the change).
- [ ] `rg -n "awaitUsing" packages/front/src/lower/stmt.ts` → only the refusal.
- [ ] `gen-tsir-goldens --check` and `gen-corpus-lean --check` identical; the census delta listed.
- [ ] `pnpm check` exits 0; `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- `await using` also appears in `for (await using x of …)` heads; check `lowerForOf` and any caller of `lowerDeclarationList`.

## Out of scope
- Modelling disposal. This task only refuses.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
