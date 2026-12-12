import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PermissionSupport
-- generated from apps/permission-support.ts — do not edit
/-- `RecordActionResource-de241a875725`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordActionResourceᵤ002Dde241a875725 := TsLeanCorpus.Shapes.Shape_action_resource_43287537
end TsLeanCorpus.Apps.PermissionSupport

namespace TsLeanCorpus.Apps.PermissionSupport.Codec
  -- codecs of apps/permission-support.ts's records and unions (T-VAL-05) — do not edit
  /-- `RecordActionResource-de241a875725` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordActionResourceᵤ002Dde241a875725 (x : TsLeanCorpus.Apps.PermissionSupport.Record_RecordActionResourceᵤ002Dde241a875725) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("resource", TsLean.Oracle.encStr x.resource)] ++ [("action", TsLean.Oracle.encStr x.action)])
  /-- `{rec}` → `RecordActionResource-de241a875725`: declared fields only, required fields present. -/
  def dec_Record_RecordActionResourceᵤ002Dde241a875725 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionSupport.Record_RecordActionResourceᵤ002Dde241a875725 := do
    let fields ← TsLean.Oracle.recFields ["resource", "action"] v
    let f0 ← TsLean.Oracle.reqField fields "resource" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "action" TsLean.Oracle.decStr
    pure ({ resource := f0, action := f1 } : TsLeanCorpus.Apps.PermissionSupport.Record_RecordActionResourceᵤ002Dde241a875725)
end TsLeanCorpus.Apps.PermissionSupport.Codec

namespace TsLeanCorpus.Apps.PermissionSupport
-- generated from apps/permission-support.ts — do not edit
def permissionKey__str_str {ε : Type} (self : TsLeanCorpus.Apps.PermissionSupport.Record_RecordActionResourceᵤ002Dde241a875725) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.JsString.append (TsLean.JsString.append self.resource (TsLean.JsString.ofUtf16 ":")) self.action)
end TsLeanCorpus.Apps.PermissionSupport

namespace TsLeanCorpus.Apps.PermissionSupport
-- extern signatures for apps/permission-support.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionSupport
