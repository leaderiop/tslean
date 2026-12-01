---
id: T-FLOW-31
title: "The translator reads a library callback's calling type with the declaration table (a flatMap callback returning a declared reference is declared at the element, not at its own result)"
phase: FLOW
lane: translate
status: in-progress
owner: wf31-impl-T-FLOW-31
claimed_at: 2026-12-01T21:48:18Z
size: S
priority: normal
depends_on: [T-FLOW-30, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-OUT-14, T-OUT-23, T-VAL-08, T-P5-05, T-P5-10, T-P2-36]
human_gate: null
touches:
  - "packages/translate/src/library-args.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/fixtures/lambda-result-exactness/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.25]
fulfils: []
relates: [T-FLOW-30, T-FLOW-21, T-FLOW-06]
---

# T-FLOW-31 — classify a flatMap callback's arm in the translator

> **Filed 2026-10-11 under PROTOCOL §6.5** (`[impl-flow30]`) from the T-FLOW-30 implementation. A loud failure (ill-typed Lean), not a wrong value; T-FLOW-30 keeps the shape refused in the front end until this lands.

## Goal
`libraryArgTypes` (`packages/translate/src/library-args.ts`) calls `BUILTIN_FLOW_FACTS.parameterTypes(call)` WITHOUT the program's type table. `flattenedResult` (`@ts-lean/tsir`, T-FLOW-21) then cannot classify a callback result that is a declared reference (`Rule`, an alias of an array) and returns the callback's OWN result as the calling type's result. The front end (exactness, with the table) relates the arm to the call's result element. So for `rs.flatMap<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))` the external is declared `p1 : α0 → JsResult ε α0` (the callback's own `Rule`) while `emitArgs` converts the callback to return `NotedRule`: Lean rejects the application ("Type mismatch ... Shape_condition_effect_note ... expected Record_Rule"). Pass the type table (`declResolver` in `expr.ts`, `programTypeTable` in `program.ts`'s `externalUses`) so both read the same calling type, then drop the `spread && ownResult.k === "ref"` guard in `lambdaResultsExact` (`exact.ts`).

## Why
Reproduced 2026-10-11 on the T-FLOW-30 branch with `rs.flatMap<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))` (`lrFlatElement` in `packages/translate/test/fixtures/lambda-result-exactness/input.ts`): the front accepts the exact literal, the translator emits the external at the wrong callback type, `lake` rejects the module. Before T-FLOW-30 the shape was refused TSL-E305 (a lambda was never exact), so nothing reached the translator; T-FLOW-30 therefore keeps a `flatMap` callback whose result is a declared reference refused.

## Findings addressed
- **C01.25** (new, `.tasks/FINDINGS.md`).

## Decision
- **D-02 Decision 4/6:** one calling type for a library callback, read by exactness and by the translator.

## Deliverables
- `libraryArgTypes(call, types)` passes the table to `parameterTypes`; both callers (`expr.ts` `extCall`, `program.ts` `externalUses`) supply it; the emitted signature and the converted callback agree.
- The T-FLOW-30 guard removed; `lrFlatElement` extracted, translated and run against Node in the real Lean compiler; `fmElement`/`fmAlias` (non-exact) stay refused.
- A tuple or alias arm still lands (or is refused) exactly as `flattenedResult` classifies it.

## Acceptance criteria
- [ ] `lrFlatElement` is extracted, emitted, and agrees with Node in real Lean (rows with the stand-in as in `lambda-result-exactness.test.ts`).
- [ ] No other external signature changes (the corpus `External.lean` regeneration is byte-identical or each change is justified); the five generators `--check` and the census `cmp` are identical or justified.
- [ ] A mutation that drops the table from either caller fails a named test.

## Out of scope
- Tuple conversion (`TSL-E512` stays).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
