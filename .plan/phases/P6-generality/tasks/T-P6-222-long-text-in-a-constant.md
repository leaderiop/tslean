---
id: T-P6-222
title: "A constant that reads a long text (`T.length + 1` with 200 units) is emitted and rejected by Lean"
phase: P6
lane: translate
status: claimed
owner: wf179-impl-T-P6-222
claimed_at: 2026-12-25T15:02Z
size: S
priority: normal
depends_on: [T-P6-209]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/fixtures/constant-long-text/**"
  - "packages/translate/src/funs.ts"
  - "lean/TsLean/String.lean"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/mutation-stmt-constants.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "lean/TsLean/Map.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/PermissionKey.lean"
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/translate/src/print.ts"
  - "fixtures/README.md"
  - "packages/translate/test/name-capture.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-398
---

# T-P6-222 — the reference run does not charge the units of a text Lean unfolds

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-209: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
A module constant whose evaluation unfolds a long text is Node's value in Lean, or a located refusal.

## Why
```ts
export const text = "x…x"            // 200 units
export const textLength = text.length + 1
```
`textLength` is emitted with the proof `rfl`, and Lean answers `maximum recursion depth has been reached`: `JsString.ofUtf16` builds its list of units by recursion, one level per unit. The reference run answers that it completes. Measured with `length`: 100 units pass in a block of their own, 120 fail. T-P6-209 charges the units (`UNIT_COST`) of the keys of a plain object and of a trimmed text only; a comparison, a concatenation, a template, `split`, `at`, an index read, `Map#get` and `Set#has` by a text key and `JSON.stringify` charge none.

## Read first
- `packages/translate/src/model-run.ts`: `UNIT_COST`, `keysDepth`, `trimRow`, `ReferenceCall.nest`
- `lean/TsLean/String.lean`: `ofString`, `ofUtf16`, `encodeChar`

## Instructions
1. Record the Lean error red for each form above, with the shortest text that fails.
2. Prefer a definition of `ofString` that evaluates deeper to a refusal, if one does and no existing theorem statement changes (amend `touches` for it). Else charge the units in one place, for every operation that unfolds a text, and none for one that only passes it on.
3. A short text loses no emission: `constant-initialiser-17.test.ts` stays green.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows below the limit and a located refusal above it for each form
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The depth of lists and maps (`ELEMENT_COST`, `BUILD_COST`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
