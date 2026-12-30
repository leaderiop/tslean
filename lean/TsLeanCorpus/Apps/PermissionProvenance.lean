import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PermissionProvenance
-- generated from apps/permission-provenance.ts — do not edit
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
/-- `Role`: the canonical shape `Shape_inherits_name_permissions_24cf1eaf` (structural identity, T-P2-09-F4). -/
abbrev Record_Role := TsLeanCorpus.Shapes.Shape_inherits_name_permissions_24cf1eaf
/-- `PermissionGrant`: the canonical shape `Shape_grantedBy_path_permission_db7a450f` (structural identity, T-P2-09-F4). -/
abbrev Record_PermissionGrant := TsLeanCorpus.Shapes.Shape_grantedBy_path_permission_db7a450f
/-- `WalkState`: the canonical shape `Shape_grants_seen_34bed5dd` (structural identity, T-P2-09-F4). -/
abbrev Record_WalkState := TsLeanCorpus.Shapes.Shape_grants_seen_34bed5dd
end TsLeanCorpus.Apps.PermissionProvenance

namespace TsLeanCorpus.Apps.PermissionProvenance.Codec
  -- codecs of apps/permission-provenance.ts's records and unions (T-VAL-05) — do not edit
  /-- `Permission` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Permission (x : TsLeanCorpus.Apps.PermissionProvenance.Record_Permission) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("resource", TsLean.Oracle.encStr x.resource)] ++ [("action", TsLean.Oracle.encStr x.action)])
  /-- `{rec}` → `Permission`: declared fields only, required fields present. -/
  def dec_Record_Permission (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionProvenance.Record_Permission := do
    let fields ← TsLean.Oracle.recFields ["resource", "action"] v
    let f0 ← TsLean.Oracle.reqField fields "resource" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "action" TsLean.Oracle.decStr
    pure ({ resource := f0, action := f1 } : TsLeanCorpus.Apps.PermissionProvenance.Record_Permission)
  mutual
    /-- `Role` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_Role (x : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("name", TsLean.Oracle.encStr x.name)] ++ [("permissions", (TsLean.Oracle.encList TsLeanCorpus.Apps.PermissionProvenance.Codec.enc_Record_Permission) x.permissions)] ++ [("inherits", (TsLean.Oracle.encList TsLeanCorpus.Apps.PermissionProvenance.Codec.enc_Record_Role) x.inherits)])
    /-- `{rec}` → `Role`: declared fields only, required fields present. -/
    partial def dec_Record_Role (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionProvenance.Record_Role := do
      let fields ← TsLean.Oracle.recFields ["name", "permissions", "inherits"] v
      let f0 ← TsLean.Oracle.reqField fields "name" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "permissions" (TsLean.Oracle.decList TsLeanCorpus.Apps.PermissionProvenance.Codec.dec_Record_Permission)
      let f2 ← TsLean.Oracle.reqField fields "inherits" (TsLean.Oracle.decList TsLeanCorpus.Apps.PermissionProvenance.Codec.dec_Record_Role)
      pure ({ name := f0, permissions := f1, inherits := f2 } : TsLeanCorpus.Apps.PermissionProvenance.Record_Role)
  end
  /-- `PermissionGrant` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PermissionGrant (x : TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("permission", TsLean.Oracle.encStr x.permission)] ++ [("grantedBy", TsLean.Oracle.encStr x.grantedBy)] ++ [("path", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.path)])
  /-- `{rec}` → `PermissionGrant`: declared fields only, required fields present. -/
  def dec_Record_PermissionGrant (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant := do
    let fields ← TsLean.Oracle.recFields ["permission", "grantedBy", "path"] v
    let f0 ← TsLean.Oracle.reqField fields "permission" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "grantedBy" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "path" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ permission := f0, grantedBy := f1, path := f2 } : TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant)
  /-- `WalkState` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_WalkState (x : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("seen", (TsLean.Oracle.encList TsLeanCorpus.Apps.PermissionProvenance.Codec.enc_Record_Role) x.seen)] ++ [("grants", (TsLean.Oracle.encList TsLeanCorpus.Apps.PermissionProvenance.Codec.enc_Record_PermissionGrant) x.grants)])
  /-- `{rec}` → `WalkState`: declared fields only, required fields present. -/
  def dec_Record_WalkState (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState := do
    let fields ← TsLean.Oracle.recFields ["seen", "grants"] v
    let f0 ← TsLean.Oracle.reqField fields "seen" (TsLean.Oracle.decList TsLeanCorpus.Apps.PermissionProvenance.Codec.dec_Record_Role)
    let f1 ← TsLean.Oracle.reqField fields "grants" (TsLean.Oracle.decList TsLeanCorpus.Apps.PermissionProvenance.Codec.dec_Record_PermissionGrant)
    pure ({ seen := f0, grants := f1 } : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState)
end TsLeanCorpus.Apps.PermissionProvenance.Codec

namespace TsLeanCorpus.Apps.PermissionProvenance
-- generated from apps/permission-provenance.ts — do not edit
def visit {ε : Type} (role : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) (seen : (List TsLeanCorpus.Apps.PermissionProvenance.Record_Role)) (path : (List TsLean.JsString)) : TsLean.JsResult ε TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState :=
  do
    TsLean.mayNotEnd
    let someM_1 ← TsLean.Array.someM (fun (r : TsLeanCorpus.Apps.PermissionProvenance.Record_Role) => do
        pure (r.name == role.name)) seen
    if someM_1 then
      return ({ seen := seen, grants := (TsLean.List.ofArray [] : (List TsLeanCorpus.Apps.PermissionProvenance.Record_PermissionGrant)) } : TsLeanCorpus.Apps.PermissionProvenance.Record_WalkState)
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
    let visit_5 ← TsLeanCorpus.Apps.PermissionProvenance.visit self (TsLean.List.ofArray [] : (List TsLeanCorpus.Apps.PermissionProvenance.Record_Role)) (TsLean.List.ofArray [] : (List TsLean.JsString))
    return visit_5.grants
end TsLeanCorpus.Apps.PermissionProvenance

namespace TsLeanCorpus.Apps.PermissionProvenance
-- extern signatures for apps/permission-provenance.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionProvenance
