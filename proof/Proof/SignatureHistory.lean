/-!
# SignatureHistory — proof obligations for `Layer.succeed(Tag, {...})` DI wiring (CCR-EL-087)

Hand-authored proofs over the GENERATED model in `EL.SignatureHistory`
(fixtures/apps/signature-history.ts). Same svc-0 parametric-contract
discipline `ClassServicePort.lean` establishes (`ServicePort`-family
fixtures) — `signatureCount` below is proven correct for ANY handler
satisfying `SignatureHistory.Spec`, never a concrete one.

The fixture also carries `SignatureHistoryNone` and
`signatureHistoryFromSignatures` — real qadi's own two `Layer.succeed`
constructions — both extracted as silent wiring (CCR-EL-087). Neither
appears anywhere below: svc-0's `Ports` record is abstract in every proof
that touches it, so no proof here can depend on — or needs to depend on —
which CONCRETE Layer a caller ultimately picks. This file's whole point is
that the theorem below holds with NO reference to either Layer at all.
-/

open EL.SignatureHistory

/-- The SignatureHistory port contract: `signaturesFor`'s ok-payload is
whatever the handler answers — no further shape is assumed. Hand-authored;
the program proof below consumes ONLY this. -/
def SignatureHistory.Spec (_h : SignatureHistory String) : Prop := True

/-- `signatureCount` is correct for ANY handler: a successful count really is
the length of whatever `signaturesFor` answered for the same query. -/
theorem signatureCount_matches_signaturesFor
    (ports : Ports String) (query : SignatureQuery) (n : Nat)
    (hok : signatureCount ports query = Except.ok n) :
    ∃ sigs, ports.signatureHistory.signaturesFor query = Except.ok sigs ∧ sigs.length = n := by
  unfold signatureCount at hok
  cases hfind : ports.signatureHistory.signaturesFor query with
  | error e => rw [hfind] at hok; simp at hok
  | ok sigs =>
    rw [hfind] at hok
    simp only at hok
    exact ⟨sigs, rfl, (Except.ok.inj hok)⟩

/-- A deterministic stub handler, mirroring `SignatureHistoryNone` (real
qadi's own default: knows of no signatures). -/
def stubSignatureHistory : SignatureHistory String :=
  { name := some "stub", signaturesFor := fun _ => Except.ok [] }

def stubPorts : Ports String := { signatureHistory := stubSignatureHistory }

theorem signatureCount_stub (q : SignatureQuery) : signatureCount stubPorts q = Except.ok 0 := by
  simp [signatureCount, stubPorts, stubSignatureHistory]

/-- The stub satisfies the (trivial) contract. -/
theorem stubSignatureHistory_spec : SignatureHistory.Spec stubSignatureHistory := trivial
