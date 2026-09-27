# ADR-EL-011: Proofs reach verification-condition generation only through the `TsLean.Spec` facade
> **Status:** Accepted
> **Date:** 2026-09-26
> **Extracted-from:** [EV-12 and EV-21](../../.research/evidence/EVIDENCE-LOG.md#ev-12-lean-verification-api-churn-stddo--stdwp), with the proved loop probe in [EV-22](../../.research/evidence/EVIDENCE-LOG.md#ev-22-end-to-end-loop-proof-in-the-planned-carrier-lean-4340-no-sorry)
> **Change:** CCR-EL-094, CCR-EL-117

## Context

Lean's verification-condition API is changing. On the pinned 4.34.0 toolchain, `mvcgen` works but is explicitly experimental; the available `vcgen` path failed the probe, and `Std.WP` does not exist. EV-12 records the upstream move from `Std.Do` to `Std.WP`, while EV-21 confirms that the replacement requires a later Lean release.

If generated specifications and user proofs call these tactics and internal predicates directly, one Lean upgrade would force a repository-wide proof migration and expose unstable proof-mode details as product API.

## Decision

`TsLean.Spec` is the only public entry point to verification-condition generation. It owns the current `Std.Do` imports, the `JsResult` WP/spec instances, stable specification notation and lemmas, and a project tactic such as `tsl_vcgen`. User proofs and generated proof skeletons never call `mvcgen`, `vcgen`, or their internal predicates directly.

On Lean 4.34.0, the facade may implement `tsl_vcgen` with `mvcgen`, whose feasibility and axiom basis are demonstrated by EV-22. The migration trigger is the first pinned Lean release that ships usable `Std.WP` plus `vcgen`. T-P1-11's canary validates that release; the facade then migrates once while its public proof surface stays stable.

The facade does not expand the translated control-flow subset. It inherits ADR-EL-010's limits: no `return` from inside nested loops, no labeled `break` or `continue` targeting an outer loop, and refusal of live `for…of` iteration when the body can mutate the iterated array. A proof tactic cannot justify a translation whose operational behavior was already changed.

## Alternatives considered

- **Let proofs invoke `mvcgen` directly.** This lost because the tactic is experimental and EV-12/EV-21 show its surrounding API is moving.
- **Target unreleased `Std.WP` immediately.** This lost because it is absent from the pinned toolchain and would make builds depend on an unpinned Lean revision.
- **Hand-write weakest-precondition proofs without a facade.** This lost because it duplicates plumbing across every proof and still exposes implementation details.
- **Freeze on Lean 4.34.0 indefinitely.** This lost because it would retain an experimental dependency after its supported replacement becomes available.

## Consequences

**Positive**: user proofs depend on a project-owned stable API; VC-generator churn is isolated; the current toolchain remains usable while the replacement is tested before adoption.

**Negative**: the project owns wrapper notation, lemmas, tactics, and a migration canary; some low-level tactic features may not be exposed immediately.

**Trade-off accepted**: a small compatibility layer is maintained so upstream proof-mode churn does not become user-proof churn.
