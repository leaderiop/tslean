# `packages/front/test/fixtures/external-and-callback-mutation/**` (`tsconfig.json`, `input.ts`, `pkg-src/package.json`, `pkg-src/index.d.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/external-and-callback-mutation/**` (`tsconfig.json`, `input.ts`, `pkg-src/package.json`, `pkg-src/index.d.ts`) | test fixture | T-P3-10 (EL-COMP-007 §9 R-External, CCR-EL-270; KPI TSL-S2) | hand-written (not upstream code): one declaration per R-External shape, refused (`refused*`: a package external, a function value of unknown body, a built-in calling one, each handed a value it could write) or safe (`kept*`: a fresh or primitive operand, a known function value), plus the non-ES receivers of Goal item 2 (`nonEs*`, refused upstream); `pkg-src/` is the `tsl-probe` package the test copies into a temporary `node_modules` |
