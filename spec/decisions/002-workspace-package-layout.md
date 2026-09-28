# ADR-EL-002: The code base is a pnpm workspace of `tsir`/`front`/`translate`/`drt`/`smt`/`cli` packages plus the `TsLean`/`TsLeanCorpus`/`TsLeanProofs` Lean libraries
> **Status:** Accepted — accepted at the P0 exit (CCR-EL-130, `.plan/reports/P0-exit.md`).
> **Date:** 2026-09-26
> **Extracted-from:** [Target architecture sections 2–3](../../.plan/ARCHITECTURE.md#2-repository-layout-target-with-legacy-alongside-until-p7)
> **Change:** CCR-EL-092

## Context

The new system has independently changing boundaries: the unstable TypeScript checker API, the stable TSIR contract, pure translation, randomized differential testing, SMT analysis, command orchestration, foundational Lean models, generated corpus modules, and hand-written proofs. Keeping these in one undifferentiated package would let compiler API types leak into the translator and make every toolchain change affect the whole repository.

The existing TypeScript implementation and tests are already Node-based. The comparison study found no performance or semantic reason to introduce Rust or oxc: neither supplies the TypeScript checker semantics the project needs, and both add a second grammar/toolchain ([options comparison](../../.research/02-options-compared.md)).

## Decision

Use a pnpm workspace with six TypeScript packages and three Lean libraries:

```text
packages/tsir       schema, validation, canonical JSON, hashes
packages/front      TypeScript 7 Program/Checker to TSIR
packages/translate  pure TSIR to Lean documents
packages/drt        generators, TypeScript runner, Lean oracle, comparator
packages/smt        bounded TSIR analysis and counterexamples
packages/cli        extract, translate, verify, drt, analyze, report
lean/TsLean         foundational JavaScript semantics
lean/TsLeanCorpus   generated modules
proof/TsLeanProofs  hand-written proofs
```

Dependency direction is one-way: `tsir` depends only on Effect Schema; `front` depends on `tsir` and is the only package allowed to import TypeScript; `translate`, `drt`, and `smt` consume `tsir`; `cli` composes the packages. The translator remains a pure function of validated TSIR and does not invoke TypeScript or Lean. The legacy layout remains alongside this workspace until the P7 cutover.

## Alternatives considered

- **Keep a single TypeScript package.** This lost because it cannot enforce the checker boundary or keep translation independent of compiler API churn.
- **Rewrite the front-end or translator in Rust and use oxc.** This lost because oxc has no TypeScript type checker, adds a second grammar and native toolchain, and provides no measured performance benefit for this batch workload.
- **Split each component into a separate repository immediately.** This lost because atomic schema/consumer changes and one merge gate are more valuable during migration; package boundaries provide the needed modularity without cross-repository coordination.

## Consequences

**Positive**: dependency rules make the compiler boundary reviewable; packages can be tested and evolved independently; generated Lean, the core library, and proofs have explicit ownership.

**Negative**: workspace configuration, package manifests, and cross-package test setup add initial maintenance overhead.

**Trade-off accepted**: the repository carries more modules and manifests so unstable APIs and generated artifacts cannot spread implicitly through the code base.
