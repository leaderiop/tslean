import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PermissionProvenance
-- generated from apps/permission-provenance.ts — do not edit
/-- `RecordActionResource`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordActionResource := TsLeanCorpus.Shapes.Shape_action_resource_43287537
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
structure Record_Role where
  name : TsLean.JsString
  permissions : (List Record_Permission)
  inherits : (List Record_Role)
/-- `PermissionGrant`: the canonical shape `Shape_grantedBy_path_permission_db7a450f` (structural identity, T-P2-09-F4). -/
abbrev Record_PermissionGrant := TsLeanCorpus.Shapes.Shape_grantedBy_path_permission_db7a450f
structure Record_WalkState where
  seen : (List Record_Role)
  grants : (List Record_PermissionGrant)
end TsLeanCorpus.Apps.PermissionProvenance

namespace TsLeanCorpus.Apps.PermissionProvenance
-- generated from apps/permission-provenance.ts — do not edit
end TsLeanCorpus.Apps.PermissionProvenance

namespace TsLeanCorpus.Apps.PermissionProvenance
-- extern signatures for apps/permission-provenance.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PermissionProvenance
