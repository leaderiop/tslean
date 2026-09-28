---
id: T-P2-06
title: "Functions, recursion and pure-vs-monadic emission"
phase: P2
lane: translate
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T16:31:49Z
size: M
priority: critical-path
depends_on: [T-P2-05, T-P0-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/funs.test.ts"
kpis: []
adrs: [ADR-EL-007, ADR-EL-010]
evidence: []
---

# T-P2-06 — Functions, recursion and pure-vs-monadic emission

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-05](T-P2-05-emit-statements-loops.md), [T-P0-18](../../P0-front-end/tasks/T-P0-18-thrown-types.md)
> **Unblocks:** [T-P2-08](T-P2-08-source-maps.md), [T-P2-09](T-P2-09-corpus-lean.md), [T-P3-05](../../P3-ownership/tasks/T-P3-05-backward-functions.md), [T-P5-01](../../P5-adapters/tasks/T-P5-01-effect-adapter-spec.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P2-16](T-P2-16-mutation-gate.md)

## Goal

Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the thrown-type union (or `Empty` when it never throws). Self- and mutual recursion use `partial_fixpoint` (a `mutual` block, ordered by id). There's **no** `termination_by`/`decreasing_by` synthesis. `translateProgram(tsir) → files` assembles Types/Funs/templates per module.

## Why

ADR-EL-007: termination is a separate proof, not a generation-time obligation. That removes a whole class of legacy emitter complexity (termination hint synthesis, e.g. `mapAttach`, CCR-EL-088).

## Read first

- `src/emitLean.ts` termination synthesis (to understand what's removed)
- [ADR-EL-007](../../../decisions/README.md)

## Deliverables

- `funs.ts`, `emit.ts` (the entry `translateProgram`)
- tests: a mutually recursive pair; a function with a thrown error type; a never-throwing function uses `JsResult Empty`

## Instructions

1. The thrown type: from TSIR `throws`. Declare an inductive per function or reuse the union decl when the thrown values are one union type.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/funs.test.ts` passes
- [ ] `grep -rn "termination_by\|decreasing_by" packages/translate/src` is empty
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `partial_fixpoint` requires the result type to be inhabited or the monad to be a CCPO. `ExceptT … Option` is fine (EV-07).

## Out of scope

- Externals (T-P2-07)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T11:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/translate/src/funs.ts` — function emission: `errorTypeName` (Empty for never-throwing → `.error` unreachable; the thrown union decl's name when `throws` is a ref; a minted `Thrown_<fn>` inductive — emitted with Repr/BEq/Inhabited — for opaque throws), `callGraph`/`mutualGroups` (the recursion structure: self-recursion → `partial_fixpoint def`, mutual pairs/triples → a `mutual … end` block ordered by id; NO termination modifiers anywhere — ADR-EL-007), `emitFunction` (params as TsLean.Value, signature in `JsResult ε <result>` with the T-P2-04 scalar type map), `isPureBody` (the pure-vs-monadic discipline: throws-null + no libEffects → pure), `emitFunctions` (helpers/defs assembly). `packages/translate/src/emit.ts` — `translateProgram(tsir) → files`: per module the Aeneas triple `Types.lean`/`Funs.lean`/`FunsExternal_Template.lean` inside the `TsLeanCorpus.<PascalPath>` namespace block (T-P2-02's layout), deterministic, no timestamps; `writeTranslated`. `packages/translate/src/index.ts` — stmt/loops/funs/emit re-exported. `packages/translate/test/funs.test.ts` — 10 tests: error names (Empty/union/inductive), pure-vs-monadic + JsResult Empty, throwing carries the union type, self-recursion partial_fixpoint (and the acceptance grep: no termination markers in any translator source file), mutual pair → mutual block ordered, non-recursive stays out, translateProgram assembly (paths + namespace wrap + def).
- Acceptance: `pnpm vitest run packages/translate/test/funs.test.ts` → 10 passed (the acceptance grep runs as a test over every translator source file); `grep -rn "termination_by\|decreasing_by" packages/translate/src` → 0 lines (verified via shell after a doc-comment reword removed the last mention); `pnpm check` → exit 0 (83 files / 654 tests; dod-table 27 rows / 14 modules; goldens byte-identical; axiom gates clean); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P2-06-fn-emit`; `funs.ts` (~190 lines), `emit.ts` (~60 lines), tests (~190 lines).
- Deviations: the partial_fixpoint modifier is emitted as `partial_fixpoint def <name>` (Lean 4.34's syntax is `partial_fixpoint` as a def modifier — verified against lean/TsLean/Fixpoint.lean's landed usage). The mutual-block member ordering is by declaration id (the functions' order in the module), per the task Goal.
- Open: none. T-P2-08, T-P2-09, T-P3-05, T-P5-01/05, T-P2-16 unblocked.
- Next: the corpus/proof-port fan-out (T-P2-09/13, the 13-task fleet) can emit real corpus Lean through `translateProgram`.
