---
id: T-P6-890
title: "Two test files that look at the machine get a key"
phase: P6
lane: process
status: review
owner: obj-landing-2
claimed_at: 2027-01-02T15:22Z
size: S
priority: critical-path
depends_on: [T-P6-885]
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/gate-stages.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-890 — Two test files that look at the machine get a key

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by decision of the coordinator. Reviewer: a91488634540f9860 (before 15:40: a92d7a85af4dcdf1b).

## Goal
`gate-stages` and `suite-record` have a key, so that they run again only when something they read has changed.

## Why
In the full gate of e3205ff09 (2027-01-02, 11:11) 2,405 of 28,653 s ran without a key, 8.4 %. The most frequent reason is "lists the processes of the machine", mostly together with the load and the disk. A file whose rows do not depend on the real answer can waive such a reason (`scripts/lib/declared-inputs.mjs`):

| File | Seconds | Reasons |
|---|---|---|
| tests/gate-stages | 240 | asks the disk, reads the load: its sibling files waive both |
| tests/suite-record | 193 | lists the processes, beside the disk and the load, which it waives already |

## Instructions
1. For each reason: which row causes it, and why no row depends on the real answer. That stands as a comment beside the waiver, as for the other files. Where a row does depend on it, the row is changed or the file stays without a key.
2. `suite-record` gets its waiver only when that is shown for every row.
3. Not in scripts/lib/test-record.mjs: its text is in every key, and a change there voids every record once.

## Acceptance criteria
- [x] Each of the two files has a key after a run, or the reason why it cannot have one stands here
- [x] A mutant by hand for each waiver: another reason in the same file still takes the key away
- [ ] The seconds without a key in the next full gate, by reason, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- packages/cli/test/lean-wall (518 s): it tests the protection on the real machine, and a kept green could hide a broken wall. It keeps running (decision of the coordinator).
- The answers of git as a part of a key: 405 s, 1.4 %. See the next change of scripts/lib/test-record.mjs that has to be made anyway (.plan/OBJECTIVES.md, O3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T15:22Z · obj-landing-2 · todo → review (b3c903f2c, branch tsl/T-P6-890)
- **gate-stages** waives the disk and the load, as the other files of the gate do. No row depends on them: the gate refuses a full disk before it starts, so that run is red and leaves no record; and whether the processor has room for the second stage is set by `tests/support/gate-world.ts`, always with the file `ahead` and else never.
- **suite-record** waives the list of the processes too. Each row was traced alone: exactly two of the 87 cause this reason, "a run that dies of its memory" and "a suite ended by a signal". There `killTree` and `runCommand` look for what the ended run had started, by its number and by a word of its own. What else runs is left out by both, and tests/memory-scope.test.ts and tests/run-command.test.ts hold that.
- **A third reason was hidden behind these:** the folder of the guard for `rm`, which stands first in the PATH of an agent's shell, gets a new time with each command of an agent. 73 kept records of `suite-record` name it, so the file would still have had no key. Its time alone is waived now. Its programs are in every key already, and one that changes during the run still takes the key.
- **Result:** `test-record.mjs measure` gives both a key. gate-stages took 152 s there and suite-record 24 s.
- `gate-readers` (172 records) and `run-command` (48) name that folder too, beside other reasons. They are not changed here.
- **Wrong versions by hand**, in tests/declared-inputs.test.ts: everything below the folder is waived; the folder is waived for every file; it stays in the lists: each red. That a waiver hides no other reason is held by the rows "waives no other one" and "a skipped test is never waived".
- **Acceptance:** declared-inputs, declarations, suite-record and gate-stages → exit 0, 168 rows. documents, static-steps, guards, source-readers, source-rows, test-lists → exit 0.
- **Open:** the seconds without a key in the next full gate. The box stays empty until then.
- Not run: `pnpm check` (§9.2), Stryker. To go back: revert the one commit.
