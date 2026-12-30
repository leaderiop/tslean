---
id: T-P6-717
title: "The security notice on minimatch below Stryker is closed"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T17:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "pnpm-workspace.yaml"
  - "pnpm-lock.yaml"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-717 — The notice on minimatch

> **Filed 2026-12-30T17:37Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order.

## Goal
The lock file holds no minimatch that the notice names.

## Why
Dependabot alert 32 (GHSA-p9q2-3w37-w9wr, CVE-2026-162207, medium, development only): a crafted pattern takes too much processor time in minimatch from 11.0.0 to below 11.0.25. We have 11.0.10.

## What is known
- Only `@stryker-mutator/core` brings it in, so only mutation runs use it, with patterns from our own configuration. No user of ts-lean gets it.
- Stryker 10.3.0, the last one, still asks for `~10.2.4`. So the override that T-P6-591 put into `pnpm-workspace.yaml` stays, and only its version changes.
- minimatch 11.0.25 asks for newer versions of its own two packages: `brace-expansion` ^5.1.6 (we have 5.0.12) and `@isaacs/nonrecursive-glob-match` ^1.1.13 (we have 1.1.0). They have to come too.

| Package | New version | Published | Publisher | Install script |
|---|---|---|---|---|
| minimatch | 11.0.25 | 2026-12-25 | GitHub Actions, approved by isaacs | none |
| brace-expansion | 5.1.6 | 2026-12-17 | GitHub Actions, approved by juliangruber | none |
| @isaacs/nonrecursive-glob-match | 1.1.13 | 2026-12-25 | GitHub Actions, approved by isaacs | none |

## Scope
1. Raise the override to 11.0.25, with the smallest versions of the two packages that it accepts, not the ones of the last days.
2. Look at what changed in the published files of the three packages before they are installed. No install script is allowed to run.
3. Show that Stryker still loads, that its patches apply, and that its patterns choose the same files. No mutation run (D-21).

## What applies
- The lock file is in the key of every test record. It lands in the round that ends all records, with T-P6-714, and not before.

## Acceptance criteria
- [ ] The lock file changes in these three packages and the override alone.
- [ ] `pnpm audit` names minimatch no more.
- [ ] Point 3 of the scope, with the numbers in the log.
