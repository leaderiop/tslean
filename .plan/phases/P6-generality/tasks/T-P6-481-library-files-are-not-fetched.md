---
id: T-P6-481
title: "Opening a project fetches the syntax tree of every library file and throws it away"
phase: P6
lane: front
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T07:51Z
size: S
priority: critical-path
depends_on: [T-P6-477]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/test/project-opening.test.ts"
  - "scripts/record-tsir.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-481 — A library file is not fetched to find out that it is one

> **Filed 2026-12-28T07:51Z under PROTOCOL §16** by obj-O3-375, found while the sweeps of injected panics were measured.

## Goal
`withProject` fetches the source files of the project and no others.

## Why
`withProject` asks the checker process for each file of the program, with its whole syntax tree, and only then whether it is a library file. The tree of the DOM library alone is about 2 MB. Measured on this machine, processor milliseconds of one extraction, both processes: the fixture `panic` (no DOM) 733 → 633, the fixture `expr` (with DOM) 1,288 → 845. Every test that opens a project pays it, and every run of a user.

The checker answers by NAME whether a file is a library's (`getSourceFileMetadata`).

## Instructions
1. Ask by name first; fetch only what is left.
2. The whole result of the extraction (program, outcomes, errors, advisories) is equal to the one before, for every fixture project of the front end and the projects of the corpus.
3. A test that fails when a library file is fetched that nobody asked for.

4. The same in `scripts/record-tsir.mjs` (`loadedFiles`), which fetches each library file only to ask whether it is one.
5. Say what could rely on the fetch: global augmentations, `lib` references, merged declarations. The recorded programs and qadi as one program give the same bytes, the same refusals, the same order. The reviewer is a868d9042a7000864; it lands alone, because it changes the product.

## Acceptance criteria
- [ ] Instruction 2, with the number of projects
- [ ] The test of instruction 3 is red on the code before
- [ ] Processor time of an extraction before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Requests that are asked again in the same run: half of 1,008,000 over 201 fixture projects. Some answers come back with other flags or another symbol id, so a memo there needs a proof of its own.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
