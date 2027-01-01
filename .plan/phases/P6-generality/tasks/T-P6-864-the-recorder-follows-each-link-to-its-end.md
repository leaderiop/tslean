---
id: T-P6-864
title: "The recorder writes down all that is on the way of a link that a run made"
phase: P6
lane: process
status: review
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

- [x] Rows for six kinds of such links, each by opening, asking and listing; all six are red with the recorder of T-P6-855
- [x] The test files about the records and the nine quick checks are green
- [ ] The eleven test files of the study of T-P6-855 have the same records as before, or each new name in them is explained

## Handoff log

### 2027-01-01T21:52Z · a4acaf9379d5cf3d7 (obj-O1) · in-progress → review (code 0e747f6b9, branch `tsl/T-P6-864-links`, on T-P6-855 at 8ef809855)
- **What it does:** `folder_links` follows also the link at the end of a path, and writes down the first part behind a link that is missing. `find` says whether the folder is there, so an ordinary missing file costs no walk.
- **An older fault beside it:** the recorder went through its own `/proc/self`. A file that only the recorder had open came into the list of the program. It no longer does. What is reached behind the current folder or the root of a process, by such a link, takes the key.
- **Shown red:** the six kinds of links with the recorder of T-P6-855; the two rows about `/proc` with the first form of this task; the first of them also without the one return in `folder_links`.
- **Green on 0e747f6b9:** the 33 test files about the records (1,096 rows) and the nine quick checks.
- **Review by a92d7a85af4dcdf1b:** yes to the code. Still open is the run of the eleven files of the study, which serves T-P6-855 too.
- Not run: whole suites, `pnpm check`.
