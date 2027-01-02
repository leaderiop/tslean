---
id: T-P6-899
title: "The wall needs no process that happens to have a number"
phase: P6
lane: process
status: claimed
owner: obj-O9
claimed_at: 2027-01-02T15:57Z
size: S
priority: critical-path
depends_on: [T-P6-895]
human_gate: null
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "packages/cli/test/support/walled-library.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-902.md"
  - "docs/cli.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-902
---

# T-P6-899 — The wall is made in a container with few processes too

> **Filed 2027-01-02 under PROTOCOL §16** (O9) by obj-O9, by order of the coordinator. Found in T-P6-895. Reviewer: a91488634540f9860.

## Goal
`verify` builds a proof library behind its wall in a container or a CI job with few processes.

## Why
There it says "bwrap: open /proc/3/ns/ns failed: No such file or directory" and builds nothing. Each `bwrap` since 0.4.0 opens `/proc/<child>/ns` after it has made its child, with any options (`namespace_ids_read`), and stops when it cannot. That is no fault of `bwrap`: since T-P6-816 ours stands in the process namespace of the outer one, by `nsenter`, with the `/proc` of the machine, where the number of its child is another process or none.

## Instructions
1. The inner `bwrap` has a `/proc` of the process namespace that it stands in.
2. The same wall as elsewhere: the same view, the same rights, and every question of the trial.

## Acceptance criteria
- [ ] The cause stands here, with the versions of `bwrap`
- [ ] A row with few processes, on Fedora and in the Ubuntu box: red before, green after
- [ ] The view and the rights behind the wall are equal line by line with those before, on both
- [ ] No weakened wall was run, no damaged proof file made, no security setting of a machine changed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A container that forbids namespaces of users: there is no wall, and the message says so.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
