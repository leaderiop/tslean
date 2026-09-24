/-!
# SchemaUnionWidening — INV-PILOT-018 (CCR-EL-068, SUB-R-176/177/178)

The third slice of "generic type machinery" (E012): a `Schema.Union` of
`Schema.TaggedStruct` variants — qadi's own `ValueRef` idiom (Matcher.ts).
Unlike CCR-EL-066/067 (scalar/struct WIDENINGS onto shapes this dialect
already had), this is a genuinely NEW ELIR capability: a real discriminated
union / sum type, lowered to a Lean `inductive` (one constructor per
variant). `refText`/`isPathRef` are SYNTHETIC demos — curated if/else-if
reformulations of qadi's own `Match.type<ValueRef>().pipe(Match.tag(…))`
idiom (Explanation.ts's `refText`), not byte-faithful to a specific real
qadi function — the same honest disclosure CCR-EL-066/067's own fixtures
make.
-/

open EL.SchemaUnionWidening

theorem refText_subject (p : String) : refText (subject p) = "subject." ++ p := rfl

theorem refText_subjectId : refText subjectId = "subject.id" := rfl

theorem refText_resource (p : String) : refText (resource p) = "resource." ++ p := rfl

theorem refText_action : refText action = "action" := rfl

/-- General over EVERY `Unknown` payload: `LiteralRef`'s own value never
affects `refText`'s output — the dispatch is purely on `_tag`. -/
theorem refText_literal (v : Unknown) : refText (literal v) = "literal" := rfl

theorem isPathRef_subject (p : String) : isPathRef (subject p) = true := rfl

theorem isPathRef_resource (p : String) : isPathRef (resource p) = true := rfl

theorem isPathRef_subjectId : isPathRef subjectId = false := rfl

theorem isPathRef_action : isPathRef action = false := rfl

#print axioms refText_subject
#print axioms refText_literal
#print axioms isPathRef_subject
#print axioms isPathRef_subjectId
