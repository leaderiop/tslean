import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.JsonParse
-- generated from apps/json-parse.ts — do not edit
/-- `Settings`: the canonical shape `Shape_label_retries_verbose_8a4d838c` (structural identity, T-P2-09-F4). -/
abbrev Record_Settings := TsLeanCorpus.Shapes.Shape_label_retries_verbose_8a4d838c
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `RecordScore-34a24b1df08d`: the canonical shape `Shape_score_5378f8b1` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordScoreᵤ002D34a24b1df08d := TsLeanCorpus.Shapes.Shape_score_5378f8b1
end TsLeanCorpus.Apps.JsonParse

namespace TsLeanCorpus.Apps.JsonParse.Codec
  -- codecs of apps/json-parse.ts's records and unions (T-VAL-05) — do not edit
  /-- `Settings` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Settings (x : TsLeanCorpus.Apps.JsonParse.Record_Settings) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("retries", TsLean.Oracle.encNum x.retries)] ++ [("label", TsLean.Oracle.encStr x.label)] ++ TsLean.Oracle.optEnc "verbose" TsLean.Oracle.encBool x.verbose)
  /-- `{rec}` → `Settings`: declared fields only, required fields present. -/
  def dec_Record_Settings (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonParse.Record_Settings := do
    let fields ← TsLean.Oracle.recFields ["retries", "label", "verbose"] v
    let f0 ← TsLean.Oracle.reqField fields "retries" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "verbose" TsLean.Oracle.decBool
    pure ({ retries := f0, label := f1, verbose := f2 } : TsLeanCorpus.Apps.JsonParse.Record_Settings)
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.JsonParse.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonParse.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.JsonParse.Record_Recordᵤ002D2d9b305be449)
  /-- `RecordScore-34a24b1df08d` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordScoreᵤ002D34a24b1df08d (x : TsLeanCorpus.Apps.JsonParse.Record_RecordScoreᵤ002D34a24b1df08d) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("score", (TsLean.Oracle.encNullable TsLean.Oracle.encNum) x.score)])
  /-- `{rec}` → `RecordScore-34a24b1df08d`: declared fields only, required fields present. -/
  def dec_Record_RecordScoreᵤ002D34a24b1df08d (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonParse.Record_RecordScoreᵤ002D34a24b1df08d := do
    let fields ← TsLean.Oracle.recFields ["score"] v
    let f0 ← TsLean.Oracle.reqField fields "score" (TsLean.Oracle.decNullable TsLean.Oracle.decNum)
    pure ({ score := f0 } : TsLeanCorpus.Apps.JsonParse.Record_RecordScoreᵤ002D34a24b1df08d)
end TsLeanCorpus.Apps.JsonParse.Codec

namespace TsLeanCorpus.Apps.JsonParse
-- generated from apps/json-parse.ts — do not edit
def SAMPLE_TEXTS : (List TsLean.JsString) := (TsLean.List.ofArray [(TsLean.JsString.ofUtf16 "3"), (TsLean.JsString.ofUtf16 "-0"), (TsLean.JsString.ofUtf16 "1e2"), (TsLean.JsString.ofUtf16 "2.5"), (TsLean.JsString.ofUtf16 "9007199254740993"), (TsLean.JsString.ofUtf16 "null"), (TsLean.JsString.ofUtf16 "true"), (TsLean.JsString.ofUtf16 "\"text\""), (TsLean.JsString.ofUtf16 "[]"), (TsLean.JsString.ofUtf16 "[1,2,3]"), (TsLean.JsString.ofUtf16 "[\"a\",\"b\"]"), (TsLean.JsString.ofUtf16 "[\"a\",1]"), (TsLean.JsString.ofUtf16 "{}"), (TsLean.JsString.ofUtf16 "{\"retries\":3,\"label\":\"x\"}"), (TsLean.JsString.ofUtf16 "{\"label\":\"y\",\"retries\":1,\"verbose\":true,\"extra\":null}"), (TsLean.JsString.ofUtf16 "{\"retries\":\"3\",\"label\":\"x\"}"), (TsLean.JsString.ofUtf16 "{\"retries\":1,\"label\":\"a\",\"retries\":2}"), (TsLean.JsString.ofUtf16 "{\"b\":1,\"a\":2,\"1\":0}"), (TsLean.JsString.ofUtf16 "{\"score\":null}"), (TsLean.JsString.ofUtf16 "{\"score\":7}"), (TsLean.JsString.ofUtf16 " [ 1 , { } ] "), (TsLean.JsString.ofUtf16 "{\"retries\":3,"), (TsLean.JsString.ofUtf16 "[1,]")])
def entryCount (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let try_6 : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch
        (do
            let parse_1 ← TsLean.Json.parse TsLean.Json.syntaxError text
            let value := parse_1
            match value with
            | .arr value_kind_2 =>
              return (TsLean.Loop.Ctl.ret (TsLean.Array.length value_kind_2))
            | _ =>
              pure ()
            if (((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) then
              let keys_3 ← TsLean.Unknown.keys value
              return (TsLean.Loop.Ctl.ret (TsLean.Array.length keys_3))
            let neg_4 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
            return (TsLean.Loop.Ctl.ret neg_4)
          )
        (fun _ => do
            let neg_5 ← TsLean.JsNum.neg (TsLean.JsNum.int 2)
            return (TsLean.Loop.Ctl.ret neg_5)
          )
    match try_6 with
    | .ret ret_7 =>
        return ret_7
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def isObjectText (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let try_9 : TsLean.Loop.Ctl Bool ← TsLean.tryCatch
        (do
            let parse_8 ← TsLean.Json.parse TsLean.Json.syntaxError text
            let value := parse_8
            return (TsLean.Loop.Ctl.ret ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value))))
          )
        (fun _ => do
            return (TsLean.Loop.Ctl.ret false)
          )
    match try_9 with
    | .ret ret_10 =>
        return ret_10
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def retryCount (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let try_16 : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch
        (do
            let parse_11 ← TsLean.Json.parse TsLean.Json.syntaxError text
            let value := parse_11
            let cond_14 ← match value with
              | .num value_kind_12 => do
                pure value_kind_12
              | _ => do
                let neg_13 ← TsLean.JsNum.neg (TsLean.JsNum.int 2)
                pure neg_13
            return (TsLean.Loop.Ctl.ret cond_14)
          )
        (fun _ => do
            let neg_15 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
            return (TsLean.Loop.Ctl.ret neg_15)
          )
    match try_16 with
    | .ret ret_17 =>
        return ret_17
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def scoreOf (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let try_22 : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch
        (do
            let parseAs_20 ← TsLean.Json.parseAs (TsLean.Json.dObject (fun fs_18 => (TsLean.Json.dField fs_18 "score" (TsLean.Json.dNullable TsLean.Json.dNum)).bind (fun v_19 => some ({ score := v_19 } : TsLeanCorpus.Apps.JsonParse.Record_RecordScoreᵤ002D34a24b1df08d)))) TsLean.Json.syntaxError text
            -- assumeCast a:cast.4
            let parsed := parseAs_20
            return (TsLean.Loop.Ctl.ret (TsLean.Logic.nullish parsed.score (fun () => (TsLean.JsNum.int 0))))
          )
        (fun _ => do
            let neg_21 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
            return (TsLean.Loop.Ctl.ret neg_21)
          )
    match try_22 with
    | .ret ret_23 =>
        return ret_23
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def settingsLabel (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue TsLean.JsString :=
  do
    let try_29 : TsLean.Loop.Ctl TsLean.JsString ← TsLean.tryCatch
        (do
            let parseAs_28 ← TsLean.Json.parseAs (TsLean.Json.dObject (fun fs_24 => (TsLean.Json.dField fs_24 "retries" TsLean.Json.dNum).bind (fun v_25 => (TsLean.Json.dField fs_24 "label" TsLean.Json.dStr).bind (fun v_26 => (TsLean.Json.dOptField fs_24 "verbose" TsLean.Json.dBool).bind (fun v_27 => some ({ retries := v_25, label := v_26, verbose := v_27 } : TsLeanCorpus.Apps.JsonParse.Record_Settings)))))) TsLean.Json.syntaxError text
            -- assumeCast a:cast.2
            let settings := parseAs_28
            return (TsLean.Loop.Ctl.ret (if (settings.verbose == true) then (TsLean.JsString.append settings.label (TsLean.JsString.ofUtf16 "!")) else settings.label))
          )
        (fun _ => do
            return (TsLean.Loop.Ctl.ret (TsLean.JsString.ofUtf16 ""))
          )
    match try_29 with
    | .ret ret_30 =>
        return ret_30
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def settingsRetries (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let try_37 : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch
        (do
            let parseAs_35 ← TsLean.Json.parseAs (TsLean.Json.dObject (fun fs_31 => (TsLean.Json.dField fs_31 "retries" TsLean.Json.dNum).bind (fun v_32 => (TsLean.Json.dField fs_31 "label" TsLean.Json.dStr).bind (fun v_33 => (TsLean.Json.dOptField fs_31 "verbose" TsLean.Json.dBool).bind (fun v_34 => some ({ retries := v_32, label := v_33, verbose := v_34 } : TsLeanCorpus.Apps.JsonParse.Record_Settings)))))) TsLean.Json.syntaxError text
            -- assumeCast a:cast.1
            let settings := parseAs_35
            return (TsLean.Loop.Ctl.ret settings.retries)
          )
        (fun _ => do
            let neg_36 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
            return (TsLean.Loop.Ctl.ret neg_36)
          )
    match try_37 with
    | .ret ret_38 =>
        return ret_38
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def tagCount (text : TsLean.JsString) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let try_41 : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch
        (do
            let parseAs_39 ← TsLean.Json.parseAs (TsLean.Json.dArray TsLean.Json.dStr) TsLean.Json.syntaxError text
            -- assumeCast a:cast.3
            return (TsLean.Loop.Ctl.ret (TsLean.Array.length parseAs_39))
          )
        (fun _ => do
            let neg_40 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
            return (TsLean.Loop.Ctl.ret neg_40)
          )
    match try_41 with
    | .ret ret_42 =>
        return ret_42
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
end TsLeanCorpus.Apps.JsonParse

namespace TsLeanCorpus.Apps.JsonParse
-- extern signatures for apps/json-parse.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.JsonParse
