---
id: T-FLOW-16
title: "Lower `x as T` from an option to its payload with the same total semantics as `x!` (model failure on none), instead of refusing it"
phase: FLOW
lane: translate
status: in-progress
owner: impl-FLOW-16
claimed_at: 2026-10-08T11:33:09Z
size: M
priority: normal
depends_on: [T-FLOW-05, T-FLOW-06, T-OUT-08, T-FLOW-19]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/cast-option-unwrap/**"
  - "packages/translate/test/fixtures/flow-conversions/input.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "vitest.config.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-225
decision: [D-02]
findings: [C01.12]
fulfils: []
relates: [T-FLOW-05, T-FLOW-04, T-BLT-13, T-BLT-15, T-CLAIM-02]
---

# T-FLOW-16 — Lower `x as T` from an option to its payload like `x!`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-05 review (`[claude-filer8]`). T-FLOW-05's task file and branch are not touched (it is mid-fix); this task is ordered after it (V8: `convert.ts`, `expr.ts`). Normal priority: the shape is refused today with a located code (sound); this task turns a common refusal into a lowering.

## Goal
`xs[i] as number`, `m.get(k) as V`, `r as Rule` for `r: Rule | undefined`, and `(x as NonNullable<T>)` convert: the cast from `Option T` to `T` emits the same total unwrap as the non-null assertion (T-FLOW-05, C01.10: `.getDM (TsLean.failModel TsLean.ModelError.unsupported)`), so `none` is a model failure and the value otherwise is the payload. The result builds under `lake env lean` and agrees with Node on every input where the cast is in fact valid (the value is defined), and fails as a model failure where Node's value would be `undefined`. The cast keeps its recorded ASSUMED cast assumption id. Casts that are not an option-to-payload unwrap keep their current outcome (listed in the sweep, none changes silently).

## Why
- Before T-FLOW-05, `xs[i] as number` emitted ill-typed Lean (the `Option JsNum` was left where a `JsNum` is required). T-FLOW-05's conversion point refuses it (**TSL-E512**, located) because its `assumeCast` case converts only the non-null unwrap under an ASSUMED `nonNull` id; a general `as` between `Option T` and `T` has no conversion. That is sound but refuses a very common TypeScript idiom (`const v = xs[i] as number`, `map.get(k) as V`, `JSON`-free narrowing by assertion).
- The two assertions are the same construct in the model: spec 016 lists `AsExpression` as `modelled` ("`assumeCast` with a recorded cast assumption") and `NonNullExpression` as `modelled` ("`assumeCast` with a recorded nonNull assumption"). T-FLOW-05 decided the behaviour of `x!` on `none` is a total model failure "already specified" (no CCR). Whether the same sentence already covers `as` is a normative question this task settles, below.
- Not a duplicate: T-FLOW-05 owns `!` and refuses `as`; T-BLT-15 (nested option) and T-BLT-13 (bracket index) are index-read semantics; no open task lowers the `as` unwrap (`rg -n "as number|assumeCast" .tasks/epics/*/tasks`, checked at filing: T-FLOW-05 only).

## Findings addressed
- **C01.12** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 4.

## Decision
- **D-02 (one conversion point):** the unwrap is a `convert.ts` case selected by the (from, to) types of the `assumeCast`, applied once by `emitExpr`'s `targetOf`. No second site.
- **Spec question (settled in this task, recorded in the handoff; a CCR iff normative text changes):** is `x as T` with `x: Option T` an *assumed cast* with the same observable semantics as `x!` (value if defined, model failure on none), or does the model refuse it (TypeScript's `as` is unsound by design: `undefined as number` is accepted at runtime and yields `undefined`, Node continues with it)? The default proposal is the first: the front already records an ASSUMED cast id, the claim level of any property depending on it is `ASSUMED` (never `PROVEN`/`TESTED` over the cast), and a model failure on `none` is the same conservative reading as for `!`. Check `spec/components/016-construct-coverage.md` rows `AsExpression` / `NonNullExpression` / `TypeAssertionExpression` and EL-COMP-005's cast-assumption text. If a normative sentence is added (for example "an `as` from an option to its payload is total with `ModelError.unsupported` on none, like `!`"), reserve the next free `CCR-EL-NNN` in the claim commit (PROTOCOL §8) and cite it outside `spec/README.md`; if the existing rows already cover it, record "no CCR" with the quoted sentence.

## Read first
- `packages/translate/src/convert.ts` (T-FLOW-05): the `assumeCast` non-null case, `NARROW_FAIL`, `missingOnWidening`, and where TSL-E512 is raised for a (from, to) pair with no conversion.
- `packages/translate/src/expr.ts` `case "assumeCast"` and `emitIndex` (the `idxNonNull` probes of T-FLOW-05).
- `packages/front/src/lower/expr.ts` `lowerAs`/`lowerNonNull` (what `from`, `to` and the assumption id of an `assumeCast` carry for `as`), and the assumption kinds (`cast`, `nonNull`) in spec 005 / `packages/tsir`.
- `spec/components/016-construct-coverage.md` (`AsExpression`, `NonNullExpression`, `TypeAssertionExpression`), spec 008 `TSL-E512` row (added by T-FLOW-05).
- `packages/translate/test/flow-conversions.test.ts` (T-FLOW-05, `done` before this task is claimed; V8 holds the order): the `qNonNull`, `idxNonNull*` probes and the `as` refusal row(s) this task changes the outcome of. The refusal row is re-pointed here (listed in the handoff); the other rows stay unchanged.

## Deliverables
1. **Spec decision** (above) recorded; CCR reserved at claim only if normative text changes.
2. **`convert.ts` / `expr.ts`:** the `assumeCast` case converts `Option T -> T` under a **cast** assumption id exactly like the `nonNull` one (same emission, comment keeps the cast id), through the one conversion point. Also covered (each a row): `Option Rule -> Rule` (record), `Option (Array T) -> Array T`, a cast over an index read (`xs[i] as number`, so the index-read option is the operand), over `Map#get`, and an `as` whose `to` is `NonNullable<…>`. A cast where `to` is itself an option (`x as number | undefined`) is a plain widening/identity: unchanged.
3. **Sweep of `as` shapes with a recorded outcome** (table in the handoff and rows in `cast-option-unwrap.test.ts`): option->payload (converts), payload->option (flow, unchanged), same type (identity), `as unknown as T` (refused as today, TSL-E101/E100 family), variant narrowing `u as Circle` (record the outcome; unchanged unless it is one line of the same conversion), `as const` (unchanged), array/element casts `xs as number[]` (unchanged), `as any`. No outcome changes except option->payload; each unchanged row pins its current code.
4. **Claim-level pin:** the report for a function using the cast lists the ASSUMED cast assumption (id and span) and its claim level is not above `ASSUMED`/`TESTED` for properties that depend on the value; asserted against the real `ts-lean verify`/report path through the existing assumption-register test pattern (`packages/front/test/assumption-lint.test.ts`, `packages/cli/test/verify.test.ts`), not re-implemented.
5. **Tests** (`cast-option-unwrap.test.ts` + fixtures, Node vs Lean): `okAt = (xs: number[], i: number) => xs[i] as number` (in range: agrees; out of range: Lean fails as a model failure, Node returns `undefined`, recorded as the documented, intended divergence class "assumed cast violated"), `getOr = (m: Map<string, number>, k: string) => (m.get(k) as number) + 1`, `recField = (r: Rule | undefined) => (r as Rule).condition`, `idx = (a: number[], xs: number[]) => a[xs[0] as number]` (no `Option` in the index), `nn = (x: number | undefined) => (x as NonNullable<typeof x>)`, plus the pre-change control (the E512 refusal on `main` after T-FLOW-05).

