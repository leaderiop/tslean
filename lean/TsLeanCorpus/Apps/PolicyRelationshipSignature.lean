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

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec
  -- codecs of apps/policy-relationship-signature.ts's records and unions (T-VAL-05) — do not edit
  /-- `FieldOptions` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_FieldOptions (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `FieldOptions`: declared fields only, required fields present. -/
  def dec_Record_FieldOptions (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions)
  /-- `RelationshipPolicy` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RelationshipPolicy (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("relation", TsLean.Oracle.encStr x.relation)] ++ TsLean.Oracle.optEnc "depth" TsLean.Oracle.encNum x.depth ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `RelationshipPolicy`: declared fields only, required fields present. -/
  def dec_Record_RelationshipPolicy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy := do
    let fields ← TsLean.Oracle.recFields ["_tag", "relation", "depth", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "relation" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "depth" TsLean.Oracle.decNum
    let f3 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, relation := f1, depth := f2, fields := f3 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy)
  /-- `DepthOption` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_DepthOption (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "depth" TsLean.Oracle.encNum x.depth)
  /-- `{rec}` → `DepthOption`: declared fields only, required fields present. -/
  def dec_Record_DepthOption (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption := do
    let fields ← TsLean.Oracle.recFields ["depth"] v
    let f0 ← TsLean.Oracle.optField fields "depth" TsLean.Oracle.decNum
    pure ({ depth := f0 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption)
  /-- `SignatureOptions` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SignatureOptions (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignatureOptions) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "scope" TsLean.Oracle.encStr x.scope ++ TsLean.Oracle.optEnc "signerRole" TsLean.Oracle.encStr x.signerRole ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `SignatureOptions`: declared fields only, required fields present. -/
  def dec_Record_SignatureOptions (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignatureOptions := do
    let fields ← TsLean.Oracle.recFields ["scope", "signerRole", "fields"] v
    let f0 ← TsLean.Oracle.optField fields "scope" (TsLean.Oracle.decEnum ["Any", "Resource"])
    let f1 ← TsLean.Oracle.optField fields "signerRole" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ scope := f0, signerRole := f1, fields := f2 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignatureOptions)
  /-- `SignaturePolicy` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SignaturePolicy (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignaturePolicy) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("meaning", TsLean.Oracle.encStr x.meaning)] ++ [("scope", TsLean.Oracle.encStr x.scope)] ++ TsLean.Oracle.optEnc "signerRole" TsLean.Oracle.encStr x.signerRole ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `SignaturePolicy`: declared fields only, required fields present. -/
  def dec_Record_SignaturePolicy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignaturePolicy := do
    let fields ← TsLean.Oracle.recFields ["_tag", "meaning", "scope", "signerRole", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "meaning" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "scope" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.optField fields "signerRole" TsLean.Oracle.decStr
    let f4 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, meaning := f1, scope := f2, signerRole := f3, fields := f4 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignaturePolicy)
  /-- `Record` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record (_x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record`: declared fields only, required fields present. -/
  def dec_Record_Record (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record)
  /-- `CustomPolicy` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_CustomPolicy (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("name", TsLean.Oracle.encStr x.name)] ++ TsLean.Oracle.optEnc "params" TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec.enc_Record_Record x.params ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `CustomPolicy`: declared fields only, required fields present. -/
  def dec_Record_CustomPolicy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy := do
    let fields ← TsLean.Oracle.recFields ["_tag", "name", "params", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "params" TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec.dec_Record_Record
    let f3 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, name := f1, params := f2, fields := f3 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy)
  /-- `RecordDepth` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordDepth (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepth) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("depth", TsLean.Oracle.encNum x.depth)])
  /-- `{rec}` → `RecordDepth`: declared fields only, required fields present. -/
  def dec_Record_RecordDepth (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepth := do
    let fields ← TsLean.Oracle.recFields ["depth"] v
    let f0 ← TsLean.Oracle.reqField fields "depth" TsLean.Oracle.decNum
    pure ({ depth := f0 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepth)
  /-- `RecordFields` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordFields (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFields) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("fields", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)])
  /-- `{rec}` → `RecordFields`: declared fields only, required fields present. -/
  def dec_Record_RecordFields (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFields := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.reqField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFields)
  /-- `MergedDepthFields` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MergedDepthFields (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFields) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "depth" TsLean.Oracle.encNum x.depth ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `MergedDepthFields`: declared fields only, required fields present. -/
  def dec_Record_MergedDepthFields (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFields := do
    let fields ← TsLean.Oracle.recFields ["depth", "fields"] v
    let f0 ← TsLean.Oracle.optField fields "depth" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ depth := f0, fields := f1 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFields)
  /-- `Record_tagFieldsMeaningScopeSignerRole` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagFieldsMeaningScopeSignerRole (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRole) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields ++ [("_tag", TsLean.Oracle.encStr x._tag)] ++ [("meaning", TsLean.Oracle.encStr x.meaning)] ++ [("scope", TsLean.Oracle.encStr x.scope)] ++ TsLean.Oracle.optEnc "signerRole" TsLean.Oracle.encStr x.signerRole)
  /-- `{rec}` → `Record_tagFieldsMeaningScopeSignerRole`: declared fields only, required fields present. -/
  def dec_Record_Record_tagFieldsMeaningScopeSignerRole (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRole := do
    let fields ← TsLean.Oracle.recFields ["fields", "_tag", "meaning", "scope", "signerRole"] v
    let f0 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    let f1 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "meaning" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.reqField fields "scope" (TsLean.Oracle.decEnum ["Any", "Resource"])
    let f4 ← TsLean.Oracle.optField fields "signerRole" TsLean.Oracle.decStr
    pure ({ fields := f0, _tag := f1, meaning := f2, scope := f3, signerRole := f4 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRole)
end TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec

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
