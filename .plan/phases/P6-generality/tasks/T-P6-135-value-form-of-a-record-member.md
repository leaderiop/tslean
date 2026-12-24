---
id: T-P6-135
title: "A union of primitives and one record (`string | Options`) has a `tsl-value/0` form, so the DRT runs the functions that take one"
phase: P6
lane: drt
status: done
owner: wf147-impl-T-P6-135
claimed_at: 2026-12-24T19:34Z
size: M
priority: normal
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/record-member-form.test.ts"
  - "packages/tsir/test/primitive-or-record-union.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/test/record-member-codec.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/record-member-union.test.ts"
  - "packages/drt/test/fixtures/record-member-union/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: CCR-EL-380
---

# T-P6-135 — the value form of a record member

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-impl-T-P6-108`.

## Goal
`string | Options` with no `Date` member encodes as the member it holds (`{str}`, a number, `{rec}`), and the DRT generates, runs and compares it.

## Why
T-P6-108 refuses the form (`FORM_REFUSALS.recordMember`), so a function that takes or returns such a union is proven but never run against Node by the DRT. The kind of the value picks the member, so an encoding exists; a record that holds the union makes the form recursive.

## Read first
- `buildRef`, `scanDecl` and `settle` of `packages/tsir/src/value.ts`; the `typeofUnion` cases of `codec.ts`, `arbitrary.ts` (`finiteRanks`, `slotsOf`) and `compare.ts` (its excess-key walk); T-P6-08, T-P6-22

## Instructions
1. Settle the form with the declaration group of its record, and give the union a rank of its lowest member, so a recursive family has a smallest value.
2. The comparison and the excess-key walk read the record member at its record type.
3. A union with a `Date` or `bigint` member keeps its refusal.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/tsir/test/record-member-form.test.ts packages/translate/test/record-member-codec.test.ts packages/drt/test/record-member-union.test.ts` → exit 0: round trips in the real compiler, a recursive family, and a seeded wrong model that diverges
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/tsir packages/translate packages/drt` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)

## Out of scope
- An encoding of `Date`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:51Z · wf147-impl-T-P6-135 · in-progress → review
- Did (CCR-EL-380):
  - `packages/tsir/src/value.ts`: a `typeofUnion` with a record member has a form; `members[].tag` is now the member's kind (`record` added). The record is settled with the declaration group that mentions the union, so a record may hold the union. A dependency carries its refusal text, so a refusal reads the same whichever declaration is asked about first. `FORM_REFUSALS.recordMember` is gone. A `Date` or `bigint` member still refuses the union (instruction 3).
  - `packages/translate/src/codec.ts`: the decoder takes a `{rec}` to `.record` with the record's own decoder; a record above a discriminated union gets its structural encoder through the union too.
  - `packages/drt/src/arbitrary.ts`: both members are drawn; at the depth bound only a member other than the record; a record member with no finite value is never drawn; a tie reaches the record member and the leaves below it. Instruction 1: the rank stays the constant 1, which is the rank of the lowest member, because at most one member is a record.
  - `packages/drt/src/compare.ts`: the comparison, the excess-key walk and the record paths read the record member at its record type.
  - Spec: EL-COMP-009 revision 1.33 (§7.3, §8.2, §8.7), EL-00 revision 1.384.
- Acceptance, on 2fb67ca88 (base: `main` with the last amendment of this task):
  - `npx vitest run packages/tsir/test/record-member-form.test.ts packages/translate/test/record-member-codec.test.ts packages/drt/test/record-member-union.test.ts` → exit 0, 23 passed: round trips in the real Lean compiler with a control that is rejected; two recursive families; the DRT gate (`runDrt`) against an oracle built by `lake`, 13 functions agree with Node over 120 cases each, and `sizeOf`, whose TSIR literal the test changes from 7 to 8, diverges.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - Mutants: below.
  - `npx vitest run packages/tsir packages/translate packages/drt`: NOT run by me, the reviewer's pre-merge gate (§9.2). Left unticked.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Affected tests: the 84 test files of `packages/{tsir,translate,drt,cli,smt}` and `tests` that name the form, the codec, the generator or the comparator, with `spread-calls`, `vitest-projects`, `check-plan` → exit 0, 87 files, 1869 passed.
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-135` (17 paths), `gen-tsir-goldens.mjs --check`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, `check-registries`, `check-links`, `check-ccr`.
- Mutants: 22 applied by hand, 22 killed, each by the new file of its package, on the tree before the last rebase (V5 after it; no source file changed in between).
  - `value.ts`: V1 an object is no member; V2 `null` is a record; V3 an array is a record; V4 a `{rec}` is no member; V5 an `{arr}` is no member (survived the new file first; it has a row now); V6 the record is settled apart from the group; V7 its dependency dropped; V8, V9, V12 a refusal without the union's, the field's or the record's words; V10 the `Date` check dropped; V11 the member's refusal without the union.
  - `codec.ts`: C1 the structural set does not look through the union; C2 the structural mode dropped at the member; C3 another value pattern for the record.
  - `arbitrary.ts`: A1 the record among the smallest values; A2 a record with no finite value drawn; A3 the tie matches the kind, not its `typeof`; A4 the smallest value is the record.
  - `compare.ts`: M1 no record member found; M2 the comparison without it; M3 the walk without it.
