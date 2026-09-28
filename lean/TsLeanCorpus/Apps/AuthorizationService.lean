import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.AuthorizationService
-- generated from apps/authorization-service.ts — do not edit
structure Record_RecordPermissionUser where
  user : TsLean.JsString
  permission : TsLean.JsString
  deriving Repr, BEq
structure Record_Grant where
  user : TsLean.JsString
  permission : TsLean.JsString
  deriving Repr, BEq
structure Record_Execution where
  user : TsLean.JsString
  permission : TsLean.JsString
  deriving Repr, BEq
end TsLeanCorpus.Apps.AuthorizationService

namespace TsLeanCorpus.Apps.AuthorizationService
-- generated from apps/authorization-service.ts — do not edit
def authorizationDenied : TsLean.JsString := (TsLean.JsString.ofUtf16 "AuthorizationDenied")
end TsLeanCorpus.Apps.AuthorizationService

namespace TsLeanCorpus.Apps.AuthorizationService
-- extern signatures for apps/authorization-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.AuthorizationService
