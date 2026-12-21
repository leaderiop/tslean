---
id: T-P6-55
title: "Date Time String Format parse (ECMA-262 §21.4.1.32) for `new Date(str)`: a date-only string is UTC, a date-time without offset is local (realm.8), a string outside the format fails `unsupported`"
phase: P6
lane: front
status: in-progress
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

- [ ] the parse agrees with Node across the T-P6-54 TZ matrix on in-format strings (date-only, date-time local, `Z`, `±HH:mm`, expanded years, out-of-range fields → NaN), with gap and overlap instants for local date-times — `pnpm vitest run packages/translate/test/date-string-parse.test.ts` → exit 0
- [ ] a string outside the format fails `unsupported` (never a value from V8's lenient parse) — same test
- [ ] `~/.elan/bin/lake build TsLean` and `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A date-only string is UTC but a date-time without offset is local: the asymmetry is specified (§21.4.3.2 note), test both.
- No implementation-defined fallback: V8 accepts strings the format excludes.

## Out of scope

- Non-ISO strings; `Intl`; clock reads (T-P6-60).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
