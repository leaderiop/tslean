# fixtures — pinned test corpora

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | History | [the changes of the specification](../spec/CHANGES.md), and the rows before them |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |

Rules (artifact 07 SPD-F2, binding): every fixture is (a) traced to ≥1 scenario/DoD id in its provenance file (below) — checked both directions by `check-traceability` from DP-1; (b) deterministic — fixed clock, fixed IDs, no network; (c) deep-frozen where shared; (d) named for its *content*, not its test.

A fixture is born only two ways: **planned** (written with its scenario, registered in the same change with its provenance file) or **promoted** (a shrunk PBT failure becomes a named negative fixture plus a scenario — never a loosened property).

## Layout

| Directory | Holds | Consumers |
| --- | --- | --- |
| `apps/` | Pilot application sources under verification (versioned, pinned) | extraction, verification |
| `golden/` | Recorded IR/Lean outputs; diff targets for F07/F08 (BDD-S23…S29); `golden/tsir/` = canonical TSIR per apps module + manifest (T-P0-14) | step-map runner, `fixtures:update`, `gen-tsir-goldens --check` |
| `negative/` | Refusal corpus (promise-race, dyn-lookup, mutation, ext-service, …; BDD-S25/S30–S32) | extraction refusals, PBT promotion |
| `worlds/` | SharedWorld builders + frozen state archetypes for use-case features | cucumber layer |

## Type-validity ratchet

`node scripts/check-fixture-types.mjs` runs the pristine pinned TypeScript compiler with `fixtures/tsconfig.json`. `fixtures/type-baseline.json` is `[]`: every error-category diagnostic now fails the gate. Diagnostics outside `fixtures/apps/` remain configuration defects and may never be baselined. Since T-P6-27 the configuration also sets `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` (ADR-EL-006 clause (e): with either off, the front end refuses the constructs whose checker type the flag weakens, `TSL-E246`). The initial 12 diagnostics in 10 files measured by EV-05 and registered by CCR-EL-098 were removed by CCR-EL-102.

## Provenance

A fixture that no longer does what its origin does has a second row in [`DEVIATIONS.md`](DEVIATIONS.md): what differs, and which human gate allowed it. The verify report reads that file and not this one, and `node scripts/check-plan.mjs` refuses such a row here (T-P6-439).

Each fixture has a file of its own in [provenance/](provenance/), with one row: the fixture, its kind, the ids that own it, what makes it deterministic, how it was born. `node scripts/check-fixture-provenance.mjs` asks for that file for every folder under `packages/*/test/fixtures/` and `tests/fixtures/`, and that the sources which a row names are there; the folders older than the check are in `scripts/fixtures-without-provenance.json`, a list that only gets shorter.
The `apps/` entries are the seed of the Phase-0 extraction corpus: their Effect-program form is what `effect-lean extract` will consume; today they carry the reference semantics the BDD scenarios assert.
