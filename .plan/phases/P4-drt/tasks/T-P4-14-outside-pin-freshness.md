---
id: T-P4-14
title: "DRT: the outside pin stays fresh (a declaration unpinned because its module's TSIR changed fails the gate)"
phase: P4
lane: drt
status: in-progress
owner: wf10-impl-T-P4-14
claimed_at: 2026-11-30T05:03:33Z
size: S
priority: normal
depends_on: [T-P4-13]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-251
---

# T-P4-14 — The outside pin stays fresh

## Goal

A change that changes a corpus module's TSIR re-pins the PR report in the same change: `ts-lean drt --pin` (check-step 80) fails when a declaration is unpinned because its module's `tsirHash` differs from the pinned one, instead of listing it and passing.

## Why

Found by the review of T-P4-13 (finding F4). The outside pin (EL-COMP-009 §8.6) holds a declaration only while its module's TSIR hash is the pinned one. A declaration whose module's TSIR changed is unpinned **until the next re-pin**, across every later change, and nothing requires a TSIR-changing change to re-pin: T-P5-05 changed the TSIR goldens and added `apps/volume-quote.ts` without regenerating `.reports/tsl/drt/pr.json`. Every translation defect whose only effect is a model failure in such a module passes the gate until someone re-pins. §8.6 (revision 1.11) states this blind spot and names this task.

## Read first

- EL-COMP-009 §8.6 "The outside pin"; `outsideDrift` in `packages/drt/src/run.ts` (the `unpinned` list and its `why`)
- `packages/cli/src/commands/drt.ts` (`--pin`, `pinLines`); `scripts/check-steps/80-drt-pr.mjs`
- `.plan/PROTOCOL.md` §8 (regenerated artifacts: `.reports/tsl/drt/pr.json` is NOT in the closed D-11 class, so tasks that change TSIR do not list it today)

## Deliverables

- `outsideDrift` (or the command) distinguishes "unpinned: the module's TSIR changed" from "new declaration" / "new module"; under `--pin` the first fails the run (exit 1, a named line) unless an explicit, documented flag or policy says otherwise; decide and document whether a new module (not in the pin's `modules`) also fails
- EL-COMP-009 §8.6 updated (the blind spot closed or narrowed), a CCR
- `.reports/tsl/drt/pr.json` re-pinned if the corpus moved since T-P4-13
- a test that fails if a TSIR-changed declaration is again only listed

## Acceptance criteria

- [ ] a pin whose `modules[].tsirHash` differs from the run's for a module fails `ts-lean drt --pin` with exit 1 and names the module — `pnpm vitest run packages/drt/test/run.test.ts packages/cli/test/drt-gate.test.ts` → exit 0
- [ ] check-step 80 passes on the unmodified corpus after any needed re-pin
- [ ] the consequence for other tasks is stated: which open tasks change TSIR goldens and must now re-pin `pr.json` (they gain it in `touches` by a plan commit, or the policy makes the re-pin part of the golden regeneration)
- [ ] `pnpm check` exits 0

## Pitfalls

- Making it a failure turns `pr.json` into something every TSIR-changing task must regenerate; concurrent tasks then conflict on it. Consider whether it should join the regenerated-artifact class (needs a superseding decision, §8) or whether the re-pin should be ordered by `depends_on`.

## Out of scope

- pinning `nightly.json`; per-case indices for outside cases.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
