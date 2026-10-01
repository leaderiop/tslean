import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.DecisionsFailClosed
-- generated from apps/decisions-fail-closed.ts — do not edit
/-- `EnumAllowDeny`: a union of string literals (Allow | Deny). -/
abbrev Enum_EnumAllowDeny := TsLean.JsString
end TsLeanCorpus.Apps.DecisionsFailClosed

namespace TsLeanCorpus.Apps.DecisionsFailClosed
-- generated from apps/decisions-fail-closed.ts — do not edit
def attributeStoreOutage : TsLean.JsString := (TsLean.JsString.ofUtf16 "AttributeStoreOutage")
def evaluate {ε : Type} (role : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.DecisionsFailClosed.Enum_EnumAllowDeny :=
  do
    if (role == (TsLean.JsString.ofUtf16 "admin")) then
      return (TsLean.JsString.ofUtf16 "Allow")
    return (TsLean.JsString.ofUtf16 "Deny")
def resolverAnonymous {ε : Type} (subject : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.JsString.ofUtf16 "none")
def resolverNever {ε : Type} (subject : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.JsString.ofUtf16 "Unknown")
end TsLeanCorpus.Apps.DecisionsFailClosed

namespace TsLeanCorpus.Apps.DecisionsFailClosed
-- extern signatures for apps/decisions-fail-closed.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.DecisionsFailClosed
