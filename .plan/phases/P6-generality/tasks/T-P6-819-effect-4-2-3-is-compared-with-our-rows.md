---
id: T-P6-819
title: "effect 4.2.3 is pinned as a release that was compared with our rows"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T11:28Z
size: S
priority: normal
depends_on: [T-P6-805]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/cli/test/effect-release-report.test.ts"
  - "scripts/effect-releases.mjs"
  - "tests/effect-releases.test.ts"
  - "spec/changes/CCR-EL-836.md"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/011-effect-adapter.md"
  - "packages/front/test/module-state-package.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-836
---

# T-P6-819 — effect 4.2.3 is compared with our rows, then pinned

> **Filed 2027-01-01 under PROTOCOL §16** by obj-O9, on the order of the coordinator: a slice of its own after T-P6-805.

## Goal

A report on a project with `effect` 4.2.3 says that its copy was compared with our rows. `Record.keys` and `Record.size` are read functions there too.

## Why

The package was compared with 4.0.0-rc.117 and 4.1.2 before this task was filed (sha512 of the archive checked against npm). What was found is the work of this task to write down:

- 235 programs of ports, layers and the classes of `Data`, and 9,000 random effects: no difference.
- Three differences in schemas. All three are handled by T-P6-805: two literals of a key that name one property, an inherited member of `Object.prototype`, `NumberFromString` of -0.
- The fixtures that use effect, extracted with each release: the same 2,500 outcomes, but for the two rows of `Record.keys` and `Record.size`, whose file nobody had read for 4.2.3.

## Instructions

1. Write the release into `COMPARED_RELEASES`, and the hashes of `Record.js` and of the index into the lists of read files. Read both functions first.
2. Compare the copy with the archive of npm, as for 4.1.2.
3. Extract the fixtures again with 4.2.3: no outcome differs from 4.1.2.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/effect-release.test.ts` → exit 0, with 4.2.3 as a compared release
- [ ] The handoff names the files that changed and were read, and what each difference does
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
