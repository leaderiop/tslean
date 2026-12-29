---
id: T-P6-589
title: "A forced run that is red or broken off leaves the old green record: it goes before the run and comes back at a green end only"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-29T00:49Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/step-record.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/lib/output-store.mjs"
  - "scripts/lib/record-key.mjs"
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/test-record.mjs"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/test-reuse*.test.ts"
  - "tests/compare-outputs.test.ts"
  - "scripts/lib/marks.mjs"
  - "scripts/lib/run-marks.mjs"
  - "scripts/lib/live-reporter.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/kept-results.test.ts"
  - "tests/check-order.test.ts"
  - "tests/test-record.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/blocking-calls-guard.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-589 — A record goes before the run

> **Filed 2026-12-29T00:48Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order, from the review of T-P6-584.

## Goal
After a run that did not end green, no kept result with the same inputs is green, whatever ended the run.

## Why
A forced run (`--fresh`, `TSL_CHECK_FRESH=1`, the daily check) exists to find a wrong record. The old record stays in its place while that run goes on, and only some of its ends take it away. In the other cases the next ordinary run reads it and is green. Each "stays" below was tried on main 9c83959fe with a record folder of its own, and the next ordinary run was green from the record.

| Kept result | Red end | Exception before the comparison | Process ended | Forced run |
|---|---|---|---|---|
| Check steps, `scripts/lib/step-record.mjs` | dropped | dropped (`timed` catches it) | **stays** (SIGTERM and SIGKILL) | runs; same as the columns before |
| Suites, `scripts/lib/suite-record.mjs` with `scripts/heavy.mjs` | a red record takes its place | no comparison in it | **stays** (SIGTERM and SIGKILL) | runs; see the next row |
| Test files, after a forced suite that was red | **stays**: `heavy.mjs --fresh` starts vitest itself and does not look at the records of the files. The next suite takes them and records the whole suite as green again | the same | **stays** | the same |
| Test files, `scripts/lib/test-reuse.mjs` (`test-record.mjs run --fresh`, forced and daily full check) | dropped, and the reuse goes OFF | **stays** when vitest dies without a report (`results === null`) | **stays** | the same |
| Compared outputs, `scripts/lib/output-baseline.mjs` | another result takes its place | **stays** when the program gives no answer; by reading also after `CannotCompare` | stays, by reading: it is written at the end | `--fresh`: the same |
| Answers of Lean, `packages/translate/test/support/lean-probe-cache.ts` | **stays**: with `TSL_LEAN_PROBE_CACHE=off`, which a forced run sets, nothing is compared or dropped | the same | the same | the same |

Without a fault, by reading: the gate (`scripts/gate.mjs`) writes "no result" before each check starts, which is the pattern to take over, and `tests/gate.test.ts` has the row for a gate that is ended. The committed files (censuses, `drt/mutation.json`, goldens) are written at a complete end only, and it is a check step that says whether they are right. `makers.kept` of `scripts/gate-together.mjs` is asked before a maker runs and has no forced mode.

Not known: whether a check on this machine has ever been green because of this.

## Instructions
1. One shared rule for all stores: take the record of exactly these inputs away before the run starts; write one at a green end only. No list of the ends that have to drop it.
2. A forced run of the test files compares with the records and measures none. Hold what was taken away in memory, and write the same record back, with its old age, for each file that is green with the same counts. Otherwise each daily check would cost the measurement of every file. `dropRecord` takes every record of a file; here only the one of this key goes.
3. A forced suite goes through `test-record.mjs run --fresh`, so the records of its files are compared too.
4. A forced run asks Lean again and compares: another answer than the kept one is said and takes its place. `off` for other reasons stays what it is.
5. The record of Lean's part in `scripts/tsl-census.mjs` (T-P6-584) gets this from `openRecord`; its own repair does not wait for this task.
6. The price is part of the work: a check that is ended loses the records it had taken away. State how much a daily check of main that is ended costs the next one, in processor seconds. If that is too much, take the record of a file away when the run of that file starts, not all at once.

### Amended 2026-12-29 by the coordinator, after obj-O6-rev (ab8aa09ce4c03d8c2)
This replaces "hold in memory" (1, 2) and "takes its place" (4). A mark on disk ends what is kept, at the smallest unit and just before it starts.
1. The mark goes only after the unit was green and compared with its record, file by file.
2. It is on disk before the first line of the file runs.
3. It names its run. A green run that began before the mark does not clear it.
4. Older branches know no marks, so the keys of every store change.
5. An answer of Lean that is not given again is a wrong record: red, named, reuse off.
6. A forced check took records of the steps beside the tests (6c712532b: 81, 88-census-generality-fresh, 89-generality-proofs, 90), because `runTests` deleted `TSL_CHECK_FRESH`. Whether a check is forced is decided once and handed on; its end says how many steps, suites and files came from records, counted where they are taken.

