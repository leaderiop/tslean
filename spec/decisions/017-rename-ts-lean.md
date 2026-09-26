# ADR-EL-017: The product is renamed ts-lean and its scope is any TypeScript project
> **Status:** Proposed — conditional on H-3
> **Date:** 2026-09-26
> **Extracted-from:** [target architecture and migration strategy](../../.plan/ARCHITECTURE.md) and the unresolved human decision [H-3](../../.plan/DECISIONS-NEEDED.md#h-3-product-rename-and-prd-scope)
> **Change:** CCR-EL-096

## Context

The target architecture verifies a declared subset of ordinary TypeScript and treats Effect as one adapter. The current `effect-lean` name and PRD scope communicate the legacy implementation. Renaming the product and amending the PRD are reserved for the human owner under H-3 and occur only at cutover.

## Decision

Conditional on the human owner resolving H-3 in favor of the change, the product is renamed `ts-lean` and its scope becomes any TypeScript project within the documented supported subset, assumptions, and refusal boundaries. Effect remains a supported library adapter under ADR-EL-016.

This Proposed record does not resolve H-3, authorize a repository rename, or amend `PRD.md`. T-P7-04 performs those actions only after the gate is resolved; T-P7-06 supplies the normative layer; T-P7-EXIT may accept this ADR only after both are complete.

## Alternatives considered

- **Keep the `effect-lean` name and Effect-only scope.** This remains available if H-3 rejects the rename, but it does not describe the planned general TypeScript architecture.
- **Rename before cutover.** This lost because the legacy pipeline still defines current behavior and an early rename would overstate the shipped scope.
- **Let this ADR decide H-3.** This is prohibited because product naming and PRD scope belong to the human owner.

## Consequences

**Positive**: if H-3 is approved, the name and scope match the ecosystem-neutral architecture and adapter model.

**Negative**: documentation, packages, commands, and product references require coordinated cutover changes.

**Trade-off accepted**: the intended direction is recorded now, while every rename and scope mutation remains gated on explicit human approval.
