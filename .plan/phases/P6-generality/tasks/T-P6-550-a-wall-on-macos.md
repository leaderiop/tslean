---
id: T-P6-550
title: "Does macOS offer a wall for the build of a proof library?"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-472]
human_gate: null
touches:
  - "docs/getting-started.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-550 — A wall on macOS

> **Filed 2026-12-28T18:52Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from T-P6-472.

## Goal
We know whether macOS offers what T-P6-472 needs. The task promises no wall there.

## Why
T-P6-472 builds the proofs of a user behind `bwrap`, which is there on Linux only. On macOS `verify` refuses them, or runs with `--trust-proof-build`, and then no theorem reaches the highest claim level. The study of T-P6-472 named `sandbox-exec` (files and network, inherited by children, called deprecated by Apple) and found nothing like a process namespace. Nothing was tried.

## Instructions
1. On a real macOS: what `sandbox-exec` holds of the probe of T-P6-472, and how all processes of a build can be ended.
2. Say what is missing for the same claim, and what each way would cost. A virtual machine with Linux is one of the ways.

## Acceptance criteria
- [ ] A table as in the study of T-P6-472, each entry tried or marked as not tried
- [ ] The documentation says what holds on macOS
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
