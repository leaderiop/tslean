# `packages/tsir/test/fixtures/tsir-0.2/**` (4 modules + `manifest.json`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/tsir/test/fixtures/tsir-0.2/**` (4 modules + `manifest.json`) | golden | T-BLT-06 (D-03 §6, D-10 §5, CCR-EL-203) | the `apps__evaluator-kernels`, `apps__visible-fields`, `apps__permission-provenance` and `apps__security-label` TSIR goldens and the manifest as they were on `main` before the `tsir/0.3` bump (copied byte for byte, `schemaVersion` `tsir/0.2`); frozen inputs of `form-migration.test.ts`: a 0.2 document must decode and derive the forms the current goldens record. Never regenerated | planned |
