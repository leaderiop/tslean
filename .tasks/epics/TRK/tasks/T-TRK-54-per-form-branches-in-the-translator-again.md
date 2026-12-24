---
id: T-TRK-54
title: "The per-form branches of translate/src/expr.ts and builders.ts become FACADE row properties, and a guard test keeps it so"
phase: TRK
lane: translate
status: in-progress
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
- [ ] `rg -n 'form (===|!==) "' packages/translate/src -g '!facade.ts' -g '!model-run.ts'` → no match
- [ ] `npx vitest run tests/translate-form-guard.test.ts packages/translate` → exit 0; the guard shown red on a planted line (handoff)
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 (byte-identical); the digest's claims part is unchanged (PROTOCOL §8 R3 `jq` compare)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `translate/src/expr.ts` is also held by T-P6-104 (claimed) and listed by T-P6-105, T-P6-108 and T-P6-113. At most two shared holders at once (§8.1 rule 1), and never two in one train (rule 5).
- `builders.ts:52` filters `DATE_FORM_MEMBERS`, a tsir table: the fact belongs on the translator's row (a Lean emission fact), not on the tsir catalogue (D-03 Option B stays rejected).

## Out of scope
- `model-run.ts` (T-TRK-53) and front lowering (T-TRK-51, T-TRK-52).
- Splitting `FACADE` into per-family files: programme 2, T-FORM-02.
- Carrier rules of `emitExprInner`: programme 2, epic CARR.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
