import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
end TsLeanCorpus.Apps.PermissionKey

namespace TsLeanCorpus.Apps.PermissionKey
-- generated from apps/permission-key.ts — do not edit
def permissionKey (p : TsLean.Value) : JsResult Empty TsLean.JsString :=
  do
    return ((«TsLean.JsString.ofUtf16» p.resource ++ «TsLean.JsString.ofUtf16» «TsLean.JsString.ofUtf16» ":") ++ «TsLean.JsString.ofUtf16» p.action)
end TsLeanCorpus.Apps.PermissionKey

namespace TsLeanCorpus.Apps.PermissionKey
-- extern signatures for apps/permission-key.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionKey
