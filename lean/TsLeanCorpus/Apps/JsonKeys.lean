import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.JsonKeys
-- generated from apps/json-keys.ts — do not edit
end TsLeanCorpus.Apps.JsonKeys

namespace TsLeanCorpus.Apps.JsonKeys
-- generated from apps/json-keys.ts — do not edit
def amountField {ε : Type} (amount : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_1 ← TsLean.Json.stringify TsLean.Json.num amount
    return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "\"amount\":") stringify_1)
def countOrNull {ε : Type} (count : (Option TsLean.JsNum)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_3 ← TsLean.Json.stringify (TsLean.Json.nullable TsLean.Json.num) (match count with | some present_2 => some present_2 | none => none)
    return stringify_3
def groupingKey {ε : Type} (subjectId : TsLean.JsString) (resourceId : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_5 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str)) (TsLean.List.ofArray [(some subjectId), (match resourceId with | some present_4 => some present_4 | none => none)])
    return stringify_5
def namePairs {ε : Type} (first : TsLean.JsString) (second : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_6 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.array TsLean.Json.str)) (TsLean.List.ofArray [(TsLean.List.ofArray [first, second]), (TsLean.List.ofArray [second])])
    return stringify_6
def noteLine {ε : Type} (note : (Option TsLean.JsString)) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_7 ← TsLean.Json.stringify (TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str)) (TsLean.List.ofArray [note])
    return stringify_7
def quotedLabel {ε : Type} (label : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_8 ← TsLean.Json.stringify TsLean.Json.str label
    return stringify_8
def scoresLine {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let add_9 ← TsLean.JsNum.add a b
    let stringify_10 ← TsLean.Json.stringify (TsLean.Json.array TsLean.Json.num) (TsLean.List.ofArray [a, b, add_9])
    return stringify_10
def settingsLine {ε : Type} (enabled : Bool) (retries : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let settings := (enabled, retries)
    let stringify_11 ← TsLean.Json.stringify (TsLean.Json.tuple (TsLean.Json.tupleCons TsLean.Json.bool (TsLean.Json.tupleLast TsLean.Json.num))) settings
    return stringify_11
def tabbedLabel {ε : Type} (label : TsLean.JsString) : TsLean.JsResult ε TsLean.JsString :=
  do
    let stringify_12 ← TsLean.Json.stringify TsLean.Json.str (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append label (TsLean.JsString.ofUtf16 "\t")) label) (TsLean.JsString.ofUtf16 "\n"))
    return stringify_12
end TsLeanCorpus.Apps.JsonKeys

namespace TsLeanCorpus.Apps.JsonKeys
-- extern signatures for apps/json-keys.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.JsonKeys
