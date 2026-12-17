import TsLean
import TsLeanCorpus.Apps.SchemaAliasWidening

/-!
# SchemaAliasWidening — the ported typing facts (T-P5-04d)

Legacy module `proof/Proof/SchemaAliasWidening.lean` (INV-PILOT-016, CCR-EL-066, SUB-R-172/173/174;
fixtures/apps/schema-alias-widening.ts). It held one theorem (`describeRole_format`) and three `example`s stating that
the widened aliases `Combining`, `RoleName`, `SubjectId` are `String`.

## What is emitted (read first)

* `type Combining = typeof Combining.Type` over `Schema.Literals(["FirstApplicable", "DenyOverrides",
  "PermitOverrides"])` is the TSIR `enum` `EnumDenyOverridesFirstApplicablePermitOverrides` with exactly those three
  members (`fixtures/golden/tsir/apps__schema-alias-widening.tsir.json`, `types[0]`), whose Lean carrier is
  `TsLean.JsString`. The checker gives the type, and it is stronger than the legacy widening to `String`: the member
  set is recorded. The legacy `Combining = String` is therefore obsolete (subsumed by checker typing); the `example`
  below only pins the carrier.
* `RoleName` and `SubjectId` (`string & Brand.Brand<…>` and a `Schema.brand` chain) are refused TSL-E108 (an
  intersection with a non-object member), and so is `describeRole`, whose parameters have those types. The legacy
  `describeRole_format`, `RoleName = String` and `SubjectId = String` are BLOCKED on that refusal; see the report
  `.plan/reports/P5-proof-port/T-P5-04d.md`. Nothing is stated about them here: a refused declaration is not faked.

This module states no theorem; it exists so the carrier fact is checked by `lake build TsLeanProofs`.
-/

namespace TsLeanProofs.SchemaAliasWidening

open TsLean TsLeanCorpus.Apps.SchemaAliasWidening

/-- The `Combining` enum is carried by `JsString` (legacy `example : Combining = String`, obsolete: subsumed by the
checker typing, which records the member set in the TSIR enum). -/
example : Enum_EnumDenyOverridesFirstApplicablePermitOverrides = JsString := rfl

end TsLeanProofs.SchemaAliasWidening
