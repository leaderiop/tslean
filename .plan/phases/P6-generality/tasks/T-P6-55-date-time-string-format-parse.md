---
id: T-P6-55
title: "Date Time String Format parse (ECMA-262 §21.4.1.32) for `new Date(str)`: a date-only string is UTC, a date-time without offset is local (realm.8), a string outside the format fails `unsupported`"
phase: P6
lane: front
status: done
owner: wf119-impl-T-P6-55
claimed_at: 2026-12-21T19:56:42Z
size: M
priority: normal
depends_on: [T-P6-54, T-P6-44]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/program.ts"
  - "lean/TsLean/Lib/DateParse.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests/DateParse.lean"
  - "lean/TsLean/Tests.lean"
  - "packages/front/test/date-string-parse.test.ts"
  - "packages/front/test/fixtures/date-string-parse/**"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/fixtures/date-objects/input.ts"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/front/test/fixtures/date-intl-model/input.ts"
  - "packages/translate/test/date-string-parse.test.ts"
  - "packages/translate/test/fixtures/date-string-parse/**"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-008, ADR-EL-009]
evidence: []
ccr: CCR-EL-351
---

# T-P6-55 — Date Time String Format parse for `new Date(str)`

> **Status:** `todo` · **Size:** M · **Lane:** front (+ lean, translate) · **Priority:** normal
> **Depends on:** [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md) (a date-time without offset is local time), [T-P6-44](T-P6-44-regex-match-results.md) (tempo's `fromISO` uses `String#match`)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`new Date(str)` on a string in the ECMA-262 §21.4.1.32 Date Time String Format is modelled: a date-only form is UTC, a date-time form without an offset is local time (realm.8, through the parametric `Zone`), a `Z` or `±HH:mm` offset is applied exactly; any string outside the format fails `unsupported` at run time and never adopts V8's lenient parse. `Date.parse(s)` follows the same model or stays `TSL-E214`, stated in the handoff.

## Why

D-17: `new Date(str)` / `Date.parse` stay `TSL-E214` until this task lands. tempo's `date()` reaches `new Date(str)` through `fromISO`, which rebuilds the input into the canonical `YYYY-MM-DDTHH:mm:ss[.SSS][Z|±HH:mm]` shape before parsing.

## Read first

- ECMA-262 §21.4.1.32 (Date Time String Format), §21.4.3.2 (`Date.parse`: implementation-defined fallback for strings outside the format)
- `fixtures/generality/tempo@e80e7f2/src/date.ts` (`fromISO`, `date`)
- D-17; T-P6-54's Zone and grids

## Acceptance criteria

- [x] the parse agrees with Node across the T-P6-54 TZ matrix on in-format strings (date-only, date-time local, `Z`, `±HH:mm`, expanded years, out-of-range fields → NaN), with gap and overlap instants for local date-times — `pnpm vitest run packages/translate/test/date-string-parse.test.ts` → exit 0
- [x] a string outside the format fails `unsupported` (never a value from V8's lenient parse) — same test
- [x] `~/.elan/bin/lake build TsLean` and `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A date-only string is UTC but a date-time without offset is local: the asymmetry is specified (§21.4.3.2 note), test both.
- No implementation-defined fallback: V8 accepts strings the format excludes.

## Out of scope

- Non-ISO strings; `Intl`; clock reads (T-P6-60).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-21T20:54Z · wf121-impl-T-P6-55 · in-progress → review
- Did: continued the uncommitted work of the stopped implementer (wf119-impl-T-P6-55, still the `owner` on `main`): read it whole, discarded its census output and regenerated it, re-ran every check below.
  - Lean `lean/TsLean/Lib/DateParse.lean` (new, no axioms): `scanIso` (syntax), `legalFields`, `fieldsInstant`, `ofString` / `parse`; `ofString_zone_free` (a date-only form or a form with an offset reads no zone). `lean/TsLean/Tests/DateParse.lean` (UTC, gap and overlap zones).
  - tsir: forms `Date.new:parse`, `Date.parse` and the two ES rows. front: `lower/expr.ts` (only a non-string argument stays `TSL-E214`), `ownership/realm.ts` (each parse carries a located `a:realm.8.<name>.<n>`). translate: two facade rows; `program.ts` binds the zone for the parse forms. Spec 006/007/008/016 and README (CCR-EL-351).
  - `Date.parse(s)` of a string follows the same model as `new Date(s)` (the Goal's choice).
  - Added in this session: guards for `24:00:01`, the code units next to the digits, text after a complete offset; a program whose only parse is `new Date(s)` must bind the zone.
- Acceptance:
  - `npx vitest run packages/translate/test/date-string-parse.test.ts packages/front/test/date-string-parse.test.ts tests/vitest-projects.test.ts` → exit 0, 16 passed (Node against Lean in the 9 zones, gap and overlap local date-times, outside strings `unsupported`, wrong-zone control rejected)
  - `~/.elan/bin/lake build TsLean` (and `TsLean.Tests`) → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0, clean
  - `node scripts/tsl-census.mjs --corpus generality`, then `--check` → exit 0
  - `pnpm check` exits 0: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam`, `check-plan`, `check-plan --touches-diff T-P6-55` (31 paths, all inside), `gen-lean-grids --check`, `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), spec `check-registries` / `check-links` / `check-ccr` → each exit 0.
- Pre-review gate: `npx vitest run packages/tsir` → Test Files 36 passed (36), Tests 2109 passed (2109); `packages/front` → Test Files 186 passed (186), Tests 9040 passed (9040); `packages/translate` → Test Files 210 passed (210), Tests 3343 passed (3343); `tests/vitest-projects.test.ts tests/check-plan.test.ts` → Test Files 2 passed (2), Tests 226 passed (226); `packages/cli/test/verify.test.ts` → 41 passed (digest unchanged). These whole suites ran before the last test-only commit; its two test files were re-run after it (first acceptance line). `run-check --step`, one per command, each exit 0: 50, 51, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 80-lake-oracle, 83, 84, 88, 89, 90.
- Tree: 8a130f28cab0d274a87c8b5458fbe859dc11b2fe before this entry; base main 2f82b02a8.
- Baseline-only: n/a (no full check by the implementer; no §7 exception applies: `vitest.config.ts` is `SPAWNING_TESTS` membership only).
- Probes: 38 hand-applied mutations; the first pass left 2 survivors (`24:00:ss` allowed; `Date.new:parse` dropped from `program.ts` `LOCAL_TIME_FORMS`), each now killed by an added test. Final: 38 killed, 0 survivors. No Stryker (D-21).
  - `DateParse.lean` → `Tests/DateParse.lean` guards (lake build): digit upper / lower bound; `-000000` accepted; `T` check dropped; text after an offset accepted; a non-offset tail accepted; month, day lower / upper bound; hour, minute, second upper bound; `24:mm`, `24:00:ss`, `24:00:00.ms` allowed; offset minute 60 allowed; offset sign inverted; illegal fields `unsupported` instead of NaN; offset hour 24 allowed; impossible day rolls over; out of format gives NaN.
  - `DateParse.lean` → proof of `ofFields_zone_free` stops compiling, before any guard runs: a local date-time read as UTC; a date-only form read as local.
  - `forms.ts` (receiver, result and argument guards of both forms), `expr.ts` (static `Date.parse` refusal, its reason), `realm.ts` (each form out of `LOCAL_TIME_FORMS`, each note branch) → front `date-string-parse.test.ts`.
  - `program.ts` (each form out of `LOCAL_TIME_FORMS`) → translate `date-string-parse.test.ts` "binds the zone"; `facade.ts` `Date.parse` non-monadic → the same file.
- Regenerated artifacts: census generality changed. TSL-C3 stays 13.52 % (71/525), tempo stays 20/148: one tempo declaration moves from `TSL-E214` (string parse) to its next refusal, `TSL-E201` (`in`). TSIR goldens, Lean corpus and digest unchanged.
- Hubs: hub `packages/front/src/lower/expr.ts`: clean; hub `packages/tsir/src/builtins/forms.ts`: clean; hub `packages/translate/src/facade.ts`: clean (no other active task on `main` lists them).
- Flakes: none.
- Evidence: `.reports/tsl/census/generality/`; branch `tsl/T-P6-55-date-string-parse`.
- Deviations: 1. A day the month does not have (`2019-02-29`) and an offset hour of 24 or more fail `unsupported`, not NaN: V8 rolls the first over and answers NaN to the second, so no value is claimed (spec 006 §4). 2. The host comparison has no local date-time near `+275760`: after 2040 the pinned zone tables keep their last offset, V8 applies DST by an equivalent year. 3. A string literal union argument stays `TSL-E214`.
- Open: none filed. This task does not raise TSL-C3.
- Next: reviewer per §9; the diff qualifies for the train (§9.1).

### 2026-12-21T21:37Z · wf121-rev-T-P6-55 · review → review (approved (train))
- Verdict: approved (train).
- Did: PROTOCOL §9 steps 1 to 5 (pre-merge gate). Tracker diff empty; 31 changed paths, all inside `touches` on `main`; no solo exception applies (`vitest.config.ts` is `SPAWNING_TESTS` membership only).
- Acceptance (re-run by the reviewer):
  - `npx vitest run packages/translate/test/date-string-parse.test.ts packages/front/test/date-string-parse.test.ts` → exit 0, 9 passed
  - `lake build TsLean TsLean.Tests` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0, clean
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; regenerated after the rebase: no diff
  - `pnpm check` exits 0: left to the merge train (§9.1)
- Pre-merge gate, on the branch rebased onto 069b017de, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam`, `check-plan`, `--touches-diff T-P6-55`, `check-registries`, `check-links`, `check-ccr`, `gen-lean-grids --check`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`; check-steps 50, 51, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 80-lake-oracle, 83, 84, 88, 89, 90; `npx vitest run packages/tsir` → 2109 passed, `packages/front` → 9040 passed, `packages/translate` → 3343 passed; `packages/cli/test/verify.test.ts tests/check-plan.test.ts` → 260 passed; the 8 train-bounce guard files → 312 passed. Then rebased onto 66b233ecc (one plan-only commit, no input of these checks except `check-plan`, re-run: exit 0).
- Tree: f9bc5d1812e711b8e4c89abe07d3a0a33f3b5920 before this entry; base main 66b233ecc.
- Baseline-only: n/a (no full check: the train runs it). No failure in any run above.
- Probes:
  - Fuzz (throwaway, seeded): 4500 strings (2500 from a format generator with boundary fields, 2000 with one-character edits) in each of the 9 matrix zones, the Lean `parse` against Node's `Date.parse` and an independent regular expression for the format: 39573 cases (14418 values, 9090 NaN, 16065 `unsupported`), 0 disagreements. Left out: 927 local date-times after 2039 (deviation 2).
  - Front end: `xs.map(Date.parse)`, `const p = Date.parse`, `Date["parse"]` and `Date(s)` without `new` are refused; an alias, a template literal type, a narrowed optional and a callback body extract with `a:realm.8`; a shadowed `Date` never selects the form.
  - 17 hand-applied mutations, 17 killed, 0 survivors. `DateParse.lean` (11: year width, `+` year width, milliseconds width, absent day, offset minutes dropped, leap year in `daysInMonth` and in `fieldsMs`, `Z` as local, impossible day before NaN, sign of a negative year, optional offset colon) → `Tests/DateParse.lean`; `expr.ts` `Date.parse` refusal dropped, `forms.ts` any argument accepted, `realm.ts` without `Date.parse` → front `date-string-parse.test.ts`; `facade.ts` `ofString` → `parse` → translate `date-string-parse.test.ts`; the new test itself: an in-format string listed as outside, and a lenient string listed as in-format, both rejected.
- Regenerated artifacts: census unchanged by the regeneration; TSIR goldens, Lean corpus and digest unchanged.
- Hubs: hub `packages/front/src/lower/expr.ts`: clean; hub `packages/tsir/src/builtins/forms.ts`: clean; hub `packages/translate/src/facade.ts`: clean (no co-holder on `main`).
- Flakes: none.
- Deviations: 1. accepted: `2019-02-29` and an offset hour of 24 are `unsupported`, so no value is claimed where V8's answer is its own; the criterion's NaN fields are the ones outside the format's table, and those agree with Node. 2. accepted: a limit of T-P6-54's pinned zone tables (1800-2040), not of the parse. 3. accepted: a refusal, never an external. 4. accepted: `owner` is as on `main`.
- Open: `git merge-tree` with `tsl/T-P5-19-effect-divergence-kinds-spec` conflicts in `spec/README.md` only (append-only Change History and revision: the second to land keeps both entries, §9.1 step 2).
- Next: the merge train.

train: ready

### 2026-12-21T22:50Z · wf121-train-1 · review → done
- full gate: train wf121-train-1, `pnpm check` exit 1, baseline-only plus one load flake: vitest 17600 passed, 4 failed of 17604; every other step ok. Run once on the stack top `b3aba01b2` (T-P5-19, T-P6-55; tree 0c00bddbe) over main 66b233ecc, which did not move during the gate.
- Baseline: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests.
- Flake (§11 rule 10): `packages/cli/test/drt-primitive-unions.test.ts` "every function runs, with 0 divergences and 0 harness failures": one runner fault of status `flaky` on `optionalIsNotOne` (the worker blocked for more than 1100 ms), 1-minute load 44 to 59 in the readings around it. Re-run alone once: 2 passed, load 42.06 at the start, 35.70 at the end.
- Stack position 2. Append-only conflict in `spec/README.md` (Change History cell) resolved by the train: both entries kept, CCR-EL-351 renumbered to revision 1.357 (commit "train wf121-train-1 resolves append-only conflict"); `check-registries`, `check-links`, `check-ccr` → exit 0.
- R4 on the stack top: TSIR goldens, Lean corpus and generality census regenerated, no diff; the digest is not listed and `packages/cli/test/verify.test.ts` passed in the gate.
