/-!
# SchemaStructWidening — INV-PILOT-017 (CCR-EL-067, SUB-R-175)

The second slice of "generic type machinery" (E012): `typeof X.Type` where
`X = Schema.Struct({...})` registers a real interface, not another scalar
widening — qadi's own `Obligation`/`Signature` idiom (Obligation.ts,
Signature.ts). `Obligation.attributes` (`Schema.Record(Schema.String,
Schema.Unknown)`) maps to a BARE `Unknown` field — genuinely uninhabited
on its own (an uninterpreted axiom type has no known inhabitant), so this
CCR also adds `axiom Unknown.witness : Unknown` (asserting the opaque type
is nonempty — true in reality, real JS values populate it — a much weaker
claim than asserting anything about its structure) and a manual
`noncomputable instance : Inhabited Obligation` in place of `deriving
Inhabited`, which only ever generates a COMPUTABLE default.

`describeObligation`/`describeSignature` are SYNTHETIC demos, not
byte-faithful to a specific real qadi function — the same honest
disclosure CCR-EL-066's own fixture makes.
-/

open EL.SchemaStructWidening

theorem describeObligation_advisory (id : String) (attrs : Unknown) :
    describeObligation { id := id, attributes := attrs, advisory := true } = "advisory: " ++ id := rfl

theorem describeObligation_binding (id : String) (attrs : Unknown) :
    describeObligation { id := id, attributes := attrs, advisory := false } = "binding: " ++ id := rfl

/-- General over ALL obligations: the branch taken is decided by
`advisory` ALONE — `attributes` (an opaque `Unknown` payload) never
affects the outcome, matching real qadi's own `Obligation` semantics
("nothing here runs" — the module's own doc comment). -/
theorem describeObligation_ignores_attributes (o1 o2 : Obligation)
    (hid : o1.id = o2.id) (hadv : o1.advisory = o2.advisory) :
    describeObligation o1 = describeObligation o2 := by
  unfold describeObligation
  rw [hid, hadv]

theorem describeSignature_format (signerId meaning : String) (signerRole : Option String) (signedAt : Nat) :
    describeSignature { signerId := signerId, meaning := meaning, signerRole := signerRole, signedAt := signedAt } =
      signerId ++ " attested " ++ meaning ++ " at " ++ toString signedAt := rfl

#print axioms describeObligation_advisory
#print axioms describeObligation_ignores_attributes
#print axioms describeSignature_format
