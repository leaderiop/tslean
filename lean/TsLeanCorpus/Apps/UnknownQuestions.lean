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
/-- `EnumNullOther`: a union of string literals (null | other). -/
abbrev Enum_EnumNullOther := TsLean.JsString
/-- `EnumANone`: a union of string literals (a | none). -/
abbrev Enum_EnumANone := TsLean.JsString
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
def andOne {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.Unknown) :=
  do
    return (match v with | .arr v_kind_1 => (v_kind_1 ++ (TsLean.List.ofArray [(TsLean.Unknown.num (TsLean.JsNum.int 1))])) | _ => (TsLean.List.ofArray [] : (List TsLean.Unknown)))
def isPlainObject {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) && (!(TsLean.Unknown.isArray v)))
def anyValue {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let isPlainObject_2 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let cond_4 ← if isPlainObject_2 then do
        let prop_3 ← TsLean.Unknown.getProp v k
        pure prop_3
      else do
        pure (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none"))
    return cond_4
def boolArm {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (match v with | .bool v_kind_5 => v_kind_5 | _ => true)
def elementAt {ε : Type} (v : TsLean.Unknown) (i : TsLean.JsNum) : TsLean.JsResult ε TsLean.Unknown :=
  do
    return (match v with | .arr v_kind_6 => ((TsLean.Array.getIndex v_kind_6 i).getD TsLean.Unknown.undef) | _ => (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none")))
def elementsOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsNum :=
  do
    let cond_9 ← match v with
      | .arr v_kind_7 => do
        pure (TsLean.Array.length v_kind_7)
      | _ => do
        let neg_8 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
        pure neg_8
    return cond_9
def everyText {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_12 ← if (TsLean.Unknown.isArray v) then do
        let v_kind_10 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let everyM_11 ← TsLean.Array.everyM (fun (x : TsLean.Unknown) => do
            pure ((TsLean.Unknown.typeOf x) == (TsLean.JsString.ofUtf16 "string"))) v_kind_10
        pure everyM_11
      else do
        pure false
    return and_12
def firstOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let and_15 ← if (TsLean.Unknown.isArray v) then do
        let v_kind_13 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let gt_14 ← TsLean.JsNum.gt (TsLean.Array.length v_kind_13) (TsLean.JsNum.int 0)
        pure gt_14
      else do
        pure false
    let cond_17 ← if and_15 then do
        let v_kind_16 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ((TsLean.Array.getIndex v_kind_16 (TsLean.JsNum.int 0)).getD TsLean.Unknown.undef)
      else do
        pure (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none"))
    return cond_17
def forgotten {ε : Type} (b : Bool) (n : TsLean.JsNum) (s : TsLean.JsString) (xs : (List TsLean.JsString)) : TsLean.JsResult ε (List TsLean.Unknown) :=
  do
    return (TsLean.List.ofArray [(TsLean.Unknown.bool b), (TsLean.Unknown.num n), (TsLean.Unknown.str s), (TsLean.Unknown.arr (_root_.List.map (fun x => (TsLean.Unknown.str x)) xs)), TsLean.Unknown.null, TsLean.Unknown.undef])
def hasKey {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    let and_19 ← if ((((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) && (!(TsLean.Unknown.isArray v))) then do
        let getDM_18 ← _root_.Option.getDM (TsLean.Unknown.hasProperty v k) (TsLean.failModel TsLean.ModelError.unsupported)
        pure getDM_18
      else do
        pure false
    return and_19
def hasToString {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_21 ← if ((((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) && (!(TsLean.Unknown.isArray v))) then do
        let getDM_20 ← _root_.Option.getDM (TsLean.Unknown.hasProperty v (TsLean.JsString.ofUtf16 "toString")) (TsLean.failModel TsLean.ModelError.unsupported)
        pure getDM_20
      else do
        pure false
    return and_21
def hasUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let hasKey_22 ← TsLeanCorpus.Apps.UnknownQuestions.hasKey (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [((TsLean.JsString.ofUtf16 "a"), TsLean.Unknown.undef), ((TsLean.JsString.ofUtf16 "b"), v)])))) (TsLean.JsString.ofUtf16 "a")
    return hasKey_22
def holdsUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    if (!(TsLean.Unknown.isArray v)) then
      return false
    let v_kind_23 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
    for x in v_kind_23 do
      if (TsLean.Unknown.isUndef x) then
        return true
    return false
def isIn {ε : Type} (xs : (List TsLean.Unknown)) (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let includes_24 ← TsLean.Unknown.includes xs v
    return includes_24
def isLetterA {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_26 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string")) then do
        let v_kind_25 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (v_kind_25 == (TsLean.JsString.ofUtf16 "a"))
      else do
        pure false
    return and_26
def isList {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (TsLean.Unknown.isArray v)
def isNoText {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (!((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string")))
def isNotNull {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (!(TsLean.Unknown.isNull v))
def isNotUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (!(TsLean.Unknown.isUndef v))
def isNull {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (TsLean.Unknown.isNull v)
def isNumber {ε : Type} (v : TsLean.Unknown) (n : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let and_29 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "number")) then do
        let v_kind_27 ← (TsLean.Unknown.asNum v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let eq_28 ← TsLean.JsNum.strictEq v_kind_27 n
        pure eq_28
      else do
        pure false
    return and_29
def isText {ε : Type} (v : TsLean.Unknown) (s : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    let and_31 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string")) then do
        let v_kind_30 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (v_kind_30 == s)
      else do
        pure false
    return and_31
def isTrue {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_33 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "boolean")) then do
        let v_kind_32 ← (TsLean.Unknown.asBool v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure v_kind_32
      else do
        pure false
    return and_33
def isTruthyText {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_35 ← if ((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string")) then do
        let v_kind_34 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (!(!((!v_kind_34.units.isEmpty) : Bool)))
      else do
        pure false
    return and_35
def isUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (TsLean.Unknown.isUndef v)
def itself {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.Unknown :=
  do
    return v
def keysOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let cond_37 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let keys_36 ← TsLean.Unknown.keys v
        pure keys_36
      else do
        pure (TsLean.List.ofArray [] : (List TsLean.JsString))
    return cond_37
def kindBySwitch {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsString :=
  do
    let switch_38 := (TsLean.Unknown.typeOf v)
    if (switch_38 == (TsLean.JsString.ofUtf16 "string")) then
      return (TsLean.JsString.ofUtf16 "a text")
    else if (switch_38 == (TsLean.JsString.ofUtf16 "undefined")) then
      return (TsLean.JsString.ofUtf16 "nothing")
    else if (switch_38 == (TsLean.JsString.ofUtf16 "object")) then
      return (TsLean.JsString.ofUtf16 "an object or null")
    else
      return (TsLean.JsString.ofUtf16 "another")
    TsLean.failModel TsLean.ModelError.unsupported
def kindOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.Unknown.typeOf v)
def kindOfEach {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let cond_41 ← match v with
      | .arr v_kind_39 => do
        let mapM_40 ← TsLean.Array.mapM (fun (x : TsLean.Unknown) => do
            pure (TsLean.Unknown.typeOf x)) v_kind_39
        pure mapM_40
      | _ => do
        pure (TsLean.List.ofArray [] : (List TsLean.JsString))
    return cond_41
def kindsOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let kindOf_42 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf TsLean.Unknown.undef
    let kindOf_43 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf TsLean.Unknown.null
    let kindOf_44 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf (TsLean.Unknown.num TsLean.JsNum.nan)
    let kindOf_45 ← TsLeanCorpus.Apps.UnknownQuestions.kindOf v
    return (TsLean.List.ofArray [kindOf_42, kindOf_43, kindOf_44, kindOf_45])
def letterA {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsString :=
  do
    let isLetterA_46 ← TsLeanCorpus.Apps.UnknownQuestions.isLetterA v
    let cond_48 ← if isLetterA_46 then do
        let v_kind_47 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure v_kind_47
      else do
        pure (TsLean.JsString.ofUtf16 "none")
    return cond_48
def listHas {ε : Type} (v : TsLean.Unknown) (x : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_51 ← if (TsLean.Unknown.isArray v) then do
        let v_kind_49 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let includes_50 ← TsLean.Unknown.includes v_kind_49 x
        pure includes_50
      else do
        pure false
    return and_51
def names {ε : Type} (r : (TsLean.JsMap TsLean.Unknown)) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let mapM_52 ← TsLean.Array.mapM (fun (pat' : (TsLean.JsString × TsLean.Unknown)) => do
        let k := pat'.1
        return k) (TsLean.JsMap.ownEntries r)
    return mapM_52
def namesOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let isPlainObject_53 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let cond_56 ← if isPlainObject_53 then do
        let v_kind_54 ← (TsLean.Unknown.asObj v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let names_55 ← TsLeanCorpus.Apps.UnknownQuestions.names v_kind_54
        pure names_55
      else do
        pure (TsLean.List.ofArray [] : (List TsLean.JsString))
    return cond_56
def nanIn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isIn_57 ← TsLeanCorpus.Apps.UnknownQuestions.isIn (TsLean.List.ofArray [(TsLean.Unknown.num TsLean.JsNum.nan), v]) (TsLean.Unknown.num TsLean.JsNum.nan)
    return isIn_57
def notNullArm {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsString :=
  do
    let cond_59 ← if (!(TsLean.Unknown.isNull v)) then do
        pure (some (TsLean.JsString.ofUtf16 "other"))
      else do
        let v_kind_58 ← (TsLean.Unknown.asNull v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure none
    return (TsLean.Logic.nullish cond_59 (fun () => (TsLean.JsString.ofUtf16 "null")))
def notUndefinedArm {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (Option TsLean.JsString) :=
  do
    let cond_61 ← if (!(TsLean.Unknown.isUndef v)) then do
        pure (some (TsLean.JsString.ofUtf16 "other"))
      else do
        let v_kind_60 ← (TsLean.Unknown.asUndef v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure none
    return cond_61
def nullArm {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.Logic.nullish (match v with | .null => none | _ => (some (TsLean.JsString.ofUtf16 "other"))) (fun () => (TsLean.JsString.ofUtf16 "null")))
def nullIn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isIn_62 ← TsLeanCorpus.Apps.UnknownQuestions.isIn (TsLean.List.ofArray [TsLean.Unknown.undef, v]) TsLean.Unknown.null
    return isIn_62
def ownValue {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let isPlainObject_63 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let and_65 ← if isPlainObject_63 then do
        let hasOwn_64 ← TsLean.Unknown.hasOwn v k
        pure hasOwn_64
      else do
        pure false
    let cond_67 ← if and_65 then do
        let prop_66 ← TsLean.Unknown.getProp v k
        pure prop_66
      else do
        pure (TsLean.Unknown.str (TsLean.JsString.ofUtf16 "none"))
    return cond_67
def nullValue {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let ownValue_68 ← TsLeanCorpus.Apps.UnknownQuestions.ownValue (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [((TsLean.JsString.ofUtf16 "a"), TsLean.Unknown.null), ((TsLean.JsString.ofUtf16 "b"), v)])))) (TsLean.JsString.ofUtf16 "a")
    return ownValue_68
def numberArm {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsNum :=
  do
    let cond_71 ← match v with
      | .num v_kind_69 => do
        pure v_kind_69
      | _ => do
        let neg_70 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
        pure neg_70
    return cond_71
def ownsFirst {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_73 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let hasOwn_72 ← TsLean.Unknown.hasOwn v (TsLean.JsString.ofUtf16 "0")
        pure hasOwn_72
      else do
        pure false
    return and_73
def ownsKey {ε : Type} (v : TsLean.Unknown) (k : TsLean.JsString) : TsLean.JsResult ε Bool :=
  do
    let and_75 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let hasOwn_74 ← TsLean.Unknown.hasOwn v k
        pure hasOwn_74
      else do
        pure false
    return and_75
def ownsLength {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_77 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let hasOwn_76 ← TsLean.Unknown.hasOwn v (TsLean.JsString.ofUtf16 "length")
        pure hasOwn_76
      else do
        pure false
    return and_77
def ownsUndefined {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let ownsKey_78 ← TsLeanCorpus.Apps.UnknownQuestions.ownsKey (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [((TsLean.JsString.ofUtf16 "a"), TsLean.Unknown.undef), ((TsLean.JsString.ofUtf16 "b"), v)])))) (TsLean.JsString.ofUtf16 "a")
    return ownsKey_78
def plain {ε : Type} (r : (TsLean.JsMap TsLean.Unknown)) : TsLean.JsResult ε Bool :=
  do
    return ((true && true) && (!false))
def recordOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (TsLean.JsMap TsLean.Unknown) :=
  do
    let isPlainObject_79 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let cond_81 ← if isPlainObject_79 then do
        let v_kind_80 ← (TsLean.Unknown.asObj v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure v_kind_80
      else do
        pure (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown))))
    return cond_81
def sameKind {ε : Type} (v : TsLean.Unknown) (w : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((TsLean.Unknown.typeOf v) == (TsLean.Unknown.typeOf w))
def someNull {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let and_84 ← if (TsLean.Unknown.isArray v) then do
        let v_kind_82 ← (TsLean.Unknown.asArr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let someM_83 ← TsLean.Array.someM (fun (x : TsLean.Unknown) => do
            pure (TsLean.Unknown.isNull x)) v_kind_82
        pure someM_83
      else do
        pure false
    return and_84
def standardNames {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List Bool) :=
  do
    let mapM_86 ← TsLean.Array.mapM (fun (k : TsLean.JsString) => do
        let hasKey_85 ← TsLeanCorpus.Apps.UnknownQuestions.hasKey v k
        pure hasKey_85) TsLeanCorpus.Apps.UnknownQuestions.NAMES
    return mapM_86
def stillPlain {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isPlainObject_87 ← TsLeanCorpus.Apps.UnknownQuestions.isPlainObject v
    let and_90 ← if isPlainObject_87 then do
        let v_kind_88 ← (TsLean.Unknown.asObj v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let plain_89 ← TsLeanCorpus.Apps.UnknownQuestions.plain v_kind_88
        pure plain_89
      else do
        pure false
    return and_90
def undefinedArm {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (Option TsLean.JsString) :=
  do
    return (match v with | .undef => none | _ => (some (TsLean.JsString.ofUtf16 "other")))
def undefinedIn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    let isIn_91 ← TsLeanCorpus.Apps.UnknownQuestions.isIn (TsLean.List.ofArray [TsLean.Unknown.null, v]) TsLean.Unknown.undef
    return isIn_91
def unitsAfterReturn {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsNum :=
  do
    if (!((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "string"))) then
      let neg_92 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      return neg_92
    let v_kind_93 ← (TsLean.Unknown.asStr v).getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (TsLean.JsString.length v_kind_93)
def unitsOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε TsLean.JsNum :=
  do
    let cond_96 ← match v with
      | .str v_kind_94 => do
        pure (TsLean.JsString.length v_kind_94)
      | _ => do
        let neg_95 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
        pure neg_95
    return cond_96
def valuesOf {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε (List TsLean.Unknown) :=
  do
    let cond_98 ← if (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v))) then do
        let values_97 ← TsLean.Unknown.values v
        pure values_97
      else do
        pure (TsLean.List.ofArray [] : (List TsLean.Unknown))
    return cond_98
end TsLeanCorpus.Apps.UnknownQuestions

namespace TsLeanCorpus.Apps.UnknownQuestions
-- extern signatures for apps/unknown-questions.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.UnknownQuestions
