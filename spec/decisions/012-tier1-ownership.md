# ADR-EL-012: Tier-1 ownership: functional translation only under proven uniqueness; identity operations on primitives only; reflective operations require exactness; realm assumptions are declared
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [Aeneas for TypeScript §3](../../.research/07-aeneas-for-typescript.md#3-the-hard-part-typescript-has-no-ownership) and [research review D-4 through D-6](../../.research/08-review.md#5-design-decisions-resolving-the-contradictions)
> **Change:** CCR-EL-096
> **Planned change (CCR-EL-415):** [ADR-EL-020](./020-state-and-heap-by-type.md) (Proposed) changes the clauses on object identity and on shared mutable values, in T-P10-02, T-P10-03, T-P10-05 and T-P12-03. [ADR-EL-022](./022-async-yield-points.md) (Proposed) guards and later replaces the realm assumption on shared state across `await`, in T-P6-302 and T-P14-04. [ADR-EL-018](./018-checked-any.md) (Proposed) adds a third way to the clause on reflective operations, in T-P11-18. [ADR-EL-023](./023-contracts-with-a-witness.md) (Proposed) extends external contracts and gives calls without one a default, in T-P11-24 and T-P11-26. Until its task lands, each clause holds.

## Context

TypeScript permits aliases, observation of object identity, structural values with runtime excess properties, and mutation through callbacks, accessors, prototypes, and asynchronous boundaries. A direct functional translation is unsound when one alias is updated while another remains stale, or when the model erases an observation available to JavaScript.

## Decision

Tier 1 translates mutation functionally only when ownership analysis proves uniqueness. Local allocations that do not escape may be updated locally. A mutating parameter is translated as a backward function only when it is uniquely owned at every call site; its updated value is returned to and rebound by the caller. Aliased, escaped, captured, or shared mutable values are refused with a located diagnostic.

Identity operations (`===`, `Map`/`Set` keys, `includes`, and `indexOf`) are supported only for primitive-typed operands. Object identity is refused. Reflective operations (`Object.keys`/`entries`, spread, `JSON.stringify`, `for…in`, and `in`) require a proven exact static type or an explicit exactness assumption in the report.

Every report states these realm assumptions verbatim:

> builtins unmodified; no Proxies; no accessors/`valueOf` on data types; no cross-`await` shared mutable state; bounded recursion depth (no `RangeError` stack overflow).

A mutated argument's post-state on the `throw` path is part of the backward function because JavaScript preserves partial mutation. External contracts declare `modifies` and `captures` clauses. Anything outside these rules is refused or appears as an explicit reported assumption; it is never silently modeled.

## Alternatives considered

- **Treat TypeScript `readonly` as runtime immutability.** This lost because `readonly` is assignable to mutable shapes and `as const` does not freeze a value.
- **Model every object through a heap in the first tier.** This lost because it imposes proof and runtime costs on the common uniquely-owned subset; the heap model remains the Tier-2 fallback.
- **Ignore identity, excess properties, or realm mutation.** This lost because each can make the functional model observably disagree with JavaScript.

## Consequences

**Positive**: the functional model stays small while every accepted mutation has an ownership argument and every environmental dependency is visible in reports.

**Negative**: valid JavaScript with shared mutation, observable object identity, inexact reflection, or hostile realms is refused by Tier 1.

**Trade-off accepted**: coverage is deliberately narrower so a successful translation does not erase aliasing or realm behavior.
