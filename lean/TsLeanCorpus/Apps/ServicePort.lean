import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.ServicePort
-- generated from apps/service-port.ts — do not edit
structure Record_RecordActiveIdName where
  id : TsLean.JsString
  name : TsLean.JsString
  active : Bool
  deriving Repr, BEq
structure Record_User where
  id : TsLean.JsString
  name : TsLean.JsString
  active : Bool
  deriving Repr, BEq
structure Record_DatabaseService where
  unit : Unit := ()
  deriving Repr, BEq
structure Record_AuditService where
  unit : Unit := ()
  deriving Repr, BEq
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort
-- generated from apps/service-port.ts — do not edit
def inactiveUser : TsLean.JsString := (TsLean.JsString.ofUtf16 "InactiveUser")
end TsLeanCorpus.Apps.ServicePort

namespace TsLeanCorpus.Apps.ServicePort
-- extern signatures for apps/service-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.ServicePort
