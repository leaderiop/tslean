---
id: T-PS-03
title: "Query planner and solver driver"
phase: PS
lane: smt
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T01:55Z
size: M
priority: normal
depends_on: [T-PS-01, T-PS-02]
human_gate: null
touches:
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/plan.test.ts"
kpis: [TSL-E5, TSL-C6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-03 — Query planner and solver driver

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-01](T-PS-01-smt-encoder.md), [T-PS-02](T-PS-02-spec-annotations.md)
> **Unblocks:** [T-PS-04](T-PS-04-smt-replay.md), [T-PS-05](T-PS-05-smt-inputs.md)

## Goal

For each function, the planner issues: (1) a negated `ensures` under `requires` → counterexample or BOUNDED(N); (2) no-fail queries (can any checked op hit `unsafeNumber`/`nonIntegral`/`signOfZero` under `requires`?) → counterexample or BOUNDED(N). The driver runs them with timeouts and returns structured results.

## Why

These two query families cover spec debugging and the most common Lean obligation (proving `≠ fail`), before proof work starts.

## Read first

- `spec/components/010-smt-analyzer.md`

## Deliverables

- `plan.ts`, `solve.ts` + tests

## Instructions

1. Results: `{ kind: 'counterexample', model } | { kind: 'bounded', N } | { kind: 'unknown', reason }`.

## Acceptance criteria

- [ ] `pnpm vitest run packages/smt/test/plan.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never report `bounded` when the unrolling hit the bound flag. That's `unknown`.

## Out of scope

- Replay (PS-04)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T03:10Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/smt/src/plan.ts` (new) — the query planner: per function it emits up to
  two bounded queries off the T-PS-01 encoder. "spec": the `requires` asserted as context
  and every `ensures` negated (emitted only when at least one ensures exists — with no
  ensures, the bare satisfiable script would report a bogus counterexample); the reserved
  `__result` binding resolves to the script's `result` constant. "no-fail": requires plus a
  disjunction asserting the checked numeric failure modes on the num-typed result
  (nonIntegral ← `not (is-jsInt result)`; unsafeNumber ← |payload| > 2^53 − 1);
  `signOfZero` is unobservable in this substrate (JsNum folds −₀ into jsInt 0) and is not
  queried; emitted only for num-typed results (every checked op is total and non-jsInt
  propagates, so the result constant is the observable channel). Pure and deterministic.
  `packages/smt/src/solve.ts` (new) — the iterative driver: a real solver timeout via
  Z3's `(set-option :timeout ms)` prepended to the script plus a 4× wall-clock race;
  sat → counterexample localized to the minimal unroll depth by re-planning and re-running
  the query at depths 1..N−1; unsat → bounded(depth); z3 `unknown`/timeout → unknown with
  reason. The pitfall is enforced as the first gate: a non-empty `unsupported` list returns
  `unknown` before any solve (the forced bound-exceeded contradicts the encoding's own
  negation, so every answer from such a script is vacuous — `bounded` is never reported).
  `packages/smt/test/plan.test.ts` (new): 7 tests — 3 pure planning (negation shape,
  `__result` resolution, family emission rules) and 4 end-to-end solves (tautological
  ensures → bounded; wrong ensures → localized counterexample at depth 1; requires
  excluding the fail range → bounded; unsupported forms → unknown, never bounded).
- Acceptance: `pnpm vitest run packages/smt/test/plan.test.ts` → 7 passed (7);
  `pnpm vitest run packages/smt/test/` → 14 passed (14, encode suite included);
  `pnpm check` exit 0 (tsc clean, plan lint, front hygiene, goldens byte-identical,
  assumptions 0 undeclared); diff confined to the three deliverables + the task file.
- Evidence: branch `tsl/T-PS-03-query-planner` @ the review flip; commits `2d90982`,
  `249ae00`, `30ea929`, and the hygiene/comment fix.
- Deviations: `check.ts` accepts a `timeoutMs` parameter but does not apply it (outside
  this task's touches), so the driver enforces the timeout itself via the in-script Z3
  option plus the wall-clock race; noted for T-PS-04/05. The no-fail family is checked on
  the function's num-typed result (v0 observable channel); intermediate checked-op failures
  are covered insofar as they propagate to the result, which they do under the total
  NaN-propagating operators.
- Open: none.
- Next: T-PS-04 replay consumes `solveQueries`; T-PS-05 input generation consumes
  `planQueries`.
