---
id: T-P6-29
title: "Generality census: luxon and compare-versions move to a non-scored `controls` group (last rows frozen in retired.md), a per-library type-input line, and the re-measurement of the D-13 corpus"
phase: P6
lane: evidence
status: in-progress
owner: wf30-impl-T-P6-29
claimed_at: 2026-12-01T15:10:25Z
size: M
priority: critical-path
depends_on: [T-P6-01b, T-P6-26, T-P6-27, T-P6-28, T-P6-04]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-generality.mjs"
  - "tests/census-generality.test.ts"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-29 — Census controls group, retired rows, type-input line

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** critical-path
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (the D-13 corpus), [T-P6-26](T-P6-26-per-flag-strict-gate.md) and [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md) (no D-13 library is scored before the gate bug and clause (e) land: H-14 scheduling), [T-P6-28](T-P6-28-extract-crash-freedom.md) (crash freedom), [T-P6-04](T-P6-04-any-typed-boundaries.md) (the `any` origin and the `allowJs` refusal the controls' expectation rests on)
> **Filed by:** wf17-plan-H14 (H-14 plan change 10; D-13 §7).
> **Unblocks:** [T-P6-33](T-P6-33-tsl-c3-counting-definition.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`node scripts/tsl-census.mjs --corpus generality` scores only the D-13 corpus (@std/semver, @formkit/tempo, zod), reports luxon@4262a38 and compare-versions@497a7e0 in a non-scored `controls` group whose hard expectation is 0 declarations extracted from unchecked input, and prints a per-library type-input line. The last scored rows of the retired libraries are frozen in `.reports/tsl/census/generality/retired.md`.

## Why

H-14 and D-13 §7. Without the split the census would mix the retired libraries into TSL-C3; without the frozen rows the change would hide the 3.08 % baseline it replaces.

## Read first

- [D-13](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) §3 (gate configs), §7 (controls)
- `scripts/tsl-census-generality.mjs` (one CLI process per library), `scripts/lib/census-generality.mjs` (the pure half; `extractionRate` at line ~306)
- `.reports/tsl/census/generality/report.md` and `census.json` at `11abcc5b` (the last scored rows)

## Deliverables

- the group membership as data (scored vs `controls`), never inferred from results
- `retired.md`: the luxon and compare-versions rows and the corpus TSL-C3 (3.08 %, 19/617) exactly as committed at `11abcc5b`, with the commit named
- per library, a type-input line: its D-13 gate config (strict family; the two flags on/off), the `tsc` error count under that config (0), `TSL-E100` counts by origin (T-P6-04), and the clause-(e) site refusals (T-P6-27's codes)
- the controls line: declarations extracted from unchecked input (must be 0) as a hard check of the census (`--check` fails otherwise)
- the regenerated census over the D-13 corpus

## Instructions

1. Keep the TSL-C3 counting definition as it is here: changing it is T-P6-33 (H-15). Report the scored rate with today's definition.
2. Copy the retired rows from `git show 11abcc5b:.reports/tsl/census/generality/census.json` (and `report.md`); do not re-measure them.
3. Link `retired.md` from `report.md`.

## Acceptance criteria

- [ ] the census separates `scored` and `controls`; the controls show 0 declarations extracted from unchecked input — `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [ ] `retired.md` reproduces the `11abcc5b` rows (a diff against `git show 11abcc5b:…` cited in the handoff)
- [ ] the unit test of the pure half covers the group split and the type-input line — `npx vitest run tests/census-generality.test.ts` → exit 0
- [ ] the handoff lists the scored TSL-C3 before (3.08 %, old corpus) and after (D-13 corpus), per library
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5; the diff touches `scripts/**`, so the implementer runs it once too, §7 exception (a)), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- The census enumerates `fixtures/generality/*`: membership must be explicit so a future vendored tree is not scored by accident.
- Do not tune the corpus or the gate configs here (D-13, T-P6-01b own them).

## Out of scope

- The counting definition, the denominator and the refusal-transparency row (T-P6-33, H-15)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
