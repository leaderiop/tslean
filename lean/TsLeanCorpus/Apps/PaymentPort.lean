import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
end TsLeanCorpus.Apps.PaymentPort

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
def findReceipt (state : TsLean.Value paymentId : TsLean.Value) : JsResult Empty TsLean.Value :=
  do
    let find_1 ← TsLean.es_Array_prototype.find state.payments (fun p => (p.paymentId == paymentId))
    let hit ← find_1
    if (hit == «TsLean.es_undefined_value») then
      return «TsLean.es_undefined_value»
    return hit.receipt
end TsLeanCorpus.Apps.PaymentPort

namespace TsLeanCorpus.Apps.PaymentPort
-- extern signatures for apps/payment-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PaymentPort
