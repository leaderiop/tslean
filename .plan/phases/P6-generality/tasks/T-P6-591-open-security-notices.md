---
id: T-P6-591
title: "The open security notices of our dependencies are closed in one change, and none of them reaches a user of ts-lean"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T00:59Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "package.json"
  - "pnpm-lock.yaml"
  - "patches/README.md"
  - "tools/tsgoparse/go.mod"
  - "tools/tsgoparse/go.sum"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-591 — The open security notices

> **Filed 2026-12-29T00:59Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order. Reviewer: a6787355dd8cca3ec.

## Goal

Every open Dependabot notice of the repository is closed by the smallest version that repairs it, with one change of
the lock file, and what we rely on in vitest still holds.

## Why

23 notices are open. Who needs each package (read with `pnpm why` and from the package files, not from the word
`runtime` in the notice):

| Package | Now | Closes at | Who needs it | Reaches a user of ts-lean? |
|---|---|---|---|---|
| vite (critical, high, medium, low) | 8.3.0 | 8.3.7 | vitest, as a peer | no: tests only |
| @vitest/mocker (medium) | 5.0.1 | 5.0.3 | vitest | no: tests only |
| source-map-js (high) | 1.2.1 | 1.2.2 | postcss, of vite | no: tests only |
| undici (high, medium) | 8.11.0 | 8.12.2 | `@effect/platform-node`, a peer of the gherkin tests | no: tests only |
| cross-spawn (critical, high) | 7.0.6 | 7.1.1 | execa, of Stryker; the faults are on Windows | no: mutation runs only |
| minimatch (medium) | 10.2.6 | 11.0.8 | Stryker | no: mutation runs only |
| qs (medium) | 6.15.1 | 6.16.1 | typed-rest-client, of Stryker | no: mutation runs only |
| klauspost/compress (high) | 1.20.0 | 1.20.2 | go.mod of the retired `tools/tsgoparse` | no: not in the binary |

The packages under `packages/` need only typescript, effect, fast-check and z3-solver. vitest stands under `dependencies`
of the root only through `@effect/vitest`; the root is private and nothing is published.

## Instructions

1. vitest 5.0.3 exact. vite 8.3.7 exact as a dev dependency of its own (it is a peer of vitest). An override in `pnpm.overrides`
   only where the package that needs it has no version with the repair (cross-spawn, minimatch, qs, undici as found).
2. Install from the npm registry with the usual lock file. No new install script is allowed to run.
3. List what we rely on in vitest and check each point against the notes of 5.0.2 and 5.0.3: the JSON report, the summary
   lines, our reporters, reuse of results, workers as processes, the sequencer, `vitest/node`.
4. minimatch 11 is a new major version beneath Stryker, and cross-spawn, qs change too: show that Stryker still loads,
   that its file patterns choose the same files, and that both patches still apply.
5. tools/tsgoparse: say what the committed binary contains. Only go.mod and go.sum change; the hash of the binary stays.
6. Every kept result ends with a changed lock file. Lands together with T-P6-589, so that this is paid once.

## Acceptance criteria

- [ ] `pnpm audit` names none of the packages above, and each notice's range excludes the version in the lock file
- [ ] The lock file changes only the packages named here and what they need; no package with an install script is new
- [ ] The points of instruction 3 are listed in the handoff log with the test that shows each
- [ ] Stryker loads and its patterns choose the same files before and after
- [ ] The committed binary of tools/tsgoparse is unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
