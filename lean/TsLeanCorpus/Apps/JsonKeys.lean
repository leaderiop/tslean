import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.JsonKeys
-- generated from apps/json-keys.ts — do not edit
/-- `RecordXY-5b5a22a736cd`: the canonical shape `Shape_x_y_780a9a7d` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordXYᵤ002D5b5a22a736cd := TsLeanCorpus.Shapes.Shape_x_y_780a9a7d
/-- `Record102ActorAtNoteReviewer-365621ec807f`: the canonical shape `Shape_10_2_actor_at_note_reviewer_fd61f944` (structural identity, T-P2-09-F4). -/
abbrev Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f := TsLeanCorpus.Shapes.Shape_10_2_actor_at_note_reviewer_fd61f944
/-- `RecordLabelScore-167c032cb223`: the canonical shape `Shape_label_score_b5bef1c6` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordLabelScoreᵤ002D167c032cb223 := TsLeanCorpus.Shapes.Shape_label_score_b5bef1c6
end TsLeanCorpus.Apps.JsonKeys

namespace TsLeanCorpus.Apps.JsonKeys.Codec
  -- codecs of apps/json-keys.ts's records and unions (T-VAL-05) — do not edit
  /-- `RecordXY-5b5a22a736cd` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordXYᵤ002D5b5a22a736cd (x : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("x", TsLean.Oracle.encNum x.x)] ++ [("y", TsLean.Oracle.encNum x.y)])
  /-- `{rec}` → `RecordXY-5b5a22a736cd`: declared fields only, required fields present. -/
  def dec_Record_RecordXYᵤ002D5b5a22a736cd (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd := do
    let fields ← TsLean.Oracle.recFields ["x", "y"] v
    let f0 ← TsLean.Oracle.reqField fields "x" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "y" TsLean.Oracle.decNum
    pure ({ x := f0, y := f1 } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd)
  /-- `Record102ActorAtNoteReviewer-365621ec807f` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f (x : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("actor", TsLean.Oracle.encStr x.actor)] ++ [("at", TsLeanCorpus.Apps.JsonKeys.Codec.enc_Record_RecordXYᵤ002D5b5a22a736cd x.«at»)] ++ [("note", (TsLean.Oracle.encOption TsLean.Oracle.encStr) x.note)] ++ [("reviewer", (TsLean.Oracle.encNullable TsLean.Oracle.encStr) x.reviewer)] ++ [("10", TsLean.Oracle.encNum x.«10»)] ++ [("2", TsLean.Oracle.encStr x.«2»)])
  /-- `{rec}` → `Record102ActorAtNoteReviewer-365621ec807f`: declared fields only, required fields present. -/
  def dec_Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f := do
    let fields ← TsLean.Oracle.recFields ["actor", "at", "note", "reviewer", "10", "2"] v
    let f0 ← TsLean.Oracle.reqField fields "actor" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "at" TsLeanCorpus.Apps.JsonKeys.Codec.dec_Record_RecordXYᵤ002D5b5a22a736cd
    let f2 ← TsLean.Oracle.reqField fields "note" (TsLean.Oracle.decOption TsLean.Oracle.decStr)
    let f3 ← TsLean.Oracle.reqField fields "reviewer" (TsLean.Oracle.decNullable TsLean.Oracle.decStr)
    let f4 ← TsLean.Oracle.reqField fields "10" TsLean.Oracle.decNum
    let f5 ← TsLean.Oracle.reqField fields "2" TsLean.Oracle.decStr
    pure ({ actor := f0, «at» := f1, note := f2, reviewer := f3, «10» := f4, «2» := f5 } : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f)
  /-- `RecordLabelScore-167c032cb223` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordLabelScoreᵤ002D167c032cb223 (x : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("score", TsLean.Oracle.encNum x.score)] ++ [("label", TsLean.Oracle.encStr x.label)])
  /-- `{rec}` → `RecordLabelScore-167c032cb223`: declared fields only, required fields present. -/
  def dec_Record_RecordLabelScoreᵤ002D167c032cb223 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223 := do
    let fields ← TsLean.Oracle.recFields ["score", "label"] v
    let f0 ← TsLean.Oracle.reqField fields "score" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    pure ({ score := f0, label := f1 } : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223)
end TsLeanCorpus.Apps.JsonKeys.Codec

namespace TsLeanCorpus.Apps.JsonKeys
-- generated from apps/json-keys.ts — do not edit
def amountField {ε : Type} (amount : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_1 ← TsLean.Json.stringify TsLean.Json.num amount
    return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "\"amount\":") stringify_1)
