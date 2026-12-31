# `packages/front/test/fixtures/member-facts-lowering/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/member-facts-lowering/**` (`tsconfig.json`, `input.ts`) | test fixture | T-TRK-58 (D-03; finding C03.1) | hand-written (not upstream code): one observation of an object's own keys per `Object` member with the catalogue's `reflects` fact, on a value with an optional property and `exactOptionalPropertyTypes` off, two members without the fact, three members of other owners with the fact (`JSON.stringify`, `Reflect.ownKeys`, `Reflect.getOwnPropertyDescriptor`), and the updates of a list of records that hold an `unknown` value | delivered (T-TRK-58) |
