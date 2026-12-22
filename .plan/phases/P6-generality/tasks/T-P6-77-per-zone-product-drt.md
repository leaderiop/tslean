---
id: T-P6-77
title: "The per-zone product DRT: `ts-lean drt --zone <name>` (and a `--zones matrix` mode) runs a program that reads local time in each zone of the pinned matrix, the offset table derived in `@ts-lean/drt`, one child process per zone with `TZ` and `TSL_ZONE` set, one report per zone"
phase: P6
lane: drt
status: review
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
- [x] `ts-lean drt --zone America/New_York` of a local-time fixture passes with 0 divergences and the report's `zone`
      is `America/New_York` — `npx vitest run packages/cli/test/drt-zones.test.ts` → pass
- [x] a model whose offset is not Node's (a table of another zone) diverges under `--zone` — same file → pass
- [x] `--zones matrix` covers exactly the zones of spec 007 §10 — same file → pass
- [x] `npx vitest run packages/drt packages/cli` → pass
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `TZ` must be set before the child's first `Date` use; never reassign `process.env.TZ` in a running process (realm.8
  excludes it).
- V8 truncates `getTimezoneOffset` for offsets with seconds; derive the table from `Date.UTC(local fields) - t`.

## Out of scope
- Changing the zone model or the realm.8 statement (T-P6-54).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T09:55Z · wf123-impl-T-P6-77 · in-progress → review
- Did: `packages/drt/src/zones.ts` (new) owns the matrix, the offset-table derivation (moved unchanged from
  `scripts/grids/date-zones.mjs`, which imports it) and `zoneOf(name)`, which derives a table in a child whose `TZ` is
  the zone. `ts-lean drt --zone <name>` and `--zones matrix` run the program in shard processes started with `TZ` and
  `TSL_ZONE`; each shard derives the table again and checks its environment. `outsideDrift` rejects a pin of another
  zone, and the replay command names the zone. CCR-EL-356 (spec 007 §10, spec 013 §7).
- The two items of the T-P6-54 review:
  1. a zone-less run of a local-time program on a non-UTC host (or with `TSL_ZONE` set) prints `drt: <reason>` and exits
     2 before the oracle is built, with `--jobs` and `--shard` too;
  2. the `mergeReports` test makes its own UTC run: `npx vitest run packages/drt/test/date-zones.test.ts -t "mergeReports keeps"`
     → exit 0, 1 passed, 8 skipped.
- Decisions the task left open: one report per zone, `<out>/<zone>/<profile>.json`; `--zone`/`--zones` for a program that
  reads no local time is a usage error (exit 2); `--zone` takes only a zone of the matrix; `--zones` refuses `--pin`.
- Acceptance:
  - `npx vitest run packages/cli/test/drt-zones.test.ts` → exit 0, 11 passed (criteria 1 to 3)
  - `npx vitest run packages/drt packages/cli` → exit 0, 72 files, 1476 passed (before the last commit, which rewords one comment)
  - `pnpm check` exits 0: the reviewer's line, left unticked (§9 step 5). The implementer's one run under §7 exception (a)
    (the diff touches `scripts/**`), on d56b44722: exit 0, 99 steps, vitest 17665 passed, 3 failed
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-77`
  (12 paths, all inside), `check-registries`, `check-links`, `check-ccr`, `gen-lean-grids --check`, `check-lean-seam`.
- Tree: 384d06e5c03b281f81b75cd4587d034bb565cae6; base 86205ad2337dd8b1f197a448106b46a874376a71
- Baseline-only: yes (the 3 `evaluate-decision.differential` tests)
- Probes: 26 mutations, all killed by `packages/cli/test/drt-zones.test.ts`; 2 survived at first and got a test.
  - zone-less refusal removed → "a local-time program with no zone on a host outside UTC…"
  - no-local-time refusal removed → "--zone and --zones for a program that reads no local time"
  - shard `zoneProblem` check removed → "a shard whose process is not in its zone"
  - `--zone` matrix check, `--zones` value check, and each of `--zones` with `--zone`, `--pin`, `--shard` allowed (5) → "arguments: …"
  - zone run in the parent process; shard environment without the zone; `TZ` set but not the table; no `--zone` passed to
    the shard; shard report without its zone (5) → "a local-time program agrees in America/New_York…"
  - `--zones` forwarded to the shards; every zone written to one directory (2) → "runs exactly the zones of spec 007 §10…"
  - matrix stops at the first failing zone; a failing zone forgotten (2) → "one failing zone fails the command…"
  - exit 2 of a zone's run ignored; pin of another zone accepted (2) → "--pin holds a zone's run…"
  - unknown `TZ` accepted; child `TZ` not set; a failed child's output taken as a table; table from `getTimezoneOffset`
    (4) → "is derived in the zone, not in this process…"
  - replay without the zone → "an oracle in another zone's table diverges…"
  - survivor 1: the derivation error left uncaught → test added, "a zone whose table cannot be derived is exit 2…"
  - survivor 2: the `TZ`-in-force check removed → assertion added (`america/new_york`: `Intl` knows it, Node runs it as UTC)
- Regenerated artifacts: unchanged (the Lean grids are byte-identical, `--check`)
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1. `vitest.config.ts` gains one `SPAWNING_TESTS` entry (§8, not in `touches`).
- Open: T-P6-80, filed. The offset table ends in 2041 and Node's daylight-saving rules do not, so a drawn instant after
  2041 can be a false divergence. Measured on the fixture at 5000 cases per function: New York 1, London 4, Troll 1, UTC 0;
  none in any zone at the case counts the tests use. One of London's is instead V8's truncated `getTimezoneOffset`, the
  finding spec 007 §10 records. Also seen: with an oracle that answers in UTC, Troll passes at 40 cases of `hourOf`, since
  its offset is 0 until 2005, so a small run says little about that zone.
- Next: review solo (§9: the diff matches §7 exception (a)). `--zone` on the corpus exits 2: no corpus program reads local time.
