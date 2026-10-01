import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.RolePermissions
-- generated from apps/role-permissions.ts — do not edit
structure Record_RNode where
  name : TsLean.JsString
  perms : (List TsLean.JsString)
  inherits : (List TsLeanCorpus.Apps.RolePermissions.Record_RNode)
end TsLeanCorpus.Apps.RolePermissions

namespace TsLeanCorpus.Apps.RolePermissions
-- generated from apps/role-permissions.ts — do not edit
def flattenPermissions {ε : Type} (self : TsLeanCorpus.Apps.RolePermissions.Record_RNode) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let mapM_2 ← TsLean.Array.mapM (fun (r : TsLeanCorpus.Apps.RolePermissions.Record_RNode) => do
        let flattenPermissions_1 ← TsLeanCorpus.Apps.RolePermissions.flattenPermissions r
        pure flattenPermissions_1) self.inherits
    let inherited := (TsLean.Array.flat mapM_2)
    return (self.perms ++ inherited)
partial_fixpoint
def roleNames {ε : Type} (self : TsLeanCorpus.Apps.RolePermissions.Record_RNode) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let mapM_4 ← TsLean.Array.mapM (fun (r : TsLeanCorpus.Apps.RolePermissions.Record_RNode) => do
        let roleNames_3 ← TsLeanCorpus.Apps.RolePermissions.roleNames r
        pure roleNames_3) self.inherits
    let fromParents := (TsLean.Array.flat mapM_4)
    return (fromParents ++ (TsLean.List.ofArray [self.name]))
partial_fixpoint
end TsLeanCorpus.Apps.RolePermissions

namespace TsLeanCorpus.Apps.RolePermissions
-- extern signatures for apps/role-permissions.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.RolePermissions
