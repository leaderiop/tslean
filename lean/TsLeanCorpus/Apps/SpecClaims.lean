import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SpecClaims
-- generated from apps/spec-claims.ts — do not edit
end TsLeanCorpus.Apps.SpecClaims

namespace TsLeanCorpus.Apps.SpecClaims
-- generated from apps/spec-claims.ts — do not edit
def grantIgnoringRevocation {ε : Type} (allowed : Bool) (revoked : Bool) : TsLean.JsResult ε Bool :=
  do
    return (allowed && (!revoked))
def grantWhenAllowed {ε : Type} (allowed : Bool) (revoked : Bool) : TsLean.JsResult ε Bool :=
  do
    return (if allowed then (!revoked) else false)
end TsLeanCorpus.Apps.SpecClaims

namespace TsLeanCorpus.Apps.SpecClaims
-- extern signatures for apps/spec-claims.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SpecClaims
