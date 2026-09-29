import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
/-- `RecordActionResource`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordActionResource := TsLeanCorpus.Shapes.Shape_action_resource_43287537
/-- `RecordAllowedKey`: the canonical shape `Shape_allowed_key_ace7e277` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordAllowedKey := TsLeanCorpus.Shapes.Shape_allowed_key_ace7e277
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
/-- `Grant`: the canonical shape `Shape_allowed_key_ace7e277` (structural identity, T-P2-09-F4). -/
abbrev Record_Grant := TsLeanCorpus.Shapes.Shape_allowed_key_ace7e277
end TsLeanCorpus.Apps.PermissionKey

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
def permissionKey {ε : Type} (p : Record_RecordActionResource) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.JsString.append (TsLean.JsString.append p.resource (TsLean.JsString.ofUtf16 ":")) p.action)
def grantOf {ε : Type} (p : Record_RecordActionResource) (allowed : Bool) : TsLean.JsResult ε Record_RecordAllowedKey :=
  do
    let permissionKey_1 ← permissionKey p
    return ({ key := permissionKey_1, allowed := allowed } : Record_RecordAllowedKey)
end TsLeanCorpus.Apps.PermissionKey

namespace TsLeanCorpus.Apps.PermissionKey
-- extern signatures for apps/permission-key.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionKey
