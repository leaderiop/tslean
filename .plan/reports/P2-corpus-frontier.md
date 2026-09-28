# P2 corpus frontier — why `lake build TsLeanCorpus` is deferred (T-P2-09)

> Recorded 2026-09-28, per VAL-P7 (a standing gap is recorded, not discovered).
> The generation gate (merge-gate 28: `gen-corpus-lean --check`) covers all 47
> apps modules — regeneration is byte-identical. The lake-build gate
> (check-step 75) is deferred until the four failure classes below land.

## Failure classes (each = one translator/facade task for the dispatcher)

1. **Facade functions missing.** The emitter's contracts from T-P2-04 that no
   P1 task has landed yet: `TsLean.Logic.nullish`, `TsLean.Record.update`,
   `TsLean.List.ofArray`, `TsLean.Value.typeofEq/tagEq` predicates, and
   `TsLean.JsString.ofUtf16` (the facade exposes `ofString`). Class owner:
   a P1 facade-completion task.
2. **Undeclared externals.** `libCall` to unmodelled library operations
   (e.g. `es/Array#prototype.find`) emits calls to
   `TsLeanCorpus.External.*`, but the extern declarations are T-P2-07's
   regeneration output, not yet consumed here.
3. **Field projection on opaque-typed params.** When the type mapper refused
   a parameter's type (T-P0-05), the emitted `def` types it `TsLean.TslValue`;
   field projections (`.label`) then fail to compile. Owner: the type-mapper
   lane (emit the record type or refuse the projection with the registered
   E3xx).
4. **`let mut` re-assignment through places** — covered by the T-P2-05
   emission; residual failures here are the same place-update surface
   T-P2-06 threads through loop helpers.

## What IS gated today

- `gen-corpus-lean --check` (merge-gate 28): the committed
  `lean/TsLeanCorpus/**` equals a fresh translation of the TSIR goldens,
  byte-for-byte, across processes (TSL-S6 determinism at the Lean layer).
- `check-lean-axioms TsLeanCorpus` stays clean (no axiom/sorry enters the
  committed corpus even before it compiles).

## Path to green

Land classes 1–3 (three small tasks), then re-enable check-step
75-lake-corpus.mjs (already written; flip `SKIP` to `run`) — the corpus
modules then compile and T-P2-11a…d proof-port begins on real ground.
