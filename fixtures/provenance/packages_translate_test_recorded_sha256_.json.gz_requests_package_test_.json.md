# `packages/translate/test/recorded/**` (`<sha256>.json.gz`, `requests/<package>/<test>.json`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/recorded/**` (`<sha256>.json.gz`, `requests/<package>/<test>.json`) | generated recording | T-P6-363 (D-33) | the TSIR, the outcomes and the findings the front end gives for the programs of the tests, one gzipped JSON document per program, named by the hash of the program (config, options, files, names and versions of packages), and the list of the programs each test file asks for; written only by `node scripts/record-tsir.mjs`, which reads no clock and no network; `tests/recorded-tsir-fresh-*.test.ts` makes every one again and compares the texts (the compressed bytes depend on the zlib of Node) | planned |
