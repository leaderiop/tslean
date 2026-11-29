---
id: T-BLT-25
title: "Constructor forms in Lean: annotate the empty Map/Set so Lean synthesizes the key type, and decide enum and literal-union keys of the entries form"
phase: BLT
lane: translate
status: review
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
- [x] `pnpm vitest run packages/translate/test/collection-constructors-annotated.test.ts packages/translate/test/collection-constructors.test.ts` exit 0
- [x] Mutation killed (annotation dropped)
- [x] All `scripts/gen-*.mjs` in check form exit 0 (translator changed)
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Never hand-edit regenerated artifacts (D-11). The annotation must not change the digest's claims part without a justification in the handoff.

## Out of scope
- The accepts-rule and diagnostics fixes (T-BLT-24).


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T12:45Z · wf2-impl-T-BLT-25 · in-progress → review
- Did: C03.25: `packages/translate/src/expr.ts` gives the `Map.new` emission the Lean type of the call's result, `(TsLean.JsMap.empty : (TsLean.JsMap V))` (via `tyOf`, the existing `leanType` spelling, hence the parentheses), so `new Map<K, V>().size` and `new Map(new Map<K, V>())` elaborate (before: `don't know how to synthesize implicit argument α`). `JsSet` has no type parameter: `new Set<T>()` / `new Set(new Set<T>())` already elaborated and are pinned unchanged. New fixture `fixtures/collection-constructors-annotated/{input,refusals}.ts` and `collection-constructors-annotated.test.ts` (Node vs real Lean guards, a contradicting control, emission strings).
- C03.24 decision: **refused by kind, deliberate limit**, recorded in EL-COMP-016 rev 1.6 (`NewExpression` row) under CCR-EL-242 (spec/README.md rev 1.241). Evidence: the front's type mapper (`packages/front/src/types.ts` `isMapKey`) refuses a Map type keyed by a string enum as TSL-E113 ("map key type Color"), and `new Map(entries)` whose result is enum- or literal-union-keyed is TSL-E205 ("the constructed Map's key or value type is not one the model represents"). Supporting them needs the TSIR `map` key to admit an enum ref (a front type-mapper/representation change outside D-03's "forms are data" and outside touches; the task says stop rather than build a new representation), so the refusal is pinned by test instead. Numeric enums are refused upstream (TSL-E114). A Set of a literal union is modelled (`Set.new:array`), proven against Node.
- Scope amendments (§6.3): added `vitest.config.ts` (the Deliverables require the test in SPAWNING_TESTS; rule (d) of tests/vitest-projects.test.ts fails otherwise) and `spec/README.md` (the CCR register, §8). Adding `vitest.config.ts` made check-plan V8 report unordered overlaps with todo tasks T-TRK-14/T-TRK-16/T-BLT-21/T-TRK-29; resolved by plan commit 01366dd6 on main (under the lock): T-TRK-14 depends_on += T-BLT-25 (the others follow transitively via T-TRK-14 → T-TRK-16 → T-BLT-21 → T-TRK-29). Reviewer: please confirm that ordering edge is acceptable.
- Acceptance:
  - `pnpm vitest run packages/translate/test/collection-constructors-annotated.test.ts packages/translate/test/collection-constructors.test.ts` → exit 0, 2 files, 13 passed
  - Mutation (annotation dropped: `const fn = rowFn`) → 2 tests fail (emission string; Lean probe: `don't know how to synthesize implicit argument α`); restored
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (48 byte-identical); `gen-corpus-lean.mjs --check` → exit 0 (129 byte-identical); `gen-lean-grids.mjs --check`, `gen-lean-tokens.mjs --check`, `gen-loop-examples.mjs --check` → exit 0. No corpus module emits `JsMap.empty`, so goldens/corpus/digest do not move (digest claims part unchanged; `verify.test.ts` green in the full run).
  - `pnpm check` (worktree, rebased on main 01366dd6) → exit 1, **baseline-only: yes**: the only failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)" (the known main failure under diagnosis elsewhere; untouched by this diff). 10365 of 10369 passed; all 89 other steps ok. loadavg at end: 19.25 31.41 32.71
  - `node scripts/check-plan.mjs` → exit 0 (518 tasks valid; 2 stale-tracker warnings, by design on a branch)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; spec: check-registries / check-links / check-ccr → exit 0 (237 registered, 237 cited); `pnpm vitest run tests/vitest-projects.test.ts` + facade, optional-length, optional-chain-calls, nested-option, cast-option-unwrap, front collection-constructors → 9 files, 108 passed.
- `git diff --stat main...HEAD`: 10 files, all inside touches (amended); no tracker edits on the branch.
- Open: none. Next: a future task may widen `isMapKey` to string enums / literal unions (the Lean key is already `JsKey.str` of a `JsString` abbrev) if that coverage is wanted.
