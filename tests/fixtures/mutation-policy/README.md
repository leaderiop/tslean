# Mutation policy fixtures (T-P2-108)

Hand-written audit-cycle projections in the shape of `.reports/tsl/mutation-pilot/projection.json` (T-P2-99), read by
`tests/mutation-gate.test.ts` to pin how check-step 67 sets the staleness bound:

- `projection-fits.json`: the central cycle is at most 7 wall-days at every load (7 exactly at load 70), so the bound is 7.
- `projection-one-load-over.json`: the same, but 7.01 at load 70, so no bound is bound (the H-16 escalation).

The committed projection itself (51.72 to 113.13 wall-days) is read from its real path.
