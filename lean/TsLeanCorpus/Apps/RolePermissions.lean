import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.RolePermissions
-- generated from apps/role-permissions.ts — do not edit
/-- `RNode`: the canonical shape `Shape_inherits_name_perms_86646bc0` (structural identity, T-P2-09-F4). -/
abbrev Record_RNode := TsLeanCorpus.Shapes.Shape_inherits_name_perms_86646bc0
end TsLeanCorpus.Apps.RolePermissions

namespace TsLeanCorpus.Apps.RolePermissions.Codec
  -- codecs of apps/role-permissions.ts's records and unions (T-VAL-05) — do not edit
  mutual
    /-- `RNode` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_RNode (x : TsLeanCorpus.Apps.RolePermissions.Record_RNode) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("name", TsLean.Oracle.encStr x.name)] ++ [("perms", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.perms)] ++ [("inherits", (TsLean.Oracle.encList TsLeanCorpus.Apps.RolePermissions.Codec.enc_Record_RNode) x.inherits)])
    /-- `{rec}` → `RNode`: declared fields only, required fields present. -/
    partial def dec_Record_RNode (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RolePermissions.Record_RNode := do
      let fields ← TsLean.Oracle.recFields ["name", "perms", "inherits"] v
      let f0 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "perms" (TsLean.Oracle.decList TsLean.Oracle.decStr)
      let f2 ← TsLean.Oracle.reqField fields "inherits" (TsLean.Oracle.decList TsLeanCorpus.Apps.RolePermissions.Codec.dec_Record_RNode)
      pure ({ name := f0, perms := f1, inherits := f2 } : TsLeanCorpus.Apps.RolePermissions.Record_RNode)
  end
end TsLeanCorpus.Apps.RolePermissions.Codec

namespace TsLeanCorpus.Apps.RolePermissions
-- generated from apps/role-permissions.ts — do not edit
def flattenPermissions {ε : Type} (self : TsLeanCorpus.Apps.RolePermissions.Record_RNode) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    TsLean.mayNotEnd
    let mapM_2 ← TsLean.Array.mapM (fun (r : TsLeanCorpus.Apps.RolePermissions.Record_RNode) => do
        let flattenPermissions_1 ← TsLeanCorpus.Apps.RolePermissions.flattenPermissions r
        pure flattenPermissions_1) self.inherits
    let inherited := (TsLean.Array.flat mapM_2)
    return (self.perms ++ inherited)
partial_fixpoint
def roleNames {ε : Type} (self : TsLeanCorpus.Apps.RolePermissions.Record_RNode) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    TsLean.mayNotEnd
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
