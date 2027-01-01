---
id: T-P6-864
title: "The recorder writes down all that is on the way of a link that a run made"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-01T21:15Z
size: S
priority: critical-path
depends_on: [T-P6-855]
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-864 — The recorder writes down all that is on the way of a link that a run made

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by obj-O1, found in the review of T-P6-855. The gap is older than that task.

## Goal

A green run is used again only when every file of the repository on the way of a link is as it was.

## Why

A test makes a link in its temporary folder that leads into the repository, and then reads through it. The recorder wrote down the link and the file at its very end. Shown in a small trial, it left out:

- a file that the link names and that is not there. When it is made later, the key stays, and the old green is used though the test would read the file
- a folder that the link names and that is not there
- another link of the repository in the middle of the way. When that one is turned elsewhere, the key stays

A link of the repository itself has no such gap, because its state in the key holds the state of all that it leads to. A program behind other mounts has none either: there the recorder goes link by link.

## Plan

1. `folder_links` also follows the link at the end of a path, and writes down what a link names and what is not there. Of a missing folder only the first part that is missing counts: nothing below it can come before it does.
2. It lands with T-P6-855 if it is ready in time, since each change of the recorder ends every key. If not, T-P6-855 lands alone.

## Acceptance

- [ ] Rows for six kinds of such links, each by opening, asking and listing; all six are red with the recorder of T-P6-855
- [ ] The test files about the records and the nine quick checks are green
- [ ] The eleven test files of the study of T-P6-855 have the same records as before, or each new name in them is explained

## Handoff log