## Acceptance criteria
- [x] For each store and each of the four ends a row, red before for each "stays" of the table: the next ordinary run does not answer from the record
- [x] A forced run that is green leaves the records of the same inputs, with their old age, and the next ordinary run uses them
- [x] The records of the same test file under other keys stay
- [x] Two runs at once, one of them forced: the green end of the other may write its record, and a red forced end leaves none of its own inputs
- [ ] The processor seconds of a green forced check are the same as before, within the noise
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T04:35Z · obj-O3-rev-409 · ready for the last look
(The amendment above names the reviewer wrongly: he is obj-O7-rev-421, ab8aa09ce4c03d8c2.)
- **The rule** (`scripts/lib/marks.mjs`): before work is done again, an empty file `<hash of the result>.<time>.<run>` is placed beside the store. A kept result counts only when its run began after every mark on it, not in the same millisecond either. A run takes its own mark away, at a green end that gave what is kept. No list of the ways a run can end is needed.
- **The unit:** a test file when it is queued, before its first line runs (`run-marks.mjs`, `live-reporter.mjs`); a step; a suite; a program in `compare-outputs`; a question to Lean. The text of `marks.mjs` is in the keys of every store, so all kept results end once with this landing.
- **Marks and age:** they are dropped after 14 days. Answers of Lean and compared outputs are kept as long as they are used, so a marked one would have counted again. One mark on everything up to that time takes the place of the dropped ones.
- **Lean:** a forced run sets `TSL_LEAN_PROBE_CACHE=again`: Lean runs, and its answer is compared. Another answer is red and named, and the reuse is off until `on`. An equal one is kept anew.
- **Forced is decided once** in `run-check.mjs`; the steps beside the tests still see it. The end of a forced check says how many steps, suites and files were taken from records, and is red when that is not 0. It counts its own process only. `90-report-claims` runs `--twice` in the daily check now, as it was meant to.

**Red before.** The rows on 525311b3f: kept-results 18 of 18 (three commands, six ends), step-record 6, suite-record 2, check-order 1, compare-outputs 5. After an ended run the reason was "heavy: REUSED". Not run on the old code: the rows of Lean, which has no mode there that compares, and the rows added after this run.

**Mistakes by hand:** 64, one at a time, none in code that ends processes.
- 60 are caught, 17 of them only by rows that they asked for.
- One is caught only together with a second mistake: the red end of a forced check that took a record. It is a net under the rule, and nothing reaches it while the rule holds. With both, the check says "it took 3 steps … THAT IS NOT NOTHING" and is red.
- One is harmless: the mark on everything is written again though nothing has changed.
- One showed a line without effect in `test-reuse.mjs`, which is gone.
- One is caught by no row: the key of `compare-outputs` without the text of `marks.mjs`.

**What it costs**
- A green forced check: about 130 ms of processor time for each question to Lean, for its key twice; a mark 0.1 ms. By calculation about 700 questions in a check, so near 90 s of about 10,000 s. A whole check before and after was not measured.
- An ended daily check: only what was running. By the times in the records typically 4 to 8 files, 60 to 120 s; the worst case, the 8 longest at once, about 3,050 s; and the steps that ran, and suites that are put together again.

**Does Lean answer the same each time?** 76 of the 302 files that ask it, twice with `again` on a store of their own: 175 answers compared at a load of 45 to 66, none different; 664 of 664 tests green both times.

**Limits**
- A run of a file whose list of inputs nobody knows yet has no place for a mark. A second run of it at the same time is not covered; its record is marked at a red end.
- A vitest that lives on after a SIGKILL of its queue and ends a file green takes the mark of that file away. The file was green and compared; the mark on the suite stays.

**Runs on c79f1f5e7:** the changed test files with blocking-calls-guard, vitest-projects, declared-inputs, gate-readers and memory-scope: 15 files, 920 of 920 green; the typecheck is green. Not run: the whole suites, `pnpm check`.

**Lands** with T-P6-590 and T-P6-591 in gate B, so that the kept results end once.

### 2026-12-29T05:05Z · obj-O3-rev-409 · a correction to the mistakes by hand
- 59 of the 64 are caught, not 60. Number 22, the key of a test file without the exception for `TSL_TEST_MARKS`, was called caught because of a row that was red by chance: `test-reuse.test.ts`, "a run that is interrupted has ended when the answer comes". With the mistake in place that row is green 5 times of 5, and the rows about marks are green too.
- The exception has no effect of its own: the reporter takes the variable away before a test starts, and a row holds that (`kept-results`, each LEAF). It stays as a second guard.
- That row is from T-P6-479 (008f2e0a2) and is red now and then: once in 659 tests on the branch of T-P6-520, green in 10 of 10 repeats there. Its line `collected, not only told to end` looks once for the process. Not looked into further here.

### 2026-12-29T04:11Z · obj-O7-rev-421 · review → done
(The entry above has local time; it was written at 04:08Z.)
- **Read:** the whole code change, f9911f48a..97976e0d8, and what is new up to c79f1f5e7; b4dc3ac97 changes this file only. No way found by which a kept result counts after a run that did not end green, beyond the two limits named above.
- **The removed line** in `test-reuse.mjs` is right to go: the reporter clears the mark of a green file without a record that counts, and a mark that stays costs one run only.
- **Run by me on d0c13dd3f**, low weight: kept-results 43, compare-outputs 101, check-order 7, test-reuse 71, test-reuse-commands 10, test-reuse-answers 1, test-record 180, lean-probe-cache 147, all green. On 97976e0d8: step-record 146 and suite-record 85 green.
- **My trials** on 97976e0d8, the cases of the table that stayed green on main: a forced suite that is red or ended by SIGTERM or SIGKILL, a step ended by either, a wrong kept answer of Lean, a comparison without an answer. Each runs its work again.
- **Mistakes by hand:** the author's; not repeated by me. The criterion is met with what is named above: one that no row catches (the text of `marks.mjs` in the key of `compare-outputs`; I read that it is there), and three that change nothing or are second guards.
- **"Red before"** holds for the rows run on 525311b3f. The rows of Lean could not run there; my trial of a wrong kept answer stands for them.
- **Not met as written, accepted:** the processor time of a forced check. It was not measured, and by calculation it is near 1 % more, for asking the key of each Lean question twice. The box stays open; the first forced check after the landing gives the number.
- **Not run:** the whole suites, `pnpm check`.
