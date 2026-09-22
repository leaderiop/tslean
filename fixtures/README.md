# fixtures — pinned test corpora

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-FIX |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Test Asset Registry |
> | Change History | 1.0 (2026-09-22): Layout created; zero fixtures (DP-0). |

Rules (artifact 07 SPD-F2, binding): every fixture is (a) traced to ≥1 scenario/DoD id in the provenance table below — checked both directions by `check-traceability` from DP-1; (b) deterministic — fixed clock, fixed IDs, no network; (c) deep-frozen where shared; (d) named for content, not for its test.

A fixture is born only two ways: **planned** (written with its scenario, registered here in the same change) or **promoted** (a shrunk PBT failure becomes a named negative fixture plus a scenario — never a loosened property).

## Layout

| Directory | Holds | Consumers |
| --- | --- | --- |
| `apps/` | Pilot application sources under verification (versioned, pinned) | extraction, verification |
| `golden/` | Recorded IR/Lean outputs; diff targets for F07/F08 (BDD-S23…S29) | step-map runner, `fixtures:update` |
| `negative/` | Refusal corpus (promise-race, dyn-lookup, mutation, ext-service, …; BDD-S25/S30–S32) | extraction refusals, PBT promotion |
| `worlds/` | SharedWorld builders + frozen state archetypes for use-case features | cucumber layer |

## Provenance

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| — | — | — | — | none yet (DP-0) |
