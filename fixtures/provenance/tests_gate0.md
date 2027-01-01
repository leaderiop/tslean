# `tests/fixtures/gate0/**` (`all.mjs`, `rows.mjs`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `tests/fixtures/gate0/**` (`all.mjs`, `rows.mjs`) | the study for gate 0: sets of programs, projects with theorems, theorems of foreign functions | T-P6-857 for T-P6-316 (KPI TSL-S2) | fixed seeds, `TZ=UTC` and the Node of `.node-version`; `t30` makes its `node_modules` from the installed `effect`, and nothing of it is in git. Apart from `tests/gate0-rows.test.ts`, which looks at the rows only, no check runs it: `all.mjs` does, by hand. The files with the calls end in `.spec.ts`, so vitest does not take them | planned |
