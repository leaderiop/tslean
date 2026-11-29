---
id: T-CHK-41
title: "scanAnyTypedValues contains a contained checker panic, not every error: a defect of the scan is thrown"
phase: CHK
lane: front
status: in-progress
owner: wf5-impl-T-CHK-41
claimed_at: 2026-11-29T20:00:01Z
size: S
priority: normal
depends_on: [T-CHK-13, T-CHK-23, T-CHK-37]
human_gate: null
touches:
  - "packages/front/src/trust.ts"
  - "packages/front/test/empty-tuple.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.44]
fulfils: []
relates: [T-CHK-13, T-CHK-20]
---

# T-CHK-41 — The trust scan catches the panic, not everything

> **Filed 2026-10-10 under PROTOCOL §6.5** (`[claude-impl-chk13]`) from the T-CHK-13 implementation.

## Goal
`scanAnyTypedValues` (`packages/front/src/trust.ts`) contains the contained checker panic it asks for (`CheckerPanicError`, T-CHK-13) and the infinite literal (`InfiniteLiteralTypeError`); any other error is a defect of the scan and is thrown, as `collectTypeDecls` and the trust analysis of module state (`module-init.ts`) now do.

## Why
T-CHK-20 wrote `try { type = certain(() => adapter.typeAt(node)) } catch (error) { if (!(error instanceof InfiniteLiteralTypeError)) answered = false }`: every other error (a `TypeError` out of the scan itself) is recorded as an unknown node and the declaration is refused as if the checker had panicked. Safe (a refusal), but a defect of the scan reads as a checker panic: the cause is lost, and T-CHK-13's rule (a catcher that owns a declaration catches `CheckerPanicError`, never a bare error) does not hold here. T-CHK-13 introduced the class; this task applies it at the one catcher T-CHK-13 did not own.

## Findings addressed
- C09.44: closed.

## Decision
- D-09 enforcement (ii): a contained native read that panics is refused; a defect is not swallowed with it.

## Read first
- `packages/front/src/trust.ts` (`scanAnyTypedValues`), `packages/front/src/tsapi.ts` (`CheckerPanicError`), T-CHK-20 and its `empty-tuple.test.ts`.

## Deliverables
- `trust.ts`: the `catch` rethrows what is not a `CheckerPanicError`.
- A test that injects a non-panic error into the scan (a proxy adapter whose `typeFacts` throws a `TypeError`, as `panic-survivors.test.ts` does for the collection) and sees it thrown, with the control: the `[]` node (a real contained panic) is still recorded as unknown and its declaration refused.

## Instructions
1. Change the catch; keep the unknown-node rule.
2. Test and mutation (catch-all back: the defect test fails; unknown not recorded: the `[]` test fails).

## Tests replaced (deleted / moved)
- **New at the interface:** one case in `empty-tuple.test.ts`.

## Acceptance criteria
- [ ] The two mutations each fail a named test.
- [ ] `pnpm vitest run packages/front/test/empty-tuple.test.ts packages/front/test/lower-panic.test.ts` exits 0.
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- Any other catcher.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
