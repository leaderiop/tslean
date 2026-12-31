# `packages/front/test/fixtures/class-type-positions/` (`errors.ts`, `cross-module.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/class-type-positions/` (`errors.ts`, `cross-module.ts`) | test fixture | T-P6-48 (ADR-EL-001; KPI TSL-C3) | hand-written (not upstream code): classes of the T-P6-05 fixture (`input.ts`: the admitted `Point`, `Counter` refused for a mutable field, `Point3` refused for its heritage) and an error class (`errors.ts` `Fault`, T-P6-06) named by type in another module of the same program, at a parameter, a return and a field, beside the same use in the class's own module | delivered (T-P6-48) |
