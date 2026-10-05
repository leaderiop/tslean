import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.IterativeRoleNames
-- generated from apps/iterative-role-names.ts — do not edit
/-- `Permission`: the canonical shape `Shape_action_resource_43287537` (structural identity, T-P2-09-F4). -/
abbrev Record_Permission := TsLeanCorpus.Shapes.Shape_action_resource_43287537
end TsLeanCorpus.Apps.IterativeRoleNames

namespace TsLeanCorpus.Apps.IterativeRoleNames.Codec
  -- codecs of apps/iterative-role-names.ts's records and unions (T-VAL-05) — do not edit
  /-- `Permission` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Permission (x : TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("resource", TsLean.Oracle.encStr x.resource)] ++ [("action", TsLean.Oracle.encStr x.action)])
  /-- `{rec}` → `Permission`: declared fields only, required fields present. -/
  def dec_Record_Permission (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission := do
    let fields ← TsLean.Oracle.recFields ["resource", "action"] v
    let f0 ← TsLean.Oracle.reqField fields "resource" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "action" TsLean.Oracle.decStr
    pure ({ resource := f0, action := f1 } : TsLeanCorpus.Apps.IterativeRoleNames.Record_Permission)
end TsLeanCorpus.Apps.IterativeRoleNames.Codec

namespace TsLeanCorpus.Apps.IterativeRoleNames
-- generated from apps/iterative-role-names.ts — do not edit
end TsLeanCorpus.Apps.IterativeRoleNames

namespace TsLeanCorpus.Apps.IterativeRoleNames
-- extern signatures for apps/iterative-role-names.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.IterativeRoleNames
