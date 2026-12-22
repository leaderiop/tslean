---
id: T-P6-60
title: "Clock reads per H-18 (a): each `new Date()` / `Date.now()` is a fresh, unconstrained, TimeClip-valid host read threaded in evaluation order; no shared `now`, no monotonicity; the DRT excludes clock-path inputs (PROVEN-only)"
phase: P6
lane: translate
status: in-progress
owner: wf128-impl-T-P6-60
claimed_at: 2026-12-22T19:38Z
size: M
priority: normal
depends_on: [T-P6-52]
human_gate: null
touches:
  - "packages/tsir/src/clock.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/test/clock-reads.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/clock-reads.test.ts"
  - "packages/front/test/fixtures/clock-reads/**"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/front/test/fixtures/date-intl-model/input.ts"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/fixtures/date-objects/input.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/fixtures/clock-reads/**"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/fixtures/clock-reads/**"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "lean/TsLean/Lib/Clock.lean"
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Tests/Clock.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/drt/src/effect-gate.ts"
  - "packages/front/test/date-string-parse.test.ts"
  - "packages/cli/test/clock-reads.test.ts"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-361
---

# T-P6-60 — Clock reads per H-18 (a)

> **Status:** `todo` · **Size:** M · **Lane:** translate (+ front, lean, drt) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (`new Date()` yields a `Date` cell)
> **Filed by:** D-17 (H-18 resolved, option (a), owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`new Date()` and `Date.now()` (today `TSL-E214`) are modelled per H-18 option (a): each call is a **fresh, unconstrained, TimeClip-valid host read**, threaded in evaluation order through the translated function (an explicit clock input sequence, one fresh value per call); no single shared `now`, and no monotonicity between reads. Every theorem quantifies over all read sequences. The DRT excludes inputs whose run reaches a clock read and reports those paths as PROVEN-only.

## Why

D-17 / H-18: every tempo core function goes through `date(inputDate)`, which calls `new Date()` on falsy input (`undefined`, `null`, `""`), and extraction is per declaration, so without a clock model no D-13 §6 property extracts. H-17 alone unlocks nothing.

## Read first

- `.plan/DECISIONS-NEEDED.md` H-18 and its resolution row; D-17 (§ H-18)
- ECMA-262 §21.4.2.1 (`new Date()` with no argument), §21.4.3.1 (`Date.now`), §21.4.1.31 (TimeClip)
- `fixtures/generality/tempo@e80e7f2/src/date.ts` (`date`)

## Instructions

1. Model each read as a fresh value drawn in evaluation order: two reads in one call are two independent values (`sameDay(null, null)` is NOT provable as `true`: Node falsifies it at midnight). A design with one shared `now` parameter is the excluded design (H-18) and is rejected at review.
2. The only constraint on a read is TimeClip validity (an integral time value in ±8.64e15); assume nothing else (no monotonicity, no relation to other reads, no relation to the zone).
3. The DRT does not compare runs that reach a clock read: such inputs are excluded and the report states those paths as PROVEN-only (a property may still be PROVEN over all read sequences).
4. Update spec 008 (`TSL-E214` narrowed), spec 016 (coverage), spec 013 (the PROVEN-only clock-path note in reports) and, if the read is described there, spec 007 §10 (no new realm assumption: a clock read is an input, not an assumption). Reserve the CCR at claim.

## Acceptance criteria

- [ ] two clock reads in one function are independent in the Lean model: a probe proof that they are equal fails, and the `sameDay(null, null)` shape is not provable as `true` — `packages/translate/test/clock-reads.test.ts`
- [ ] every read is TimeClip-valid and no monotonicity lemma exists — `~/.elan/bin/lake build TsLean`, `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [ ] the DRT excludes clock-path inputs and reports them PROVEN-only — `pnpm vitest run packages/drt/test/clock-reads.test.ts` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P6-32's Pitfall "`new Date()` and `Date.now()` read the clock: refuse them, never model them" governed T-P6-32's own scope (option (i)). It is superseded for this task by H-18 (a) (D-17); T-P6-32's task file is not edited.
- No clock model may be added to raise TSL-C3 (D-17, H-15): this task models reads honestly as unconstrained inputs.
- A shared `now`, a monotonic sequence or a read tied to the DRT host's actual clock is unsound.

## Out of scope

- `performance.now()`, timers, `Intl`; string parsing (T-P6-55).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
