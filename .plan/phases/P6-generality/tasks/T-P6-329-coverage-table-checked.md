---
id: T-P6-329
title: "The coverage table EL-COMP-016 is wrong in 15 rows; a script checks each row against a real sample, and each refusal has a test"
phase: P6
lane: evidence
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T14:42Z
size: M
priority: normal
depends_on: [T-P6-296]
human_gate: null
touches:
  - ".plan/phases/P5-adapters/tasks/T-P5-10-json-stringify-records.md"
  - "docs/README.md"
  - "docs/unsupported-features.md"
  - "packages/front/test/construct-coverage.test.ts"
  - "packages/front/test/fixtures/construct-coverage/changes/math.ts"
  - "packages/front/test/fixtures/construct-coverage/changes/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/classes/generic.ts"
  - "packages/front/test/fixtures/construct-coverage/classes/input.ts"
  - "packages/front/test/fixtures/construct-coverage/classes/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/codes/contracts.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/effect.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/front.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/state.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/translator.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/permanent/other.ts"
  - "packages/front/test/fixtures/construct-coverage/permanent/refused.ts"
  - "packages/front/test/fixtures/construct-coverage/permanent/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/rows/declarations.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/default-expression.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/default-name.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/effects.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/jsx.tsx"
  - "packages/front/test/fixtures/construct-coverage/rows/other.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/statements.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/toplevel.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/rows/types.ts"
  - "packages/front/test/support/construct-samples.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "packages/front/test/support/unsupported-page.ts"
  - "scripts/check-steps/73-construct-coverage.mjs"
  - "scripts/gen-unsupported-features.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/changes/CCR-EL-628.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/process/definitions-of-done.md"
  - "tests/gate-table.test.ts"
  - "tests/source-rows-guard.test.ts"
  - "tests/step-lanes.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-628
---

# T-P6-329 — The coverage table EL-COMP-016 is wrong in 15 rows; a script checks each row against a real sample, and each refusal has a test

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The table says what the tool does, on every commit, and it is the page a user reads.

## Why
Rows 1 to 22, 24, 32 to 34 and 50 of appendix H. TScert's best public asset is a list of refusals with a test for each. We take the idea, not the code: its licence is not cleared (D-31).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 18, 3.3 and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. One sample per row and per listed form, with the expected outcome: modelled, opaque, refused with its code, or partial. Add the column "opaque".
2. The step fails when an outcome differs from the table.
3. Generate `docs/unsupported-features.md` from the table: what is refused, why, and what to write instead.
4. Correct the other documents named by those rows. ADR status flips stay with the exit tasks.
5. Permanent refusals are per declaration: one `eval`, `Proxy`, `WeakRef`, `with` or computed `import()` in a file leaves its other declarations, and the other files, accepted. One row for each.
6. Correct the note in T-P5-10 that leaving `JSON.stringify` external is a refusal (appendix H, row 29).

