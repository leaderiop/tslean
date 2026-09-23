/-!
# EvaluatorKernels — proof obligations for the qadi history-port polarity,
short-circuit blindness, and error-code injectivity (INV-QD-014, INV-QD-005,
INV-QD-010)

Hand-authored proofs over the GENERATED model in
`fixtures/golden/evaluator-kernels.lean`. Checked unit = Generated ++ this
file — see `effect-lean check`.

INV-QD-014: an unwired history port denies BOTH polarities — and
`hasNotActed` is NOT `not(hasActed)`: the naive boolean inversion GRANTS
under "Unknown", which is precisely the defect the three-valued port exists
to make unrepresentable.

INV-QD-005: AllOf/AnyOf are blind beyond the deciding leaf — symbolic-tail
theorems, the same blindness pattern as INV-QD-017's rule walks.

INV-QD-010: the error-code table is injective — log aggregation keyed on
codes cannot conflate unrelated failures.
-/

open EL.EvaluatorKernels

/-- INV-QD-014: the unwired port denies BOTH polarities — the three-valued
answer satisfies neither policy. -/
theorem unwired_denies_both_polarities :
    hasActedPolicy historyUnknown = "Deny"
      ∧ hasNotActedPolicy historyUnknown = "Deny" := by
  simp [hasActedPolicy, hasNotActedPolicy, historyUnknown]

/-- INV-QD-014, the boolean-collapse defect: the naive inversion of hasActed
GRANTS under the unwired port while the true hasNotActed denies — `not`
turns the port's denial into an allow. -/
theorem naive_inversion_grants_unwired :
    notHasActedNaive historyUnknown = "Permit"
      ∧ hasNotActedPolicy historyUnknown = "Deny" := by
  simp [notHasActedNaive, hasActedPolicy, hasNotActedPolicy, historyUnknown]

/-- INV-QD-005: AllOf is blind beyond its first denial — the tail is never
consulted (symbolic). -/
theorem allOf_stops_at_first_false (rest : List Bool) :
    allOf (false :: rest) = false := by
  simp [allOf, List.find?_cons]

/-- INV-QD-005: AnyOf is blind beyond its first allow — symbolic tail. -/
theorem anyOf_stops_at_first_true (rest : List Bool) :
    anyOf (true :: rest) = true := by
  simp [anyOf, List.find?_cons]

/-- INV-QD-005, the pure agreement: over fully-known leaves the combinators
are exactly conjunction and disjunction. -/
theorem allOf_anyOf_agree (x y : Bool) :
    allOf [x, y] = (x && y) ∧ anyOf [x, y] = (x || y) := by
  cases x <;> cases y <;> simp [allOf, anyOf, List.find?_cons]

/-- INV-QD-010: the error-code table is injective — no two tags share a
code, so aggregation keyed on codes cannot conflate unrelated failures. -/
theorem error_codes_injective :
    List.Nodup (ERROR_CODES.map (fun e => e.code)) := by
  unfold ERROR_CODES
  decide

#print axioms unwired_denies_both_polarities
#print axioms naive_inversion_grants_unwired
#print axioms allOf_stops_at_first_false
#print axioms anyOf_stops_at_first_true
#print axioms allOf_anyOf_agree
#print axioms error_codes_injective
