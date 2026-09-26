# ADR-EL-017: The product is renamed ts-lean and its scope is any TypeScript project
> **Status:** Proposed — conditional on H-3
> **Date:** 2026-09-26
> **Extracted-from:** [target architecture and migration strategy](../../.plan/ARCHITECTURE.md) and the human decision [H-3](../../.plan/DECISIONS-NEEDED.md)
> **Change:** CCR-EL-096

## Context

The target architecture verifies a declared subset of ordinary TypeScript and treats Effect as one adapter. The current `effect-lean` name and PRD scope communicate the legacy implementation. The human owner approved the rename and scope amendment under H-3 on 2026-09-26, while execution remains reserved for the coordinated cutover.

## Decision

Under the H-3 approval, the product is renamed `ts-lean` and its scope becomes any TypeScript project within the documented supported subset, assumptions, and refusal boundaries. Effect remains a supported library adapter under ADR-EL-016.

This Proposed record does not execute the repository rename or amend `PRD.md`. T-P7-04 performs those actions at cutover under the recorded H-3 approval; T-P7-06 supplies the normative layer; T-P7-EXIT may accept this ADR only after both are complete.

## Alternatives considered

- **Keep the `effect-lean` name and Effect-only scope.** This lost when H-3 approved the broader direction, and it does not describe the planned general TypeScript architecture.
- **Rename before cutover.** This lost because the legacy pipeline still defines current behavior and an early rename would overstate the shipped scope.
- **Let this ADR decide H-3.** This is prohibited because product naming and PRD scope belong to the human owner.

## Consequences

**Positive**: the approved name and scope match the ecosystem-neutral architecture and adapter model.

**Negative**: documentation, packages, commands, and product references require coordinated cutover changes.

**Trade-off accepted**: the intended direction is recorded now, while every rename and scope mutation remains gated on explicit human approval.
