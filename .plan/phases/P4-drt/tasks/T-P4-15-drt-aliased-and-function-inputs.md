---
id: T-P4-15
title: "DRT generators: shared-reference inputs and function-typed inputs, as ADR-EL-014 promises (or amend the ADR)"
phase: P4
lane: drt
status: in-progress
owner: wf39-impl-T-P4-15
claimed_at: 2026-12-03T14:14:30Z
size: M
priority: normal
depends_on: [T-P4-09]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-284
---

# T-P4-15 — DRT generators: shared-reference inputs and function-typed inputs, as ADR-EL-014 promises (or amend the ADR)

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-09](T-P4-09-p409-normative.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md)

## Goal

Before ADR-EL-014 is accepted, the DRT gate does what the ADR says about its generators, or the ADR says what the gate does: (1) "heap-graph generators include shared references to exercise ownership refusals", and (2) "function-typed inputs use tabulated finite functions".

## Why

Found by T-P4-09 (the normative layer, BEH-EL-021 in `spec/behaviors/006-p4-drt.md`), with evidence on main at 17e9d0e8:

- `heapShapedFor` (`packages/drt/src/arbitrary.ts`, the aliasing generator) has no caller outside `packages/drt/test/arbitrary.test.ts` (`grep -rn heapShapedFor packages --include=*.ts`): no input of `ts-lean drt` ever holds two references to one object, so a translated function whose result depends on argument aliasing is never exercised with aliased arguments by the gate.
- A function type has no `tsl-value/0` form (`FORM_REFUSALS.fn`, `packages/tsir/src/value.ts`; EL-COMP-009 §7.3): a declaration with a function-typed parameter is refused by its oracle entry and its generator, and listed as not run. No committed corpus declaration has one today (`.reports/tsl/drt/pr.json` `notRun`: only the 16 non-exported declarations), so the gap is latent.

PROTOCOL §13: an ADR is accepted only when the code obeys it. The phase exit cannot flip ADR-EL-014 while the ADR states two generator properties the gate does not have.

## Read first

- `spec/decisions/014-differential-random-testing-gate.md` (Decision, second paragraph)
- `spec/behaviors/006-p4-drt.md` BEH-EL-021 (the stated gap)
- `spec/components/009-drt-encoding.md` §5 (shared references), §7.3 (codecs and what has no form), §8.7 (generator power)
- `spec/components/007-ownership-tier1.md` (line 34: the refusals the heap-graph generators are to exercise)
- `packages/drt/src/arbitrary.ts` (`argumentsArbitrary`, `heapShapedFor`)

## Deliverables

Either, per property:

- the generator: aliased inputs drawn in the gate (the TS side sends a `{shared}` envelope, the oracle decodes it, EL-COMP-009 §5), and/or function-typed parameters drawn as tabulated finite functions with a `tsl-value/0` form and an oracle codec; with tests, the re-pinned `.reports/tsl/drt/pr.json` (EL-COMP-009 §8.6) and the spec 009 revision; or
- an ADR-EL-014 amendment (change control, CCR) that drops or narrows the property, with the reason, and BEH-EL-021's gap paragraph rewritten to match.

## Instructions

1. Decide per property, with evidence (e.g. whether any corpus declaration can observe aliasing of its arguments after Tier-1 ownership refusals; whether any target project exports a function-typed parameter).
2. If generating: test-first at `argumentsArbitrary` / `runDrt`; a seeded aliasing defect (or a function-input defect) behind a mutating proxy must fail the gate (`packages/cli/test/drt-gate.test.ts` pattern).
3. If amending: the amendment goes through a CCR row in `spec/README.md` and the ADR's own change line; the ADR status stays Proposed (the flip is T-P4-EXIT's).

## Acceptance criteria

- [ ] each of the two ADR-EL-014 generator properties is either true of the gate (test named) or no longer stated by the ADR (CCR named)
- [ ] BEH-EL-021 states no gap the ADR still promises — `grep -n "heapShapedFor\|function-typed" spec/behaviors/006-p4-drt.md spec/decisions/014-differential-random-testing-gate.md`
- [ ] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Generator changes move every declaration's inputs: re-pin `.reports/tsl/drt/pr.json` in the same change and state each outside-count rise (EL-COMP-009 §8.6).

## Out of scope

- The ADR flip (T-P4-EXIT).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
