/-!
# SchemaAliasWidening — INV-PILOT-016 (CCR-EL-066, SUB-R-172/173/174)

The first slice of "generic type machinery" (E012, the census's own
"V1-tier" item): two erasure-style widenings that need no real
monomorphization at all — `type Y = typeof X.Type` (qadi's own Effect
`Schema.Literals`/branded-`Schema.String` idiom) and `type Y = string &
Brand.Brand<Tag>` (qadi's own `Brand.nominal` idiom) both widen to `String`.
Both are genuine erasures, not real generics: a brand is TypeScript-only
nominal typing, and `Schema.brand`'s own pattern check (where present) is a
decode-boundary constraint this dialect doesn't model for ANY `String`
field, branded or not.

`describeRole`/its parameters are a SYNTHETIC demo, not byte-faithful to a
specific real qadi function — no single real qadi function isolates just
this widening without also needing capability this round doesn't build
(inline `TypeLiteral` parameter types, `Schema.Struct`/`Schema.Union`
object modeling). The widening mechanism itself is what's proven; the
census (`.reports/pilot/QADI-CENSUS.md`) is the evidence that it unblocks
11 real qadi declarations.
-/

open EL.SchemaAliasWidening

theorem describeRole_format (role subject : String) :
    describeRole role subject = subject ++ " has role " ++ role := rfl

/-- Both widened aliases really are `String` underneath — not a distinct
opaque type that merely LOOKS like one at the call site. -/
example : Combining = String := rfl
example : RoleName = String := rfl
example : SubjectId = String := rfl

#print axioms describeRole_format
