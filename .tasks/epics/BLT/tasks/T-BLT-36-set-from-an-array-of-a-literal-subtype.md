---
id: T-BLT-36
title: "Set.new:array accepts an array whose element type is a literal subtype with the same Lean carrier (new Set<string>(Lit[]), new Set<Lit>(readonly 'a'[]), new Set<Lit3>(Lit[]))"
phase: BLT
lane: front
status: in-progress
owner: wf5-impl-T-BLT-36
claimed_at: "2026-11-29T19:59:56Z"
size: S
priority: normal
depends_on: [T-BLT-24, T-BLT-25, T-BLT-31]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms-constructors.test.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
  - "packages/front/test/fixtures/collection-constructor-refusals/**"
  - "packages/front/src/lower/expr.ts"   # §6.3 amendment (T-BLT-36): typeResolverOf, the front's only TypeResolver, must supply enumerates so forms.ts can tell a string enum from a record; was held by T-FLOW-23 (now done)
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.45]
fulfils: []
relates: [T-BLT-24, T-BLT-25]
---

# T-BLT-36 — Set.new:array accepts an array of a literal subtype with the same Lean carrier

> **Filed 2026-11-29 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf2-hygiene]`) from the T-BLT-24 merge (c3676f89, `Set.new:array element compare`). **Checked first (V8/V10):** `packages/tsir/src/builtins/forms.ts` is in the `touches` of T-BLT-25 (`claimed`, wf2-impl-T-BLT-25) and T-BLT-31 (`todo`, which already depends on T-BLT-24 and T-BLT-25), so this task depends on both and comes last on that file; neither depends on this task, so no cycle. No open task touches `packages/tsir/test/builtins-forms-constructors.test.ts` or the front `collection-constructor-refusals` test and fixture (T-BLT-24, done, created them). T-BLT-EXIT depends on this task.

## Goal
`new Set<string>(xs)` with `xs: readonly Lit[]` (`type Lit = "a" | "b"`), `new Set<Lit>(ys)` with `ys: readonly "a"[]`, and `new Set<Lit3>(zs)` with `zs: Lit[]` translate (as `main` before T-BLT-24 did, and Lean elaborated them) instead of being refused `TSL-E205`; an array whose element type has a **different** Lean carrier stays refused.

## Why
T-BLT-24 (C03.23) made `Set.new:array` require `sameType(source.elem, result.elem)` (`packages/tsir/src/builtins/forms.ts`, the `"Set.new:array"` row, `accepts`). A string-literal union is emitted as `abbrev Lit := TsLean.JsString`, so `List Lit` and `List JsString` are the same Lean type and the element values flow unchanged: main's Lean elaborated these programs. The exact compare refuses them `TSL-E205` ("new Set: a mismatched element type: the array's element type differs from the constructed Set's"); T-BLT-24 pinned `setStringFromLits` in `packages/front/test/collection-constructor-refusals.test.ts` as refused. A loud refusal of valid TypeScript (coverage), not a silent wrong translation; hence `normal`.

## Findings addressed
- C03.45 (new): closed in full.

## Decision
- D-03: the catalogue row decides the form (`accepts` over TSIR types). The relaxation is a TSIR-type predicate in `forms.ts`, not a translator special case.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `"Set.new:array"` and `"Set.new:copy"` rows, `sameType`, `setConstructorRejection`.
- How the translator spells a literal union (`abbrev ... := TsLean.JsString`) and a string enum (its own carrier, if any) in `packages/translate/src/` (types emission) — the predicate must follow the carrier, not TypeScript assignability.
- `packages/front/test/collection-constructor-refusals.test.ts` and its fixture; `packages/tsir/test/builtins-forms-constructors.test.ts`.
- T-BLT-25's merged diff (it edits `forms.ts` first).

## Deliverables
1. `forms.ts`: `Set.new:array` accepts when the array element type equals the Set's element type **or** both are string-carried (string, a string literal, a union of string literals, an alias of these) with the same Lean carrier; everything else keeps `setConstructorRejection`. Decide in the handoff whether `Set.new:copy` (`new Set<string>(s)` with `s: ReadonlySet<Lit>`) gets the same rule (same carrier argument) and, if not, why.
2. Front test and fixture: `setStringFromLits` moves from the refused list to a translated case; add `new Set<Lit>(readonly "a"[])` and `new Set<Lit3>(Lit[])`; keep `setOptionalFromNums` refused (a different carrier: `Option`).
3. tsir test: the predicate's accept/refuse table (literal subtype accepted; `number | undefined` from `number`, number from string-literal, a non-string-carried enum refused).

## Acceptance criteria
- [ ] The three programs translate and the emitted Lean elaborates (a translate/Lean probe or the front test's Lean check), recorded in the handoff.
- [ ] `setOptionalFromNums` and every other T-BLT-24 refusal stay refused with the same reasons.
- [ ] `pnpm vitest run packages/front/test/collection-constructor-refusals.test.ts packages/tsir/test/builtins-forms-constructors.test.ts` → exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- TypeScript assignability is not the criterion: a numeric enum or a branded type may be assignable and carried differently. Compare Lean carriers.
- Do not re-open C03.23's soundness intent: the element of the constructed Set must be the array's element value unchanged in Lean.

## Out of scope
- Map constructor forms (T-BLT-25).
- Literal subtypes in other collection forms; file them if found.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
