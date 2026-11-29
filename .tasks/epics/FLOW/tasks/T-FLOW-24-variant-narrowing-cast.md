---
id: T-FLOW-24
title: "Convert a union-arm projection `u as Circle` (variant narrowing by assertion) with the total unwrap of `x!` instead of refusing it TSL-E512"
phase: FLOW
lane: translate
status: in-progress
owner: wf6-impl-T-FLOW-24
claimed_at: 2026-11-29T22:09:37Z
size: M
priority: normal
depends_on: [T-FLOW-16, T-FLOW-17, T-FLOW-23, T-FLOW-20, T-BLT-25, T-BLT-33]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/translate/test/fixtures/variant-cast/**"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/cast-option-unwrap/input.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "packages/cli/test/cast-assumption-report.test.ts"   # §6.3 scope amendment: the report assertion (cast ASSUMED) for a union-arm cast; a translate test may not import packages/cli/src (check-lean-seam rule (c)); no open task touches it
  - "vitest.config.ts"          # §6.3 scope amendment: variant-cast.test.ts reaches the Lean toolchain, so it is listed in SPAWNING_TESTS (tests/vitest-projects.test.ts rule (d))
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-245
decision: [D-02]
findings: [C01.18]
fulfils: []
relates: [T-FLOW-16, T-FLOW-05, T-P2-39]
---

# T-FLOW-24 — `u as Circle` converts: a union-arm projection with the total unwrap

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-16 implementation and review (`[claude-reviewer-T-FLOW-16]`). T-FLOW-16 records the outcome (`variant` in its sweep: extracted by the front, refused at the translator `TSL-E512` `self at body[0].value.obj.arg: Shape → ShapeCircle has no conversion`) and leaves it unchanged (Pitfall: a union-arm projection is not an option unwrap). It does **not** block T-FLOW-17. V8: `packages/translate/src/convert.ts`; the order follows T-FLOW-16 (`ConversionSite.assumed`, the selector this task reuses), T-FLOW-17 and T-FLOW-23 (`cast-option-unwrap.test.ts`, its fixture).

## Goal
`(s as Circle).r` for `s: Shape` (a tagged union) lowers to the arm projection with the same total semantics as `x!`: the emitted union already has the projection `tsAs_Circle : Shape → Option Circle` (T-P2-39), so the cast binds it through `getDM` — the arm record where the value really is the `Circle` variant, a model failure (`ModelError.unsupported`) where it is another variant. The cast keeps its recorded ASSUMED `cast` assumption (never `PROVEN`/`TESTED` over the cast). It agrees with Node wherever the cast is valid (the value is a `Circle`).

## Why
- `u as Circle` is a very common TypeScript idiom (narrowing by assertion, where a guard `if (u._tag === "Circle")` would be the checked form). The front extracts it (`lowerAsCast` records a `cast` assumption); the translator then refuses it: `convert.ts#conversion` has the variant-injection case (record → union, T-P2-39) but not its inverse. T-FLOW-16 added the unwrap for `Option T → T` under an `assumeCast`; the union-arm projection is the other assertion-only conversion.
- The semantics are the same ASSUMED class as `x!` and `xs[i] as number`: Node continues with the wrong variant's value (a `Square` typed as `Circle`, reading `.r` gives `undefined`), Lean fails as a model failure. The divergence is the documented "assumed cast violated" (EL-COMP-016 `AsExpression`, CCR-EL-225).
- Normal priority: today's refusal is located and sound.

## Findings addressed
- **C01.18** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 (one conversion point):** a `convert.ts` case selected by the (from, to) types and `site.assumed`, applied once by `emitExpr`'s `targetOf`. No second site, no `emitExpr` special case.

## Read first
- `packages/translate/src/convert.ts` `conversion`, `plan` (the variant-injection cases), and the unwrap case of T-FLOW-16 (`site.assumed`).
- `packages/translate/src/unions.ts` (`ctorName`, `unionOf`, `variantOf`, `asFnName`) and `emitNarrowing` in `expr.ts` (`(asFnName …).getDM (NARROW_FAIL)`): the existing projection use.
- `packages/translate/test/cast-option-unwrap.test.ts` (`variant` in `SWEEP`, with its detail string) and `fixtures/cast-option-unwrap/input.ts`.
- `spec/components/008-tsl-diagnostics.md` `TSL-E512` paragraph (T-FLOW-16 revision 1.38) and `016` row `AsExpression`.

## Deliverables
1. **`convert.ts`:** an `Conversion` case `project` (or an extension of `unwrap`) for a source that is a union (or a union-typed alias) and a target that is one of its variant records (the variant record, a separately declared record of that shape, or the arm's named type), only when `site.assumed` is set. Emission: `(<asFn> <operand>).getDM (NARROW_FAIL)`, then the payload converts to the target (identity when the target is the arm record).
2. **The refusal stays** for a union cast to a non-member type, a cast of a union to a union, and an unassumed flow (`const c: Circle = s` is exactness's, not a conversion).
3. **Spec (a CCR):** spec 008 `TSL-E512` paragraph names the third assertion-only conversion; spec 016 `AsExpression` row states the semantics. Reserve the next free `CCR-EL-NNN` in the claim commit; cite it outside `spec/README.md`; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
4. **Tests** (`variant-cast.test.ts` + fixtures, Node vs Lean): `s as Circle` then a field read, with a `Circle` value (agrees) and a `Square` value (Lean not `.ok`; Node: `undefined`/`NaN` through arithmetic); a union of three variants; `u as Circle` where `u: Shape | undefined` (option unwrap then projection: both fail as model failures, one binding each); the `variant` sweep row moves from the E512 refusal to the converting outcome; `convert.test.ts` rows (the projection, its refusals).

## Interface
```ts
// packages/translate/src/convert.ts
// conversion(union U, variant record V of U, { assumed: "a:cast.N" }) => { k: "unwrap"-like: (asFn operand).getDM (NARROW_FAIL), then identity }
// without site.assumed, or for a non-member target: TSL-E512 as today.
```

## Instructions
1. After T-FLOW-16, T-FLOW-17 and T-FLOW-23 are `done`: rebase; reproduce the refusal; record it.
2. Write `variant-cast.test.ts` first; the converting rows must fail (refused) before the change.
3. Implement in `convert.ts`; run the new test, `convert.test.ts`, `flow-conversions.test.ts`, `cast-option-unwrap.test.ts`, `cast-assumption-report.test.ts`, `pnpm exec vitest run packages/translate`.
4. Regenerated artifacts: `gen-tsir-goldens --check`, `gen-corpus-lean --check` (expected unchanged unless a corpus function casts a union arm: list any); DRT `pr`; `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `variant-cast.test.ts`, new `convert.test.ts` rows.
- **Deleted:** none. The `variant` sweep row (E512 refusal) is rewritten to the converting outcome and listed in the handoff.
- **Kept unchanged (regression guards):** the other `SWEEP` rows, the option-unwrap rows, the `x!` probes.

## Acceptance criteria
- [ ] `(s as Circle).r` converts and agrees with Node for a `Circle`; for a `Square` Lean is not `.ok` (asserted), Node's outcome recorded — `pnpm exec vitest run packages/translate/test/variant-cast.test.ts`; on `main` it is refused TSL-E512 (control recorded).
- [ ] Spec decision recorded as a CCR (quoted sentence in the handoff); spec checks exit 0.
- [ ] Mutation proof, KILLED/SURVIVED: the refusal restored for `cast` ids -> KILLED; the projection with a default (`getD`) instead of the model failure -> KILLED; the projection applied without `site.assumed` (a bare union-to-arm flow) -> KILLED by the refusal rows; the wrong arm's function -> KILLED by the Node-vs-Lean rows.
- [ ] The report lists the cast ASSUMED (same assertion as `cast-assumption-report.test.ts`).
- [ ] TSIR goldens and corpus byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Unwrap without assertion.** A bare `const c: Circle = s` must stay refused (exactness / E512); only an `assumeCast` selects the projection (reuse `site.assumed`, do not add a second flag).
- **A variant record is not the declared record.** The arm's record holds no tag field (`VarA` in `convert.test.ts`); a target that is a separately declared record of the arm's shape converts from the arm record by the existing record rule.
- **Nested option.** `Shape | undefined` cast to `Circle` is two failures in sequence, not one combined step; each binding uses `NARROW_FAIL`.

## Out of scope
- `Option T → T` (T-FLOW-16); a guard-based narrowing (`if (s._tag === "Circle")`, T-P2-39).
- Making a cast between unrelated unions sound (a refusal stays a refusal).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
