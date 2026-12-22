---
id: T-P6-80
title: "The DRT's zone is right after 2041: the oracle's zone of an offset table repeats the zone's final rules over the 400-year Gregorian cycle, so an instant past the table is no false divergence"
phase: P6
lane: lean
status: in-progress
owner: wf127-impl-T-P6-80
claimed_at: 2026-12-22T13:08Z
size: M
priority: normal
depends_on: [T-P6-77]
human_gate: null
touches:
  - "lean/TsLean/Lib/DateZone.lean"
  - "packages/drt/src/zones.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/cli/src/commands/drt.ts"
  - "lean/TsLean/Tests/DateZone.lean"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-357
---

# T-P6-80 — a zone's offsets after the end of its table (realm.8, DRT only)

> **Found by:** T-P6-77 (2026-12-22), filed by its implementer (wf123-impl-T-P6-77) under PROTOCOL §6 step 5.

## Goal
`ts-lean drt --zone <name>` reports no divergence that comes from the end of the offset table.

## Why
The table a DRT run gives the oracle covers 1800-01-01 to 2041-01-01 (`RANGE_START`, `RANGE_END`,
`packages/drt/src/zones.ts`). After its last transition `Zone.ofTable` keeps the last offset, while Node applies the
zone's daylight-saving rules for ever. Measured on `packages/drt/test/fixtures/date-zones/input.ts` at 5000 cases per
function: America/New_York (seed 2) 1 divergence, `monthEnd(1034221125927361)`, one hour apart; Europe/London (seed 3)
4, among them `hourOf(173194478241583)` 18 in Node and 17 in Lean; Antarctica/Troll (seed 4) 1; UTC none. At 200 cases
New York (seed 1) has none. The divergences are false, never missed ones, but they fail a nightly run.

One of London's four is another matter: `offsetOf(-3638047262068901)` is V8 truncating `getTimezoneOffset` for an LMT
offset with seconds (the finding spec 007 §10 already records). Decide how the DRT reports that known engine finding.

## Read first
- `lean/TsLean/Lib/DateZone.lean` (`Zone.ofTable`, `Zone.parse`, `Zone.ofEnv`), `packages/drt/src/zones.ts`
- `spec/components/007-ownership-tier1.md` §10 (*The window of the table*, *Excluded inputs and a finding*)

## Instructions
1. The final rules of a zone repeat with the Gregorian calendar (400 years, 146097 days). Give the oracle's zone a
   periodic tail, or another construction with the same offsets, without putting every transition to the year 275760 in
   an environment variable. A theorem never depends on it: only `Zone.ofEnv` instantiates it.
2. Check the tail against Node in every zone of the matrix, at instants up to the end of the time-value range.
3. Decide and state how the truncated `getTimezoneOffset` of an offset with seconds is reported.

## Acceptance criteria
- [ ] every zone of the matrix agrees at 5000 cases per function on the date-zones fixture, seeds 2, 3 and 4 included,
      but for the `getTimezoneOffset` finding as decided — `npx vitest run packages/drt/test/zone-window.test.ts` → pass
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The statement of realm.8.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
