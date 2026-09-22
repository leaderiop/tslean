# fixtures — pinned test corpora

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-FIX |
> | Revision       | 1.1 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Test Asset Registry |
> | Change History | 1.1 (2026-09-22): First fixtures registered — reference apps and the shared world for the executed BDD subset (CCR-EL-002).<br>1.0 (2026-09-22): Layout created; zero fixtures (DP-0). |

Rules (artifact 07 SPD-F2, binding): every fixture is (a) traced to ≥1 scenario/DoD id in the provenance table below — checked both directions by `check-traceability` from DP-1; (b) deterministic — fixed clock, fixed IDs, no network; (c) deep-frozen where shared; (d) named for its *content*, not its test.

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
| `apps/payment-service.ts` | app | BDD-S01, BDD-S02 (REQ-EL-001) | no clock; receipts sequential `R-NNN`; pure state transition | planned |
| `apps/ledger-service.ts` | app | BDD-S06, BDD-S08 (REQ-EL-002) | pure transitions; typed errors as values, never thrown | planned |
| `../features/step-definitions/SharedWorld.ts` (+ `SharedWorldLive.ts`) | world | REQ-EL-001, REQ-EL-002 | fresh `Ref` per scenario via `WorldLive`; no `Date.now` | planned |

The `apps/` entries are the seed of the Phase-0 extraction corpus: their Effect-program form is what `effect-lean extract` will consume; today they carry the reference semantics the BDD scenarios assert.
