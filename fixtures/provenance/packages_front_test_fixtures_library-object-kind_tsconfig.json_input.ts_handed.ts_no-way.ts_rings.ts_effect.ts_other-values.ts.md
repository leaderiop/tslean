# `packages/front/test/fixtures/library-object-kind/**` (`tsconfig.json`, `input.ts`, `handed.ts`, `no-way.ts`, `rings.ts`, `effect.ts`, `other-values.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/library-object-kind/**` (`tsconfig.json`, `input.ts`, `handed.ts`, `no-way.ts`, `rings.ts`, `effect.ts`, `other-values.ts`) | test fixture | T-P6-846 (KPI TSL-S2; CCR-EL-866) | hand-written (not upstream code): each place that asks a `Map`, a `Set`, a `Date` or an `Effect`, called in Node with an object of a subclass, one made by hand and one with a member of its own; objects that the program makes or hands out; the ways to make an odd object or a ring in the program, all refused; the other values of `effect` that a caller can hand in | delivered (T-P6-846) |
