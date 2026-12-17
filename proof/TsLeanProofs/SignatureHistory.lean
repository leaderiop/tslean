import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.SignatureHistory
import TsLeanProofs.ServicePort

/-!
# SignatureHistory — the port contract and its stub, ported to the new model (T-P5-04a)

Port of the legacy `proof/Proof/SignatureHistory.lean` (CCR-EL-087) onto the
translated module `TsLeanCorpus.Apps.SignatureHistory`
(`fixtures/apps/signature-history.ts`).

**What is ported.** The port type (`SignatureHistoryShape`, a record with an
optional `name` and the `signaturesFor` operation) and the services record keyed
`qadi/SignatureHistory` are translated, so the port contract, the stub handler
and the stub's instantiation lemma are ported below.

**What is not.** The legacy program theorems `signatureCount_matches_signaturesFor`
and `signatureCount_stub` are about `signatureCount`, which the new pipeline
refuses: the static accessor `SignatureHistory.signaturesFor`
(`SignatureHistory.use((h) => h.signaturesFor(query))`) hands its `query` record
to the port operation, a function value whose body is not in the program, which
R-External refuses (`TSL-E309`, EL-COMP-007 §9), and `signatureCount` calls it
(`TSL-E217`). Both declarations are in the refusal list of
`fixtures/golden/tsir/manifest.json`, and `TsLeanCorpus.Apps.SignatureHistory`
emits no function. The legacy model was purely functional and could not express a
write to the argument; the new pipeline does not admit "the operation does not
write it" without a contract, so no translated `signatureCount` exists to state
the theorems about. The report
`.plan/reports/P5-proof-port/T-P5-04a.md` records the evidence. The two Layer
constructions (`SignatureHistoryNone`, `signatureHistoryFromSignatures`) are
Layer wiring (`TSL-E402`, recognized, never verified), as in the legacy file,
where no proof referred to them either.
-/

namespace TsLeanProofs.SignatureHistory

open TsLean TsLean.Lib.Effect TsLeanProofs.ServicePort TsLeanCorpus.Apps.SignatureHistory

/-- The SignatureHistory port contract: `signaturesFor`'s answer is whatever
the handler answers — no further shape is assumed. -/
def SignatureHistory.Spec (_h : Record_SignatureHistoryShape) : Prop := True

/-- A deterministic stub handler, mirroring `SignatureHistoryNone` (real qadi's
own default: knows of no signatures). -/
def stubSignatureHistory : Record_SignatureHistoryShape :=
  { name := some (JsString.ofUtf16 "stub"), signaturesFor := fun _ => pure (succeed []) }

def stubPorts : Record_ServicesQadi_SignatureHistoryᵤ002Dccbf1342dc46 :=
  { «qadi/SignatureHistory» := stubSignatureHistory }

/-- The stub answers no signatures for every query. -/
theorem stubSignatureHistory_none (q : Record_SignatureQuery) :
    Ok (runEff (stubSignatureHistory.signaturesFor q) ()) [] :=
  (ok_runEff_pure _ _ _).2 ((ok_succeed _ _ _).2 rfl)

/-- The stub satisfies the (trivial) contract. -/
theorem stubSignatureHistory_spec : SignatureHistory.Spec stubSignatureHistory := trivial

end TsLeanProofs.SignatureHistory
