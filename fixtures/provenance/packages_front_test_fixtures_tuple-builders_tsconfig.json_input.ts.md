# `packages/front/test/fixtures/tuple-builders/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/tuple-builders/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-300 (KPI TSL-S2) | hand-written (not upstream code; `popLength`, `popMember`, `popMemberLength` are the programs of the coverage inventory): every in-place member of `Array` on a tuple, through a const, a `let`, an alias, a cast, a conditional, a loop, a lambda, a function result, a map entry and a temporary; the same on a tuple that stays optional; reads and copies of a tuple; the same writes on an array and on an optional array; each export run in Node by the test and compared with what the extraction decides | delivered (T-P6-300) |
