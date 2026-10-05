---
id: T-TRK-17
title: "CCR reservations are unique but order-free: check-plan no longer forces independent tasks to merge in CCR order"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-17
claimed_at: 2026-10-05
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T18]
fulfils: []
relates: [T-TRK-01, T-TRK-12, T-RUN-03, T-CHK-12, T-VAL-05, T-BLT-05, T-FLOW-07]
---

# T-TRK-17 — CCR reservations are unique but order-free

> **Filed 2026-10-05 under PROTOCOL §6.5 as an urgent hotfix** (`[impl-T-TRK-17]`) and claimed in the same commit. It blocks several in-flight reviews.
>
> **Checked first, per §6.5:** open tasks listing the same files are T-TRK-10 (check-plan.mjs, its test, PROTOCOL), T-TRK-12 (PROTOCOL) and T-BLT-09 (check-plan.mjs, PROTOCOL). V8 demanded an order; the hotfix goes first, so each of those three gained `depends_on: T-TRK-17`.

## Goal
`scripts/check-plan.mjs` rejects an invalid or duplicated CCR reservation but no longer requires a reservation to exceed the `spec/README.md` register high-water mark, for any task status.

## Why
Independent tasks reserve CCR numbers at claim time and merge in arbitrary order. The old rule (`number <= ccrHighWater && !registered && status not in-flight`) failed `CCR-EL-199 is not above the register high-water CCR-EL-201` as soon as a later number was registered first and the earlier task was no longer in an in-flight status. `spec/scripts/check-ccr.mjs` only checks citation coverage in both directions, never register order, so an out-of-order register is sound.

## Findings addressed
- T18.

## Decision
- D-01.

## Deliverables
- `checkCcr`: drop the high-water branch and the `PENDING_CCR_OK` set; keep shape and duplicate checks (across `.plan` and `.tasks`).
- `.plan/PROTOCOL.md` §5 CCR row: state that reservation is order-free (unique; register order is the merge order).
- `tests/check-plan.test.ts`: out-of-order scenarios; mutation proof.

## Acceptance criteria
- [ ] `pnpm vitest run tests/check-plan.test.ts` passes; mutations fail it
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0
- [ ] `pnpm check` exits 0 (three known failures only)

## Out of scope
- Any change to `spec/scripts/check-ccr.mjs` or the register format.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T10:10Z · impl-T-TRK-17 · claimed → review
- Did: `scripts/check-plan.mjs` `checkCcr` no longer compares a reservation with the register high-water (`PENDING_CCR_OK` deleted); it keeps malformed/duplicate checks and adds "already registered by <other task>" from register entries of the form `CCR-EL-NNN — <task-id>`. `.plan/PROTOCOL.md` §5 CCR row states reservations are order-free. `tests/check-plan.test.ts`: the old high-water test replaced by four out-of-order scenarios. Filing: finding T18, TRK README, T-TRK-EXIT edge, V8 edges on T-TRK-10, T-TRK-12, T-BLT-09.
- Acceptance: `pnpm vitest run tests/check-plan.test.ts` exit 0, 94 passed; `node scripts/check-plan.mjs` exit 0 (410 tasks valid); `pnpm check` exit 0 with 3 KNOWN-FAILURE lines (evaluate-decision differential); `--check-trackers` exit 0 on main after the claim commit 47002e02.
- Tree: see commit; base 47002e02.
- Baseline-only: no
- Probes: M1 restore high-water check (killed, 1), M2 drop other-owner check (killed, 1), M3 owner check ignores id equality (killed, 2), M4 drop duplicate check (killed, 3). Survivors: none.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: scratch-clone dry run: old validator gives "CCR-EL-199 is not above the register high-water CCR-EL-201" (also T-RUN-03 198, status todo); new gives no CCR error.
- Deviations: none. Register entries naming no task id are not owner-checked (only duplicates among tasks apply).
- Open: none
- Next: merge, then rebase the in-flight branches (T-BLT-05, T-FLOW-07, T-VAL-05, T-RUN-03, T-CHK-12 and any claimant of 196-202); no renumbering is needed.

### 2026-10-05T10:40Z · reviewer-T-TRK-17 · review → done
- Verdict: approved. Rebased onto 9e83e44e. Rule sound: duplicates (across .plan and .tasks), malformed ids and a number the register pins (`CCR-EL-NNN — <task-id>`) to another task are still rejected; ordering is no longer enforced. check-ccr, check-registries and g2-pack never use register sequence; `ccrHighWater` is now only computed, read nowhere else.
- Exact before/after on 12 crafted cases on the real state: identical except (a) never-registered gap numbers below the high-water (CCR-EL-123, 138) are now accepted for todo/done (old: rejected), (b) a reservation of a number registered by another task now reports "already registered by X" in addition to the duplicate error. Registered numbers with no task-id (ASCII `--` rows such as 139) were already exempt before; they remain protected by the duplicate check while a task file holds them. Gap reuse is harmless (nothing registered, check-ccr unaffected).
- In-flight dry runs with the new script on clones of T-FLOW-07 (202), T-BLT-05 (201), T-VAL-05 (200): all `409 tasks valid`, exit 0 (old script errored on T-CHK-12 199 / T-RUN-03 198 for FLOW-07 and BLT-05).
- Acceptance: vitest check-plan 94 passed (exit 0); check-plan exit 0; spec/scripts/* exit 0; `pnpm check` exit 0, exactly 3 KNOWN-FAILURE (evaluate-decision differential), no flakes.
- Mutations: M1-M4 killed. Own: duplicate-check only for non-T-P ids (survived: test ids), 4+-digit ccr accepted (survived: invalid-shape test only covers `CCR-7`), unanchored regex (syntax fail, killed), hyphen-tolerant register row regex (survived, equivalent for tests), last-wins instead of first-wins owner (survived: no duplicate-register-row test), no-op variant. Survivors are non-blocking test-coverage gaps; behaviour matches the documented rule.
- Baseline-only: no. Merged ff-only; trackers regenerated.
