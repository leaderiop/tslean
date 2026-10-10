---
id: T-FLOW-18
title: "Explicit type arguments and declared return types of Effect.gen blocks are flow sites: `Effect.gen<never, Len>(function* () { return xs })` is related, converted, or refused with a located code"
phase: FLOW
lane: front
status: claimed
owner: impl-flow18
claimed_at: 2026-10-10T18:39Z
size: M
priority: critical-path
depends_on: [T-FLOW-08, T-FLOW-11, T-FLOW-13, T-FLOW-17, T-CHK-13, T-BLT-06]
human_gate: null
touches:
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/front/test/gen-type-arguments.test.ts"
  - "packages/front/test/fixtures/gen-type-arguments/**"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/fixtures/gen-type-arguments/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-229
decision: [D-02, D-10]
findings: [C01.14]
fulfils: []
relates: [T-FLOW-08, T-FLOW-11, T-FLOW-06, T-FLOW-16, T-FLOW-03]
---

# T-FLOW-18 — Explicit type arguments of `Effect.gen` are flow sites

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-08 review, `[claude-filer18]`. The hole pre-dates T-FLOW-08 and is unchanged by it. Priority `critical-path` (soundness: a silent wrong or ill-typed translation).

> **Why a new task and not an extension (read of the FLOW epic).** T-FLOW-11 makes the relation total over the *residual parameters of an opaque call* (arguments flowing into a resolved signature). T-FLOW-06 supplies library callback facts and T-FLOW-16 is the `x as T` option unwrap. None of them owns a flow whose target is a type the *author wrote on the gen call* (explicit `<A, E, R>` type arguments or a declared return type of the generator): that target is not a parameter of any resolved signature. T-FLOW-11's owner scope and touches (`call-flows.ts` relation) would have to grow a second kind of site and its fixtures; keeping it separate keeps T-FLOW-11's mutation proof about parameters. The two are ordered, not merged.

> **Ordering (V8).** `call-flows.ts`: T-FLOW-08 (claimed), T-FLOW-11, T-FLOW-13, T-CHK-13. `lower/gen.ts`: T-FLOW-08, T-BLT-06. `packages/tsir/src/flows.ts`: T-FLOW-17. All explicit `depends_on` edges. `adapters/effect.ts` is not edited here (the gen type-argument read goes through the existing adapter queries; a missing one is a PROTOCOL §6.3 amendment).

## Goal
For `Effect.gen<R, E, A>(function* () { … })` (any explicit type arguments) and for a generator whose return type is declared, the value returned by the block and the yielded effects' error/requirement types are *flow sites* against the declared type: the library relation and R-Exact check them like a call argument, and a mismatch is either converted at the translator's conversion point or refused with a located code. Today `Effect.gen<never, Len>(function* () { return xs })` with `xs: ReadonlyArray<number>` and `Len` a record type is checked by neither the library relation nor exactness, because explicit type arguments of `Effect.gen` are not enumerated as flow sites; the translation is accepted and the Lean is ill-typed or silently wrong.

## Why
- **C01.14.** The flow enumeration (T-FLOW-03) and the opaque relation (T-FLOW-08/11) cover argument-to-parameter, return, assignment and initialiser sites. The author-declared target of a gen block is none of these, so a structural mismatch (array vs record, `ReadonlyArray<number>` vs a `{ length: number }` shape) passes unseen. The same relation that checks `return xs` in an ordinary function with a declared return type must apply here (soundness, D-02: one home for flow positions).
- Verified at filing by the reviewer: the program above is accepted by the front end and neither the exactness pass nor the library relation reports a site.

## Findings addressed
- **C01.14:** closed.

## Decision
- **D-02:** a new flow position is added in the one home (the flow enumeration/relation), not in `gen.ts`'s own check.
- **D-10 §6–§8:** V8 order on `call-flows.ts` and `gen.ts` as listed.

## Read first
- `packages/front/src/lower/gen.ts` (how the gen block, its return and its explicit type arguments are lowered), `packages/front/src/lower/call-flows.ts` (`lowerOpaqueCall`, the relation T-FLOW-08/11 own).
- `packages/tsir/src/flows.ts` and the T-FLOW-03 enumeration: whether a gen-return site is a new `FlowSite` kind or reuses the return site of the enclosing function.
- T-FLOW-08, T-FLOW-11 handoffs (what the relation refuses and with which code), spec 008 for the refusal-code rows (a new code needs a CCR; prefer an existing located code).
- `packages/front/test/lower-gen.test.ts`, `packages/front/test/adapter-effect.test.ts`.

