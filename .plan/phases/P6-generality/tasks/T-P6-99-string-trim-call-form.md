---
id: T-P6-99
title: "`String.prototype.trim` (`trimStart`, `trimEnd`) is a call form, not an opaque external that may throw: tempo's `date()`"
phase: P6
lane: translate
status: in-progress
owner: wf136-impl-T-P6-99
claimed_at: 2026-12-23T10:11Z
size: S
priority: critical-path
depends_on: [T-P6-90]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/string-trim.test.ts"
  - "packages/translate/test/fixtures/string-trim/**"
  - "lean/TsLean/Tests/Facade.lean"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-372
---

# T-P6-99 — `String.prototype.trim` as a call form

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf134-impl-T-P6-90, from the census of T-P6-90 (what still refuses tempo's `date()`).

## Goal
`s.trim()`, `s.trimStart()` and `s.trimEnd()` on a string are interpreted by `TsLean.JsString.trim`, `trimStart` and `trimEnd`, which exist (EL-COMP-012 §9, `lean/TsLean/String.lean`), and throw nothing.

## Why
With T-P6-90, tempo's `fromISO` is extracted and `date()` (`src/date.ts:41`) is refused `TSL-E240`: "throws 2 distinct types (an error built by `new Error(...)` …; an unknown value (an opaque external call may throw anything))". The one external it calls is `date.trim()`. 46 declarations of tempo carry that refusal, the whole D-13 §6 core among them (`monthDays`, `yearDays`, `addDay`, `sameDay`, `diffDays`). Measured on a scratch copy of the library with `date = date.trim()` replaced by `date = date`: `date` and the whole core are extracted, 64 values against 19. T-P6-03b waits on this task.

## Read first
- T-P0-78 (`String.includes`: the same change for another member), `packages/tsir/src/builtins/es/string.ts`, `packages/tsir/src/builtins/forms.ts` (§8.1 hub), `packages/translate/src/facade.ts` (§8.1 hub), `packages/translate/src/model-run.ts` (what it does with a form it does not run), EL-COMP-012 §6 and §9

## Instructions
1. One form per member, a primitive string receiver, no argument. The white space is the set of ECMA-262 §22.1.3.32 (WhiteSpace and LineTerminator), U+FEFF included.
2. Node-vs-Lean rows for each member: each white space code unit at both ends and inside, U+200B (not white space), the empty string, a string of white space only, lone surrogates.
3. Any corpus function that calls `trim` loses its external: regenerate the goldens, the Lean corpus and the digest when they change, and amend `touches` first (§6 step 3; D-22 for the DRT mutation report).

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/string-trim.test.ts packages/translate/test/facade.test.ts packages/tsir` → exit 0, the rows of instruction 2 among them
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rows are killed
- [ ] `npx vitest run packages/front packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- `padStart`, `normalize` and the other string members without a form.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
