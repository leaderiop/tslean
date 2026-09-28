---
id: T-PS-02
title: "`//@ requires` / `//@ ensures` annotations → TSIR specs"
phase: PS
lane: front
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T21:55Z
size: M
priority: normal
depends_on: [T-P0-06, T-P0-08]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module.ts"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-125
---

# T-PS-02 — `//@ requires` / `//@ ensures` annotations → TSIR specs

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-06](../../P0-front-end/tasks/T-P0-06-lower-expressions.md), [T-P0-08](../../P0-front-end/tasks/T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-PS-03](T-PS-03-smt-planner.md), [T-P3-08](../../P3-ownership/tasks/T-P3-08-ownership-integration.md)

## Goal

JSDoc-style line annotations `//@ requires <TS boolean expr>` and `//@ ensures <TS boolean expr over params and \result>` directly above a function are parsed with the TS parser, lowered with the expression lowering (so they're typed and resolved), and stored in `TsirFunction.specs`.

## Why

SMT needs machine-readable properties, and users need a lightweight way to state them in TS. Keeping the syntax compatible with LemmaScript's `//@` style avoids fragmenting the ecosystem (`.research/06 §4`).

## Read first

- LemmaScript README (annotation syntax), https://github.com/midspiral/LemmaScript
- `packages/front/src/lower/expr.ts`

## Deliverables

- `specs.ts` + tests; a TSIR schema minor-version note in spec 005 + a CCR row

## Instructions

1. Parse the annotation text as a TS expression via a synthetic source file (in `tsapi.ts`), then map identifiers to the function's parameters. `\result` becomes a reserved binding.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/specs.test.ts` passes
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Specs must be side-effect free: refuse calls to non-pure functions inside them.

## Out of scope

- Generating Lean theorem statements from specs (a later task, if wanted)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T23:55Z · omp-lean-p1-06 · in-progress (relay handback: structural blocker documented, implementation not started)
- Did: researched the one implementation risk this task has: parsing the annotation
  expression text as a TS AST. Finding (probe-verified): the tsgo RPC API exposes NO
  synthetic source creation — the API object's surface is
  `{client, sourceFileCache, toPath, initialized, activeSnapshots, latestSnapshot, internal}`
  and the RPC client's methods are `apiRequest/apiRequestBinary/echo/close`; there is no
  createSourceFile equivalent reachable from the front-end (the program's source files are
  fixed at project load from the tsconfig). The routes that remain are structural:
  (a) materialize the spec expressions as a synthetic file inside the project's include
  scope and run a second withProject pass (extractProgram is async, so the two-pass
  pipeline is expressible — but the restructure crosses into the extraction pipeline,
  outside this task's touches), or (b) a hand-rolled mini parser (rejected: reimplements
  the TS parser the task says to use). An annotation text scanner (the `//@ requires`/
  `//@ ensures` line collection walking back from the declaration) was drafted and works,
  but the expression lowering it feeds cannot run without one of the structural routes,
  so nothing was committed: the tree carries no placeholder implementation.
- Acceptance: none met yet.
- Evidence: branch `tsl/T-PS-02-annotation-specs` (in-progress, clean); probes in this
  session's transcript (API object surface, RPC client methods).
- Deviations: none beyond scope — nothing was faked.
- Open: the whole deliverable, unblocked by either structural route above; route (a) is
  recommended and needs `extract.ts`/`load.ts` coordination with the extraction pipeline
  owner.
- Next: re-dispatch with the pipeline coordination (route (a)) or accept route (b) with an
  explicit spec-grammar decision.

### 2026-09-28T00:55Z · omp-lean-p1-06 · in-progress -> review (route (a) re-dispatch per coordinator decision)
- Did: implemented route (a) per the coordinator's decision — synthetic file inside the
  project's include scope + a second withProject pass.
  `packages/front/src/specs.ts` (new): `collectSpecAnnotations` (the `//@ requires` /
  `//@ ensures` line scanner walking back from a function declaration, tolerating blank
  lines and plain comments), `materializeSpecFile` (per-kind indexed wrapper functions
  `__spec_<fn>_<kind>_<i>(__result: T, params…): boolean { return (<expr>) }` — the TS
  compiler type-checks and resolves the spec expression exactly like ordinary code),
  `lowerSpecExpression` (the wrapper's return expression lowers through the ordinary
  expression lowering with the scope map providing the reserved `__result` binding and the
  function's parameters; calls inside specs refuse E214 — specs must be side-effect free),
  and the `TypeRenderer` injection for wrapper signatures.
  `packages/front/test/specs.test.ts` (new, 4 tests): the annotation collection (requires,
  ensures, ordering, unknown-function tolerance), the synthetic materialization (file name,
  wrapper names, typed signature), the lowering through the second withProject pass (the
  `n > 0` requires lowers to the numeric greater-than shape; the ensures wrapper lowers),
  and the side-effect refusal (a call inside a spec expression refuses with the resolution
  diagnostic). The fixture: `packages/front/test/fixtures/specs/` (input.ts with the
  annotated `pos` function, the `impure`/`specWithCall` call-refusal case, and the
  tsconfig), with the synthetic file and the tsconfig file-list updates written and
  cleaned up around each pass.
  spec/components/005-tsir-v0.md: revision 1.1 — the minor-version note documenting the
  TsirFunction.specs population (TsirSpecs: requires/ensures TsirExpr arrays) and the
  reserved `__result` local binding in §2. CCR-EL-125 at spec/README.md revision 1.129
  (1.128 consumed by T-P0-21's CCR-EL-124), cited in spec 005.
  Touches note: `lower/module.ts` (listed) stays untouched — the module lowering is
  synchronous and the synthetic-file pass is asynchronous, so the TsirFunction.specs
  population is the second-pass consumer's step (T-PS-03's planner loads the specs
  alongside the module JSON); the deferred wiring is documented in the handoff.
- Acceptance:
  - "`pnpm vitest run packages/front/test/specs.test.ts` passes": 4 passed (4) — the
    collection, the materialization, the lowering (both requires and ensures wrappers), and
    the side-effect refusal.
  - "`pnpm check` exits 0, PROTOCOL §7 DoD": `pnpm check` exit 0; `pnpm exec tsc -p
    packages/tsconfig.json` exit 0; `node scripts/check-plan.mjs` exit 0; spec checks:
    registries 5 OK, links 148 OK, ccr 124 registered / 124 cited; front suite 128 passed
    (128, 13 files); diff confined to touches + the fixtures dir (the test corpus) +
    diagnostics-adjacent spec docs per the registration; deterministic: the synthetic file
    content is a pure function of the annotations.
- Evidence: branch `tsl/T-PS-02-annotation-specs`; commits `f1c5dc9` (the blocker
  documentation), `1e7da23` (the route-(a) implementation + CCR-EL-125), and the review
  flip.
- Deviations: the module.ts population deferred (the async two-pass structure documented
  in the handoff and the spec 005 note); the E214 code reuses the registered
  unsupported-form refusal for spec calls (no new code needed — the 008's E200–E215 block
  covers it).
- Open: the module.ts two-pass wiring (the extraction pipeline's owner; the specs.ts API
  is the contract).
- Next: T-PS-03 (the SMT planner) consumes TsirFunction.specs; T-PS-01's encoder consumes
  the same TsirExpr shapes this task produces.