## Deliverables
1. **Site enumeration.** Explicit type arguments of `Effect.gen` (and the declared return type of the generator function) produce a flow site per position: the block's return value against `A`, each yielded failure against `E`, each requirement against `R`. The site kind is added to the one flow enumeration.
2. **Relation.** The site goes through the same library relation and R-Exact as a call argument: related, converted at the conversion point, or refused with a located code naming the declared type and the returned type. No unrelated site is silently accepted.
3. **Refusal or conversion, decided and recorded.** For each row of the table, either a conversion (when the translator's conversion point already handles the pair) or a located refusal (existing code preferred; a new code needs a CCR, reserved in the claim commit).
4. **Node-vs-Lean rows** (`packages/translate/test/gen-type-arguments.test.ts`, through `lean()` from `support/lean-probe.ts`): every accepted/converted row has a `#guard` whose expected value is computed fresh by importing the fixture on Node; every refused row has the located code asserted. A control row (the declared type swapped for a compatible one) must be accepted.
5. **Front fixtures and tests** (`gen-type-arguments.test.ts`, `fixtures/gen-type-arguments/`): one declaration per row.

### Row table
| Row | Declaration | Expectation |
|---|---|---|
| the hole | `Effect.gen<never, Len>(function* () { return xs })`, `xs: ReadonlyArray<number>`, `Len` a record | located refusal (or converted), never accepted silently |
| matching A | `Effect.gen<never, never, number>(function* () { return 1 })` | accepted, unchanged |
| widening | declared `A = ReadonlyArray<number>` returning `number[]` | accepted/converted exactly as for a call argument |
| narrowing | declared `A = number[]` returning `ReadonlyArray<number>` | per the relation (refused as an argument would be) |
| error type | `Effect.gen<never, Len>` whose body yields a failure of another shape | located refusal |
| requirement type | explicit `R` that the body's yields do not satisfy | per the relation |
| no explicit args | `Effect.gen(function* () { return xs })` | unchanged (inference) |
| declared generator return type | `function* (): Generator<…, number[]>` returning `ReadonlyArray<number>` | same as the explicit-args row |
| nested gen | gen inside gen with explicit args | each block checked once |
| opaque return | block returns a call whose result is opaque | related through T-FLOW-08's relation, not double-reported |

## Instructions
1. On `main` (after T-FLOW-08, T-FLOW-11), write the fixtures first and show the hole row accepted with the Lean ill-typed or wrong (record in the handoff; this is the proof the defect is real and the accepted-wrongly set).
2. Add the site enumeration, then the relation call, then the conversion/refusal.
3. Node-vs-Lean rows; front rows; the full front and translate suites.
4. Regenerate goldens/corpus/digest only if a fixture under `fixtures/apps` is affected (D-11 order; explain every delta); the census delta is listed.
5. Mutation proof, each restored: (a) drop the gen site from the enumeration -> the hole row is accepted again (test fails); (b) skip the relation call for the new site -> the mismatch rows pass silently; (c) make the refusal location-less -> the located-code assertion fails; (d) enumerate the site twice -> the nested/opaque-return rows report duplicates; (e) exempt the declared-return-type form -> that row fails.

## Tests replaced (deleted / moved)
- **New at the interface:** `gen-type-arguments.test.ts` (front, translate).
- **Deleted (waste):** none expected; any case in `lower-gen.test.ts` that pins explicit type arguments as ignored is replaced.
- **Kept unchanged (regression guards):** `lower-gen.test.ts`, `adapter-effect.test.ts`, `opaque-call-guard.test.ts` (T-FLOW-08), the panic sweep, goldens and corpus freshness gates.

## Acceptance criteria
- [ ] Before the change the hole row is accepted (recorded); after, `pnpm vitest run packages/front/test/gen-type-arguments.test.ts` passes with a located refusal or conversion for it.
- [ ] Node-vs-Lean: `pnpm vitest run packages/translate/test/gen-type-arguments.test.ts` passes; every `#guard` holds against fresh Node values; the control row is accepted.
- [ ] The flow enumeration lists the new site kind in one place: `rg -n "gen" packages/tsir/src/flows.ts` shows it; no private check in `gen.ts` duplicates the relation.
- [ ] Mutation proof of Instruction 5 recorded, all mutated lines restored.
- [ ] `lower-gen.test.ts`, `adapter-effect.test.ts`, `opaque-call-guard.test.ts` and `pnpm vitest run packages/front packages/translate` pass.
- [ ] If a new refusal code was added: CCR-backed spec 008 row and `check-ccr.mjs` exit 0; else none.
- [ ] `gen-tsir-goldens --check` and `gen-corpus-lean --check` byte-identical (or regenerated in order and explained); digest claims part unchanged or justified.
- [ ] `node scripts/check-front-hygiene.mjs` exits 0; `node scripts/check-plan.mjs` exits 0.
