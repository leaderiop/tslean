/-!
# RecordUnknownWidening — INV-PILOT-024 (CCR-EL-076, SUB-R-184)

A fourth slice of "generic type machinery" (E012): `Readonly<T>`/
`Record<string, unknown>` type widening, qadi's own `Resource.ts`/
`Obligation.ts`/`AuthSubject.ts` idiom. `Readonly<T>` is TypeScript-only
immutability — no runtime meaning, erases to `T`'s own resolved type.
`Record<string, unknown>` maps to the SAME CCR-EL-061 opaque `Unknown`
axiom `Schema.Record(Schema.String, Schema.Unknown)` already maps to — the
plain-TypeScript spelling of the identical "open bag" shape. Composes:
`Readonly<Record<string, unknown>>` unwraps through `Readonly` first, then
resolves `Record` — `Resource` (a top-level alias target) fully dealiases
to `Unknown`.

`stamp`/`resourceIdentity` are SYNTHETIC demos (curated out real qadi's
`obligation`'s default-valued `attributes` param, a separate, still-unbuilt
shape), not byte-faithful to a specific real qadi function — the same
honest disclosure CCR-EL-066/067/068's own fixtures make. Nothing here is
recursive, so every proof is plain `rfl`.
-/

open EL.RecordUnknownWidening

theorem resourceIdentity_id (self : Resource) : resourceIdentity self = self := rfl

theorem stamp_id (id : String) (attributes : Unknown) : (stamp id attributes).id = id := rfl

theorem stamp_attributes (id : String) (attributes : Unknown) :
    (stamp id attributes).attributes = attributes := rfl

theorem stamp_concrete_id : (stamp "s1" Unknown.witness).id = "s1" := rfl
