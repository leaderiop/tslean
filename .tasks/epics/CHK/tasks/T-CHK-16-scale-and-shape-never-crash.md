---
id: T-CHK-16
title: "The front and the flow walk never crash on a large or deeply shaped module: a size and shape sweep must give a result or a located refusal, never a stack overflow or an internal error"
phase: CHK
lane: front
status: in-progress
owner: impl-chk16
claimed_at: 2026-10-10T20:21Z
size: M
priority: critical-path
depends_on: [T-FLOW-05, T-FLOW-17, T-FLOW-18, T-PIPE-04]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/nesting.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/src/bulk.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/walk.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/convert.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/cli/test/scale-bound.test.ts"
  - "packages/front/test/fixtures/scale-sweep/**"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-231
decision: [D-09]
findings: [C09.22, C09.14, C09.47]
fulfils: []
relates: [T-FLOW-15, T-OUT-08, T-CHK-13]
---

# T-CHK-16 — The front never crashes on a large or deeply shaped module

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report, item (4) (`[claude-filer19]`). Both defects are pre-existing on `main`. Priority `critical-path`: a crash is not a refusal, so the user gets no located diagnostic and the whole `extractProgram` call is lost (the T-FLOW-15 rule: "the front refuses or lowers, never throws on type-valid TypeScript").
>
> **Checked first, per §6.5:** T-FLOW-15 (done) fixed one internal-error shape in `flows.ts` (narrowed optional callee) and T-FLOW-17/18 fix two more; T-OUT-08 covers emission throws in the translator; T-CHK-13 hardens the panic sweep's evidence. None sweeps SIZE or SHAPE (large modules, big literals, deep nesting, long spreads). Extending T-FLOW-15 is impossible (`done`). This task depends on T-FLOW-05, T-FLOW-17 and T-FLOW-18 (V8: `packages/tsir/src/flows.ts`) and reads T-PIPE-04 (verify pipeline) for the ill-typed question below. T-BLT-05/08/09, T-CHK-13/15 and T-TRK-* touch none of this task's files.

## Goal
`extractProgram` (and the flow walk under it) returns a result or a located `TSL-E` refusal on every input in the sweep below; no `RangeError: Maximum call stack size exceeded`, no `ts-lean internal error`. The ill-typed `Number.parseFloat([["a", 1]])` is refused by the type-valid pipeline before the flow walk, or, if it can still reach `flows.ts`, the walk refuses it instead of throwing.

## Why
- `packages/front/src/lower/extract.ts:219` does `push(...trust)`: spreading a large array into a call argument list overflows the stack on a module of about 1,000+ functions (reproduced by the T-BLT-03 reviewer; the qadi core has 152 declarations, so the census never saw it). The same hazard exists wherever `push(...x)`, `Math.max(...x)`, `String.fromCharCode(...x)` or `concat.apply` receive an unbounded array: `rg -n "\.push\(\.\.\." packages/*/src`.
- `packages/tsir/src/flows.ts:347` throws `ts-lean internal error: array literal of non-array type` for `Number.parseFloat([["a", 1]])` (an ill-typed argument). The type-valid pipeline (T-PIPE-04) is meant to refuse ill-typed input before the flow walk; this task decides whether any path still reaches the walk (the `extract` command and `analyze` on a project that has type errors are the candidates) and, if yes, treats it as the T-FLOW-15 crash class.

## Findings addressed
- C09.14: both defects, plus the sweep that finds the next one.

## Decision
- D-09: the front is the checker adapter; a refusal is a located diagnostic. No new decision.

## Read first
- `packages/front/src/lower/extract.ts` (around :219), `packages/tsir/src/flows.ts` (:347 and every `internal(...)`), `packages/front/test/internal-error-sweep.test.ts` (T-FLOW-15's sweep, the pattern to extend), `.tasks/epics/FLOW/tasks/T-FLOW-15-flow-walk-never-throws.md`, `.tasks/epics/PIPE/tasks/T-PIPE-04-verify-pipeline.md`.

## Deliverables
- `packages/front/test/scale-sweep.test.ts` with generated fixtures (generated in the test, not committed in bulk; small seeds under `fixtures/scale-sweep/**`): modules of 1k, 5k and 20k functions (each calling the previous, so the call graph is also deep); a literal array/object of 50k elements; a union of 5k members; nesting depth 2k (parentheses, nested arrays, nested conditionals, chained calls); a call with 50k spread arguments; a string of 1 MB. Each asserts a result or a located refusal within a time budget, and never a throw.
- Fix `extract.ts:219` and every other unbounded spread found by the `rg` above (loop or `for..of` push, or chunked).
- Deep nesting: recursion in the walkers either has a depth guard that refuses with a located code (a new `TSL-E` code is a CCR; prefer the existing "too complex" family if one exists, else reserve one in the claim commit) or is made iterative.
- `flows.ts:347`: bisect whether `Number.parseFloat([["a", 1]])` reaches the walk after T-PIPE-04 (run `ts-lean extract` and the pipeline on a project holding it). If it does, the walk refuses it with a located code and `internal-error-sweep.test.ts` pins the class (ill-typed library arguments); if it cannot, record the proof (the refusing step and a test that fails if that step is removed) in the handoff.
- Mutation proof for each fix: restore the spread (`push(...trust)`), remove the depth guard, restore the throw; the sweep fails each time.

## Interface
No interface change. Behaviour: crash becomes result or located refusal.

## Instructions
1. Reproduce each case on `main` and record the failing size thresholds. 2. Fix the spread sites. 3. Add the depth guard or iteration. 4. Resolve `flows.ts:347`. 5. Land the sweep with the mutation proof. Keep the sweep under 60 s (sizes are fixed, generation is linear).

## Tests replaced (deleted / moved)
- **New at the interface:** as in Deliverables.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing test of the touched files passes untouched.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/scale-sweep.test.ts` passes; each of the mutations above makes it fail — recorded in the handoff
- [ ] `rg -n "\.push\(\.\.\." packages/*/src` → no unbounded spread remains (each survivor is justified as bounded)
- [ ] `Number.parseFloat([["a", 1]])` yields a located refusal or is refused earlier, with a test
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- New library forms or widening acceptance (BLT). Emission throws in the translator (T-OUT-08). Evidence hardening of the panic sweep (T-CHK-13).

## Amendment (2026-10-05, `[claude-filer21]`): tuple index place with a non-literal index (C09.22)
- `packages/tsir/src/flows.ts#placeType` (about :678-685): an index place into a heterogeneous tuple with a non-literal index returns `internal(...)`. It is unreachable from source after T-CHK-06 (the lowering refuses a non-literal tuple index) but reachable from hand-built or synthetic TSIR, so a TSIR consumer can throw `ts-lean internal error`. Make it a structured refusal (the flow walk reports a located flow refusal like its other unmodelled places, or the union of the element types if the spec 005 §6.1 table says so) OR prove it unreachable with a guard test that builds the synthetic TSIR and asserts the walk does not throw. Decide per the §6.1 table and record which in the handoff. Test: synthetic TSIR with a tuple-typed local and an `index` place whose index is a non-literal expression, and one past the end; `programFlows` returns and never throws. Mutation: restore the `internal()` call and the test fails by name. Add the shape to this task's scale-and-shape sweep.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
