# `packages/front/test/fixtures/node-lacks/**` (`tsconfig.json`, `entries.ts`, `held.ts`, `hidden.ts`, `ways.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/node-lacks/**` (`tsconfig.json`, `entries.ts`, `held.ts`, `hidden.ts`, `ways.ts`) | test fixture | T-P6-830 | hand-written (not upstream code): built-ins that Node 22 lacks. `entries.ts`: one function for each entry of the list. `ways.ts`, `held.ts`: each way to use one. `hidden.ts`: uses where the type does not say which built-in it is. They are extracted only, so no second Node is needed | delivered (T-P6-830) |
