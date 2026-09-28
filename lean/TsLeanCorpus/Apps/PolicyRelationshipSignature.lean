import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
/-- `RecordDepth`: the canonical shape `Shape_depth_ef348f30` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordDepth := TsLeanCorpus.Shapes.Shape_depth_ef348f30
/-- `RecordFields`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `MergedDepthFields`: the canonical shape `Shape_depth_fields_69d3beff` (structural identity, T-P2-09-F4). -/
abbrev Record_MergedDepthFields := TsLeanCorpus.Shapes.Shape_depth_fields_69d3beff
/-- `Record_tagDepthFieldsRelation`: the canonical shape `Shape_tag_depth_fields_relation_e72ae5d1` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagDepthFieldsRelation := TsLeanCorpus.Shapes.Shape_tag_depth_fields_relation_e72ae5d1
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
/-- `RecordFieldsScopeSignerRole`: the canonical shape `Shape_fields_scope_signerRole_298257f8` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFieldsScopeSignerRole := TsLeanCorpus.Shapes.Shape_fields_scope_signerRole_298257f8
/-- `Record_tagFieldsMeaningScopeSignerRole`: the canonical shape `Shape_tag_fields_meaning_scope_signerRole_53809835` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagFieldsMeaningScopeSignerRole := TsLeanCorpus.Shapes.Shape_tag_fields_meaning_scope_signerRole_53809835
/-- `EnumApprovedAuthoredWitnessed`: a union of string literals (approved | authored | witnessed). -/
abbrev Enum_EnumApprovedAuthoredWitnessed := TsLean.JsString
/-- `FieldOptions`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_FieldOptions := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `RelationshipPolicy`: the canonical shape `Shape_tag_depth_fields_relation_e72ae5d1` (structural identity, T-P2-09-F4). -/
abbrev Record_RelationshipPolicy := TsLeanCorpus.Shapes.Shape_tag_depth_fields_relation_e72ae5d1
/-- `DepthOption`: the canonical shape `Shape_depth_ef348f30` (structural identity, T-P2-09-F4). -/
abbrev Record_DepthOption := TsLeanCorpus.Shapes.Shape_depth_ef348f30
/-- `SignatureOptions`: the canonical shape `Shape_fields_scope_signerRole_298257f8` (structural identity, T-P2-09-F4). -/
abbrev Record_SignatureOptions := TsLeanCorpus.Shapes.Shape_fields_scope_signerRole_298257f8
/-- `SignaturePolicy`: the canonical shape `Shape_tag_fields_meaning_scope_signerRole_53809835` (structural identity, T-P2-09-F4). -/
abbrev Record_SignaturePolicy := TsLeanCorpus.Shapes.Shape_tag_fields_meaning_scope_signerRole_53809835
/-- `Record`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Record := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `CustomPolicy`: the canonical shape `Shape_tag_fields_name_params_8b0f1e6f` (structural identity, T-P2-09-F4). -/
abbrev Record_CustomPolicy := TsLeanCorpus.Shapes.Shape_tag_fields_name_params_8b0f1e6f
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
