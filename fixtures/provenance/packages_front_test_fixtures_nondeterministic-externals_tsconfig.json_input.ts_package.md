# `packages/front/test/fixtures/nondeterministic-externals/**` (`tsconfig.json`, `input.ts`, `package/`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/nondeterministic-externals/**` (`tsconfig.json`, `input.ts`, `package/`) | test fixture | T-P6-89 (CCR-EL-367) | hand-written: one declaration per class of external (a varying library member, a host global, an unlisted `Intl` member, a fixed library member, a body that is not in the program); `package/` is a project with a package `tsl-source` the test installs in a temporary `node_modules` | delivered (T-P6-89) |
