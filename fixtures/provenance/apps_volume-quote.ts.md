# `apps/volume-quote.ts`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/volume-quote.ts` | app | TSL-C3; T-P5-05 (ADR-EL-016, EL-COMP-011 §11; not a qadi port) | the async adapter's corpus example: six `async` exports under sequential semantics (`await` as bind, an awaited `Promise.all` of two async functions that do not await, a rejection caught by `try`, an awaiting loop); no clock, no IDs, no timers. The DRT gate runs them in Node (each call awaited, its rejection captured) against the Lean corpus | planned |
