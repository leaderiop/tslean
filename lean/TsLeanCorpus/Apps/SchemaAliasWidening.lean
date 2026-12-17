import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaAliasWidening
-- generated from apps/schema-alias-widening.ts — do not edit
/-- `EnumDenyOverridesFirstApplicablePermitOverrides`: a union of string literals (DenyOverrides | FirstApplicable | PermitOverrides). -/
abbrev Enum_EnumDenyOverridesFirstApplicablePermitOverrides := TsLean.JsString
end TsLeanCorpus.Apps.SchemaAliasWidening

namespace TsLeanCorpus.Apps.SchemaAliasWidening
-- generated from apps/schema-alias-widening.ts — do not edit
def describeRole {ε : Type} (role : TsLean.JsString) (subject : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.JsString.append (TsLean.JsString.append subject (TsLean.JsString.ofUtf16 " has role ")) role)
end TsLeanCorpus.Apps.SchemaAliasWidening

namespace TsLeanCorpus.Apps.SchemaAliasWidening
-- extern signatures for apps/schema-alias-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaAliasWidening
