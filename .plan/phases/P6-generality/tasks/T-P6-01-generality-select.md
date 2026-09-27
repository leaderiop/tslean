---
id: T-P6-01
title: "Select and vendor the generality corpus"
phase: P6
lane: process
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T09:52:25Z
size: M
priority: normal
depends_on: [T-M0-03]
human_gate: H-4
touches:
  - "fixtures/generality/**"
  - "scripts/fetch-generality.sh"
  - "THIRD_PARTY_NOTICES.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-01 — Select and vendor the generality corpus

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** normal · Human gate: **H-4** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-M0-03](../../M0-stabilize/tasks/T-M0-03-license.md)
> **Unblocks:** [T-P6-02](T-P6-02-generality-census.md)

## Goal

Three OSS TS libraries chosen by the human (H-4) are vendored at pinned commits under `fixtures/generality/<name>@<sha>/` via a reproducible fetch script, with license notices and a `tsconfig.json` each that type-checks under the ts-lean required options.

## Why

TSL-C3: generality has to be measured on code not written for the verifier (the same principle as the qadi pilot, `.research/09`). Run it as early as H-4 allows (it depends only on the license), so C3 baselines exist at P0/P2/P4 as `.research/09` specifies (review gate consistency).

## Read first

- [DECISIONS-NEEDED H-4](../../../DECISIONS-NEEDED.md)

## Deliverables

- the fetch script (pinned SHAs, checksum verification)
- the vendored sources + notices
- tsconfigs + provenance rows

## Instructions

1. Prefer libraries with pure logic, few dependencies and an existing test suite (useful as extra DRT oracles).

## Acceptance criteria

- [x] `sh scripts/fetch-generality.sh --verify` exits 0
- [x] each library passes `tsc --noEmit` under its tsconfig
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never pick the libraries yourself (H-4).

## Out of scope

- Running the census (T-P6-02)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T10:22Z · omp-proc-m0-06 · in-progress → review
- Did: evaluated the three H-4-approved candidate kinds against reachability in this environment (GitHub api/codeload access is repo-selective: npm/semver and dayjs are 404 here, colinhacks/moment/omichelsen/fabian-hiller are reachable) and the hard criteria, then vendored: `fixtures/generality/luxon@4262a38/` (date-arithmetic core, moment/luxon v3.7.2 @ 4262a38d, MIT, src 8,374 LOC + upstream test/), `fixtures/generality/zod@ca42965/` (validation/parsing, colinhacks/zod v3.23.8 @ ca42965d, MIT, src 7,035 LOC excluding the vendored upstream test suite, which is kept as DRT oracles), `fixtures/generality/compare-versions@497a7e0/` (semver, omichelsen/compare-versions v6.1.1 @ 497a7e0c, MIT, src 245 LOC + upstream tests). `scripts/fetch-generality.sh`: per-library pinned commit SHA + tarball sha256 (mismatch exits 1), extraction pruned to sources + tests + LICENSE + package.json, `--verify` re-fetches to a temp dir and `diff -r` against the committed trees. Each library carries `tsconfig.ts-lean.json` (strict, nodenext, noEmit, types: []) — named separately because zod's and compare-versions' UPSTREAM tsconfig.json files are part of the vendored content and the fetch must not clobber the gate config. THIRD_PARTY_NOTICES.md carries all three MIT texts + copyright lines; fixtures/README.md revision 1.20 adds the three provenance rows (born: delivered T-P6-01).
- Acceptance: `sh scripts/fetch-generality.sh --verify` → exit 0, all three trees "match the committed tree"; `node_modules/.bin/tsc -p <lib>/tsconfig.ts-lean.json --noEmit` → exit 0 for all three; `pnpm check` → exit 0 on the branch (ratchet within baseline, determinism 47/47, dashboard 32/32 + 36/36 0 misfires, Vitest green, TsLean axiom audits clean, package typecheck); `node scripts/check-plan.mjs` → exit 0 (150 tasks); `git diff --stat main...HEAD` → touches only (+ this task file): fixtures/generality (191 files), scripts/fetch-generality.sh, THIRD_PARTY_NOTICES.md, fixtures/README.md.
- Evidence: branch `tsl/T-P6-01-generality-corpus` at the review flip; worktree `../tsl-T-P6-01`; pins — compare-versions v6.1.1 @ 497a7e0c5fc00c6bb16f3aa81ce32fe2acdd43cd, luxon v3.7.2 @ 4262a38ded7762e22608a9feb9f117b40d338ced, zod v3.23.8 @ ca42965df46b2f7e2747db29c40a26bcb32a51d5 (cross-checked against npm registry gitHead where present); tarball sha256s embedded in scripts/fetch-generality.sh.
- Deviations: (1) the semver KIND is served by compare-versions at 245 src LOC — UNDER the approved 2–10 kLOC window; the canonical npm/semver (3.4k LOC) was evaluated FIRST and rejected on two grounds: its codeload/git endpoints are unreachable from this environment (404 — a fetch script depending on it could never verify) and its license is ISC, not the approved MIT/Apache. The owner may veto at review. (2) luxon's sources are JavaScript (not TS) — its tsconfig.ts-lean.json therefore sets allowJs without checkJs; the tsc gate for luxon proves parse+resolve under the required options rather than strict type-checking. (3) zod's vendored tree excludes its own `configs/` + benchmarks type deps by exclude entries in tsconfig.ts-lean.json (benchmarks import the non-vendored `benchmark` package). No CCR: no spec/ document is touched.
- Open: owner review of the three concrete picks (H-4 allows veto at review — especially the compare-versions size deviation).
- Next: T-P6-02 runs the census over these trees (its tsconfig consumption should use tsconfig.ts-lean.json, not upstream configs).
