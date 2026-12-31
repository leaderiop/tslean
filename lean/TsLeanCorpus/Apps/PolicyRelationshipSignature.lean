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
/-- `CustomPolicy`: the canonical shape `Shape_tag_fields_name_params_7af434e0` (structural identity, T-P2-09-F4). -/
abbrev Record_CustomPolicy := TsLeanCorpus.Shapes.Shape_tag_fields_name_params_7af434e0
/-- `RecordDepth-ecd88799b936`: the canonical shape `Shape_depth_839b7232` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordDepthᵤ002Decd88799b936 := TsLeanCorpus.Shapes.Shape_depth_839b7232
/-- `RecordFields-f15a707a244b`: the canonical shape `Shape_fields_9e3e1efa` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFieldsᵤ002Df15a707a244b := TsLeanCorpus.Shapes.Shape_fields_9e3e1efa
/-- `MergedDepthFields-49419af40a50`: the canonical shape `Shape_depth_fields_69d3beff` (structural identity, T-P2-09-F4). -/
abbrev Record_MergedDepthFieldsᵤ002D49419af40a50 := TsLeanCorpus.Shapes.Shape_depth_fields_69d3beff
/-- `Record_tagFieldsMeaningScopeSignerRole-cc054b5f2128`: the canonical shape `Shape_tag_fields_meaning_scope_signerRole_53809835` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128 := TsLeanCorpus.Shapes.Shape_tag_fields_meaning_scope_signerRole_53809835
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `Record_tagFieldsNameParams-e5d856c31d4d`: the canonical shape `Shape_tag_fields_name_params_254a5ba4` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagFieldsNameParamsᵤ002De5d856c31d4d := TsLeanCorpus.Shapes.Shape_tag_fields_name_params_254a5ba4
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
  /-- `CustomPolicy` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_CustomPolicy (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("name", TsLean.Oracle.encStr x.name)] ++ TsLean.Oracle.optEnc "params" TsLean.Oracle.encUnknown x.params ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `CustomPolicy`: declared fields only, required fields present. -/
  def dec_Record_CustomPolicy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy := do
    let fields ← TsLean.Oracle.recFields ["_tag", "name", "params", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "params" TsLean.Oracle.decUnknown
    let f3 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, name := f1, params := f2, fields := f3 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy)
  /-- `RecordDepth-ecd88799b936` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordDepthᵤ002Decd88799b936 (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepthᵤ002Decd88799b936) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("depth", TsLean.Oracle.encNum x.depth)])
  /-- `{rec}` → `RecordDepth-ecd88799b936`: declared fields only, required fields present. -/
  def dec_Record_RecordDepthᵤ002Decd88799b936 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepthᵤ002Decd88799b936 := do
    let fields ← TsLean.Oracle.recFields ["depth"] v
    let f0 ← TsLean.Oracle.reqField fields "depth" TsLean.Oracle.decNum
    pure ({ depth := f0 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepthᵤ002Decd88799b936)
  /-- `RecordFields-f15a707a244b` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordFieldsᵤ002Df15a707a244b (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFieldsᵤ002Df15a707a244b) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("fields", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)])
  /-- `{rec}` → `RecordFields-f15a707a244b`: declared fields only, required fields present. -/
  def dec_Record_RecordFieldsᵤ002Df15a707a244b (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFieldsᵤ002Df15a707a244b := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.reqField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFieldsᵤ002Df15a707a244b)
  /-- `MergedDepthFields-49419af40a50` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MergedDepthFieldsᵤ002D49419af40a50 (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFieldsᵤ002D49419af40a50) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "depth" TsLean.Oracle.encNum x.depth ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `MergedDepthFields-49419af40a50`: declared fields only, required fields present. -/
  def dec_Record_MergedDepthFieldsᵤ002D49419af40a50 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFieldsᵤ002D49419af40a50 := do
    let fields ← TsLean.Oracle.recFields ["depth", "fields"] v
    let f0 ← TsLean.Oracle.optField fields "depth" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ depth := f0, fields := f1 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFieldsᵤ002D49419af40a50)
  /-- `Record_tagFieldsMeaningScopeSignerRole-cc054b5f2128` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128 (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("meaning", TsLean.Oracle.encStr x.meaning)] ++ [("scope", TsLean.Oracle.encStr x.scope)] ++ TsLean.Oracle.optEnc "signerRole" TsLean.Oracle.encStr x.signerRole ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `Record_tagFieldsMeaningScopeSignerRole-cc054b5f2128`: declared fields only, required fields present. -/
  def dec_Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128 := do
    let fields ← TsLean.Oracle.recFields ["_tag", "meaning", "scope", "signerRole", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "meaning" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "scope" (TsLean.Oracle.decEnum ["Any", "Resource"])
    let f3 ← TsLean.Oracle.optField fields "signerRole" TsLean.Oracle.decStr
    let f4 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, meaning := f1, scope := f2, signerRole := f3, fields := f4 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128)
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Recordᵤ002D2d9b305be449)
  /-- `Record_tagFieldsNameParams-e5d856c31d4d` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagFieldsNameParamsᵤ002De5d856c31d4d (x : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsNameParamsᵤ002De5d856c31d4d) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("name", TsLean.Oracle.encStr x.name)] ++ (match x.params with | TsLean.Nilable.undef => [] | given => [("params", (TsLean.Oracle.encNilable TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec.enc_Record_Recordᵤ002D2d9b305be449) given)]) ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `Record_tagFieldsNameParams-e5d856c31d4d`: declared fields only, required fields present. -/
  def dec_Record_Record_tagFieldsNameParamsᵤ002De5d856c31d4d (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsNameParamsᵤ002De5d856c31d4d := do
    let fields ← TsLean.Oracle.recFields ["_tag", "name", "params", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
    let f2 ← (fun o => _root_.Option.getD o TsLean.Nilable.undef) <$> TsLean.Oracle.optField fields "params" (TsLean.Oracle.decNilable TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec.dec_Record_Recordᵤ002D2d9b305be449)
    let f3 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, name := f1, params := f2, fields := f3 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsNameParamsᵤ002De5d856c31d4d)
end TsLeanCorpus.Apps.PolicyRelationshipSignature.Codec

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
def depthKey {ε : Type} (depth : (Option TsLean.JsNum)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption :=
  do
    let cond_2 ← if (depth).isNone then do
        pure ({ depth := none } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption)
      else do
        let depth_some_1 ← depth.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ depth := depth_some_1 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordDepthᵤ002Decd88799b936); ({ depth := (some x.depth) } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_DepthOption))
    return cond_2
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions :=
  do
    let cond_4 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions)
      else do
        let fields_some_3 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ fields := fields_some_3 } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RecordFieldsᵤ002Df15a707a244b); ({ fields := (some x.fields) } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions))
    return cond_4