- Baseline-only: not applicable. No suite ran on the final tree; `npx vitest run packages/tsir/test` ran once before the rebase and failed only in `spread-calls.test.ts`, fixed since (it passes in the affected run above).
- Hubs: none held.
- Deviations:
  1. The assignment speaks of reviewer findings and an existing worktree; there were neither (the task was `todo`), so this was a new claim (2f405be27).
  2. Two paths joined `touches` after the claim: `fixtures/README.md` (append-only provenance row) and `packages/tsir/test/spread-calls.test.ts` (it lists the source text of a spread this task changes). The row of `fixtures/README.md` was written on the branch BEFORE its amendment, against §6 step 3; the file is append-only (§8).
  3. `packages/{tsir,translate}/test/primitive-or-record-union.test.ts` asserted the refusal this task removes: that test of tsir is deleted, its cases are in `record-member-form.test.ts`; the line of translate now expects the codec.
  4. The translate test reads the DRT's fixture instead of a second one.
- Open: none.
- Next: review.

### 2026-12-24T22:24Z · wf147-rev-T-P6-135 · review → done
- Verdict: approved, merged under §9.2 (merge first, check after). No full check ran; `pnpm check` is deferred to the sentinel (§9.2).
- Diff: within Deliverables and Out of scope; no tracker edit; `check-plan.mjs --touches-diff T-P6-135` → exit 0, 17 paths.
- Deviations judged: 1 and 4 accepted. 2: the row of `fixtures/README.md` before its amendment is a process slip with no effect on another task. 3: the deleted tsir test asserted the refusal the Goal removes, and its cases are in `record-member-form.test.ts`. The constant rank 1 is right: a union has at least two members and at most one record, so a lower member always exists; the mutant that reads the record's rank is killed.
- Acceptance, re-run: the three new files → exit 0, 23 passed (24 with the row below); `gen-corpus-lean.mjs --check` → exit 0.
- Probes (a throwaway fixture, removed): `runDrt` against a real oracle, 300 cases per function, 13 functions, 0 divergences, 0 harness: the record and the alias declared in another module, a record declared after its holder, an option, a tuple and a map holding the union, a union thrown under the opaque carrier, a thrown discriminated union and record that hold the union (the structural encoder), truthiness. A record member with an `unknown` or a `Date` field is refused with the field's reason, and the emitted Lean still builds.
- Mutants, 16 of my own: 15 killed at once. `the decoder's refusal says "record" for "object"` survived: row added to `record-member-codec.test.ts` ("a value of no member is refused with the `typeof` names …"), which kills it. Killed: the union's words dropped from a dependency's refusal; the member's dependencies dropped; a `{variant}` or a function read as the record; the member encoder always typed; the member declarations not visited by the generator; the comparison and the walk without the member; `formDecls` without the union; no finiteness filter; the smallest value may be the record; the rank read from the record too; the tie matched on the kind; another value pattern; the seeded model made right (a mutant of the test).
- Pre-merge gate, on 1b6d00133..a312a5915 as base: whole suites through `heavy.mjs --kind suite`: `packages/tsir` → exit 0, 2161 passed; `packages/drt` → exit 0, 536 passed; `packages/translate` → exit 0, 3666 passed. Check-steps 71-tsir-determinism, 72, 73, 74, 80-lake-oracle, 80-drt-pr, 84, 89 → exit 0. The cross-package list of the wave (`vitest-projects`, `spread-calls`, `mutation-scope`, `t-p5-08-adapter-boundary`, `version`, `form-migration`, `sourcemap`, `adapter-effect`) → exit 0.
- `main` moved twice since. First rebase: append-only conflict in `spec/README.md`, both rows kept, this task's EL-00 revision is now 1.385. Then 110 test files (those that name the form, the codec, the generator or the comparator, and the new tests of the merged tasks): 12 tests of 6 files failed, timeouts at a load of 144 to 160. Each file re-run alone: `analyze-lean-replay` (33 passed, load 66 → 52), `analyze` (52 passed, 52 → 50), `drt-gate` (exit 0, 50 → 46), `error-throws` (20 passed, 46 → 44), `narrowed-nilable-variant` (exit 0, 44 → 43): load flakes. `error-constructors`: next line.
- On the tree merged here: typecheck, front hygiene, check-plan, touches-diff, registries, links, ccr, the goldens, corpus and loop-example `--check`, `drt-mutation --check-fresh` → exit 0; 21 test files (the task's, the wave's list, the new tests of the commits since) → exit 0, 589 passed.
- Not this task's, for the sentinel: `npx vitest run packages/translate/test/error-constructors.test.ts` ALONE fails to load (`builders.ts` `DATE_SETTERS`: "Cannot read properties of undefined (reading 'Date.timeValue')", an import cycle that reads `FACADE` too early). It fails the same on `main` alone (014ab95de, 100387782, and before T-P6-111 at 9e3e453b5~1); inside the whole suite it passes.
- Reviewer duty R4: no regenerated artifact changes.
- Hubs: none held.
- Baseline-only: yes (the suites have no failure; the one above is on `main`).

### 2026-12-24T22:54Z · orchestrator · repair after a red sentinel (PROTOCOL §9.2 rule 5)
- The sentinel was red at bd2c6d424 on check-step 82-lean-seam: `packages/drt/test/record-member-union.test.ts` imported `packages/cli/src/pipeline` (rule (c), L5). The review had not run that step.
- Did: its last describe block, the DRT against the real oracle, moved unchanged to `packages/cli/test/drt-record-member-union.test.ts`; the `SPAWNING_TESTS` row and the fixture comment follow. No source file changed.
- `node scripts/run-check.mjs --step` with 82-lean-seam and ten other static steps: all passed. The two test files, `record-member-codec.test.ts` and `tests/vitest-projects.test.ts`: 25 passed.
