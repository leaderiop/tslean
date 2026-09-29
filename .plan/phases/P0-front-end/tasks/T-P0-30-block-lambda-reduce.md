---
id: T-P0-30
title: "Block-bodied lambdas in expression position and the Array reduce/slice/concat/includes facade rows (permission-provenance visit)"
phase: P0
lane: front
status: claimed
owner: omp-front-30
claimed_at: 2026-09-29T11:18Z
size: M
priority: normal
depends_on: [T-P0-29]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-146
---

# T-P0-30 — Block-bodied lambdas in expression position, and the remaining registered Array methods

> **Status:** `todo` · **Size:** M · **Lane:** front (+ translate) · **Priority:** normal
> **Depends on:** [T-P0-29](T-P0-29-recursive-named-types.md) (finding)

## Goal

After T-P0-29 the last recursive-type declaration of the corpus that is refused for a reason that is NOT the recursive type is `apps/permission-provenance.ts#visit` (and, through TSL-E217, its caller `permissionProvenance`). `visit` walks the self-recursive `Role` interface with `role.inherits.reduce((state, parent) => { const child = visit(parent, …); return { … } }, init)`: a block-bodied lambda in argument position, which `lowerLambda` refuses (`TSL-E214`, "block-bodied lambda lowers at statement level (P0-07)"). Before T-P0-29 it hid behind the recursive-type refusal (TSL-E118).

## Why (measured 2026-09-29 by T-P0-29, `main` 5accb44 + branch)

- `lowerLambda` (`packages/front/src/lower/expr.ts`) refuses every `Block` body; the TSIR `lambda` node already carries `body: TsirStmt[] | TsirExpr`, and `emitExpr` (translate) already emits a statement body (`fun … => do …`, and now closes an unreachable end). Only the front-end refuses.
- `lib:es/Array#prototype.reduce` is registered (`arity 2`, `throws: TypeError`) but the translator has no `LIB_CALL_TABLE` row: a `libCall` of it would be emitted as the non-existent name `TsLean.es_Array_prototype.reduce`. The same holds for `slice`, `concat`, `includes`, `indexOf`, `join`, the `String`, `Number` and `Object` entries (only `find`, `map`, `filter`, `some`, `every`, `flat`, `Math.max/min/floor/abs`, `String.split`, and the `Map`/`Set` constructors have rows since T-P0-29). No corpus module reaches those today (`packages/translate/test/recursive.test.ts` asserts every corpus `libCall` has a row); the first one that does would fail `lake build`.
- The facade has `TsLean.Array.reduceM` with a proven `monotone_reduceM` (`lean/TsLean/Array.lean`), so a recursive function that reduces over its own recursive field stays a `partial_fixpoint`.

## Deliverables

- front: block-bodied lambdas lower in expression position (captured-local rules of T-P3-06 apply; a `return` inside the lambda returns from the lambda); tests: a block lambda in `map`, in `reduce`, capturing a local, with an early return.
- translate: rows for `reduce` (2- and 3-argument forms; the 2-argument empty-array case throws `TypeError`, EL-COMP-014), and either rows or a front-end fallback to the opaque external for every other registered-but-rowless method, so no `libCall` can be emitted as an unknown name; a test over the whole registry.
- `permission-provenance.ts#visit` and `permissionProvenance` extracted, emitted (`partial_fixpoint`) and `#guard`-evaluated in `packages/translate/test`.
- regenerated goldens/corpus; census before/after recorded.

## Acceptance criteria

- [ ] `apps/permission-provenance.ts#visit` and `#permissionProvenance` are absent from `refused`
- [ ] every registry entry with `status: "modelled"` either has a translator row or is lowered as an opaque external (test)
- [ ] `~/.elan/bin/lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [ ] `pnpm check` exits 0

## Pitfalls

- A `thisArg`, an index or array callback parameter, or a `reduce` without initial value on a possibly empty array must keep their refusal or their `TypeError` semantics (see `unmodelledCallShape` in `packages/front/src/lower/expr.ts`); never emit the short form.
- Do not weaken the T-P3-06 capture checks to admit the lambda.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · added scope (review finding of T-P0-29)
- Also refuse (or keep opaque) a callback passed as an IDENTIFIER whose function type has two or more parameters (`xs.map(f)` with `f: (x, i) => ...`) in a facade-interpreted call: `unmodelledCallShape` (`packages/front/src/lower/expr.ts`) only checks function literals, so it lowers as the one-argument `TsLean.Array.mapM f xs` (Lean rejects it, loudly, but the front-end must refuse). Add a negative test.