def hasCustom {ε : Type} (name : TsLean.JsString) (params : TsLean.Unknown) (options : (Option TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_FieldOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy :=
  do
    let merge_7 ← if (TsLean.Unknown.isUndef params) then do
        let fieldsKey_5 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
        pure (({ _tag := (TsLean.JsString.ofUtf16 "HasCustom"), name := name, params := none, fields := fieldsKey_5.fields } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy))
      else do
        let fieldsKey_6 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
        pure (({ _tag := (TsLean.JsString.ofUtf16 "HasCustom"), name := name, params := (some params), fields := fieldsKey_6.fields } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_CustomPolicy))
    return merge_7
def hasRelationship {ε : Type} (relation : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_MergedDepthFieldsᵤ002D49419af40a50)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy :=
  do
    let depthKey_8 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.depthKey (_root_.Option.bind options (fun o => o.depth))
    let fieldsKey_9 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
    return (({ _tag := (TsLean.JsString.ofUtf16 "HasRelationship"), relation := relation, depth := depthKey_8.depth, fields := fieldsKey_9.fields } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_RelationshipPolicy))
def hasSignature {ε : Type} (meaning : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignatureOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_SignaturePolicy :=
  do
    let merge_14 ← if ((_root_.Option.bind options (fun o => o.signerRole))).isNone then do
        let fieldsKey_10 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
        pure (({ _tag := (TsLean.JsString.ofUtf16 "HasSignature"), meaning := meaning, scope := (TsLean.Logic.nullish (_root_.Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))), signerRole := none, fields := fieldsKey_10.fields } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128))
      else do
        let options_some_11 ← options.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let signerRole_some_12 ← options_some_11.signerRole.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let fieldsKey_13 ← TsLeanCorpus.Apps.PolicyRelationshipSignature.fieldsKey (_root_.Option.bind options (fun o => o.fields))
        pure (({ _tag := (TsLean.JsString.ofUtf16 "HasSignature"), meaning := meaning, scope := (TsLean.Logic.nullish (_root_.Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))), signerRole := (some signerRole_some_12), fields := fieldsKey_13.fields } : TsLeanCorpus.Apps.PolicyRelationshipSignature.Record_Record_tagFieldsMeaningScopeSignerRoleᵤ002Dcc054b5f2128))
    return merge_14
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- extern signatures for apps/policy-relationship-signature.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyRelationshipSignature
