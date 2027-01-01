---
id: T-P6-805
title: "effect 4.1.2, which qadi uses, was never compared with our rows: of the 62 core files of 4.0.0-rc.117, 49 have other content there"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T09:02Z
size: M
priority: critical-path
depends_on: [T-P6-804, T-P6-806]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/cli/test/effect-release-report.test.ts"
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/makes.ts"
  - "packages/front/test/fixtures/schema-load/throws.ts"
  - "packages/front/test/fixtures/schema-load/same-name.ts"
  - "scripts/effect-releases.mjs"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-815.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-815
---

# T-P6-805 — effect 4.1.2 is compared with our rows, then pinned

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O6, on the order of the coordinator. It is taken directly after T-P6-804.

## Goal

The rows are compared with `effect` 4.1.2, so that the reports of qadi can say that its copy is one that the rows were compared with. A difference in behaviour is a wrong model and goes to the coordinator at once.

## Plan

1. The examples of each row run against 4.0.0-rc.117 and 4.1.2, and both give what the model says.
2. In the files that the rows describe, each difference between the two releases is read.
3. Without a difference in behaviour, 4.1.2 is pinned beside rc.117, after a comparison of its copy with pnpm's own record.

## Acceptance criteria

- [ ] Each row has an example that ran on both releases, and the handoff names the rows and the results
- [ ] The handoff names each file that differs and was read, and what the difference does
- [ ] `npx vitest run packages/front/test/effect-release.test.ts` → exit 0, with 4.1.2 as a compared release
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
