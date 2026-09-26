# ADR-EL-016: Effect is a library adapter, not part of the core
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [research comparison and recommendation](../../.research/08-review.md#7-conclusion) and [Aeneas migration mapping](../../.research/07-aeneas-for-typescript.md#7-what-the-current-codebase-becomes)
> **Change:** CCR-EL-096

## Context

The existing product and pilot corpus use Effect heavily, but the target accepts ordinary TypeScript projects. Embedding Effect names and semantics in TSIR, the translator, or the foundational Lean library would make an ecosystem-specific dependency part of every verification path.

## Decision

The core models JavaScript and TypeScript constructs without Effect-specific nodes or name recognition. Effect support is a library adapter: declaration-origin recognition and lowering live behind the front-end library registry, and Lean semantics live under `TsLean.Lib.Effect`. The adapter translates supported Effect operations into the same TSIR, `JsResult`, contracts, and reporting mechanisms used by other libraries.

Adapter matching uses declaration origin and a governed package-version policy. Unsupported Effect operations receive located refusals. Other ecosystems may add independent adapters without changing the core contract.

## Alternatives considered

- **Keep Effect as the core IR vocabulary.** This lost because it prevents the general TypeScript scope and couples every package to one library.
- **Recognize Effect by imported or property name text.** This lost because aliases and unrelated same-named APIs make textual matching unsound.
- **Drop Effect support during migration.** This lost because it abandons the existing pilot, proofs, and a useful adapter test case.

## Consequences

**Positive**: the foundational model stays ecosystem-neutral while the existing Effect corpus remains supported through an explicit extension point.

**Negative**: the adapter needs version governance, contracts, and its own front-end and Lean implementation.

**Trade-off accepted**: Effect integration carries isolated adapter cost so the core can serve arbitrary TypeScript libraries.
