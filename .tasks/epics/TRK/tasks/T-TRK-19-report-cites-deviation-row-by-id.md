---
id: T-TRK-19
title: "The corpus report cites a fixture-deviation row by its module id, not by its line in fixtures/README.md"
phase: TRK
lane: evidence
status: done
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

### 2026-10-11T02:50Z · impl-T-TRK-19 · in-progress → review
- Did: `fixtureDeviations(root, file)` (now exported) returns `{ module, gate }` only; the `fixture-deviation` register entry's `source` is `{ file: <provenance>, line: 1, column: 1 }` (file-level: a `source` is a `{file,line,column}` location with numeric line/column, validator `loc` only checks numbers). 013 §4 row states the citation (rev 1.10); CCR-EL-205 (the number reserved at filing; spec/README rev 1.232, cited in 013). Consumers: `rg "fixture-deviation|fixtureDeviations"` over packages/scripts/spec/.harness finds only verify.ts, 013 §4 and the digest (register ids by kind); nothing reads `source.line` of that kind (no DRT/claims comparer).
- Tests (`packages/cli/test/verify.test.ts`, no old `source.line` assertion existed): (1) builds the report with `assembleReport` from a README copy in a `tmpdir()` scratch root with 0/2/17/300 rows above the deviation row and asserts byte-identical report sha256; entry pinned `{kind, level ASSUMED, modules, source {fixtures/README.md,1,1}}`; control: changing the row's gate changes the sha and the statement, and a row that no longer says Deviates-from drops the entry. (2) `fixtureDeviations` unit (module, gate, missing file -> []). Control: with the old verify.ts both tests fail.
- Mutations (14, all killed by the 2 new tests): line 1->2; column 1->2; file literal; source null; row number reintroduced (old behaviour); id prefix; gate dropped; kind changed; Deviates-from filter dropped; returns []; module not recorded; missing-file throws; module regex narrowed; statement loses gate.
- D-11 order: `gen-tsir-goldens` -> `gen-corpus-lean` (both byte-identical, no change) -> digest regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (exit 0, verdict pass, 586 PROVEN). Digest diff: ONLY `report.bytes` 1101691 -> 1101690 and `report.sha256` 52f6e669... -> 703d45a7...; the claims part (verdict, steps, summary, register, theorems) is unchanged. Cause: the deviation entry's `source.line` 72 -> 1 (one digit fewer = one byte).
- Acceptance:
  - `pnpm vitest run packages/cli/test/verify.test.ts` -> exit 0 (also in the full check)
  - `pnpm ts-lean verify --gate ... --digest ...` -> exit 0; digest changes only as stated
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` -> exit 0 (228 registered, 228 cited)
  - five `scripts/gen-*.mjs --check` -> exit 0; `pnpm typecheck:packages` ok; `check-front-hygiene` ok; `node scripts/check-plan.mjs` exit 0 (tracker-stale warning only, by design on a branch)
  - `pnpm check` on the branch at load 100-180 (other agents' checks): every step ok (incl. 72/74/77, 80-drt-pr, 90-report-claims, 49+ steps) EXCEPT the vitest step: the 3 KNOWN-FAILURE evaluate-decision lines plus 8 load-only timeouts in files this task does not touch (record-field-accounting x2 at 30 s, scale-bound x1 at 120 s, panic-survivors x3 at 240 s, scale-sweep x2): all re-run alone and pass (record-field-accounting + scale-bound + verify 3 files/38 tests; panic-survivors 32 + scale-sweep 20000-function test 1 passed in 29 s). baseline-only: no (load timeouts, PROTOCOL 11.10). DRT nightly is not a check step; 80-drt-pr passed.
- Open: none new. Reviewer: after rebase re-run goldens -> corpus -> digest; the digest must equal this branch's unless main's corpus moved.

### 2026-10-11T03:25Z · reviewer-T-TRK-19 · review → done
- Approved. Rebased onto main 4e27ae9e (only plan commits moved; no spec conflict). Re-ran D-11 order on the rebased tree: gen-tsir-goldens, gen-corpus-lean (no change), `ts-lean verify --gate` (pass, 586/586 PROVEN) regenerated the digest byte-identical to the branch's: only `report.bytes` 1101691 -> 1101690 and `report.sha256`; claims part unchanged.
- `source: {file, line: 1, column: 1}` is file-level; `validateReport.loc` checks numbers only, and no consumer reads `source.line` of this kind (rg over packages/cli/src, scripts). DRT digest covers the generated Lean corpus only, not the verify report, so DRT cannot move (not re-run). CCR-EL-205 appears only in this task, 013 rev 1.10 and spec/README 1.232; spec gates pass.
- Mutations: 17 own (line, column, file, gate, id, kind, filter, regex, catch, statement, source null, old row number, module case, first-rows-only) all killed except equivalent mutants and two unpinned pre-existing facts (entry `scope` and the module rows' `assumptions` link are not asserted by the new tests).
- `pnpm check` on the rebased tree: five gen --check exit 0; only the 3 KNOWN-FAILURE evaluate-decision lines plus one load-only timeout (scale-sweep 20000 functions, 200 s, untouched file) which passes alone together with verify.test.ts (51 tests, load ~45).
