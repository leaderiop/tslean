/-!
# VoidAndReturnRecord — INV-PILOT-027 (CCR-EL-079, SUB-R-187/188)

Two return-position gaps:

- `void` maps to Lean's own prelude `Unit` — qadi's own `DecisionSink.ts`/
  `DecisionCache.ts` fire-and-forget svc-0 op idiom. `Sink` is a PLAIN
  (non-service) interface with a function-typed field, deliberately: it
  exercises a real, pre-existing `emitLean.ts` bug this round also found
  and fixed (`emitType`'s own `"fn"` case referenced an undefined `e`
  instead of `t` — unreachable before, since every prior function-typed
  field was always on a SERVICE Shape interface routed through a separate
  emitter). `sink_inhabited` below is the proof this genuinely compiles
  and is constructible, not just that the extraction succeeds.

- A `{ …fields }` RETURN type (`fieldsKey`) — the return-position sibling
  of CCR-EL-077's inline object-literal PARAMETER type, qadi's own
  `fieldsKey`/`depthKey` idiom (Policy.ts). Synthesizes an anonymous
  interface (`FieldsKeyResult`), the SAME synthesis a parameter's own
  inline type already gets.

Nothing here is recursive, so every proof is plain `rfl` or a trivial
inhabitation witness.
-/

open EL.VoidAndReturnRecord

theorem sink_inhabited : Nonempty Sink := ⟨{ record := fun _ => () }⟩

theorem fieldsKey_none : fieldsKey none = FieldsKeyResult.mk none := rfl

theorem fieldsKey_some (xs : List String) :
    fieldsKey (some xs) = FieldsKeyResult.mk (some xs) := rfl

theorem fieldsKey_some_reads_back (xs : List String) :
    (fieldsKey (some xs)).fields = some xs := rfl
