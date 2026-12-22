---
id: T-P6-77
title: "The per-zone product DRT: `ts-lean drt --zone <name>` (and a `--zones matrix` mode) runs a program that reads local time in each zone of the pinned matrix, the offset table derived in `@ts-lean/drt`, one child process per zone with `TZ` and `TSL_ZONE` set, one report per zone"
phase: P6
lane: drt
status: in-progress
owner: wf123-impl-T-P6-77
claimed_at: 2026-12-22T08:06Z
size: M
priority: normal
depends_on: [T-P6-54]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/zones.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/zones.test.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "scripts/grids/date-zones.mjs"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-356
---

# T-P6-77 — the per-zone product DRT for programs that read local time (realm.8)

> **Found by:** T-P6-54's review (finding F4, 2026-12-21), filed by its implementer (wf118-impl-T-P6-54) under
> PROTOCOL §6 step 5.

## Goal
`ts-lean drt` runs a program that reads local time (oracle entry `readsLocalTime`) once per zone of the pinned matrix of
spec 007 §10 *The DRT rule*, not only in UTC: each zone in a child process whose `TZ` is the zone and whose `TSL_ZONE`
is the zone's offset table, with the report recording the zone.

## Why
T-P6-54 made the oracle parametric in the zone (`variable [TsLean.JsDate.Zone]`, `main` reads `TSL_ZONE`) and gave
`runDrt` a `DrtOptions.zone` checked by `zoneProblem`, but only the test harness
(`packages/drt/test/date-zones.test.ts`) states a zone; the offset table is built by `scripts/grids/date-zones.mjs` from
a pinned snapshot. The product run states none: after review finding F4, `runDrt` refuses a zone-less run of a
local-time program unless the process is in UTC with `TSL_ZONE` unset (`zonelessProblem`), and reports it as `UTC`.
So the product DRT never exercises a non-UTC offset function (gaps, overlaps, sub-hour and LMT offsets), which is
where a local-time model is most likely wrong.

## Read first
- `spec/components/007-ownership-tier1.md` §10 (realm.8, *The DRT rule*)
- `packages/drt/src/run.ts` (`DrtZone`, `ZONE_ENV`, `zoneProblem`, `zonelessProblem`, `mergeReports`' zone check)
- `scripts/grids/date-zones.mjs` (`ZONES`, the snapshot, `tableText`), `packages/drt/test/date-zones.test.ts`
- `packages/cli/src/commands/drt.ts` (`--jobs` shards, `runShards`, `--pin`)

## Instructions
1. Move the offset-table derivation the DRT needs (the zone list and `Date.UTC(local fields of t) - t` at millisecond
   precision over the table's window) into `packages/drt/src/zones.ts`, computed in a child whose `TZ` is the zone;
   the grid script reads it from there.
2. `ts-lean drt --zone <name>` runs one zone in a child process with `TZ` and `TSL_ZONE` set, passing
   `DrtOptions.zone`; `--zones matrix` runs every zone of the matrix and writes one report per zone (or one combined
   report keyed by zone; decide and state it in spec 013). The `--jobs` shards of one zone merge (`mergeReports`
   already rejects shards of different zones).
3. A run of a program that reads no local time ignores the zone options (or refuses them as a usage error; decide).
4. Keep the zone-less refusal of T-P6-54 for a non-UTC host.

## Acceptance criteria
- [ ] `ts-lean drt --zone America/New_York` of a local-time fixture passes with 0 divergences and the report's `zone`
      is `America/New_York` — `npx vitest run packages/cli/test/drt-zones.test.ts` → pass
- [ ] a model whose offset is not Node's (a table of another zone) diverges under `--zone` — same file → pass
- [ ] `--zones matrix` covers exactly the zones of spec 007 §10 — same file → pass
- [ ] `npx vitest run packages/drt packages/cli` → pass
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `TZ` must be set before the child's first `Date` use; never reassign `process.env.TZ` in a running process (realm.8
  excludes it).
- V8 truncates `getTimezoneOffset` for offsets with seconds; derive the table from `Date.UTC(local fields) - t`.

## Out of scope
- Changing the zone model or the realm.8 statement (T-P6-54).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
