# `packages/front/test/fixtures/effect-row-handoff/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/effect-row-handoff/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P5-13 (EL-COMP-007 §9 R-External, EL-COMP-011 §10, CCR-EL-327) | hand-written (not upstream code): one declaration per shape of a value handed to an Effect row: accepted hand-offs (`kept*`: a record parameter, a local, a call's result, a literal, a captured parameter in `Effect.gen`, a handler's parameter re-failed, an `Effect<number>` handed to a function value), a write between building and running the effect (`refusedWrite*`, `refusedPush*`: `TSL-E314`, `TSL-E313`), and an Effect whose error or success channel holds a record handed to a function value (`refusedHand*`: `TSL-E309`); read by `packages/front/test/effect-row-handoff.test.ts` | delivered (T-P5-13) |