def auditEntry {ε : Type} (actor : TsLean.JsString) (count : TsLean.JsNum) (note : (Option TsLean.JsString)) (reviewer : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let add_2 ← TsLean.JsNum.add count (TsLean.JsNum.int 1)
    let stringify_5 ← TsLean.Json.stringify (TsLean.Json.object [(TsLean.Json.member "2" TsLean.Json.str (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r_4.«2»)), (TsLean.Json.member "10" TsLean.Json.num (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r_4.«10»)), (TsLean.Json.member "actor" TsLean.Json.str (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r_4.actor)), (TsLean.Json.member "at" (TsLean.Json.object [(TsLean.Json.member "y" TsLean.Json.num (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r_4.y)), (TsLean.Json.member "x" TsLean.Json.num (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r_4.x))]) (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r_4.«at»)), (TsLean.Json.optMember "note" TsLean.Json.str (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r_4.note)), (TsLean.Json.member "reviewer" (TsLean.Json.nullable TsLean.Json.str) (fun (r_4 : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r_4.reviewer))]) ({ actor := actor, «at» := ({ x := add_2, y := count } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd), note := note, reviewer := (match reviewer with | some present_3 => some present_3 | none => none), «10» := count, «2» := actor } : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f)
    return stringify_5
def countOrNull {ε : Type} (count : (Option TsLean.JsNum)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_7 ← TsLean.Json.stringify (TsLean.Json.nullable TsLean.Json.num) (match count with | some present_6 => some present_6 | none => none)
    return stringify_7
def groupingKey {ε : Type} (subjectId : TsLean.JsString) (resourceId : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_9 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str)) (TsLean.List.ofArray [(some subjectId), (match resourceId with | some present_8 => some present_8 | none => none)])
    return stringify_9
def labelledScores {ε : Type} (label : TsLean.JsString) (score : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let mul_10 ← TsLean.JsNum.mul score (TsLean.JsNum.int 2)
    let stringify_12 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.object [(TsLean.Json.member "score" TsLean.Json.num (fun (r_11 : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223) => r_11.score)), (TsLean.Json.member "label" TsLean.Json.str (fun (r_11 : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223) => r_11.label))])) (TsLean.List.ofArray [({ score := score, label := label } : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223), ({ score := mul_10, label := (TsLean.JsString.append label (TsLean.JsString.ofUtf16 "!")) } : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223)])
    return stringify_12
def namePairs {ε : Type} (first : TsLean.JsString) (second : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_13 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.array TsLean.Json.str)) (TsLean.List.ofArray [(TsLean.List.ofArray [first, second]), (TsLean.List.ofArray [second])])
    return stringify_13
def noteLine {ε : Type} (note : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_14 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str)) (TsLean.List.ofArray [note])
    return stringify_14
def pointLine {ε : Type} (x : TsLean.JsNum) (y : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_16 ← TsLean.Json.stringify (TsLean.Json.object [(TsLean.Json.member "x" TsLean.Json.num (fun (r_15 : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r_15.x)), (TsLean.Json.member "y" TsLean.Json.num (fun (r_15 : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r_15.y))]) ({ x := x, y := y } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd)
    return stringify_16
def pointLineYFirst {ε : Type} (x : TsLean.JsNum) (y : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_18 ← TsLean.Json.stringify (TsLean.Json.object [(TsLean.Json.member "y" TsLean.Json.num (fun (r_17 : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r_17.y)), (TsLean.Json.member "x" TsLean.Json.num (fun (r_17 : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r_17.x))]) ({ x := x, y := y } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd)
    return stringify_18
def quotedLabel {ε : Type} (label : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_19 ← TsLean.Json.stringify TsLean.Json.str label
    return stringify_19
def scoresLine {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let add_20 ← TsLean.JsNum.add a b
    let stringify_21 ← TsLean.Json.stringify (TsLean.Json.array TsLean.Json.num) (TsLean.List.ofArray [a, b, add_20])
    return stringify_21
def settingsLine {ε : Type} (enabled : Bool) (retries : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let settings := (enabled, retries)
    let stringify_22 ← TsLean.Json.stringify (TsLean.Json.tuple (TsLean.Json.tupleCons TsLean.Json.bool (TsLean.Json.tupleLast TsLean.Json.num))) settings
    return stringify_22
def tabbedLabel {ε : Type} (label : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_23 ← TsLean.Json.stringify TsLean.Json.str (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append label (TsLean.JsString.ofUtf16 "\t")) label) (TsLean.JsString.ofUtf16 "\n"))
    return stringify_23
end TsLeanCorpus.Apps.JsonKeys

namespace TsLeanCorpus.Apps.JsonKeys
-- extern signatures for apps/json-keys.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.JsonKeys
