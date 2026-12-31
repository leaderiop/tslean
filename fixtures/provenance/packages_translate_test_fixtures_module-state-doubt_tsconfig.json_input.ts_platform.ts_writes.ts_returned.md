# `packages/translate/test/fixtures/module-state-doubt/**` (`tsconfig.json`, `input.ts`, `platform.ts`, `writes.ts`, `returned/`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/module-state-doubt/**` (`tsconfig.json`, `input.ts`, `platform.ts`, `writes.ts`, `returned/`) | test fixture | T-P6-321 (KPI TSL-C3) | hand-written (not upstream code): module state beside code the model does not run: `input.ts` what that code cannot change (run in Node, then `#guard`ed on the emitted Lean), `writes.ts` what it does change (Node shows the change, and it is refused) | delivered (T-P6-321) |
