---
id: T-TRK-54
title: "The per-form branches of translate/src/expr.ts and builders.ts become FACADE row properties, and a guard test keeps it so"
phase: TRK
lane: translate
status: done
owner: wf146-impl-T-TRK-54
claimed_at: 2026-12-24T19:05Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/test/facade.test.ts"
  - "tests/translate-form-guard.test.ts"
hub_exclusive:
  - "packages/translate/src/facade.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1, C03.6]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-54 — The per-form branches of translate/src/expr.ts and builders.ts become FACADE row properties, and a guard test keeps it so

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). It is filed in TRK because BLT's epic exit is `done` (V3). It holds `packages/translate/src/expr.ts` shared beside the claimed T-P6-104, within the §8.1 cap, so it needs no wait (§8.1 rule 7). T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
The translator's knowledge of a form is its `FACADE` row (D-03:169). `translate/src/expr.ts` and `builders.ts` hold no `form === "…"` test outside the row table and the reference run, and a guard test fails if one appears.

## Why
D-03:169: "The translator's only library knowledge is a Lean facade table keyed by `FormId`." C03.6 (FINDINGS.md:124) recorded models reshaped "in special cases inside `libCall`". On `main` `3adfc98b2`, `rg -n 'form (===|!==) "' packages/translate/src` outside `facade.ts` and `model-run.ts` prints six:

| Site | Branch | What the row should say |
|---|---|---|
| `translate/src/expr.ts:188` | `form === "Date.now"` picks `TsLean.JsDate.Clock.now` over `Clock.date` | the clock read the row emits |
| `translate/src/expr.ts:1056` | `form === "Array.flat"` over tuple elements is refused TSL-E500 | the row takes no tuple element |
| `translate/src/expr.ts:1060` | `form === "Array.concat"` with a tuple argument is refused TSL-E500 | the row takes no tuple argument |
| `translate/src/expr.ts:1108` | `form === "Map.new"` annotates the result type (C03.25, T-BLT-25) | the row's term needs its result type |
| `translate/src/expr.ts:1685` | `form !== "Array.filter" && form !== "Array.filter:idx"` in `predicatePayload` | the row narrows its element by a predicate |
| `translate/src/builders.ts:52` | `row.form === "Date.setUTC" \|\| row.form === "Date.setLocal"` selects the `Date` setters | the setter fact of the form |

No wrong output is known. Each new form of these kinds edits the translator hub as well as `facade.ts`.

## Findings addressed
- C03.1 (the translator part, with T-TRK-53) and C03.6 (special cases inside `libCall`): closed again.

## Decision
- D-03:163, :169, :466: one `FACADE` keyed by `FormId`, compile-checked. Lean names stay in translate (D-03:165). This task restores D-03 as written.

## Read first
- `packages/translate/src/facade.ts:56-65` (`FacadeRow`), `:165` (`FACADE`), the rows of the six forms above.
- `packages/translate/src/expr.ts:180-190`, `:1040-1115`, `:1680-1695`; `packages/translate/src/builders.ts:45-60`.
- `packages/tsir/src/builtins/forms.ts:141` (`DATE_FORM_MEMBERS`).