## Interface
```ts
// packages/translate/src/convert.ts (module-internal)
// conversion(assumeCast{ from: Option T, to: T, assumption: cast|nonNull }) => `<operand>.getDM (TsLean.failModel TsLean.ModelError.unsupported)`
// Invariant: x! and x as T (Option T -> T) emit the same unwrap; the assumption id is kept as a comment.
```

## Instructions
1. After T-FLOW-05 and T-OUT-08 are `done`: rebase on `main`; reproduce the refusal (`xs[i] as number` -> TSL-E512) and record it.
2. Settle the spec question (Decision). Write `cast-option-unwrap.test.ts` first; the unwrap rows must fail (refused) before the change.
3. Implement in the existing conversion point; run the new test, `convert.test.ts`, `flow-conversions.test.ts`, `pnpm exec vitest run packages/translate packages/front/test/assumption-lint.test.ts`.
4. `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` (expected unchanged unless a corpus function has an `as` unwrap: list any), DRT `pr` (0 divergences), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `cast-option-unwrap.test.ts`, new `convert.test.ts` rows.
- **Deleted:** none. A row that pins the TSL-E512 refusal of `as number` is rewritten to the converting outcome and listed in the handoff.
- **Kept unchanged (regression guards):** `flow-conversions.test.ts` rows other than the one above, the `x!` probes, corpus freshness.

## Acceptance criteria
- [ ] `xs[i] as number` converts and agrees with Node for defined values: `pnpm exec vitest run packages/translate/test/cast-option-unwrap.test.ts` passes; on `main` it is refused TSL-E512 (control recorded).
- [ ] On `none`, Lean fails as a model failure (asserted); the divergence class (Node continues with `undefined`) is documented in the test and the handoff.
- [ ] Spec question settled and recorded (quoted sentence, or `CCR-EL-NNN` with the spec row changed and cited outside `spec/README.md`): if a CCR, `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] Mutation proof, recorded KILLED/SURVIVED: (M1) restore the E512 refusal for `cast` assumptions -> KILLED by the unwrap rows; (M2) emit the operand without the unwrap (comment only, as before T-FLOW-05) -> KILLED by Lean elaboration of `idx`; (M3) unwrap with a default (`getD 0`) instead of the model failure -> KILLED by the none row; (M4) apply the unwrap to a non-option cast -> KILLED by the sweep's unchanged rows.
- [ ] Sweep table (Deliverable 3) in the handoff; every unchanged row's code asserted.
- [ ] The cast assumption is listed ASSUMED in the report (Deliverable 4).
- [ ] Corpus and TSIR goldens: `--check` byte-identical, or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **A second conversion site.** Do not special-case `as` in `emitExpr`; the unwrap is one `convert.ts` case keyed by (from, to), shared with `!` (the T-FLOW-07 guard counts conversion sites).
- **Unsoundness by default value.** `getD` hides the violated assumption; the model failure is the whole point (it is what makes the ASSUMED cast checkable by DRT).
- **Variant narrowing is not an option unwrap.** `u as Circle` projects a union arm; do not route it through the unwrap. Record its outcome only.
- **Nested option.** `(W | undefined)[]` reads are `Option (Option W)` (T-BLT-15 refuses them before they reach Lean); the cast over such a read inherits that refusal.

## Out of scope
- `x!` and the conversion point itself (T-FLOW-05); library callbacks (T-FLOW-06); emission throws (T-OUT-08).
- Making `as` between unrelated types sound (a refusal stays a refusal).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
