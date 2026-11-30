import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.VolumeQuote
-- generated from apps/volume-quote.ts — do not edit
/-- `Quote`: the canonical shape `Shape_base_fee_4ae7f271` (structural identity, T-P2-09-F4). -/
abbrev Record_Quote := TsLeanCorpus.Shapes.Shape_base_fee_4ae7f271
end TsLeanCorpus.Apps.VolumeQuote

namespace TsLeanCorpus.Apps.VolumeQuote.Codec
  -- codecs of apps/volume-quote.ts's records and unions (T-VAL-05) — do not edit
  /-- `Quote` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Quote (x : TsLeanCorpus.Apps.VolumeQuote.Record_Quote) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("base", TsLean.Oracle.encNum x.base)] ++ [("fee", TsLean.Oracle.encNum x.fee)])
  /-- `{rec}` → `Quote`: declared fields only, required fields present. -/
  def dec_Record_Quote (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.VolumeQuote.Record_Quote := do
    let fields ← TsLean.Oracle.recFields ["base", "fee"] v
    let f0 ← TsLean.Oracle.reqField fields "base" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "fee" TsLean.Oracle.decNum
    pure ({ base := f0, fee := f1 } : TsLeanCorpus.Apps.VolumeQuote.Record_Quote)
end TsLeanCorpus.Apps.VolumeQuote.Codec

namespace TsLeanCorpus.Apps.VolumeQuote
-- generated from apps/volume-quote.ts — do not edit
def basePrice (units : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let lt_1 ← TsLean.JsNum.lt units (TsLean.JsNum.int 0)
    if lt_1 then
      throwJs (TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "negative units"))
    let mul_2 ← TsLean.JsNum.mul units (TsLean.JsNum.int 10)
    return mul_2
def handlingFee {ε : Type} (units : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=
  do
    let gt_3 ← TsLean.JsNum.gt units (TsLean.JsNum.int 100)
    return (if gt_3 then (TsLean.JsNum.int 5) else (TsLean.JsNum.int 1))
def quote (units : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLeanCorpus.Apps.VolumeQuote.Record_Quote :=
  do
    let basePrice_4 ← TsLeanCorpus.Apps.VolumeQuote.basePrice units
    let handlingFee_5 ← TsLeanCorpus.Apps.VolumeQuote.handlingFee units
    let parts := (basePrice_4, handlingFee_5)
    return ({ base := parts.1, fee := parts.2 } : TsLeanCorpus.Apps.VolumeQuote.Record_Quote)
def total (units : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let quote_6 ← TsLeanCorpus.Apps.VolumeQuote.quote units
    let q := quote_6
    let add_7 ← TsLean.JsNum.add q.base q.fee
    return add_7
def totalOrZero (units : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let try_9 : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch
        (do
            let total_8 ← TsLeanCorpus.Apps.VolumeQuote.total units
            return (TsLean.Loop.Ctl.ret total_8)
          )
        (fun _ => do
            return (TsLean.Loop.Ctl.ret (TsLean.JsNum.int 0))
          )
    match try_9 with
    | .ret ret_10 =>
        return ret_10
    | _ => pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def bulkTotal (units : TsLean.JsNum) (orders : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let mut sum := (TsLean.JsNum.int 0)
    let loop_11_s0 ← (do
        let mut i := (TsLean.JsNum.int 0)
        pure (sum, i)
      )
    let (_, loop_11_st) ← TsLean.Loop.run (ε := TsLean.TslValue) (ρ := TsLean.JsNum) (fun (loop_11 : type_of% loop_11_s0) => do
        let mut sum := loop_11.1
        let mut i := loop_11.2
        let lt_12 ← TsLean.JsNum.lt i orders
        let and_14 ← if lt_12 then do
            let lt_13 ← TsLean.JsNum.lt i (TsLean.JsNum.int 3)
            pure lt_13
          else do
            pure false
        if !and_14 then
          return (TsLean.Loop.Step.done .normal (sum, i))
        let totalOrZero_15 ← TsLeanCorpus.Apps.VolumeQuote.totalOrZero units
        let add_16 ← TsLean.JsNum.add sum totalOrZero_15
        sum := add_16
        let add_17 ← TsLean.JsNum.add i (TsLean.JsNum.int 1)
        i := add_17
        pure (TsLean.Loop.Step.next (sum, i))
      ) loop_11_s0
    sum := loop_11_st.1
    pure ()
    return sum
end TsLeanCorpus.Apps.VolumeQuote

namespace TsLeanCorpus.Apps.VolumeQuote
-- extern signatures for apps/volume-quote.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.VolumeQuote