## Deliverables
- `packages/translate/src/facade.ts`: `FacadeRow` gains optional properties for the six facts (for example `clockRead?`, `tupleElements?: "refused"`, `tupleArgument?: "refused"`, `annotateResult?: true`, `predicateNarrows?: true`, `dateSetter?: true`); the rows of the forms set them. The names are the implementer's.
- `packages/translate/src/expr.ts` and `builders.ts` read the row instead of the form id.
- `packages/translate/test/facade.test.ts`: one row test per moved property.
- `tests/translate-form-guard.test.ts`: `form (===|!==) "` under `packages/translate/src` outside `facade.ts` and `model-run.ts` gives 0 (the reference run is T-TRK-53's); shown red on a planted line.

## Interface
```ts
// packages/translate/src/facade.ts (names illustrative)
export interface FacadeRow {
  readonly names: readonly string[]
  readonly emit: (call: FacadeCall) => FacadeEmission | TranslatorRefusal
  readonly elementResult?: true
  // new, each optional:
  readonly tupleElements?: "refused"
  readonly tupleArgument?: "refused"
  readonly annotateResult?: true
  readonly predicateNarrows?: true
  readonly dateSetter?: true
  readonly clock?: "now" | "date"
}
```

## Instructions
1. Hold `facade.ts` exclusively (the `FacadeRow` shape changes). Hold `translate/src/expr.ts` shared: local edits only, no rename or signature change of an exported symbol (PROTOCOL §8.1 rule 2). Record `hub packages/translate/src/expr.ts: clean | conflict with T-…` against T-P6-104 and any other shared holder (PROTOCOL §7).
2. One site at a time; `gen-corpus-lean --check` stays byte-identical after each.
3. Refusal texts stay byte-identical (the TSL-E500 messages at `:1057`, `:1061`).

## Tests replaced (deleted / moved)
- **New at the interface:** the row tests in `facade.test.ts`; `tests/translate-form-guard.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the tuple, `Map.new`, `Date` builder and clock suites of `packages/translate/test`, `packages/translate/test/facade.test.ts`'s existing cases (every `TsLean` name exists in real Lean).

## Acceptance criteria
- [x] `rg -n 'form (===|!==) "' packages/translate/src -g '!facade.ts' -g '!model-run.ts'` → no match
- [x] `npx vitest run tests/translate-form-guard.test.ts packages/translate` → exit 0; the guard shown red on a planted line (handoff)
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 (byte-identical); the digest's claims part is unchanged (PROTOCOL §8 R3 `jq` compare)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `translate/src/expr.ts` is also held by T-P6-104 (claimed) and listed by T-P6-105, T-P6-108 and T-P6-113. At most two shared holders at once (§8.1 rule 1), and never two in one train (rule 5).
- `builders.ts:52` filters `DATE_FORM_MEMBERS`, a tsir table: the fact belongs on the translator's row (a Lean emission fact), not on the tsir catalogue (D-03 Option B stays rejected).

## Out of scope
- `model-run.ts` (T-TRK-53) and front lowering (T-TRK-51, T-TRK-52).
- Splitting `FACADE` into per-family files: programme 2, T-FORM-02.
- Carrier rules of `emitExprInner`: programme 2, epic CARR.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:21Z · wf146-impl-T-TRK-54 · in-progress → review
- Did: `FacadeRow` has six new optional properties: `tupleElements` (`Array.flat`), `tupleArgument` (`Array.concat`), `annotateResult` (`Map.new`), `predicateNarrows` (the two `Array.filter` forms), `dateSetter` (`Date.setUTC`, `Date.setLocal`) and `clockRead`, the Lean function of a clock read (`Date.now`, `Date.new:now`). `expr.ts` and `builders.ts` read them; no form id is tested there. The refusal texts are unchanged. New: `tests/translate-form-guard.test.ts` (a text scan, both operand orders, any quote), one row test per property in `facade.test.ts`, and one test that a tuple argument of `JSON.stringify` is emitted.
- Acceptance (on the tree rebased onto `main` 1d3b25713):
  - `rg -n 'form (===|!==) "' packages/translate/src -g '!facade.ts' -g '!model-run.ts'` → exit 1, no match
  - `npx vitest run tests/translate-form-guard.test.ts <11 translate files: facade, tuples, collection-constructors-annotated, date-objects, date-setters-local, clock-reads, local-builder-rebinding, nested-option, mutation-expr-s04, mutation-expr-s06, model-run-forms> tests/vitest-projects.test.ts tests/builtin-facts-guard.test.ts` → exit 0, 14 files, 314 passed. The whole `packages/translate` suite is the reviewer's (§9.2 rule 3), so that box is unticked.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (158 files byte-identical); `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0
  - digest: `jq '{verdict, steps, summary, register, theorems}'` of `main` against the branch → no difference; before the rebase `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 22 passed
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-54` → exit 0 (6 paths); `node scripts/check-front-hygiene.mjs` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; the same with `--step 75-lake-corpus` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to the sentinel (§9.2)
- Hub packages/translate/src/expr.ts: clean (`git merge-tree --write-tree` against T-P6-108's branch, exit 0; T-P6-104 is no longer active). `facade.ts` held exclusively, no co-holder.
- Baseline-only: no failure seen.
- Probes (implementer mutations, 25, all killed; one survived its first run and got a test):
  - each property removed from its row (`Array.flat`, `Array.concat`, `Map.new`, `Array.filter`, `Array.filter:idx`, `Date.setUTC`, `Date.setLocal`), `clockRead` dropped from the helper, the two clock functions swapped → the row test of that property in `facade.test.ts` (9 mutants)
  - `expr.ts` tuple-element refusal never → `facade.test.ts` "flat over tuple elements has no emission"; always → `tuples.test.ts` "every modelled position is extracted and emitted"
  - `expr.ts` tuple-argument refusal never → `facade.test.ts` "concat with a tuple argument has no emission"; always → SURVIVED first, now `facade.test.ts` "a tuple argument of any other row is emitted"
  - annotation never → `collection-constructors-annotated.test.ts` "the empty Map carries the Lean type"; always → `clock-reads.test.ts` "every row agrees with Node" and 31 more
  - `predicatePayload` never → `nested-option.test.ts` "every row agrees with Node"; for every form → `mutation-expr-s06.test.ts` "only a filter is unwrapped"
  - clock branch off → `clock-reads.test.ts` "a function that reads the clock takes it first"; the row's function ignored → `clock-reads.test.ts` "every row agrees with Node"
  - `builders.ts` no setter → `date-setters-local.test.ts` "every fixture function extracts"; every `Date` member a setter → `local-builder-rebinding.test.ts` "the front end's rebindable members are exactly the translator's rebinding rows"
  - the guard, shown red on a line planted in the real `expr.ts` (`form === "Map.new"`) and in the real `stmt.ts` (`form !== "Set.new"`) → "no source outside the row table and the reference run tests a form id"; `expr.ts` added to the exempt files, and the literal-first half of the pattern dropped → the planted-line tests
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. `emitExprInner` asks the row (`clockRead`), not tsir's `clockFormOf`, whether a call reads the clock; the row test pins the rows that have it to `CLOCK_FORMS`. 2. The implementer ran no whole package suite (§9.2 rule 1).
- Open: `packages/translate/src/program.ts` keeps `LOCAL_TIME_FORMS`, a set of four form ids. It is no `form === "…"` test and is outside this task's `touches`, so neither the acceptance pattern nor the guard covers it.
- Next: a form that needs one of these facts sets the property on its row and extends that property's row test.

### 2026-12-24T19:48Z · wf146-rev-T-TRK-54 · review → done
- Verdict: approved. The diff matches the Deliverables; the refusal texts are unchanged; no tracker edit; `node scripts/check-plan.mjs --touches-diff T-TRK-54` → exit 0.
- Did: added one row to `tests/translate-form-guard.test.ts`, "exempts those two files and no other": `builders.ts` added to the exempt files survived the suite before it and is killed by it.
- Acceptance and pre-merge gate, on `main` 1d3b25713:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3654 passed (236 files), record 25d7faa4d3a2fe44
  - the acceptance `rg` → exit 1, no match; `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `pnpm typecheck:packages`, `check-plan.mjs`, `check-front-hygiene.mjs` → exit 0
  - check-steps 13, 53, 74, 75, 79, 83, 84, 90 → exit 0 each
  - the guards and the extra files the wave names (10 files) → exit 0, 340 passed; `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 22 passed
- `main` moved (T-P6-108 merged, it edits `translate/src/expr.ts`): rebased without conflict. Everything above was run again except the whole suite → exit 0; in its place 36 `packages/translate` files (forms, tuples, dates, clock, conversions, unions, `unknown`) and one `packages/tsir` file → exit 0, 709 passed.
- `TSL_CHECK_PROFILE=ci pnpm check` → deferred to the sentinel (§9.2)
- Probes (reviewer mutations, 13; an unmutated control run is green, 173 passed): 12 killed, 1 survivor closed by the row above.
  - each tuple check reads the other's property (2) → `facade.test.ts`, `tuples.test.ts`; `annotateResult` on `Map.new:copy`, the annotation dropped → `collection-constructors-annotated.test.ts`; `predicateNarrows` on `Array.find`, off `Array.filter:idx` → `facade.test.ts`; `emitClockRead` ignores the row's function → `clock-reads.test.ts`; the row's `emit` differs from its `clockRead` → `facade.test.ts`; no `Date.setLocal` setter → `local-builder-rebinding.test.ts`
  - guard: a literal-first test planted in the real `builders.ts`, a non-recursive scan, a pattern without `!==` → killed; `builders.ts` exempt → SURVIVED, now killed
- Regenerated artifacts (R4): unchanged by this branch, digest identical to `main`.
- Hub packages/translate/src/expr.ts: clean against T-P6-108 (merged since), T-P6-111, T-P6-130 and T-P6-144.
- Baseline-only: no failure seen. Flakes: none.
- Deviations: 1 accepted (`CLOCK_FORMS` and the rows with `clockRead` are pinned equal; the Effect calls carry `form: null`, so asking the row before the adapter is safe). 2 closed by the suite run above.
- Open: `LOCAL_TIME_FORMS` of `packages/translate/src/program.ts`. T-TRK-52's acceptance already asks for no `LOCAL_TIME_FORMS` in `packages/*/src`, but its `touches` do not list that file: its implementer amends them (§6 step 3).
