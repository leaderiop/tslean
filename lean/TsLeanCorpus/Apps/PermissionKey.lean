import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
/-- `Grant`: the canonical shape `Shape_allowed_key_ace7e277` (structural identity, T-P2-09-F4). -/
abbrev Record_Grant := TsLeanCorpus.Shapes.Shape_allowed_key_ace7e277
end TsLeanCorpus.Apps.PermissionKey

namespace TsLeanCorpus.Apps.PermissionKey.Codec
  -- codecs of apps/permission-key.ts's records and unions (T-VAL-05) — do not edit
  /-- `Permission` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Permission (x : TsLeanCorpus.Apps.PermissionKey.Record_Permission) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("resource", TsLean.Oracle.encStr x.resource)] ++ [("action", TsLean.Oracle.encStr x.action)])
  /-- `{rec}` → `Permission`: declared fields only, required fields present. -/
  def dec_Record_Permission (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionKey.Record_Permission := do
    let fields ← TsLean.Oracle.recFields ["resource", "action"] v
    let f0 ← TsLean.Oracle.reqField fields "resource" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "action" TsLean.Oracle.decStr
    pure ({ resource := f0, action := f1 } : TsLeanCorpus.Apps.PermissionKey.Record_Permission)
  /-- `Grant` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Grant (x : TsLeanCorpus.Apps.PermissionKey.Record_Grant) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("key", TsLean.Oracle.encStr x.key)] ++ [("allowed", TsLean.Oracle.encBool x.allowed)])
  /-- `{rec}` → `Grant`: declared fields only, required fields present. -/
  def dec_Record_Grant (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionKey.Record_Grant := do
    let fields ← TsLean.Oracle.recFields ["key", "allowed"] v
    let f0 ← TsLean.Oracle.reqField fields "key" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "allowed" TsLean.Oracle.decBool
    pure ({ key := f0, allowed := f1 } : TsLeanCorpus.Apps.PermissionKey.Record_Grant)
end TsLeanCorpus.Apps.PermissionKey.Codec

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
def permissionKey {ε : Type} (p : TsLeanCorpus.Apps.PermissionKey.Record_Permission) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.JsString.append (TsLean.JsString.append p.resource (TsLean.JsString.ofUtf16 ":")) p.action)
def grantOf {ε : Type} (p : TsLeanCorpus.Apps.PermissionKey.Record_Permission) (allowed : Bool) : TsLean.JsResult ε TsLeanCorpus.Apps.PermissionKey.Record_Grant :=
  do
    let permissionKey_1 ← TsLeanCorpus.Apps.PermissionKey.permissionKey p
    return ({ key := permissionKey_1, allowed := allowed } : TsLeanCorpus.Apps.PermissionKey.Record_Grant)
end TsLeanCorpus.Apps.PermissionKey

namespace TsLeanCorpus.Apps.PermissionKey
-- extern signatures for apps/permission-key.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionKey
