import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
structure Record_RecordActionResource where
  resource : TsLean.JsString
  action : TsLean.JsString
  deriving Repr, BEq
structure Record_RecordAllowedKey where
  key : TsLean.JsString
  allowed : Bool
  deriving Repr, BEq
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
