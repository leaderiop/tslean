import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
structure Record_RecordDepth where
  depth : (Option TsLean.JsNum)
  deriving Repr, BEq
structure Record_RecordFields where
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_MergedDepthFields where
  depth : (Option TsLean.JsNum)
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
structure Record_Record_tagFieldsMeaningScopeSignerRole where
  _tag : TsLean.JsString
  meaning : TsLean.JsString
  scope : TsLean.JsString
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
def depthKey {ε : Type} (depth : (Option TsLean.JsNum)) : TsLean.JsResult ε Record_RecordDepth :=
  do
    let cond_2 ← if (depth).isNone then do
        pure ({ depth := none } : Record_RecordDepth)
      else do
        let depth_some_1 ← depth.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ({ depth := (some depth_some_1) } : Record_RecordDepth)
    return cond_2
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε Record_RecordFields :=
  do
    let cond_4 ← if (fields).isNone then do
        pure ({ fields := none } : Record_RecordFields)
      else do
        let fields_some_3 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ({ fields := (some fields_some_3) } : Record_RecordFields)
    return cond_4
def hasRelationship {ε : Type} (relation : TsLean.JsString) (options : (Option Record_MergedDepthFields)) : TsLean.JsResult ε Record_Record_tagDepthFieldsRelation :=
  do
    let depthKey_5 ← depthKey (Option.bind options (fun o => o.depth))
    let fieldsKey_6 ← fieldsKey (Option.bind options (fun o => o.fields))
    return (({ _tag := (TsLean.JsString.ofUtf16 "HasRelationship"), relation := relation, depth := depthKey_5.depth, fields := fieldsKey_6.fields } : Record_Record_tagDepthFieldsRelation))
def hasSignature {ε : Type} (meaning : TsLean.JsString) (options : (Option Record_RecordFieldsScopeSignerRole)) : TsLean.JsResult ε Record_Record_tagFieldsMeaningScopeSignerRole :=
  do
    let merge_11 ← if ((Option.bind options (fun o => o.signerRole))).isNone then do
        let fieldsKey_7 ← fieldsKey (Option.bind options (fun o => o.fields))
        pure (({ _tag := (TsLean.JsString.ofUtf16 "HasSignature"), meaning := meaning, scope := (TsLean.Logic.nullish (Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))), signerRole := none, fields := fieldsKey_7.fields } : Record_Record_tagFieldsMeaningScopeSignerRole))
      else do
        let options_some_8 ← options.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let signerRole_some_9 ← options_some_8.signerRole.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let fieldsKey_10 ← fieldsKey (Option.bind options (fun o => o.fields))
        pure (({ _tag := (TsLean.JsString.ofUtf16 "HasSignature"), meaning := meaning, scope := (TsLean.Logic.nullish (Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))), signerRole := (some signerRole_some_9), fields := fieldsKey_10.fields } : Record_Record_tagFieldsMeaningScopeSignerRole))
    return merge_11
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- extern signatures for apps/policy-relationship-signature.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyRelationshipSignature
