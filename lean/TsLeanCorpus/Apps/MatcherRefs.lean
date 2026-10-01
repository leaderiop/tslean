import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherRefs
-- generated from apps/matcher-refs.ts — do not edit
structure Record_MNode where
  tag : TsLean.JsString
  refTag : TsLean.JsString
  inner : (Option TsLeanCorpus.Apps.MatcherRefs.Record_MNode)
end TsLeanCorpus.Apps.MatcherRefs

namespace TsLeanCorpus.Apps.MatcherRefs
-- generated from apps/matcher-refs.ts — do not edit
def referencesTag {ε : Type} (m : (Option TsLeanCorpus.Apps.MatcherRefs.Record_MNode)) (leafTag : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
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
