# `packages/front/test/fixtures/panic-node-lacks/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/panic-node-lacks/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-830 | hand-written (not upstream code): built-ins that Node 22 lacks, in the ways that ask the checker for a member. Each such question fails once in the sweep, and none may then be accepted | delivered (T-P6-830) |
