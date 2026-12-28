---
id: T-P6-512
title: "the qadi census says that it counts each file as a project of its own, and the count of qadi as a whole is measured once"
phase: P6
lane: evidence
status: in-progress
owner: obj-O9
claimed_at: 2026-12-28T23:02Z
size: S
priority: normal
depends_on: [T-P6-498]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - ".reports/tsl/census/qadi.json"
  - "tests/tsl-census-*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-512 — What the number of the qadi census is about

> **Filed 2026-12-28T13:31Z under PROTOCOL §16** by obj-O6 for O9, on the coordinator's order, from T-P6-498.

## Goal
Whoever reads the count of the qadi census sees what it is a count of, and we know how far it is from the count of qadi opened as a whole.

## Why
`scripts/tsl-census.mjs` opens each file as a project of its own, the file and what it imports (`writeFileTsconfig`). Code that imports the file, or that is handed its state, is outside that project, so nothing looks at it: a declaration can be extracted there and be refused in qadi. The generality census does not have this: it counts what `verify` says of the whole project.

First figures, not of one state and not to be published: `.reports/tsl/census/qadi.json` says 112 of 986 extracted. With all sources of qadi's core opened as one project, main at 683ca45f6 extracted 117 of 995, on a copy of qadi whose commit was not compared with the one of the census. The totals do not show that the published one is too high; they do not exclude it for single declarations either. The comment at `writeFileTsconfig` says that the whole core once broke the connection to the checker ("context canceled"); that run did not.

## Instructions
1. The census says beside its number that each file is a project of its own, and that code outside it is not looked at: in the JSON and in the line it prints.
2. Measure once, on one copy of qadi and one commit: the census as it is, and the core opened as a whole. Compare declaration by declaration: accepted in the small project and refused in the whole (these make the figure too high), and the reverse, each with its code.
3. Write both counts and the difference into the handoff. If the first group is not empty, propose what the published figure should be. ../qadi is only read.

## Acceptance criteria
- [ ] A test holds that the output of the qadi census says what a project is there
- [ ] The handoff has both counts from result files, and the declarations that differ
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
