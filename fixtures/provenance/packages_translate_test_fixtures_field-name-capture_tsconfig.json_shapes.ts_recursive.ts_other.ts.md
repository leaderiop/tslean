# `packages/translate/test/fixtures/field-name-capture/**` (`tsconfig.json`, `shapes.ts`, `recursive.ts`, `other.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/field-name-capture/**` (`tsconfig.json`, `shapes.ts`, `recursive.ts`, `other.ts`) | test fixture | T-P6-242 (KPI TSL-C3) | hand-written (not upstream code): records whose fields have the name of a type the emitted Lean writes (`Option`, `List`, `Bool`, `Int`, `Unit`, `TsLean`, the root namespace, `_root_`, the Lean name of the record or of another type of the module), with a canonical shape and with a structure of their own (recursive, mutually recursive, holding a union), each built, read and updated in Node by the test and `#guard`ed on the emitted Lean | delivered (T-P6-242) |
