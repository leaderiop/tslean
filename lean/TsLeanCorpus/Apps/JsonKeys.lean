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
  -- no codec for Record102ActorAtNoteReviewer-365621ec807f: field reviewer: an option whose none is null has no tsl-value/0 encoding (null is not a value, EL-COMP-009 §1)
  /-- `RecordXY-5b5a22a736cd` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordXYᵤ002D5b5a22a736cd (x : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("x", TsLean.Oracle.encNum x.x)] ++ [("y", TsLean.Oracle.encNum x.y)])
  /-- `{rec}` → `RecordXY-5b5a22a736cd`: declared fields only, required fields present. -/
  def dec_Record_RecordXYᵤ002D5b5a22a736cd (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd := do
    let fields ← TsLean.Oracle.recFields ["x", "y"] v
    let f0 ← TsLean.Oracle.reqField fields "x" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "y" TsLean.Oracle.decNum
    pure ({ x := f0, y := f1 } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd)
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
    let stringify_4 ← TsLean.Json.stringify (TsLean.Json.object [(TsLean.Json.member "2" TsLean.Json.str (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r.«2»)), (TsLean.Json.member "10" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r.«10»)), (TsLean.Json.member "actor" TsLean.Json.str (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r.actor)), (TsLean.Json.member "at" (TsLean.Json.object [(TsLean.Json.member "y" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r.y)), (TsLean.Json.member "x" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r.x))]) (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r.«at»)), (TsLean.Json.optMember "note" TsLean.Json.str (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r.note)), (TsLean.Json.member "reviewer" (TsLean.Json.nullable TsLean.Json.str) (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f) => r.reviewer))]) ({ actor := actor, «at» := ({ x := add_2, y := count } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd), note := note, reviewer := (match reviewer with | some present_3 => some present_3 | none => none), «10» := count, «2» := actor } : TsLeanCorpus.Apps.JsonKeys.Record_Record102ActorAtNoteReviewerᵤ002D365621ec807f)
    return stringify_4
def countOrNull {ε : Type} (count : (Option TsLean.JsNum)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_6 ← TsLean.Json.stringify (TsLean.Json.nullable TsLean.Json.num) (match count with | some present_5 => some present_5 | none => none)
    return stringify_6
def groupingKey {ε : Type} (subjectId : TsLean.JsString) (resourceId : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_8 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str)) (TsLean.List.ofArray [(some subjectId), (match resourceId with | some present_7 => some present_7 | none => none)])
    return stringify_8
def labelledScores {ε : Type} (label : TsLean.JsString) (score : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let mul_9 ← TsLean.JsNum.mul score (TsLean.JsNum.int 2)
    let stringify_10 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.object [(TsLean.Json.member "score" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223) => r.score)), (TsLean.Json.member "label" TsLean.Json.str (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223) => r.label))])) (TsLean.List.ofArray [({ score := score, label := label } : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223), ({ score := mul_9, label := (TsLean.JsString.append label (TsLean.JsString.ofUtf16 "!")) } : TsLeanCorpus.Apps.JsonKeys.Record_RecordLabelScoreᵤ002D167c032cb223)])
    return stringify_10
def namePairs {ε : Type} (first : TsLean.JsString) (second : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_11 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.array TsLean.Json.str)) (TsLean.List.ofArray [(TsLean.List.ofArray [first, second]), (TsLean.List.ofArray [second])])
    return stringify_11
def noteLine {ε : Type} (note : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_12 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str)) (TsLean.List.ofArray [note])
    return stringify_12
def pointLine {ε : Type} (x : TsLean.JsNum) (y : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_13 ← TsLean.Json.stringify (TsLean.Json.object [(TsLean.Json.member "x" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r.x)), (TsLean.Json.member "y" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r.y))]) ({ x := x, y := y } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd)
    return stringify_13
def pointLineYFirst {ε : Type} (x : TsLean.JsNum) (y : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_14 ← TsLean.Json.stringify (TsLean.Json.object [(TsLean.Json.member "y" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r.y)), (TsLean.Json.member "x" TsLean.Json.num (fun (r : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd) => r.x))]) ({ x := x, y := y } : TsLeanCorpus.Apps.JsonKeys.Record_RecordXYᵤ002D5b5a22a736cd)
    return stringify_14
def quotedLabel {ε : Type} (label : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_15 ← TsLean.Json.stringify TsLean.Json.str label
    return stringify_15
def scoresLine {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let add_16 ← TsLean.JsNum.add a b
    let stringify_17 ← TsLean.Json.stringify (TsLean.Json.array TsLean.Json.num) (TsLean.List.ofArray [a, b, add_16])
    return stringify_17
def settingsLine {ε : Type} (enabled : Bool) (retries : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let settings := (enabled, retries)
    let stringify_18 ← TsLean.Json.stringify (TsLean.Json.tuple (TsLean.Json.tupleCons TsLean.Json.bool (TsLean.Json.tupleLast TsLean.Json.num))) settings
    return stringify_18
def tabbedLabel {ε : Type} (label : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_19 ← TsLean.Json.stringify TsLean.Json.str (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append label (TsLean.JsString.ofUtf16 "\t")) label) (TsLean.JsString.ofUtf16 "\n"))
    return stringify_19
end TsLeanCorpus.Apps.JsonKeys

namespace TsLeanCorpus.Apps.JsonKeys
-- extern signatures for apps/json-keys.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.JsonKeys
