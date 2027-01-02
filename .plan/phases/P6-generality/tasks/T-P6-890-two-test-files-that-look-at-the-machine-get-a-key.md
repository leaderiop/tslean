---
id: T-P6-890
title: "Two test files that look at the machine get a key"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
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

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by decision of the coordinator. Reviewer: a92d7a85af4dcdf1b.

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
- [ ] Each of the two files has a key after a run, or the reason why it cannot have one stands here
- [ ] A mutant by hand for each waiver: another reason in the same file still takes the key away
- [ ] The seconds without a key in the next full gate, by reason, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- packages/cli/test/lean-wall (518 s): it tests the protection on the real machine, and a kept green could hide a broken wall. It keeps running (decision of the coordinator).
- The answers of git as a part of a key: 405 s, 1.4 %. See the next change of scripts/lib/test-record.mjs that has to be made anyway (.plan/OBJECTIVES.md, O3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
