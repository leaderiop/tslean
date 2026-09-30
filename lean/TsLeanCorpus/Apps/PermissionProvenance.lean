import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PermissionProvenance
-- generated from apps/permission-provenance.ts — do not edit
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
structure Record_Role where
  name : TsLean.JsString
  permissions : (List TsLeanCorpus.Apps.PermissionProvenance.Record_Permission)
  inherits : (List TsLeanCorpus.Apps.PermissionProvenance.Record_Role)
/-- `PermissionGrant`: the canonical shape `Shape_grantedBy_path_permission_db7a450f` (structural identity, T-P2-09-F4). -/
abbrev Record_PermissionGrant := TsLeanCorpus.Shapes.Shape_grantedBy_path_permission_db7a450f
structure Record_WalkState where
  seen : (List TsLeanCorpus.Apps.PermissionProvenance.Record_Role)
  grants : (List TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant)
end TsLeanCorpus.Apps.PermissionProvenance

namespace TsLeanCorpus.Apps.PermissionProvenance
-- generated from apps/permission-provenance.ts — do not edit
def visit {ε : Type} (role : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) (seen : (List TsLeanCorpus.Apps.PermissionProvenance.Record_Role)) (path : (List TsLean.JsString)) : TsLean.JsResult ε TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState :=
  do
    let someM_1 ← TsLean.Array.someM (fun (r : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) => do
        pure (r.name == role.name)) seen
    if someM_1 then
      return ({ seen := seen, grants := (TsLean.List.ofArray []) } : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState)
    let here := (path ++ (TsLean.List.ofArray [role.name]))
    let seen1 := (seen ++ (TsLean.List.ofArray [role]))
    let mapM_2 ← TsLean.Array.mapM (fun (p : TsLeanCorpus.Apps.PermissionProvenance.Record_Permission) => do
        pure ({ permission := (TsLean.JsString.append (TsLean.JsString.append p.resource (TsLean.JsString.ofUtf16 ":")) p.action), grantedBy := role.name, path := here } : TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant)) role.permissions
    let ownGrants := mapM_2
    let reduceM_4 ← TsLean.Array.reduceM (fun (state : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState) (parent : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) => do
        let visit_3 ← TsLeanCorpus.Apps.PermissionProvenance.visit parent state.seen here
        let child := visit_3
        return ({ seen := child.seen, grants := (state.grants ++ child.grants) } : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState)) ({ seen := seen1, grants := ownGrants } : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState) role.inherits
    return reduceM_4
partial_fixpoint
def permissionProvenance {ε : Type} (self : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) : TsLean.JsResult ε (List TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant) :=
  do
    let visit_5 ← TsLeanCorpus.Apps.PermissionProvenance.visit self (TsLean.List.ofArray []) (TsLean.List.ofArray [])
    return visit_5.grants
end TsLeanCorpus.Apps.PermissionProvenance

namespace TsLeanCorpus.Apps.PermissionProvenance
-- extern signatures for apps/permission-provenance.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionProvenance
