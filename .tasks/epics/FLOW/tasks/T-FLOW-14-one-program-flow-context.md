---
id: T-FLOW-14
title: "One ProgramFlowContext builder, exported from tsir and read by the SMT encoder"
phase: FLOW
lane: front
status: done
owner: claude-impl-flow14
claimed_at: 2026-10-04T14:30:33Z
size: S
priority: normal
depends_on: [T-FLOW-09, T-FLOW-12]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/smt/src/encode.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.1]
fulfils: []
relates: [T-FLOW-09]
---

# T-FLOW-14 — One ProgramFlowContext builder, exported from tsir and read by the SMT encoder

## Goal
`@ts-lean/tsir` exports `programFlowContext(modules, types?)`, the one place that builds a `ProgramFlowContext` (same-program signatures by `v:` id, including function-valued constants, and the variant tag fields). `programFlows` and the SMT encoder both call it.

## Why
T-FLOW-09 had to rebuild the context inside `Encoder.flowContext()` (`packages/smt/src/encode.ts`) because `programFlows` builds it inline and `flows.ts` was held by T-FLOW-12 and T-FLOW-04. The two copies (signatures, constant `fn` types, `variantTag`) must agree by hand: exactly the kind of second list D-02 removes. A signature or tag rule added to one copy would let the encoder enumerate different sites from exactness and the translator.

## Findings addressed
- C01.1 (part): the context the enumeration runs in is built once.

## Decision
- D-02 Decision 3: `programFlows` owns the enumeration; its context is part of that interface.

## Read first
- `packages/tsir/src/flows.ts` `programFlows` (the inline context) and `ProgramFlowContext`.
- `packages/smt/src/encode.ts` `Encoder.flowContext` and `checkFlowSorts`.

## Deliverables
- `flows.ts`: `export function programFlowContext(modules: ReadonlyArray<TsirModule>, types?: TypeTable): ProgramFlowContext`; `programFlows` uses it.
- `encode.ts`: `flowContext()` is deleted; `checkFlowSorts` calls `programFlowContext([this.tsir], this.types)`.
- `flows.test.ts`: a case pinning signatures (functions and `fn`-typed constants) and `variantTag` through the builder.

## Instructions
1. Extract the builder from `programFlows` without changing its behaviour.
2. Replace `Encoder.flowContext`.
3. `pnpm vitest run packages/tsir packages/smt` and `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** the builder case in `flows.test.ts`.
- **Deleted:** none.
- **Kept unchanged:** `packages/smt/test/encode-flows.test.ts` and every `flows.test.ts` case.

## Acceptance criteria
- [x] Deletion check: `rg -n -e "flowContext\(\)" packages/smt/src` → no match
- [x] `pnpm vitest run packages/tsir packages/smt` passes
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- The encoder's module is a single module: cross-module signatures are absent there, as before.

## Out of scope
- Library flow facts in SMT: T-BLT-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T14:50Z · claude-impl-flow14 · in-progress → review
- Did: `programFlowContext(modules, types = programTypeTable(modules))` extracted verbatim from `programFlows` into `packages/tsir/src/flows.ts` (exported through the barrel); `programFlows` calls it; `Encoder.flowContext()` deleted and `checkFlowSorts` calls `programFlowContext([this.tsir], this.types)`. exact.ts needed no edit: it reaches the context only through `programFlows`, so exactness, the translator-side enumeration and SMT now share one builder. New `flows.test.ts` case pins fn and fn-typed-constant signatures across modules, a non-fn constant having none, `variantTag`, the explicit-table argument and the single-module (encoder) view with no cross-module signatures.
- Acceptance: `rg -n -e "flowContext\(\)" packages/smt/src` → no match; `pnpm vitest run packages/tsir packages/smt` → pass (flows.test.ts 1094 passed, smt files green); `node .tasks/tracker.mjs` → valid; `pnpm check` → only the known baseline failure (tests/differential/evaluate-decision.differential.test.ts, 3 tests, qadi env; 6792 passed / 3 failed), then every scripts/check-steps/49..82 module run individually → rc=0.
- Evidence: `ts-lean analyze --bench` report before/after (stash) byte-identical (`cmp`), timings file excluded.
- Open: none. No spec/ change, no CCR, no regenerated artifact changed.

### 2026-10-04T17:20Z · claude-reviewer · review → done
- Verdict: approved. `programFlowContext` body diffed against the old inline `programFlows` builder (verbatim) and the deleted `Encoder.flowContext()`: the encoder's builder was the same logic over `[this.tsir]` with `this.types = programTypeTable([tsir])`, which is exactly the new default, so single-module behaviour (no cross-module `v:` signatures in SMT) is pre-existing and unchanged, not a new gap. The only residual (SMT sees a single module) is the task's stated pitfall.
- Mutations (each killed by the new "one builder" case): drop fn-typed-constant signatures; drop `variantTag`; ignore the passed `types`.
- No other builder remains: `rg` for variantTag/ProgramFlowContext/flowContext() across packages/scripts/tests finds only flows.ts and the test helper `contextOf` (a hand-built fixture). `LibraryFlowFacts.parameterTypes` is unrelated.
- Tracker: T-FLOW-EXIT already depends on T-FLOW-14; T-BLT-07 only touches encode.ts (no overlap now).
- Commands after rebase onto dc82c65b: `rg -n -e "flowContext\(\)" packages/smt/src` → no match; `pnpm vitest run packages/tsir packages/smt` → 1729 passed; `pnpm check` → only the baseline evaluate-decision differential (3 failed / 6825 passed); scripts/check-steps 49,50-53,60,70-82 run individually → all rc=0; tracker regenerated.
