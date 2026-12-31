# `packages/front/test/fixtures/built-ins-that-cannot-throw/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/built-ins-that-cannot-throw/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-322 | hand-written (not upstream code): calls of built-ins without a model beside a `throw`, inside a `try` with a `catch` or only a `finally`, and with a callback that throws; members that throw nothing, a named error or anything | delivered (T-P6-322) |
