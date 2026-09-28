import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- generated from apps/policy-relationship-signature.ts — do not edit
def hasRelationship (relation : TsLean.Value options : TsLean.Value) : JsResult Empty Record_tagDepthFieldsRelation :=
  do
    let opt_1 ← TsLean.Option.chain options
    let fieldsKey_2 ← fieldsKey opt_1
    return «TsLean.Record.update» fieldsKey_2 { _tag := «TsLean.JsString.ofUtf16» "HasRelationship" }
end TsLeanCorpus.Apps.PolicyRelationshipSignature

namespace TsLeanCorpus.Apps.PolicyRelationshipSignature
-- extern signatures for apps/policy-relationship-signature.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyRelationshipSignature
