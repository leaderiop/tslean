import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.VoidAndReturnRecord
-- generated from apps/void-and-return-record.ts — do not edit
structure Record_RecordFields where
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
end TsLeanCorpus.Apps.VoidAndReturnRecord

namespace TsLeanCorpus.Apps.VoidAndReturnRecord
-- generated from apps/void-and-return-record.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε Record_RecordFields :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : Record_RecordFields)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ({ fields := (some fields_some_1) } : Record_RecordFields)
    return cond_2
end TsLeanCorpus.Apps.VoidAndReturnRecord

namespace TsLeanCorpus.Apps.VoidAndReturnRecord
-- extern signatures for apps/void-and-return-record.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.VoidAndReturnRecord
