import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Apps.VoidAndReturnRecord

open TsLean

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
structure Record_MergedDepthFields where
  depth : (Option TsLean.JsNum)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_RecordDepth where
  depth : (Option TsLean.JsNum)
  deriving Repr, BEq
structure Record_RecordFields where
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_Record_tagDepthFieldsRelation where
  _tag : TsLean.JsString
  relation : TsLean.JsString
  depth : (Option TsLean.JsNum)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
structure Record_RecordFieldsScopeSignerRole where
  scope : (Option Enum_EnumAnyResource)
  signerRole : (Option TsLean.JsString)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
/-- `EnumApprovedAuthoredWitnessed`: a union of string literals (approved | authored | witnessed). -/
abbrev Enum_EnumApprovedAuthoredWitnessed := TsLean.JsString
structure Record_FieldOptions where
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_RelationshipPolicy where
  _tag : TsLean.JsString
  relation : TsLean.JsString
  depth : (Option TsLean.JsNum)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_DepthOption where
  depth : (Option TsLean.JsNum)
  deriving Repr, BEq
structure Record_SignatureOptions where
  scope : (Option Enum_EnumAnyResource)
  signerRole : (Option TsLean.JsString)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_SignaturePolicy where
  _tag : TsLean.JsString
  meaning : TsLean.JsString
  scope : TsLean.JsString
  signerRole : (Option TsLean.JsString)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_Record where
  unit : Unit := ()
  deriving Repr, BEq
structure Record_CustomPolicy where
  _tag : TsLean.JsString
  name : TsLean.JsString
  params : (Option Record_Record)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
def hasRelationship {ε : Type} (relation : TsLean.JsString) (options : (Option Record_MergedDepthFields)) : TsLean.JsResult ε Record_Record_tagDepthFieldsRelation :=
  do
    let fieldsKey_1 ← TsLeanCorpus.Apps.VoidAndReturnRecord.fieldsKey (Option.bind (fun o => o.fields) options)
    return ({ fieldsKey_1 with _tag := (TsLean.JsString.ofUtf16 "HasRelationship") } : Record_Record_tagDepthFieldsRelation)
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- extern signatures for apps/policy-relationship-signature.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyRelationshipSignature
