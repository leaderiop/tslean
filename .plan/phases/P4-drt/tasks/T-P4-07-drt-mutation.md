---
id: T-P4-07
title: "DRT harness mutation check (seeded translator bugs)"
phase: P4
lane: drt
status: in-progress
owner: claude-impl-p407
claimed_at: 2026-09-30T18:13:30Z
size: M
priority: normal
depends_on: [T-P4-05]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - ".reports/tsl/drt/mutation.json"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "scripts/drt-mutation.d.mts"
  - ".reports/tsl/drt/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".plan/phases/P2-translator/tasks/T-P2-60-bracket-index-semantics.md"
  - ".plan/phases/P4-drt/tasks/T-P4-13-outside-drift-gate.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: [EV-04, EV-11]
ccr: CCR-EL-180
---

# T-P4-07 — DRT harness mutation check (seeded translator bugs)

> **Status:** `in-progress` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md), [T-PS-EXIT](../../PS-smt/tasks/T-PS-EXIT-ps-exit.md), [T-P4-09](T-P4-09-p409-normative.md)

## Goal

`node scripts/drt-mutation.mjs` injects known translator/model bugs one at a time (Nat-style saturating subtraction; code-point string order; `Int.emod` instead of `Int.tmod`; off-by-one `slice`; `includes` with strict NaN; dropping `?? ` short-circuit; reordering left-to-right evaluation) into a temp copy and asserts DRT reports a divergence for each.

**Found by the T-P4-05 review (2026-09-30): a relational boundary flip in the generated corpus escapes both profiles.** Changing `TsLean.JsNum.lt field self.bound` to `TsLean.JsNum.le field self.bound` in `lean/TsLeanCorpus/Apps/PredicateTree.lean` (`evalTree`, the `compare` node's `<`) is NOT detected by `ts-lean drt --profile pr` (200 cases) nor by the nightly profile (12 049 cases for `evalTree`, seed 0x5eed4050): the first divergent case is #12 783, and 20 000 cases hold 2 divergences (`tag = "compare"`, an op other than Eq/Neq/Gte, and `field == bound` must all be drawn; two independent number leaves rarely coincide). The comparator and engine are not at fault: at 20 000 cases the divergence is confirmed, shrunk (minimal `{tag:"compare", op:"😀", bound:5}`, `5`) and re-run. This mutation (and its `<=`→`<`, `>=`→`>` siblings, on corpus modules, not only on `lean/TsLean`) belongs to the mutation set and must be detected at the PR profile; the fix is generator power (T-P4-03 deriver: values correlated across the leaves of one case — reuse of numbers/strings already drawn in the case, boundary pairs `x`, `x±1` — and literal-pool weighting), never a larger case count alone and never dropping the mutation.

## Why

A validation harness is only evidence if it's shown to catch the bugs it's meant to catch (the harness mutation score is a hard P4 row; R-10).

## Read first

- [EV-04, EV-11](../../../../.research/evidence/EVIDENCE-LOG.md) (real bugs of these classes)

## Deliverables

- the script + a JSON report (bug → detected? after how many cases)

## Instructions

1. Mutations are applied to a temp copy of `lean/TsLean` or the translator output, never to the repo.

## Acceptance criteria

- [ ] `node scripts/drt-mutation.mjs` reports 100 % detected
- [ ] the corpus boundary flip above (`PredicateTree.evalTree` `lt` → `le`, and each relational operator of the corpus Lean flipped to its non-strict/strict sibling) is detected by the PR profile (200 cases per function)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- If a mutation isn't detected, improve the generators (T-P4-03). Don't drop the mutation.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
