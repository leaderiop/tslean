# ADR-EL-015: Z3 is an untrusted analyzer; reports distinguish PROVEN, BOUNDED, TESTED, REFUTED and ASSUMED; kernel-checked SMT comes only through reconstructed proofs
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [SMT/Z3 research](../../.research/11-smt-z3.md) and [target architecture §6](../../.plan/ARCHITECTURE.md#6-claim-levels-report-semantics)
> **Change:** CCR-EL-096
> **Planned change (CCR-EL-415):** the five levels stay. [ADR-EL-022](./022-async-yield-points.md) (Proposed) adds one of four labels to async results, in T-P14-02 and T-P14-04. [ADR-EL-023](./023-contracts-with-a-witness.md) (Proposed) adds the test status of a contract, and reports a theorem over a contract that failed its test as "not valid", in T-P11-25. Until then this text holds in full.

## Context

Z3 is effective at finding bounded counterexamples and generating inputs, but its answers are not checked by the Lean kernel. Conflating a solver result, a random test campaign, a declared trust point, and a theorem would overstate assurance.

## Decision

Z3 is an untrusted analyzer around the Lean core. Counterexamples are replayed on the real TypeScript and Lean oracle before they are reported. An `unsat` bounded query produces only a bounded claim, and solver timeout or `unknown` remains unknown. SMT may contribute to PROVEN only when a Lean-side integration reconstructs a proof that the kernel checks.

Reports use exactly these five claim levels:

| Level | Meaning | Producer |
|---|---|---|
| **PROVEN** | Lean kernel-checked theorem; axioms ⊆ {propext, Classical.choice, Quot.sound} | lake + evidence |
| **BOUNDED(N)** | no counterexample up to bound N | smt |
| **TESTED(K, seed)** | K DRT cases, 0 divergences | drt |
| **REFUTED** | confirmed counterexample (replayed on the real TS) | smt / drt |
| **ASSUMED** | trust point in the assumption register (type assertion, external contract, realm assumption) | front |

A report never prints PROVEN for a result produced only by Z3, DRT, or an assumption. The strongest applicable level is accompanied by its parameters and evidence.

## Alternatives considered

- **Use Z3 as the proof authority.** This lost because it enlarges the trusted base and does not provide Lean-kernel evidence.
- **Omit bounded and tested results until a proof exists.** This lost because useful, honestly-scoped evidence and early counterexamples would be hidden.
- **Collapse all successful analyses into “verified”.** This lost because it obscures materially different assurance levels.

## Consequences

**Positive**: reports remain precise about trust, bounds, seeds, witnesses, and kernel evidence while still benefiting from fast solver feedback.

**Negative**: users must understand five levels, and a bounded success cannot be marketed as a theorem.

**Trade-off accepted**: claim precision takes precedence over a simpler but misleading verified/unverified label.
