import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.DecisionsFailClosed
-- generated from apps/decisions-fail-closed.ts — do not edit
end TsLeanCorpus.Apps.DecisionsFailClosed

namespace TsLeanCorpus.Apps.DecisionsFailClosed
-- generated from apps/decisions-fail-closed.ts — do not edit
def evaluate (role : TsLean.Value) : JsResult Empty EnumAllowDeny :=
  do
    if (role == «TsLean.JsString.ofUtf16» "admin") then
      return «TsLean.JsString.ofUtf16» "Allow"
    return «TsLean.JsString.ofUtf16» "Deny"
def resolverAnonymous (subject : TsLean.Value) : JsResult Empty TsLean.JsString :=
  do
    return «TsLean.JsString.ofUtf16» "none"
def resolverNever (subject : TsLean.Value) : JsResult Empty TsLean.JsString :=
  do
    return «TsLean.JsString.ofUtf16» "Unknown"
end TsLeanCorpus.Apps.DecisionsFailClosed

namespace TsLeanCorpus.Apps.DecisionsFailClosed
-- extern signatures for apps/decisions-fail-closed.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.DecisionsFailClosed
