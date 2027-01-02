---
id: T-P6-852
title: "`getTimezoneOffset` is the exact fraction in Lean and whole minutes in Node, so a theorem about it is PROVEN and false in Node"
phase: P6
lane: lean
status: done
owner: obj-O6
claimed_at: 2027-01-01
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/cli/src/lean/repository-built.ts"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean/Tests/DateZone.lean"
  - "lean/TsLean/Tests/GridDateZones.lean"
  - "packages/drt/src/zones.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/fixtures/date-local-time/zones.json"
  - "scripts/grids/date-zones.mjs"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/changes/CCR-EL-855.md"
  - "packages/drt/test/fixtures/date-zones/input.ts"
  - "packages/translate/test/recorded/**"
  - "proof/TsLeanProofs/Generality/B/TempoProofs.lean"
  - ".plan/reports/P6-generality-b.md"
  - .tasks/decisions/D-17-date-realm-assumptions.md
  - features/step-definitions/ExtractSteps.ts
  - packages/cli/test/verify.test.ts
  - packages/front/src/ownership/realm.ts
  - packages/front/test/date-local-time.test.ts
  - packages/front/test/ownership-realm.test.ts
  - spec/behaviors/004-tier1-ownership.md
  - fixtures/golden/tsir/**
  - spec/components/005-tsir-v0.md
  - .reports/tsl/verify/report.json
  - .reports/tsl/census/generality/census.json
  - .reports/tsl/census/generality/against-node.md
  - packages/cli/test/golden/corpus.report.digest.json
  - .reports/tsl/drt/pr.json
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-855
---

# T-P6-852 — The time zone offset as Node gives it

> **Filed 2027-01-01** by obj-O6 on the order of the coordinator: finding G0-3 of the study of gate 0 (`tsl-gate0-study`, `gate0/theorems/t13-offset-with-seconds`). Reviewer: ab8aa09ce4c03d8c2.

## Goal
What is proven about local time is true in Node, also where the offset of a zone has seconds.

## Why
`secondsStay(t) = !Number.isInteger(d.getTimezoneOffset()) || d.getSeconds() === d.getUTCSeconds()` is PROVEN true for every zone and every whole instant. In Node 22 and 26 it is false in Africa/Monrovia at 0 and in Asia/Kathmandu at -5e12. V8 gives the offset in whole minutes, the model kept the exact fraction of ECMA-262. Spec 007 §10 knew the difference as a finding, and the report does not name it.

## Instructions
1. The model gives what V8 gives: `(t - local) / 60000`, cut toward zero.
2. Spec 007 §10 and 006, the rows and the grid say so, and that we follow V8 where it parts from the standard.
3. The same question for every other function of local time: at offsets with seconds, at the jumps of daylight saving, and at the ends of the range. Each is measured against Node in every zone that Node knows.

## Acceptance criteria
- [x] The theorem of the study is no longer provable, and its negation is proved in a zone with seconds
- [x] The comparison with Node has no divergence of `getTimezoneOffset` in any zone of the matrix, and the matrix has a zone with seconds after 1970
- [x] A table of the neighbours, each measured
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T18:43Z · obj-O6 · claimed → review
- **Which way V8 cuts.** `DateCache::TimezoneOffset` (`deps/v8/src/date/date.h`, read on the branches v22.x and v26.x) divides two integers of C++: toward zero, never `-0`. Measured in Node 22.22.0 and 26.13.0: Africa/Monrovia at 0 gives 44 (exactly 44.5), Asia/Kathmandu at -5e12 gives -341 (exactly -341.27), America/New_York at -3e12 gives 296 (296.03), Europe/Paris -9 (-9.35). The model is now `.int (Int.tdiv (t - localTime t) msPerMinute)`.
- **The finding.** `secondsStay` of the study is a function of the DRT fixture `date-zones` now, so Node and the model are compared on it in every zone. `seconds_do_not_stay` (`lean/TsLean/Tests/DateZone.lean`) proves that the statement does not hold in every zone.
- **Zones.** The comparison ran by `TZ` in nine zones already, and knew the difference as a "finding"; those exceptions are gone from the tests. Africa/Monrovia is the tenth: its offset has seconds until 1972, so also at 0 and the small instants that the generator draws. Only the functions of dates run in it.
- **Theorems.** In `TempoProofs`, `diffDays_addDay_outcome` and `diffDays_addDay` changed: the model answers now where both dates have the same part below a minute, which is every pair with the same offset, and before it stopped. The premise `minutes` is weaker than it was. `verify --gate` of the library: 83 theorems, 83 PROVEN. No other recorded theorem speaks of the offset.
- **The neighbours**, each against the rule of the model (the offset to the millisecond; the earliest instant where a local time is there twice; the offset before the jump where it is not there), in all 419 zones that Node 26 knows and all that Node 22 knows, at each change of offset between 1800 and 2041, before, in and after it, and at both ends of the range:

| Function | Compared (Node 26) | Differences |
|---|---|---|
| `getTimezoneOffset`, cut toward zero | 137,235 | 0 |
| the eight local getters | 137,235 each | 0 |
| the seven local setters, set to what they hold | 136,397 each | 0 |
| `setFullYear` and `setHours` onto a jump | 378,392 and 189,196 | 0 |
| `new Date(y, m, …)` (refused by us, `TSL-E214`) | 189,196 | 0 |
| `Date.parse` of local text | 189,196 | 0 |
| `setHours` across ±8.64e15 | 7,188 | 0 |
| the zone in `toString` (refused by us) | 137,235 | 0: cut toward zero too |

  That holds where the process has not looked up another offset before. Node 22 has no difference at all.
- **A new finding, of Node 26 only.** V8 keeps offsets and takes it that an offset changes at most once in 19 days. Where a zone changed twice within that time, whether it came back or went on to a third offset (Africa/El_Aaiun, 1976), the answer in between depends on earlier calls: in America/Argentina/Tucuman `new Date(1086660000000).getHours()` is 22 in a fresh process and 23 after a read on each side; Asia/Gaza in October 2040 likewise. 14 of the 419 zones have two changes so close. No offset function describes that, so the model cannot follow it: it is outside realm.8, which assumes one function per run, and spec 007 §10 says so now. No zone of the matrix is one.
- **Mutants by hand:** down, up, the other sign, to the nearest, and the fraction of before: 5 of 5 killed by `lean/TsLean/Tests/DateZone.lean`.
- **Tests:** `date-local-time`, `date-string-parse`, `date-zones`, `zone-window` (5,000 cases for each function, ten zones, three seeds, no divergence), `drt-zones` and `drt-local-time` green; the Lean grid (6,089 rows) builds; type check clean. Not run: the whole suites and `pnpm check`.
- **Files beside those of the first list:** the fixture `date-zones/input.ts`, the recordings of it, `TempoProofs.lean` and the report on Tempo; the list on main has them.

### 2027-01-01T19:30Z · obj-O6 · review → review (the words of realm.8)
- The text of the eighth assumption says now: "Node 26 breaks this by itself where a zone changes its offset twice within 19 days: its answer in between can depend on the dates read before". A reader of a report sees that text, and by its letter alone nobody would know this case in it. The short words on the screen are the same as before.
- Every module carries the text, so 53 goldens and 607 recordings have it. Compared value by value with those of before: the goldens differ by these words alone, the recordings by these words and by `contentHash`, which is the hash of what has them (`.tmp/compare.py`, not committed).
- The reviewer asked whether the words should say "comes back to it": measured in Africa/El_Aaiun (1976, -1 h, 0, +1 h), where no offset comes back and Node 26 errs all the same. Spec 007 §10 said it too narrowly and is corrected.
- D-17 has a note on its items 6 and 10.

### 2027-01-01T19:50Z · obj-O6 · review → review (the words of realm.1, and the report)
- On the order of the coordinator the text of the first assumption says also: "and no native code that is loaded into the process, whichever way it got in, changes them or a value of the program" (gate 0, t33: `clientCertEngine` of an agent from a JSON text). It stands in the same files as the eighth, so the goldens and recordings are made once more for both. Spec 005 §2.1 points to it.
- The new texts give the modules of the corpus new hashes, so the comparison with Node (`.reports/tsl/drt/pr.json`, same seed) is made again, then the report and its digest. The comparison differs by the hashes alone: 229 functions, 44,407 cases, no divergence, no rise of what is outside the model. The report differs by the two texts and the hashes alone.
- No other committed result has one of the two texts or the hash of an old recording: the census of qadi, the census of generality, qadi end to end and the scenarios have neither, so nothing is left for the landing but what it always makes.

### 2027-01-02T02:07Z · obj-O7-rev-421 (reviewer) · review → done (837e0250c)
- **Verdict:** yes, given at cf2ae096c and extended to 837e0250c. The seven commits of this task are equal by range-diff on main de6478aab. aec903fa9 below the head is of T-P6-856 and no part of this yes.
- **The eighth commit, 837e0250c:** the last entry of the author says that nothing is left for the landing; the census of generality was. No commit of the task had made it again, and generality-census was red on 6f80661b5. Exactly eight values of census.json change: twelve cases of tempo's `diffDays` and `diffWeeks`, in Paris and Kolkata, go from `fail:nonIntegral` to equal to Node, none differs. Both functions subtract two values of `getTimezoneOffset`, which are whole minutes now.
- **Run by me, at caa6cff14:** Lean built anew, `gen-judge --check` and `spec-changes --check` green, five near files with 53 tests green; the two files of 50d78022e, 72 tests green; all generated files compared, and they differ by the two new texts and the hashes. 837e0250c I checked by reading. Not run by me: whole suites, types, lint, the census, the mutants of drt.
- **Gate of landing place 2** (branch tsl/together-2): GREEN, 36 checks on tree 7b1f67190, the tree of 837e0250c; I read that line in its log. By its report, files / tests, with the files that ran in this gate; the others are reused:
  - front 417 / 24,415 (58 ran); translate 470 / 5,930 (11); cli 134 / 3,271 and 1 skipped (83); drt 53 / 1,156 and 1 skipped (3); features 15 / 231 (12); tsir 65 / 2,775 (none).
- **Conditions of the review, by the same report, all on 837e0250c:** generality-census ran (275 s) and equals the two new files; the proofs of Tempo ran, 83 of 83 PROVEN, 22 of them about a function that was never compared with Node; `gen-judge --check` clean; plan-state green; gate-readers green, 1,369 of 1,369 test files with a record.
- **Not run by anybody here:** `pnpm check`, Stryker, and drt-mutation, which the gate did not choose. The author's `drt-mutation --check-fresh` ended with exit 0; all 717 mutants are older than a shared input, so the next complete run repeats them (D-35).
- **Open:** Node 26 where a zone changes its offset twice within 19 days; the text of realm.8 names it.
