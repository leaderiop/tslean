---
id: T-P11-27
title: "`path.join`, `encodeURIComponent`, `btoa`, `URL` parsing and `structuredClone`"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P11-09]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "lean/TsLean/Lib/Host.lean"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/pure-host-functions.test.ts"
  - "packages/front/test/fixtures/pure-host-functions/**"
  - "packages/translate/test/pure-host-functions.test.ts"
  - "packages/translate/test/fixtures/pure-host-functions/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-27 — `path.join`, `encodeURIComponent`, `btoa`, `URL` parsing and `structuredClone`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Host functions that are fully determined have a definition.

## Why
They are refused because every unlisted function is; the reason holds only for varying results.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/catalogue.ts`
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. `path` in its POSIX form; `path.win32` and the default on Windows are named.
2. `encodeURIComponent` throws a `URIError` on a lone surrogate.
3. `URL`: the parts of http and https URLs; the rest refused.

## Acceptance criteria
- [ ] the functions equal Node on generated texts
- [ ] `npx vitest run packages/front/test/pure-host-functions.test.ts packages/translate/test/pure-host-functions.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
