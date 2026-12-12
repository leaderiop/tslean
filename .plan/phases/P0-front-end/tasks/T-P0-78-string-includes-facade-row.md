---
id: T-P0-78
title: "`String.prototype.includes` has a facade row (UTF-16 code-unit search), so `containsValue`'s string branch runs in Lean"
phase: P0
lane: translate
status: in-progress
owner: wf54-impl-T-P0-78
claimed_at: 2026-12-12T19:05:01Z
size: S
priority: normal
depends_on: [T-P0-45]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Tests/**"
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-303
---

# T-P0-78 — `String.prototype.includes` facade row

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 handoff "Open", filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

`json-predicates.ts#containsValue` is extracted since T-P0-45, but its string branch (`value.includes(needle)` on two strings) calls the opaque external `String.prototype.includes`, which Lean cannot run, so no test or proof reaches that branch. Add a facade row: `TsLean.JsString.includes` (ECMA-262 §22.1.3.8, a search over UTF-16 code units, `"".includes("")` is `true`; the optional `position` argument either modelled or refused), a registry row with its FormId, and the translator emission.

## Read first

- `packages/tsir/src/builtins/es/string.ts` (the area file, append-only), how `String.split` / `String.at` are rowed; `lean/TsLean/String.lean`; the Pitfalls of T-P0-45 (UTF-16, never Lean's `String`).

## Acceptance criteria

- [ ] `#guard`s against Node for the facade (lone surrogates, astral characters, the empty needle) and a translate test that runs `containsValue` on two strings in Node and in Lean
- [ ] the catalogue golden pins the new row; regenerated TSIR goldens → Lean corpus → digest (R3) and DRT pin, changes justified
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T00:00Z · wf54-impl-T-P0-78 · claimed (scope amendment, PROTOCOL §6.3, plan commit on main)
- `touches` += `packages/tsir/src/builtins/forms.ts` (a new call form needs a `FormId` in `FORM_IDS` and its `accepts` rule there; the area file alone only names the form), `packages/tsir/test/builtins-forms.test.ts`, `packages/tsir/test/mutation-forms.test.ts` (the form's accept/reject tests), `spec/components/012-jsstring-semantics.md` and `spec/README.md` (check-step 83 `form-id` requires every `FormId` to be named in EL-COMP-012 §6, so the spec changes and a CCR is needed: `CCR-EL-303` reserved here, §8).
- Overlap check (§3.4): no claimed/in-progress/review/blocked task lists any of these paths; `spec/README.md` Change History is append-only.

### 2026-12-12T19:10Z · wf54-impl-T-P0-78 · claimed (scope amendment 2, PROTOCOL §6.3, plan commit on main)
- `touches` += `proof/TsLeanProofs/JsonPredicates.lean`. Reason: `containsValue_str_str` / `containsValue_str_iff` (T-P0-45) state the string branch through the opaque external `ext_es_String_prototype_includes_db58fa42`, which the regenerated corpus no longer has (the call is now `TsLean.JsString.includes value needle none`); `containsValue_str_iff`'s docstring names this task as the one that identifies the external with the facade. The theorems are restated over `JsString.includes`, so none leaves PROVEN (R3).
- Overlap check (§3.4): no claimed/in-progress/review/blocked task lists the path.
