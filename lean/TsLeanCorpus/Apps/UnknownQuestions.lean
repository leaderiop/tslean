import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.UnknownQuestions
-- generated from apps/unknown-questions.ts — do not edit
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
end TsLeanCorpus.Apps.UnknownQuestions

namespace TsLeanCorpus.Apps.UnknownQuestions.Codec
  -- codecs of apps/unknown-questions.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.UnknownQuestions.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.UnknownQuestions.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.UnknownQuestions.Record_Recordᵤ002D2d9b305be449)
end TsLeanCorpus.Apps.UnknownQuestions.Codec

namespace TsLeanCorpus.Apps.UnknownQuestions
-- generated from apps/unknown-questions.ts — do not edit
def NAMES : (List TsLean.JsString) := (TsLean.List.ofArray [(TsLean.JsString.ofUtf16 "constructor"), (TsLean.JsString.ofUtf16 "hasOwnProperty"), (TsLean.JsString.ofUtf16 "isPrototypeOf"), (TsLean.JsString.ofUtf16 "propertyIsEnumerable"), (TsLean.JsString.ofUtf16 "toLocaleString"), (TsLean.JsString.ofUtf16 "toString"), (TsLean.JsString.ofUtf16 "valueOf"), (TsLean.JsString.ofUtf16 "__proto__"), (TsLean.JsString.ofUtf16 "__defineGetter__"), (TsLean.JsString.ofUtf16 "__defineSetter__"), (TsLean.JsString.ofUtf16 "__lookupGetter__"), (TsLean.JsString.ofUtf16 "__lookupSetter__"), (TsLean.JsString.ofUtf16 "other")])
def isPlainObject {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) && (!(TsLean.Unknown.isArray v)))
def anyValue {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let isPlainObject_1 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let cond_3 ← if isPlainObject_1 then do
        let prop_2 ← TsLean.Unknown.getProp v k
        pure prop_2
      else do
        pure (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none"))
    return cond_3
def elementsOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsNum :=
  do
    let cond_6 ← match v with
      | .arr v_kind_4 => do
        pure (TsLean.Array.length v_kind_4)
      | _ => do
        let neg_5 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
        pure neg_5
    return cond_6
def firstOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let and_9 ← if (TsLean.Unknown.isArray v) then do
        let v_kind_7 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let gt_8 ← TsLean.JsNum.gt (TsLean.Array.length v_kind_7) (TsLean.JsNum.int 0)
        pure gt_8
      else do
        pure false
    let cond_11 ← if and_9 then do
        let v_kind_10 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ((TsLean.Array.getIndex v_kind_10 (TsLean.JsNum.int 0)).getD TsLean.Unknown.undef)
      else do
        pure (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none"))
    return cond_11
def hasKey {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    let and_13 ← if ((((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) && (!(TsLean.Unknown.isArray v))) then do
        let getDM_12 ← _root_.Option.getDM (TsLean.Unknown.hasProperty v k) (TsLean.failModel TsLean.ModelError.unsupported)
        pure getDM_12
      else do
        pure false
    return and_13
def hasToString {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_15 ← if ((((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) && (!(TsLean.Unknown.isArray v))) then do
        let getDM_14 ← _root_.Option.getDM (TsLean.Unknown.hasProperty v (TsLean.JsString.ofUtf16 "toString")) (TsLean.failModel TsLean.ModelError.unsupported)
        pure getDM_14
      else do
        pure false
    return and_15
def hasUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let hasKey_16 ← TsLeanCorpus.Apps.UnknownQuestions.hasKey (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [((TsLean.JsString.ofUtf16 "a"), TsLean.Unknown.undef), ((TsLean.JsString.ofUtf16 "b"), v)])))) (TsLean.JsString.ofUtf16 "a")
    return hasKey_16
def isIn {ε : Type} (xs : (List TsLean.Unknown)) (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let includes_17 ← TsLean.Unknown.includes xs v
    return includes_17
def isList {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (TsLean.Unknown.isArray v)
def isNull {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (TsLean.Unknown.isNull v)
def isNumber {ε : Type} (v : TsLean.Unknown) (n : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let and_20 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "number")) then do
        let v_kind_18 ← (TsLean.Unknown.asNum v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let eq_19 ← TsLean.JsNum.strictEq v_kind_18 n
        pure eq_19
      else do
        pure false
    return and_20
def isText {ε : Type} (v : TsLean.Unknown) (s : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    let and_22 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string")) then do
        let v_kind_21 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (v_kind_21 == s)
      else do
        pure false
    return and_22
def isTrue {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_24 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "boolean")) then do
        let v_kind_23 ← (TsLean.Unknown.asBool v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure v_kind_23
      else do
        pure false
    return and_24
def isTruthyText {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_26 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string")) then do
        let v_kind_25 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (!(!((!v_kind_25.units.isEmpty) : Bool)))
      else do
        pure false
    return and_26
def isUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (TsLean.Unknown.isUndef v)
def itself {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.Unknown :=
  do
    return v
def keysOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let cond_28 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let keys_27 ← TsLean.Unknown.keys v
        pure keys_27
      else do
        pure (TsLean.List.ofArray [] : (List TsLean.JsString))
    return cond_28
def kindOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.Unknown.typeOf v)
def kindsOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let kindOf_29 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf TsLean.Unknown.undef
    let kindOf_30 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf TsLean.Unknown.null
    let kindOf_31 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf (TsLean.Unknown.num TsLean.JsNum.nan)
    let kindOf_32 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf v
    return (TsLean.List.ofArray [kindOf_29, kindOf_30, kindOf_31, kindOf_32])
def names {ε : Type} (r : (TsLean.JsMap TsLean.Unknown)) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let mapM_33 ← TsLean.Array.mapM (fun (pat' : (TsLean.JsString × TsLean.Unknown)) => do
        let k := pat'.1
        return k) (TsLean.JsMap.ownEntries r)
    return mapM_33
def namesOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let isPlainObject_34 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let cond_37 ← if isPlainObject_34 then do
        let v_kind_35 ← (TsLean.Unknown.asObj v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let names_36 ← TsLeanCorpus.Apps.UnknownQuestions.names v_kind_35
        pure names_36
      else do
        pure (TsLean.List.ofArray [] : (List TsLean.JsString))
    return cond_37
def nanIn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isIn_38 ← TsLeanCorpus.Apps.UnknownQuestions.isIn (TsLean.List.ofArray [(TsLean.Unknown.num TsLean.JsNum.nan), v]) (TsLean.Unknown.num TsLean.JsNum.nan)
    return isIn_38
def nullIn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isIn_39 ← TsLeanCorpus.Apps.UnknownQuestions.isIn (TsLean.List.ofArray [TsLean.Unknown.undef, v]) TsLean.Unknown.null
    return isIn_39
def ownValue {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let isPlainObject_40 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let and_42 ← if isPlainObject_40 then do
        let hasOwn_41 ← TsLean.Unknown.hasOwn v k
        pure hasOwn_41
      else do
        pure false
    let cond_44 ← if and_42 then do
        let prop_43 ← TsLean.Unknown.getProp v k
        pure prop_43
      else do
        pure (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none"))
    return cond_44
def nullValue {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let ownValue_45 ← TsLeanCorpus.Apps.UnknownQuestions.ownValue (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [((TsLean.JsString.ofUtf16 "a"), TsLean.Unknown.null), ((TsLean.JsString.ofUtf16 "b"), v)])))) (TsLean.JsString.ofUtf16 "a")
    return ownValue_45
def ownsKey {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    let and_47 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let hasOwn_46 ← TsLean.Unknown.hasOwn v k
        pure hasOwn_46
      else do
        pure false
    return and_47
def ownsUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let ownsKey_48 ← TsLeanCorpus.Apps.UnknownQuestions.ownsKey (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [((TsLean.JsString.ofUtf16 "a"), TsLean.Unknown.undef), ((TsLean.JsString.ofUtf16 "b"), v)])))) (TsLean.JsString.ofUtf16 "a")
    return ownsKey_48
def recordOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (TsLean.JsMap TsLean.Unknown) :=
  do
    let isPlainObject_49 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let cond_51 ← if isPlainObject_49 then do
        let v_kind_50 ← (TsLean.Unknown.asObj v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure v_kind_50
      else do
        pure (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown))))
    return cond_51
def standardNames {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List Bool) :=
  do
    let mapM_53 ← TsLean.Array.mapM (fun (k : TsLean.JsString) => do
        let hasKey_52 ← TsLeanCorpus.Apps.UnknownQuestions.hasKey v k
        pure hasKey_52) TsLeanCorpus.Apps.UnknownQuestions.NAMES
    return mapM_53
def undefinedIn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isIn_54 ← TsLeanCorpus.Apps.UnknownQuestions.isIn (TsLean.List.ofArray [TsLean.Unknown.null, v]) TsLean.Unknown.undef
    return isIn_54
def unitsOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsNum :=
  do
    let cond_57 ← match v with
      | .str v_kind_55 => do
        pure (TsLean.JsString.length v_kind_55)
      | _ => do
        let neg_56 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
        pure neg_56
    return cond_57
def valuesOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.Unknown) :=
  do
    let cond_59 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let values_58 ← TsLean.Unknown.values v
        pure values_58
      else do
        pure (TsLean.List.ofArray [] : (List TsLean.Unknown))
    return cond_59
end TsLeanCorpus.Apps.UnknownQuestions

namespace TsLeanCorpus.Apps.UnknownQuestions
-- extern signatures for apps/unknown-questions.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.UnknownQuestions
