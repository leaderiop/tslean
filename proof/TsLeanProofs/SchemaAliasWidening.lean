import TsLean
import TsLeanCorpus.Apps.SchemaAliasWidening

/-!
# SchemaAliasWidening — the ported typing facts (T-P5-04d, T-P6-71)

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
* `RoleName` (a `Schema.String.check(…).pipe(Schema.brand(tag))` chain, whose type is `string & Brand.Brand<…>`) and
  `SubjectId` (`string & Brand.Brand<"SubjectId">`) are their base string (T-P6-71: a brand is TypeScript-only nominal
  typing, and `Schema.isPattern` is a decode-boundary constraint, never a fact about the value). Both aliases are
  type-only: they have no Lean declaration of their own, and every position typed by them is the TSIR `str`, Lean
  `TsLean.JsString`. T-P5-04d recorded `describeRole_format`, `RoleName = String` and `SubjectId = String` BLOCKED on
  the TSL-E108 refusal T-P6-71 lifted.
* `describeRole` is a non-recursive `JsResult ε` program with no external and no callback; its proof is `rfl`.

## Divergences from the legacy facts (`proof/Proof/SchemaAliasWidening.lean`)

* D1 (result monad): `describeRole role subject = s` is stated as `describeRole role subject = pure s`.
* D2 (strings): `JsString` replaces Lean `String`; `++` is `JsString.append` and the literal is `JsString.ofUtf16 "…"`.
* D3 (the brand aliases): the legacy `example : RoleName = String` and `example : SubjectId = String` name Lean
  definitions; the emitted corpus has none (a type-only alias whose target is `str` is erased). The fact they carried,
  that a branded value is the string itself and no distinct opaque type, is stated over `describeRole`'s signature:
  both of its parameters have the type `JsString`, and its result over them is computed by `JsString.append`.
-/

namespace TsLeanProofs.SchemaAliasWidening

open TsLean TsLeanCorpus.Apps.SchemaAliasWidening

/-- The `Combining` enum is carried by `JsString` (legacy `example : Combining = String`, obsolete: subsumed by the
checker typing, which records the member set in the TSIR enum). -/
example : Enum_EnumDenyOverridesFirstApplicablePermitOverrides = JsString := rfl

/-- Legacy `describeRole_format` (T-P6-71, D1/D2): the role description is `subject ++ " has role " ++ role`. -/
theorem describeRole_format {ε : Type} (role subject : JsString) :
    (describeRole role subject : JsResult ε JsString) =
      pure (JsString.append (JsString.append subject (JsString.ofUtf16 " has role ")) role) := rfl

/-- Legacy `example : RoleName = String` and `example : SubjectId = String` (T-P6-71, D3): `describeRole`'s parameters,
typed `RoleName` and `SubjectId` in the source, are both `JsString`, not a distinct type. -/
example {ε : Type} : (@describeRole ε : JsString → JsString → JsResult ε JsString) = describeRole := rfl

end TsLeanProofs.SchemaAliasWidening
