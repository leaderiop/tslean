---
id: T-BLT-25
title: "Constructor forms in Lean: annotate the empty Map/Set so Lean synthesizes the key type, and decide enum and literal-union keys of the entries form"
phase: BLT
lane: translate
status: in-progress
owner: wf2-impl-T-BLT-25
claimed_at: 2026-11-29T11:14:40Z
size: S
priority: normal
depends_on: [T-BLT-08, T-BLT-24, T-FLOW-16, T-FLOW-17, T-BLT-12, T-BLT-14, T-BLT-15, T-CHK-25, T-OUT-03, T-OUT-08, T-RUN-05]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
  - "packages/translate/test/fixtures/collection-constructors-annotated/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-242
decision: [D-03]
findings: [C03.24, C03.25]
fulfils: []
relates: [T-BLT-08, T-BLT-24]
---

# T-BLT-25 — Constructor forms in Lean: annotate the empty Map/Set so Lean synthesizes the key type, and decide enum and literal-union keys of the entries form

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-BLT-08 review. Ordered after T-BLT-24 because both edit the constructor forms in `forms.ts`.

## Goal
`new Map<K, V>()` and `new Map(new Map<K, V>())` (and the Set analogues) emit Lean that elaborates, and the entries form's treatment of enum and literal-union keys is either supported or refused by kind with the reason recorded in spec 016.

## Why
- **C03.25 (pre-existing, loud).** The translator emits an unannotated `JsMap.empty` for these calls, so Lean cannot synthesize the key type `α`.
- **C03.24 (coverage only).** The entries form refuses enum and literal-union keys; sound, but unsupported and unrecorded.

## Findings addressed
- C03.25: closed in full. C03.24: closed by a decision recorded in 016 (support, or a pinned refusal with its code and a test).

## Decision
- D-03: forms are data; the translator emits what the form says. No new decision. If supporting enum keys needs a new representation, stop under PROTOCOL §10.

## Read first
- T-BLT-08's handoff and `packages/translate/src/expr.ts` constructor emission; `lean/TsLean/Map.lean`, `Set.lean`.

## Deliverables
- `packages/translate/src/expr.ts`: the empty-constructor emission carries the Lean type annotation derived from the result type (`(JsMap.empty : JsMap K V)`), including the copy-constructor case.
- `packages/translate/test/collection-constructors-annotated.test.ts` and fixtures: the four calls above elaborate in Lean (`lake env lean` through the shared probe) and agree with Node; the test goes in SPAWNING_TESTS (rule (d) of `tests/vitest-projects.test.ts`).
- Enum / literal-union keys: either the form accepts them (with the key's Lean type) and the test proves round-trip, or the refusal is pinned by a test and documented in `spec/components/016-construct-coverage.md` as a deliberate limit.

## Instructions
1. Red tests. 2. Annotate. 3. Decide C03.24 on the evidence (the Lean key type of an enum must be one that `Ord`/`BEq`-derives). 4. Regenerate artifacts in D-11 order if goldens move. 5. Mutation: drop the annotation; the Lean elaboration test fails.

## Tests replaced (deleted / moved)
- **New:** the file above. **Deleted:** none. **Kept unchanged:** the T-BLT-08 collection-constructor tests.

## Acceptance criteria
- [ ] `pnpm vitest run packages/translate/test/collection-constructors-annotated.test.ts packages/translate/test/collection-constructors.test.ts` exit 0
- [ ] Mutation killed (annotation dropped)
- [ ] All `scripts/gen-*.mjs` in check form exit 0 (translator changed)
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Never hand-edit regenerated artifacts (D-11). The annotation must not change the digest's claims part without a justification in the handoff.

## Out of scope
- The accepts-rule and diagnostics fixes (T-BLT-24).


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
