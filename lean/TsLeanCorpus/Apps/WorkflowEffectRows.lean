import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.WorkflowEffectRows
-- generated from apps/workflow-effect-rows.ts — do not edit
/-- `LookupErrorNotFound`: the canonical shape `Shape_key_a114a976` (structural identity, T-P2-09-F4). -/
abbrev Record_LookupErrorNotFound := TsLeanCorpus.Shapes.Shape_key_a114a976
/-- `LookupErrorTooLarge`: the canonical shape `Shape_key_a114a976` (structural identity, T-P2-09-F4). -/
abbrev Record_LookupErrorTooLarge := TsLeanCorpus.Shapes.Shape_key_a114a976
/-- `LookupError`: the canonical shape `Union_NotFound_TooLarge_1e807e9f` (structural identity, T-P6-295). -/
abbrev Union_LookupError := TsLeanCorpus.Shapes.Union_NotFound_TooLarge_1e807e9f
namespace Union_LookupError
export TsLeanCorpus.Shapes.Union_NotFound_TooLarge_1e807e9f (NotFound TooLarge tsTag tsAs_NotFound tsAs_TooLarge)
end Union_LookupError
/-- `NotFound`: the canonical shape `Shape_tag_key_5434d6f3` (structural identity, T-P2-09-F4). -/
abbrev Record_NotFound := TsLeanCorpus.Shapes.Shape_tag_key_5434d6f3
/-- `TooLarge`: the canonical shape `Shape_tag_key_5434d6f3` (structural identity, T-P2-09-F4). -/
abbrev Record_TooLarge := TsLeanCorpus.Shapes.Shape_tag_key_5434d6f3
/-- `EnumNotFoundTooLarge`: a union of string literals (NotFound | TooLarge). -/
abbrev Enum_EnumNotFoundTooLarge := TsLean.JsString
end TsLeanCorpus.Apps.WorkflowEffectRows

