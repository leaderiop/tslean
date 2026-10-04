import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
/-- `EnumApprovedAuthoredWitnessed`: a union of string literals (approved | authored | witnessed). -/
abbrev Enum_EnumApprovedAuthoredWitnessed := TsLean.JsString
/-- `FieldOptions`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_FieldOptions := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `RelationshipPolicy`: the canonical shape `Shape_tag_depth_fields_relation_e72ae5d1` (structural identity, T-P2-09-F4). -/
abbrev Record_RelationshipPolicy := TsLeanCorpus.Shapes.Shape_tag_depth_fields_relation_e72ae5d1
/-- `DepthOption`: the canonical shape `Shape_depth_ef348f30` (structural identity, T-P2-09-F4). -/
abbrev Record_DepthOption := TsLeanCorpus.Shapes.Shape_depth_ef348f30
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
/-- `SignatureOptions`: the canonical shape `Shape_fields_scope_signerRole_298257f8` (structural identity, T-P2-09-F4). -/
abbrev Record_SignatureOptions := TsLeanCorpus.Shapes.Shape_fields_scope_signerRole_298257f8
/-- `SignaturePolicy`: the canonical shape `Shape_tag_fields_meaning_scope_signerRole_53809835` (structural identity, T-P2-09-F4). -/
abbrev Record_SignaturePolicy := TsLeanCorpus.Shapes.Shape_tag_fields_meaning_scope_signerRole_53809835
/-- `Record`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Record := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `CustomPolicy`: the canonical shape `Shape_tag_fields_name_params_8b0f1e6f` (structural identity, T-P2-09-F4). -/
abbrev Record_CustomPolicy := TsLeanCorpus.Shapes.Shape_tag_fields_name_params_8b0f1e6f
/-- `RecordDepth`: the canonical shape `Shape_depth_839b7232` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordDepth := TsLeanCorpus.Shapes.Shape_depth_839b7232
/-- `RecordFields`: the canonical shape `Shape_fields_9e3e1efa` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_9e3e1efa
/-- `MergedDepthFields`: the canonical shape `Shape_depth_fields_69d3beff` (structural identity, T-P2-09-F4). -/
abbrev Record_MergedDepthFields := TsLeanCorpus.Shapes.Shape_depth_fields_69d3beff
/-- `Record_tagFieldsMeaningScopeSignerRole`: the canonical shape `Shape_tag_fields_meaning_scope_signerRole_53809835` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagFieldsMeaningScopeSignerRole := TsLeanCorpus.Shapes.Shape_tag_fields_meaning_scope_signerRole_53809835
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
def depthKey {ε : Type} (depth : (Option TsLean.JsNum)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption :=
  do
    let cond_2 ← if (depth).isNone then do
        pure ({ depth := none } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption)
      else do
        let depth_some_1 ← depth.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ depth := depth_some_1 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepth); ({ depth := (some x.depth) } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption))
    return cond_2
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions :=
  do
    let cond_4 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions)
      else do
        let fields_some_3 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ fields := fields_some_3 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFields); ({ fields := (some x.fields) } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions))
    return cond_4
def hasRelationship {ε : Type} (relation : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFields)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy :=
  do
    let depthKey_5 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.depthKey (_root_.Option.bind options (fun o => o.depth))
    let fieldsKey_6 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
    return (({ _tag := (TsLean.JsString.ofUtf16 "HasRelationship"), relation := relation, depth := depthKey_5.depth, fields := fieldsKey_6.fields } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy))
def hasSignature {ε : Type} (meaning : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignatureOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignaturePolicy :=
  do
    let merge_11 ← if ((_root_.Option.bind options (fun o => o.signerRole))).isNone then do
        let fieldsKey_7 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
        pure (({ fields := fieldsKey_7.fields, _tag := (TsLean.JsString.ofUtf16 "HasSignature"), meaning := meaning, scope := (TsLean.Logic.nullish (_root_.Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))), signerRole := none } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRole))
      else do
        let options_some_8 ← options.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let signerRole_some_9 ← options_some_8.signerRole.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let fieldsKey_10 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
        pure (({ fields := fieldsKey_10.fields, _tag := (TsLean.JsString.ofUtf16 "HasSignature"), meaning := meaning, scope := (TsLean.Logic.nullish (_root_.Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))), signerRole := (some signerRole_some_9) } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRole))
    return merge_11
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- extern signatures for apps/policy-relationship-signature.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyRelationshipSignature
