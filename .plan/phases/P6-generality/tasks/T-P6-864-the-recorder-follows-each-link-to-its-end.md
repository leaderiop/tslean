---
id: T-P6-864
title: "The recorder writes down all that is on the way of a link that a run made"
phase: P6
lane: process
status: done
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
- [x] The eleven test files of the study of T-P6-855 have the same records as before, or each new name in them is explained

## Handoff log

### 2027-01-01T21:52Z · a4acaf9379d5cf3d7 (obj-O1) · in-progress → review (code 0e747f6b9, branch `tsl/T-P6-864-links`, on T-P6-855 at 8ef809855)
- **What it does:** `folder_links` follows also the link at the end of a path, and writes down the first part behind a link that is missing. `find` says whether the folder is there, so an ordinary missing file costs no walk.
- **An older fault beside it:** the recorder went through its own `/proc/self`. A file that only the recorder had open came into the list of the program. It no longer does. What is reached behind the current folder or the root of a process, by such a link, takes the key.
- **Shown red:** the six kinds of links with the recorder of T-P6-855; the two rows about `/proc` with the first form of this task; the first of them also without the one return in `folder_links`.
- **Green on 0e747f6b9:** the 33 test files about the records (1,096 rows) and the nine quick checks.
- **Review by a92d7a85af4dcdf1b:** yes to the code. Still open is the run of the eleven files of the study, which serves T-P6-855 too.
- Not run: whole suites, `pnpm check`.

### 2027-01-02T09:00Z · a091-successor-2 (obj-O3) (reviewer) · review → done (6f6aaa6c3)
- **Read:** 0e747f6b9. In the landing it is cb9245c42; since my review it was only rebased together with T-P6-855.
- **The open box:** the eleven files of the study, compared inside one run with the first commits of T-P6-855 and with this one: the lists are the same. So are those of the 1,016 test files of front, translate and cli. Both numbers stand in the log of T-P6-855.
- **In the landing round,** the records of the new recorder against main's newest: of 503 files of which no source changed 7 lack paths, and main's own recorder gives both lists for each of the 7. 1,013 of 1,016 files have a key.
- **One time of the round was asked about:** another-program took 714 s there, beside its own second copy. Alone and in turn on the same tree it took 118.5 and 116.9 s with the new recorder and 150.2 and 124.2 s with main's; processor time 133 and 139 s against 151 and 145 s.
- **Gate of landing place 2; I read its log.** On 6f6aaa6c3 (tree ca65706cb), 08:50 to 09:49: 30 checks green, none red and none repeated. Among them front-first 972 s, front-suite 1,575 s, cli-suite 2,173 s, script-tests 2,965 s, translate-first 432 s and drt-suite 423 s. lean-build, outcomes, emission and drt-pr were kept from earlier green runs on the same inputs.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
