---
id: T-P6-747
title: "A test file that lost its key by chance gets one again, and the files without a key begin beside the others"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T22:57Z
size: M
priority: critical-path
depends_on: [T-P6-737, T-P6-750]
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/test-record.mjs"
  - "scripts/run-check.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/drt/test/stopped-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-747 — A key lost by chance comes back, and no file waits for the second half

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
The test part of a check is about as long as its longest file, not the sum of two halves, and a green run that lost its key by chance does not cost its file the key in all later checks.

## Why
Main's check of ed19a8663 (2026-12-30, 23:36) had a test part of 565 s: 245 s for the files that run alone, and only then 319 s of vitest for the 21 files that can have no key.
`packages/cli/test/walled-build.test.ts` alone took 313 s of the second half; the next one took 184 s.
- **It can have a key.** 10 of the 24 records it had then have one. 6 lost it to "looks behind mounts at a file whose place here is not known", which looks like a race with a folder that goes away.
- **One such loss stays.** While the text of the test file is the same, `lookUp` answers with the reason, and the file goes to vitest, where no record is made. `two-numbers.test.ts` (46 s) is there for one old compiled file.
- **The halves** are from T-P6-375: vitest starts last because a file that was red alone joins its list.

## Scope
1. Look first whether memory is a reason for the halves too (git log, T-P6-375, T-P6-587). If so, the files of both halves go through one queue with their measured memory, and do not all start at once.
2. The files that are known to have no key begin beside the others. One that was red alone still goes to vitest afterwards.
3. A green run whose reason can be chance is no reason to leave the file to vitest: it runs alone again.
4. The race of `walled-build`: show it before it is repaired. If a folder of ours is removed, repair the test rather than allow the reason.
5. `stopped-worker.test.ts` (78 s, "connects"): look at the cause; repaired here only if it is a line or two.

## What applies
- A second run alone is only for a lost key of a **green** run. A red file never runs a second time by this rule.
- A record is made only from a run that was itself traced whole.
- The files that list processes, read the load or ask git stay as they are.
- `scripts/lib/test-reuse.mjs` is in no key. Nothing that is in every key changes here.

## Acceptance
- [ ] Why the halves are apart, with the commit
- [ ] The race shown, and its repair
- [ ] Rows: a green run with a reason of chance runs alone again and leaves a key; a lasting reason does not; a red file does not run again by this rule; the files without a key begin beside the others and stay under the limit of memory; a file red alone still goes to vitest
- [ ] The clock of the test part of a check of main beside the calculated gain. Less than half of it: it does not land
- [ ] `pnpm check` exits 0

**2026-12-31, a091-successor-2: one more repair, on the word of the reviewer of T-P6-750.** `noteBeside` (T-P6-733) removes its note in two steps: first `owner.json`, then the folder. A gate that is killed in between leaves a note without an owner. It counts for no memory, but nothing clears it. The note goes away in one step now, with `free` of T-P6-750. The branch stands on T-P6-737, which changes `test-reuse.mjs` too.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

**2026-12-30, a091-successor-2: the race of `walled-build` is found, and the tracer stays as it is (the coordinator's decision).**
- **No folder is removed; one is just being made.** A program behind the wall asks for a folder and hears "not there". Another process makes it before the tracer looks, and the tracer finds it. `leave_there` in `scripts/lib/test-record-trace.c` then writes `lost`.
- **Shown** with a small program behind `bwrap`: one process makes 1,500 folders while another asks for each until it is there. One of two runs had no key, with 16 such reasons. With the folders made before, none of two runs lost it. The real `walled-build` was not caught in the act; but all 12 paths with this reason in the kept records are folders of a Lake build, which Lake makes from parallel jobs.
- **Why nothing is changed there:** "not there" and then "there" is a real contradiction for the tracer. Giving up the key is the safe answer, and one run more is a small price. So scope 4 ends here, and `packages/cli/test/walled-build.test.ts` stays as it is.
- **Why the halves are apart:** T-P6-375 (7fc44bbb5). A file that was red alone joins the list of the vitest run, so that run begins last. Memory was not the reason given; T-P6-587 counts it since then in each half by itself.

**2026-12-31, a091-successor-2: why `stopped-worker` has no key.** Its row `lookup` asks for the address of `localhost`. The C library finds two and opens a network socket for each to put them in order, and the tracer gives up the key for that. With the name `127.1` Node makes the same request (`GETADDRINFOREQWRAP`), and no socket is opened: shown under the tracer. One line, in this task.
