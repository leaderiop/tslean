---
id: T-TRK-19
title: "The corpus report cites a fixture-deviation row by its module id, not by its line in fixtures/README.md"
phase: TRK
lane: evidence
status: in-progress
owner: impl-T-TRK-19
claimed_at: 2026-10-10T23:27Z
size: S
priority: normal
depends_on: [T-BLT-19, T-TRK-03, T-CLAIM-02, T-CLAIM-05, T-CLAIM-07, T-CHK-16]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-205
decision: [D-01, D-11]
findings: [T19]
fulfils: []
relates: [T-BLT-06, T-BLT-18, T-BLT-19]
---

# T-TRK-19 — Cite the fixture-deviation row by id

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-06 handoff gap (a) and review item (c). T-BLT-06 is `done`.

## Goal
Inserting or deleting any line of `fixtures/README.md` above a fixture-deviation row no longer changes `report.sha256` in `packages/cli/test/golden/corpus.report.digest.json`.

## Why
`fixtureDeviations` in `packages/cli/src/commands/verify.ts:195-210` records the row's line number (`row: i + 1`), and the register entry of kind `fixture-deviation` puts it in `source: { file, line, column: 1 }` (`:327`). The digest hashes the whole report, so any insertion above the row (line 72, `apps/permission-provenance.ts`) changes the hash and forces a digest regeneration. T-BLT-06 had to keep its README edit below that row and could not bump the README revision. The README is append-only (PROTOCOL §8) and every provenance row added above the row would trip it.

## Findings addressed
- T19 (new): the report is coupled to a line number of an append-only file.

## Decision
- D-11 §: regenerated artifacts are generator output; coupling them to line numbers of a hand-edited file defeats "never hand-edit". The register entry already carries the row's id (`d:fixture.<module>`, spec 013 §register), which is the stable citation.

## Read first
- `packages/cli/src/commands/verify.ts:195-210, :320-330`; `spec/components/013-tsl-report.md:331` and the register `source` shape (does it require a line?).
- `packages/cli/test/verify.test.ts` (the report sha and register assertions) and `packages/cli/test/golden/corpus.report.digest.json`.
- The D-11 order: TSIR goldens, Lean corpus, then the digest.

## Deliverables
- `fixtureDeviations` no longer returns `row`; the register source of a `fixture-deviation` entry cites the file and the module id without a line number from the file (use `line: 1, column: 1` file-level if the `source` schema requires positions, and say so in 013), so the report is invariant under README edits that do not change the row's text.
- 013's `fixture-deviation` row states the citation (the row is identified by module id; the position is the file). CCR-EL-205 (reserved at filing; if no spec text changes in the end, drop the reservation in the claim commit).
- `verify.test.ts` pins the invariance: build the report from a README copy in a scratch dir (never inside the repo tree) with N extra lines inserted above the row and assert an identical `report.sha256`; control: changing the row text changes it.
- Regenerate the digest (`ts-lean verify --gate --report ... --digest packages/cli/test/golden/corpus.report.digest.json`) in D-11 order; the claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) may change only in the one field (`source.line`) of each `fixture-deviation` register entry; state it.

## Interface
`fixtureDeviations(root, file): { module: string; gate: string | null }[]`.

## Instructions
1. Check `rg -n "fixture-deviation|fixtureDeviations" packages scripts spec` for every consumer of `source.line` for that kind (DRT reports, claims comparer); update or report.
2. Implement, add the invariance test, regenerate the digest, mutate (reintroduce `row` -> the invariance test must fail).

## Tests replaced (deleted / moved)
- **New:** the README-line-invariance test. **Deleted:** any assertion on the old `source.line` of a deviation entry. **Kept:** the rest of `verify.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/verify.test.ts` exit 0, with the new invariance test and its control
- [ ] `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 and the digest changes only as stated
- [ ] spec gates exit 0 (`check-registries`, `check-links`, `check-ccr`)
- [ ] `pnpm check` exit 0 (3 KNOWN-FAILURE lines only); `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Do not edit `fixtures/README.md` here; the test must prove it is free to change.
- Tests must not write inside the repo tree (purity); use `TMPDIR`.
- A task that edits the README below the row (T-BLT-18) is unaffected either way.

## Out of scope
- Any other report field; the claims semantics of a deviation.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
