import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherRefs
-- generated from apps/matcher-refs.ts — do not edit
/-- `MNode`: the canonical shape `Shape_inner_refTag_tag_4c25c620` (structural identity, T-P2-09-F4). -/
abbrev Record_MNode := TsLeanCorpus.Shapes.Shape_inner_refTag_tag_4c25c620
end TsLeanCorpus.Apps.MatcherRefs

namespace TsLeanCorpus.Apps.MatcherRefs.Codec
  -- codecs of apps/matcher-refs.ts's records and unions (T-VAL-05) — do not edit
  mutual
    /-- `MNode` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_MNode (x : TsLeanCorpus.Apps.MatcherRefs.Record_MNode) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("tag", TsLean.Oracle.encStr x.tag)] ++ [("refTag", TsLean.Oracle.encStr x.refTag)] ++ [("inner", (TsLean.Oracle.encOption TsLeanCorpus.Apps.MatcherRefs.Codec.enc_Record_MNode) x.inner)])
    /-- `{rec}` → `MNode`: declared fields only, required fields present. -/
    partial def dec_Record_MNode (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherRefs.Record_MNode := do
      let fields ← TsLean.Oracle.recFields ["tag", "refTag", "inner"] v
      let f0 ← TsLean.Oracle.reqField fields "tag" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "refTag" TsLean.Oracle.decStr
      let f2 ← TsLean.Oracle.reqField fields "inner" (TsLean.Oracle.decOption TsLeanCorpus.Apps.MatcherRefs.Codec.dec_Record_MNode)
      pure ({ tag := f0, refTag := f1, inner := f2 } : TsLeanCorpus.Apps.MatcherRefs.Record_MNode)
  end
end TsLeanCorpus.Apps.MatcherRefs.Codec

namespace TsLeanCorpus.Apps.MatcherRefs
-- generated from apps/matcher-refs.ts — do not edit
def referencesTag {ε : Type} (m : (Option TsLeanCorpus.Apps.MatcherRefs.Record_MNode)) (leafTag : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    TsLean.mayNotEnd
    if (m).isNone then
      return false
    let m_some_1 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (m_some_1.tag == (TsLean.JsString.ofUtf16 "eq")) then
      let m_some_2 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (m_some_2.refTag == leafTag)
    let m_some_3 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (m_some_3.tag == (TsLean.JsString.ofUtf16 "neq")) then
      let m_some_4 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (m_some_4.refTag == leafTag)
    let m_some_5 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (m_some_5.tag == (TsLean.JsString.ofUtf16 "dominates")) then
      let m_some_6 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (m_some_6.refTag == leafTag)
    let m_some_7 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (m_some_7.tag == (TsLean.JsString.ofUtf16 "wrap")) then
      let m_some_8 ← m.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let referencesTag_9 ← TsLeanCorpus.Apps.MatcherRefs.referencesTag m_some_8.inner leafTag
      return referencesTag_9
    return false
partial_fixpoint
end TsLeanCorpus.Apps.MatcherRefs

namespace TsLeanCorpus.Apps.MatcherRefs
-- extern signatures for apps/matcher-refs.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.MatcherRefs