namespace TsLeanCorpus.Apps.WorkflowEffectRows.Codec
  -- codecs of apps/workflow-effect-rows.ts's records and unions (T-VAL-05) — do not edit
  /-- `LookupErrorNotFound` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_LookupErrorNotFound (x : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("key", TsLean.Oracle.encNum x.key)])
  /-- `{rec}` → `LookupErrorNotFound`: declared fields only, required fields present. -/
  def dec_Record_LookupErrorNotFound (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound := do
    let fields ← TsLean.Oracle.recFields ["key"] v
    let f0 ← TsLean.Oracle.reqField fields "key" TsLean.Oracle.decNum
    pure ({ key := f0 } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound)
  /-- `LookupErrorNotFound` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_LookupErrorNotFound (x : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "NotFound"))] ++ [("key", TsLean.Oracle.encNum x.key)])
  /-- `LookupErrorTooLarge` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_LookupErrorTooLarge (x : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorTooLarge) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("key", TsLean.Oracle.encNum x.key)])
  /-- `{rec}` → `LookupErrorTooLarge`: declared fields only, required fields present. -/
  def dec_Record_LookupErrorTooLarge (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorTooLarge := do
    let fields ← TsLean.Oracle.recFields ["key"] v
    let f0 ← TsLean.Oracle.reqField fields "key" TsLean.Oracle.decNum
    pure ({ key := f0 } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorTooLarge)
  /-- `LookupErrorTooLarge` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_LookupErrorTooLarge (x : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorTooLarge) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "TooLarge"))] ++ [("key", TsLean.Oracle.encNum x.key)])
  /-- `LookupError` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_LookupError : TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError → TsLean.TslValue
    | .NotFound r => TsLean.TslValue.variant "NotFound" (TsLeanCorpus.Apps.WorkflowEffectRows.Codec.enc_Record_LookupErrorNotFound r)
    | .TooLarge r => TsLean.TslValue.variant "TooLarge" (TsLeanCorpus.Apps.WorkflowEffectRows.Codec.enc_Record_LookupErrorTooLarge r)
  /-- `{variant}` → `LookupError`: an undeclared tag is malformed. -/
  def dec_Union_LookupError (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError :=
    match v with
    | .variant "NotFound" r => TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.NotFound <$> TsLeanCorpus.Apps.WorkflowEffectRows.Codec.dec_Record_LookupErrorNotFound r
    | .variant "TooLarge" r => TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.TooLarge <$> TsLeanCorpus.Apps.WorkflowEffectRows.Codec.dec_Record_LookupErrorTooLarge r
    | v => TsLean.Oracle.malformed "a variant of LookupError" v
  /-- `LookupError` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
  def encS_Union_LookupError : TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError → TsLean.TslValue
    | .NotFound r => TsLeanCorpus.Apps.WorkflowEffectRows.Codec.encS_Record_LookupErrorNotFound r
    | .TooLarge r => TsLeanCorpus.Apps.WorkflowEffectRows.Codec.encS_Record_LookupErrorTooLarge r
  /-- `NotFound` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_NotFound (x : TsLeanCorpus.Apps.WorkflowEffectRows.Record_NotFound) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("key", TsLean.Oracle.encNum x.key)])
  /-- `{rec}` → `NotFound`: declared fields only, required fields present. -/
  def dec_Record_NotFound (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.WorkflowEffectRows.Record_NotFound := do
    let fields ← TsLean.Oracle.recFields ["_tag", "key"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "NotFound")
    let f1 ← TsLean.Oracle.reqField fields "key" TsLean.Oracle.decNum
    pure ({ _tag := f0, key := f1 } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_NotFound)
  /-- `TooLarge` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_TooLarge (x : TsLeanCorpus.Apps.WorkflowEffectRows.Record_TooLarge) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("key", TsLean.Oracle.encNum x.key)])
  /-- `{rec}` → `TooLarge`: declared fields only, required fields present. -/
  def dec_Record_TooLarge (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.WorkflowEffectRows.Record_TooLarge := do
    let fields ← TsLean.Oracle.recFields ["_tag", "key"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "TooLarge")
    let f1 ← TsLean.Oracle.reqField fields "key" TsLean.Oracle.decNum
    pure ({ _tag := f0, key := f1 } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_TooLarge)
end TsLeanCorpus.Apps.WorkflowEffectRows.Codec

namespace TsLeanCorpus.Apps.WorkflowEffectRows
-- generated from apps/workflow-effect-rows.ts — do not edit
def allRow {ε : Type} (n : TsLean.JsNum) (label : TsLean.JsString) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty (TsLean.JsNum × TsLean.JsString)) :=
  do
    return ((fun (svc_1 : Unit) => do
        let all_2 ← (TsLean.Lib.Effect.succeed n : (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum)) svc_1
        let all_3 ← (TsLean.Lib.Effect.succeed label : (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsString)) svc_1
        pure (all_2, all_3)) : (TsLean.Lib.Effect.EffM Unit _root_.Empty (TsLean.JsNum × TsLean.JsString)))
def lookup {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum) :=
  do
    let le_4 ← TsLean.JsNum.le key (TsLean.JsNum.int 0)
    if le_4 then
      -- assumeCast a:cast.1
      return (TsLean.Lib.Effect.mapM (fun x => (_root_.Empty.elim x)) (TsLean.Lib.Effect.fail (TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.NotFound ({ key := key } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound)) : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError _root_.Empty)))
    let mul_5 ← TsLean.JsNum.mul key (TsLean.JsNum.int 10)
    return (TsLean.Lib.Effect.embed (fun x => x) (fun x => _root_.Empty.elim x) (TsLean.Lib.Effect.succeed mul_5 : (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum)))
def catchRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLean.JsString TsLean.JsNum) :=
  do
    let lookup_6 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
    return (TsLean.Lib.Effect.catchFail lookup_6 (fun (e : TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError) => (TsLean.Lib.Effect.mapM (fun x => _root_.Empty.elim x) (TsLean.Lib.Effect.fail (TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.tsTag e) : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Enum_EnumNotFoundTooLarge _root_.Empty)) : TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Enum_EnumNotFoundTooLarge TsLean.JsNum)) : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Enum_EnumNotFoundTooLarge TsLean.JsNum))
def catchTagRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum) :=
  do
    let lookup_8 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
    return (TsLean.Lib.Effect.catchTag TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.tsAs_NotFound (fun (_ : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound) => (TsLean.Lib.Effect.embed (fun x => x) (fun x => _root_.Empty.elim x) (TsLean.Lib.Effect.succeed (TsLean.JsNum.int 0) : (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum)))) lookup_8 : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum))
def failRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum) :=
  do
    -- assumeCast a:cast.2
    return (TsLean.Lib.Effect.mapM (fun x => (_root_.Empty.elim x)) (TsLean.Lib.Effect.fail (TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.NotFound ({ key := key } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorNotFound)) : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError _root_.Empty)))
def flatMapRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum) :=
  do
    let lookup_10 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
    return (TsLean.Lib.Effect.flatMapM (fun (n : TsLean.JsNum) => ((fun (svc_11 : Unit) => do
        let add_12 ← TsLean.JsNum.add n (TsLean.JsNum.int 1)
        (TsLean.Lib.Effect.embed (fun x => x) (fun x => _root_.Empty.elim x) (TsLean.Lib.Effect.succeed add_12 : (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum))) svc_11) : TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum)) lookup_10 : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum))
def genRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum) :=
  do
    return ((fun (svc_13 : Unit) => do
        let lookup_14 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
        let yielded_15 ← lookup_14 svc_13
        let n := yielded_15
        let gt_16 ← TsLean.JsNum.gt n (TsLean.JsNum.int 100)
        if gt_16 then
          -- assumeCast a:cast.3
          let yielded_17 ← (TsLean.Lib.Effect.fail (TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError.TooLarge ({ key := key } : TsLeanCorpus.Apps.WorkflowEffectRows.Record_LookupErrorTooLarge)) : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError _root_.Empty)) svc_13
          return (_root_.Empty.elim yielded_17)
        let add_18 ← TsLean.JsNum.add n (TsLean.JsNum.int 1)
        return add_18) : TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum)
def mapRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum) :=
  do
    let lookup_19 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
    return (TsLean.Lib.Effect.flatMapM (fun (n : TsLean.JsNum) => ((fun (_ : Unit) => do
        let mul_21 ← TsLean.JsNum.mul n (TsLean.JsNum.int 2)
        pure mul_21) : TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum)) lookup_19 : (TsLean.Lib.Effect.EffM Unit TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum))
def optionRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty (Option TsLean.JsNum)) :=
  do
    let lookup_22 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
    return (TsLean.Lib.Effect.option lookup_22 : (TsLean.Lib.Effect.EffM Unit _root_.Empty (Option TsLean.JsNum)))
def resultRow {ε : Type} (key : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty (TsLean.Lib.Effect.Either TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum)) :=
  do
    let lookup_23 ← TsLeanCorpus.Apps.WorkflowEffectRows.lookup key
    return (TsLean.Lib.Effect.either lookup_23 : (TsLean.Lib.Effect.EffM Unit _root_.Empty (TsLean.Lib.Effect.Either TsLeanCorpus.Apps.WorkflowEffectRows.Union_LookupError TsLean.JsNum)))
def succeedRow {ε : Type} (n : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum) :=
  do
    return (TsLean.Lib.Effect.succeed n : (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum))
def syncRow {ε : Type} (n : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum) :=
  do
    return ((fun (_ : Unit) => do
        let add_25 ← TsLean.JsNum.add n (TsLean.JsNum.int 1)
        pure add_25) : TsLean.Lib.Effect.EffM Unit _root_.Empty TsLean.JsNum)
end TsLeanCorpus.Apps.WorkflowEffectRows

namespace TsLeanCorpus.Apps.WorkflowEffectRows
-- extern signatures for apps/workflow-effect-rows.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.WorkflowEffectRows