## Acceptance criteria
- [x] changing one row of the table by hand makes the step fail
- [x] every `TSL-E` code that can refuse has at least one sample
- [x] `npx vitest run packages/front/test/construct-coverage.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:11Z · obj-O7-rev-421 · claimed → review
**Did.** Each row of EL-COMP-016 has samples (`packages/front/test/fixtures/construct-coverage/`), with a comment that says what becomes of each. The test extracts and translates them. It compares the outcomes with the comments, and the status and the new column *Opaque* of each row with the outcomes. 52 of the 102 rows have another status, and 12 rows are new. Check-step 73-construct-coverage runs the test. `docs/unsupported-features.md` is written from the samples by `scripts/gen-unsupported-features.mjs`; the part on the legacy dialect stays, at its end.
**Codes.** Every `TSL-E` code named in the sources of the front end and the translator has a program that is refused with it, but for 17. `WITHOUT_A_PROGRAM` gives the reason of each: 7 that no source gives, 2 failures of ts-lean itself, 4 of ownership that E313 or E314 refuses first, 3 that need a foreign TSIR, and E112, for which I found no program.
**Documents.** EL-COMP-006, 007 and 012, ADR-EL-010 and the note in T-P5-10, each measured again first. Rows 20 and 21 of appendix H needed no change: T-P6-297 and T-P6-302 have made the text right.
**Not done of row 50.** The old nightly DRT report and `bench/front.json` need runs, and I found no sentence in `fixtures/README.md` or `spec/README.md` that calls them current. Both files are untouched.
**A limit of instruction 5.** `new Proxy(p)` in a file leaves its functions accepted, but not the methods of a class in the same program: they are refused `TSL-E244`, as beside any refused function. EL-COMP-016 says so under *Refused for good*. I changed no rule.
**By hand, all 12 red:** a status, one code of a partial row, the opaque column, a comment, a row taken out, another code for `delete`, a new code without a program, an option of a project, a line of the page, a hint, another code in the translator, and an `eval` in the function that must stay accepted.
**Ran, green, on 7e58e9462.** The gate parts static-steps, source-readers, test-lists and guards. By file: the test itself, the unsound programs, the false theorems and the front-end, translator and TSIR tests of spec-readers (268 rows in 10 files); gates-on-the-repository, gate-table and step-lanes (69). The part source-rows was green one commit earlier.
**Not run.** The part spec-readers as such, which waited behind the landings: of it the two filtered files of `packages/cli/test` are missing. The full check (§9.2). No file under `packages/*/src` changed, so nothing is accepted or refused that was not before.
**For the landing.** The gate row in definitions-of-done has number 59, since two open branches (T-P6-584 and T-P6-606) both have 57.

### 2026-12-29T15:17Z · obj-O7-rev-421 · the review of 86669702d, all eight points and the optional one
- `TSL-E300` and `TSL-E306` have programs, those of the reviewer: a field of a `let` that the function owns may be written, so both codes are given. 15 codes are left without a program.
- EL-COMP-016: unary `+` and `-`, `new C(…)` of a class of the program, a method that calls a method (`TSL-E213`, in the status now), the type alias, and `await` of a promise that was held (`TSL-E406`) or of `Promise.resolve` (`TSL-E407`). Each has a sample.
- EL-COMP-012 §13 and §14: `toLocaleUpperCase` and `toLocaleLowerCase` are opaque externals. EL-COMP-006 §7: a division by zero and `1 / Math.sign(n)` are accepted and fail in the model.
- **Ran**: construct-coverage 9 of 9, the registries, links and CCR checks. No gate part was run again.

### 2026-12-29T15:19Z · obj-O1-rev-262 · review → done
- **Approved:** a23712790, with one sentence of mine on top (the class row read as if a method that calls another were accepted; it is refused `TSL-E213`). On `tsl/T-P6-329-reviewed`.
- **First round, on 86669702d:** `TSL-E300` and `TSL-E306` have programs; four texts of EL-COMP-016 and one each of EL-COMP-006 and EL-COMP-012 did not say what the pipeline does. All are repaired, and each repair but the texts of 006 has a sample.
- **By trial:** about 110 small programs, held against the lowering column, EL-COMP-006 and EL-COMP-012. No program found for `TSL-E112`, `E301`, `E307`, `E501`, `E503` and `E505`.
- **By hand, both red:** another code for `for…in` in `stmt.ts` (4 rows), a status in the table (1 row).
- **Correcting the documents is right:** an opaque external states no result, and no rule changed. A `Proxy` beside a class is T-P6-631.
- **Ran:** construct-coverage 9 of 9; on 86669702d also gate-table and step-lanes, 61 of 61. The branch joins main without a conflict.
- **Not run by me:** the gate parts, the unsound programs, the false theorems, the full check. The author's gate parts were green on 7e58e9462, before the second round.

### 2026-12-30T03:01Z · landing-2 · note after the landing
- **One row more, e10c031e7:** `docs/unsupported-features.md` asks for `packages/front/test/construct-coverage.test.ts`, in DOCUMENT_READERS of `scripts/lib/gate-rules.mjs`. The check `gate-readers` was red for it in the gate of the landing: the test compares that page, and no rule ran it when only the page changes.
- **Reviewed:** the coordinator and a16a6959638695214 said yes to the row before the landing. The test starts no Lean, and the row can only add a run.
