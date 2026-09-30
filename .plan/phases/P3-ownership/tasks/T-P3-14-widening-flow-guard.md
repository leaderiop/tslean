---
id: T-P3-14
title: "Guard the R-Exact widening check against drift from the translator's record conversions (`coerceValue` call sites)"
phase: P3
lane: front
status: review
owner: claude-impl-p314
claimed_at: 2026-09-30T18:00Z
size: S
priority: normal
depends_on: [T-P3-11]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/front/test/fixtures/ownership-exact/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-173
---

# T-P3-14 — Keep the widening check and the translator's conversions in step

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md)

## Goal

T-P3-11 closed a soundness hole in EL-COMP-007 §6: where a value of one record declaration flows into another, the translator (`packages/translate/src/expr.ts#coerceValue`) rebuilds the record field by field and gives a target field the source's declaration lacks its absent value (`note := none`), while JavaScript reads an excess own key of the value under that name (`const n: Noted = r` with `r: Rule` reads `r.note`). The front-end now refuses such a widening of a non-exact value (`exact.ts#missingOnWidening`, `wideningFlows`) at the flow points the translator converts TODAY: a `let` initializer, a `return` (function and lambda), a lambda's expression body, a required object-literal field, a same-program call argument, a conditional's arms (the `coerceTo` call sites of `expr.ts` and `stmt.ts`). Nothing ties the two lists: a new `coerceTo` site in the translator (a new flow, e.g. `assign`) would reopen the hole silently.

## Deliverables

A test that fails when the translator converts a record at a flow the front-end check does not visit: e.g. a translator test that runs `translateProgram` over a probe program containing one widening per TSIR flow position (built from `tsir-positions.ts`) with the front-end's check bypassed, collects every emitted field-by-field rebuild, and asserts each one is at a position `wideningFlows` reports; or a shared flow table both packages import. Record the choice in EL-COMP-007 §6 if it changes normative text.

## Acceptance criteria

- [x] adding a `coerceTo` call on a new flow position in the translator makes the new test fail (shown by a scratch mutation, recorded in the handoff)
- [x] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T14:00Z · omp-own-311 · (new) → todo
- Filed by T-P3-11 (the widening refusal mirrors the translator's conversion sites by hand).

### 2026-09-30T16:00Z · omp-reviewer · note (T-P3-11 review)
- Two record flows the translator does NOT convert today, found by the T-P3-11 review: a whole-local `assign` (`let n: Noted = n0; n = r` with `r: Rule`, emitted `n := r`) and a `props` field of a `spreadMerge` (`{ ...(c ? { k: 1 } : { k: 2 }), m: r }` with `m: Noted`, emitted `m := r`). Both are extracted by the front-end and emit ill-typed Lean (a loud `lake build` failure, not a silent wrong value). If either becomes a `coerceTo` site, the widening check must visit it: include both positions in the guard's probe program.

### 2026-09-30T20:30Z · claude-impl-p314 · in-progress → review
- Choice: a black-box guard test, not a shared table. `packages/translate/test/widening-flows.test.ts` places one non-exact probe (a parameter, or another module constant) in every TSIR position from `front/test/support/tsir-positions.ts`: every statement position, alone and under every block host; every expression position (plus a same-program call argument) as an expression statement and under every direct statement position; and module constants. Two variants: "typed" (the wrapper root retyped so the probe's slot expects the widened type: `let` type, cond/cast type, `Box` literal field, lambda `fn` result, array elem) and "bare" (the tables' own types, so only an INHERITED context — function result / thrown type — converts). Five probe shapes: record, array, option, into-option, nested field. The function returns and throws the widened type. It translates with the front check bypassed and, wherever the output contains the rebuild marker `note := none`, requires `analyzeExactness` to report a `widening of …` TSL-E305 for that declaration. Non-vacuity: a test asserts the known sites (`let.init`, `return`, `throw`, same-program call arg, cond arms, object field, lambda expression/statement body, `assumeCast`, a constant) are reached and rebuild; another pins that `assign.value` and `spreadMerge.props` are not conversions today (T-P3-11 review note), while the sweep covers them should they become so. ~0.2 s per case.
- The guard was red on main and found three LIVE gaps, now fixed in `exact.ts#wideningFlows` (refusals only; no relaxation):
  1. `assumeCast` (an `as` cast / `!`): `(r as NotedRule).note ?? "none"` with `r: Rule` was EXTRACTED and translated `(let x := r; ({ …, note := none } : Record_NotedRule))` — Lean `"none"`, Node `"excess"` for `{condition, effect, note: "excess"}`. Now the operand flows into the cast's type (and `to` when it differs). Fixture `castWidened`, `castWidenedOption` refused TSL-E305; `castOfLiteral` (fresh literal) stays extracted.
  2. `throw`: `thrownValue` coerces to the function's thrown type, lambda bodies included (their context inherits `thrownType`). Not reachable from TS today (thrown types are inferred from thrown values), guarded at TSIR level.
  3. A lambda whose type is not a `fn` type: its context inherits the enclosing `resultType`, so its block `return`s convert to it. `lambdaResults` mirrors that (own `fn` result, else enclosing).
- Scratch mutation (acceptance 1): `stmt.ts` case `assign` → `coerceTo(emitExpr(stmt.value, ctx), stmt.value.type, ctx.locals?.get(local), ctx)` for a local target: 10/12 guard tests fail with `unguarded: ["assign.value", "if.then>assign.value", …]` (plus the pin test); reverted (file restored byte-identical).
- Red before / green after: with `exact.ts` stashed, 15 failed (10 guard cases + castWidened, castWidenedOption, cast/throw/lambda synthetic tests); with it, 148/148.
- Spec: CCR-EL-173 (reserved at `8da9e8ec`): EL-COMP-007 §6 widening flow list extended and tied to the test (rev 1.6); spec/README rev 1.174.
- Commands:
  - `npx vitest run packages/translate/test/widening-flows.test.ts packages/front/test/ownership-exact.test.ts` → 148 passed
  - `pnpm vitest run packages/front` → 43 files, 3230 tests passed
  - `pnpm check` (worktree) → exit 0 (157 files / 4247 tests; tsir-goldens 48 byte-identical; regeneration, lean determinism, source maps, lake corpus/proofs/oracle green); tree clean after
  - `pnpm tsc -p packages/tsconfig.json` → exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → OK (170 registered/cited)
  - `node scripts/check-plan.mjs` → 263 tasks valid, exit 0 (1 warning: spec/README.md overlap with T-P2-12 — the Change History cell is append-only, PROTOCOL §8)
- Corpus: no TSIR golden or emitted Lean changes (no corpus cast/throw widens a record), so the verify digest was not regenerated.
- Touches added: the ownership-exact fixture, spec 007, spec/README (CCR).
