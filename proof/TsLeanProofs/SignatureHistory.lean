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
optional `name` and the `signaturesFor` operation), the services record keyed
`qadi/SignatureHistory`, the static accessor `SignatureHistory.signaturesFor`
and the consumer `signatureCount` are translated, so all four legacy theorems
are restated below: the program theorems `signatureCount_matches_signaturesFor`
and `signatureCount_stub`, the port contract, the stub handler and the stub's
instantiation lemma.

**The port operation's contract (T-P6-72).** The static accessor
`SignatureHistory.use((h) => h.signaturesFor(query))` hands its `query` record
to the port operation, a function whose body is not in the program. R-External
(EL-COMP-007 §9) accepts it under the port operation's contract, which neither
modifies nor captures an argument: the Layer binding's ASSUMED contract of
EL-COMP-011 §5 (the services record is instantiated with the bound handler, and
the record's operations are Lean functions of their arguments, which cannot
write or keep them). The assumption is recorded at the call
(`a:external.1` of `fixtures/golden/tsir/apps__signature-history.tsir.json`),
so it is in the assumption register of every claim about the two functions.
The program theorem below quantifies over every services record, never a
concrete Layer; the two Layer constructions (`SignatureHistoryNone`,
`signatureHistoryFromSignatures`) stay Layer wiring (`TSL-E402`, recognized,
never verified), as in the legacy file, where no proof referred to them either.
-/

namespace TsLeanProofs.SignatureHistory

open TsLean TsLean.Lib.Effect TsLeanProofs.ServicePort TsLeanCorpus.Apps.SignatureHistory

/-- The SignatureHistory port contract: `signaturesFor`'s answer is whatever
the handler answers — no further shape is assumed. Hand-authored; the program
theorem below consumes no more than this. -/
def SignatureHistory.Spec (_h : Record_SignatureHistoryShape) : Prop := True

/-- `signatureCount` is correct for ANY handler (legacy
`signatureCount_matches_signaturesFor`): a successful count is the length of
whatever `signaturesFor` answered for the same query, on the same services
record. -/
theorem signatureCount_matches_signaturesFor
    (svc : Record_ServicesQadi_SignatureHistoryᵤ002Dccbf1342dc46)
    (query : Record_SignatureQuery) (n : JsNum)
    (hok : Ok (runEff (signatureCount query) svc) n) :
    ∃ sigs, Ok (runEff (svc.«qadi/SignatureHistory».signaturesFor query) ()) sigs ∧
      TsLean.Array.length sigs = n := by
  rw [signatureCount] at hok
  have hok := (ok_runEff_pure _ _ _).1 hok
  simp only [ok_bind, ok_liftJs] at hok
  obtain ⟨m, hm, sigs, hsigs, hlen⟩ := hok
  rw [«SignatureHistory.signaturesFor»] at hm
  have hm := (ok_pure _ _).1 hm
  subst hm
  simp only [flatMapM, ok_bind, ok_embed, ok_service] at hsigs
  obtain ⟨h, hh, hrest⟩ := hsigs
  subst hh
  simp only [ok_liftJs] at hrest
  obtain ⟨op, hop, hrun⟩ := hrest
  exact ⟨sigs, (ok_runEff _ _ _).2 ⟨op, hop, hrun⟩, (ok_pure _ _).1 hlen⟩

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

/-- On the stub, `signatureCount` counts no signatures for every query (legacy
`signatureCount_stub`; the count is the JavaScript number `0`). -/
theorem signatureCount_stub (q : Record_SignatureQuery) :
    TsLean.run (runEff (signatureCount q) stubPorts) = some (.ok (TsLean.Array.length ([] : List JsString))) := by
  rfl

/-- The stub satisfies the (trivial) contract. -/
theorem stubSignatureHistory_spec : SignatureHistory.Spec stubSignatureHistory := trivial

end TsLeanProofs.SignatureHistory
