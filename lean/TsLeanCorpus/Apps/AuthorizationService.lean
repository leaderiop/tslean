import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.AuthorizationService
-- generated from apps/authorization-service.ts — do not edit
/-- `Grant`: the canonical shape `Shape_permission_user_00653eea` (structural identity, T-P2-09-F4). -/
abbrev Record_Grant := TsLeanCorpus.Shapes.Shape_permission_user_00653eea
/-- `Execution`: the canonical shape `Shape_permission_user_00653eea` (structural identity, T-P2-09-F4). -/
abbrev Record_Execution := TsLeanCorpus.Shapes.Shape_permission_user_00653eea
/-- `RecordPermissionUser`: the canonical shape `Shape_permission_user_00653eea` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordPermissionUser := TsLeanCorpus.Shapes.Shape_permission_user_00653eea
end TsLeanCorpus.Apps.AuthorizationService

namespace TsLeanCorpus.Apps.AuthorizationService
-- generated from apps/authorization-service.ts — do not edit
def authorizationDenied : TsLean.JsString := (TsLean.JsString.ofUtf16 "AuthorizationDenied")
end TsLeanCorpus.Apps.AuthorizationService

namespace TsLeanCorpus.Apps.AuthorizationService
-- extern signatures for apps/authorization-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.AuthorizationService
