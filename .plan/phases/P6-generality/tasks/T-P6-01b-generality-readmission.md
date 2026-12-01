---
id: T-P6-01b
title: "Re-admit the generality corpus under D-13: vendor what the rule selects (expected @std/semver@f834d02 and @formkit/tempo@e80e7f2), record each library's D-13 gate config, keep zod unchanged"
phase: P6
lane: process
status: in-progress
owner: wf18-impl-T-P6-01b
claimed_at: 2026-12-01T04:34:38Z
size: M
priority: critical-path
depends_on: [T-P6-01]
human_gate: H-14
touches:
  - "fixtures/generality/**"
  - "scripts/fetch-generality.sh"
  - "THIRD_PARTY_NOTICES.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-01b — Re-admit the generality corpus under D-13

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path · Human gate: **H-14** (Resolved 2026-12-01; the owner accepts the MIT licences of denoland/std and formkit/tempo)
> **Depends on:** [T-P6-01](T-P6-01-generality-select.md)
> **Filed by:** wf17-plan-H14 (H-14 plan change 9). T-P6-01 is `done`, so the re-admission is a new task rather than a reopened one.
> **Unblocks:** [T-P6-28](T-P6-28-extract-crash-freedom.md), [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-32](T-P6-32-date-intl-model.md), [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

The generality corpus is the one [D-13](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) selects, applied mechanically: one library per H-4 kind, each vendored at a pinned commit under `fixtures/generality/<name>@<sha>/` with a `tsconfig.ts-lean.json` equal to its D-13 gate config, and `tsc --noEmit` exiting 0 under it with no source edit. luxon@4262a38 and compare-versions@497a7e0 stay vendored (they become the census `controls`, T-P6-29).

## Why

H-14 (owner, 2026-12-01): T-P6-01's two deviations are corrected under criteria that predate the measurement. The selection is **confirmed by this task applying the rule**, not by the panel's expectation.

## Read first

- D-13 (all of it: criteria C1-C7, §2 line count, §3 gate config, §4 tie-break, §5 candidate log, §6 pre-registered properties)
- `scripts/fetch-generality.sh` (per-library pinned SHA, tarball sha256, `--verify`), the T-P6-01 handoff (naming, `tsconfig.ts-lean.json` beside the upstream config)

## Deliverables

- expected: `fixtures/generality/std-semver@f834d02/` (the `semver/` subtree of `denoland/std@f834d0223364361169314833e3c7a8f62ce11d58`, with a checksum of the subtree since the tarball is the whole monorepo; `tsconfig.ts-lean.json`: strict family on, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on, `nodenext`, `allowImportingTsExtensions`) and `fixtures/generality/tempo@e80e7f2/` (`formkit/tempo@e80e7f2d65cf429a086ee8fe9c1adb07b81c9917`, `src/` with its `__tests__`; `tsconfig.ts-lean.json`: strict family on, both flags off, `moduleResolution: bundler`), or whatever D-13 selects instead
- zod@ca42965: source unchanged; its `tsconfig.ts-lean.json` checked against D-13 §3 (both flags off) and the result recorded
- `scripts/fetch-generality.sh` pins and sha256 values, `--verify` covering the new trees
- `THIRD_PARTY_NOTICES.md` MIT entries for denoland/std and formkit/tempo; `fixtures/README.md` provenance rows (born: T-P6-01b; D-13)

## Instructions

1. Apply D-13 to the candidate log in order, per kind: C1-C7, then §3, then §4 if two candidates remain. Re-measure on the trees you fetch (line count by §2, licence, imports, `tsc` exit with and without the two flags) and put the table in the handoff. Your numbers are the record.
2. If @std/semver counts under 2,000 lines by §2, or any expected pick fails a criterion, apply the rule to the next candidate and record it; if no candidate of a kind passes, stop and report to the owner (a widening of the 2-10 kLOC window is an owner fallback, D-13).
3. Do not run `ts-lean extract`, `verify` or the census on the new trees in this task: D-13 forbids scoring before T-P6-26 and T-P6-27 land; the census is T-P6-29.
4. Do not edit any vendored source; no provenance patch (D-13 C6).

## Acceptance criteria

- [ ] `sh scripts/fetch-generality.sh --verify` → exit 0 for every library
- [ ] each admitted library passes `node_modules/.bin/tsc -p fixtures/generality/<lib>/tsconfig.ts-lean.json --noEmit` → exit 0, and its config matches D-13 §3 (the two flags on exactly when `tsc` exits 0 with them on)
- [ ] the handoff carries the D-13 table re-measured on the fetched trees, the selection, and the tie-break figures if one was needed
- [ ] THIRD_PARTY_NOTICES and fixtures/README rows are present for each new tree
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5; the diff touches `scripts/**`, so the implementer runs it once too, §7 exception (a)), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never pick a library yourself (§11 rule 2): apply D-13. If the rule and the expectation disagree, the rule wins and the handoff says so.
- `denoland/std` is a monorepo: vendor only `semver/` (with the root `LICENSE`), and make `--verify` compare only that subtree.

## Out of scope

- The census (T-P6-29); properties (T-P6-03a/b/c); removing luxon or compare-versions (they stay as controls)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
