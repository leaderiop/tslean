# `tests/fixtures/gate0/**` (`all.mjs`, `rows.mjs`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `tests/fixtures/gate0/**` (`all.mjs`, `rows.mjs`) | the study for gate 0: sets of programs, projects with theorems, theorems of foreign functions | T-P6-857 for T-P6-316 (KPI TSL-S2) | fixed seeds, `TZ=UTC` and the Node of `.node-version`; `t30` makes its `node_modules` from the installed `effect`, and nothing of it is in git. Apart from `tests/gate0-rows.test.ts`, which looks at the rows only, no check runs it: `all.mjs` does, by hand. The files with the calls end in `.spec.ts`, so vitest does not take them | planned |

`programsP/` holds files of other projects, each byte for byte as in the repository it comes from, with its licence beside it:

| Folder | From | Commit |
| --- | --- | --- |
| `std/` | denoland/std (`math`, `datetime`, `text`, `html`, `data_structures`, `ini`, `csv`) | e2aa1cc84730b1c855a022620521f93b663d7207 |
| `cookie/` | jshttp/cookie, `src` | a437ef03993af559900010f62c294647589c29db |
| `path-to-regexp/` | pillarjs/path-to-regexp, `src` | fa86f5718a587553ac87bf293ef553fc41b8c7c5 |
| `css-what/` | fb55/css-what, `src` | 39f4af3c2481c0aeb08c1fb2c9a434e08a7569ea |
| `floating-ui/` | floating-ui/floating-ui, `packages/utils/src` | c29be70c675ed4f3ebed85c60499bee3c9a28bd5 |
| `date-fns/` | date-fns/date-fns v4.1.0, `src` | 313b902b9a72c64501074db9bc2b9897d2db5140 |
| `es-toolkit/` | toss/es-toolkit v1.54.0, `src` | 7a60c332e2f5a69667d8d03661136350f3ed746f |
