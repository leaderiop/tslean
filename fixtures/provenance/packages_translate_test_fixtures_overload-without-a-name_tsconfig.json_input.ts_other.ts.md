# `packages/translate/test/fixtures/overload-without-a-name/**` (`tsconfig.json`, `input.ts`, `other.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/overload-without-a-name/**` (`tsconfig.json`, `input.ts`, `other.ts`) | test fixture | T-P6-669 (KPI TSL-S2, TSL-C3) | hand-written (not upstream code): a default function whose two overload signatures have no name and whose implementation has one, called by itself, in its file and from `input.ts`; each caller is run in Node by the test and compared in real Lean | delivered (T-P6-669) |
