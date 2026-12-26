# ADR-EL-013: Generated, External and Proof files are separate; regeneration never overwrites hand-written files; no `axiom` in generated or library code
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [Aeneas for TypeScript §2](../../.research/07-aeneas-for-typescript.md#2-the-reusable-blueprint-for-typescript) and [target architecture §4](../../.plan/ARCHITECTURE.md#4-lean-library-layout-rules)
> **Change:** CCR-EL-096
> **Planned change (CCR-EL-415):** [ADR-EL-023](./023-contracts-with-a-witness.md) (Proposed) ends the clause that contracts become theorem hypotheses, and moves what a person writes about an external from the External file to a project file, when T-P11-24 lands: a contract is then in the type of the `opaque` constant, with a witness. Until then this text holds in full.

## Context

Generated definitions must be reproducible, while external contracts and proofs need deliberate human maintenance. Mixing those roles in one generated file risks deleting reviewed work during regeneration and makes the trust boundary difficult to audit.

## Decision

Each translated module has separate generated definition files, hand-written External files, and hand-written Proof files. Regeneration owns only generated files and never creates, rewrites, or deletes External or Proof files. Generated definitions may import the stable library surface; External files supply opaque implementations or contract parameters; Proof files state and prove properties over both.

Generated code and the `TsLean` library contain no `axiom`, `sorry`, `admit`, `native_decide`, or theorem-relevant `implemented_by`. External functions use `opaque`, and their contracts become theorem hypotheses or explicit assumptions. Proof files remain subject to the same axiom audit, with PROVEN limited to `{propext, Classical.choice, Quot.sound}`.

## Alternatives considered

- **Regenerate a single file containing definitions, externals, and proofs.** This lost because generator runs could overwrite reviewed hand-written work.
- **Emit axioms for external functions.** This lost because an axiom silently enlarges the trusted base; opaque definitions plus explicit contracts preserve the boundary.
- **Copy hand-written regions between marker comments.** This lost because marker parsing is fragile and makes ownership of bytes ambiguous.

## Consequences

**Positive**: generation is deterministic and disposable, hand-written artifacts survive regeneration, and trust points remain inspectable.

**Negative**: each module has more files and imports, and missing External implementations must be diagnosed explicitly.

**Trade-off accepted**: a slightly larger file graph buys clear ownership, safe regeneration, and an auditable axiom boundary.
