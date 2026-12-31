# `packages/front/test/fixtures/derived-class-constructor/**` (`tsconfig.json`, `input.ts`, `other.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/derived-class-constructor/**` (`tsconfig.json`, `input.ts`, `other.ts`) | test fixture | T-P6-657 (KPI TSL-S3) | hand-written (not upstream code): classes that extend another and write no constructor: with initialisers that read a field of the base, two levels, a base of another module with a rest parameter, a base constructor and an initialiser that throw; and those that stay refused: a base constructor that calls a method the class overrides, an initialiser that reads `this` in another way, a field that nothing gives a value, a built-in base. `packages/front/test/derived-class-constructor.test.ts` reads the TSIR, and `packages/cli/test/derived-class-constructor.test.ts` compares it with Node |
