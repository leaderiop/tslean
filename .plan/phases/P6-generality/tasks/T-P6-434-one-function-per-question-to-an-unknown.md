---
id: T-P6-434
title: 'One corpus function per question to an `unknown` value, so that Node and Lean are compared on each'
phase: P6
lane: drt
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T21:31Z
size: M
priority: critical-path
depends_on: [T-P6-412, T-P6-421]
human_gate: null
touches:
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/divergences.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "fixtures/apps/unknown-questions.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "scripts/drt-mutation.mjs"
  - "scripts/run-check.mjs"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-434 — One function per question to an `unknown`

> **Filed 2026-12-27T21:31Z under PROTOCOL §16** by obj-O9: instruction 6 of T-P6-421, split off so that the assumption of T-P6-421 can land alone. The branch `tsl/T-P6-421` (0a7c72f2d) holds the work so far.

## Goal
Every question TSLean accepts of an `unknown` value is asked by an exported function of the corpus, and each defect of the model of `unknown` that is known is found by comparing Node and Lean on them.

## Why
The review of T-P6-412 put 28 defects into the model of `unknown`. 7 of them were seen by no corpus function.

## Read first
- `fixtures/apps/unknown-questions.ts` on `tsl/T-P6-421`
- `packages/drt/test/unknown-carrier.test.ts`, which has a row for several of the 7 already
- EL-COMP-007 §10, *The prototype of a value from outside*

## Instructions
1. One exported function per question: `typeof`, `=== null`, `=== undefined`, `Array.isArray`, `in`, `Object.hasOwn`, a read behind its guard, truthiness, `Object.keys`, length, equality.
2. The 28 defects, and the six more the author tried, are each found by the PR profile of the module, one at a time.
3. The defects that no permanent mutant covers are in `scripts/drt-mutation.mjs`.
4. Goldens, the Lean corpus, the reports and the digest are made again after T-P6-412 and T-P6-421 are on main: the entries `a:prototype.<name>.<n>` are in the goldens then.

## Acceptance criteria
- [ ] The PR profile of the module: no divergence
- [ ] Each of the 34 defects is found by it
- [ ] The new mutants run in `scripts/drt-mutation.mjs`: none survives without a stated reason
- [ ] The goldens and the corpus `--check` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A question TSLean refuses today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
