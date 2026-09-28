# ADR-EL-004: TSIR is a versioned JSON contract, defined with Effect Schema in its own package, between separately evolving front-end and translator
> **Status:** Accepted — accepted at the P0 exit (CCR-EL-130, `.plan/reports/P0-exit.md`).
> **Date:** 2026-09-26
> **Extracted-from:** [Aeneas/Charon design](../../.research/07-aeneas-for-typescript.md#1-what-aeneas-actually-does) and [target architecture](../../.plan/ARCHITECTURE.md#3-package-dependency-rules)
> **Change:** CCR-EL-092

## Context

The TypeScript checker surface changes with TypeScript releases, while translation semantics and the Lean library evolve on a different schedule. Passing compiler-owned AST objects directly into translation would make every compiler upgrade a translator migration and would prevent other consumers, such as DRT and SMT analysis, from sharing a stable input.

Charon separates rustc extraction from Aeneas through a versioned JSON IR used by multiple consumers. The relevant lesson is the boundary: the compiler-specific front-end owns resolution and lowering, while downstream tools consume a validated, serializable contract.

## Decision

`@ts-lean/tsir` owns the TSIR schema, TypeScript data types derived from that schema, boundary decoding, canonical JSON serialization, and content hashing. Every document carries an explicit schema version. TSIR is plain immutable data and contains no TypeScript API objects, absolute paths, or host-specific ordering.

```ts
type TsirEnvelope = {
  readonly version: "tsir/0"
  readonly module: TsirModule
  readonly assumptions: ReadonlyArray<TsirAssumption>
}
```

The front-end emits schema-valid canonical TSIR. The translator validates its input version before translating and is a pure function of that input. Schema changes that are not backward-compatible introduce a new version and an explicit migration or refusal; they never silently reinterpret an older document. Canonical JSON uses sorted keys, stable collection ordering, two-space indentation, and a trailing newline so hashes and golden comparisons are deterministic.

## Alternatives considered

- **Pass TypeScript AST and Checker handles directly to the translator.** This lost because it couples translation to an unstable compiler API and prevents persisted or independently generated inputs.
- **Emit Lean source directly from the front-end.** This lost because extraction, semantic analysis, translation, DRT, and SMT could no longer evolve or be tested independently.
- **Use unversioned ad hoc JSON with TypeScript interfaces only.** This lost because interfaces disappear at runtime; malformed or old data could cross the package boundary without validation.

## Consequences

**Positive**: front-end and translator churn are isolated; TSIR can be cached, diffed, hashed, and consumed by DRT/SMT; malformed and unsupported versions fail at one boundary.

**Negative**: schema evolution requires compatibility policy, canonical serialization, and migration work; the IR duplicates selected compiler facts.

**Trade-off accepted**: an explicit, validated data contract costs more than an in-process object graph but makes the semantic boundary durable and independently testable.
