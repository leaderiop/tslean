/-!
# SimplifyPolicy — proof obligations for the memoized-walk resynthesis (CCR-EL-088)

Hand-authored proofs over the GENERATED model in `EL.SimplifyPolicy`
(fixtures/apps/simplify-policy.ts, a curated recursive reformulation of
real qadi's `Simplify.ts`'s `simplify` — see that fixture's own top-of-file
doc comment for why an unmemoized plain recursion is a sound stand-in for
real qadi's explicit-stack, reference-identity-memoized walk).

Two theorem shapes:

- **Leaf/absorption facts** (`simplify_leaf_smoke`, `simplify_role_smoke`,
  `flattenOneAllOf_absorbs`) — general or near-general, proven directly.
- **Composite witnesses** (`simplify_allof_singleton`,
  `simplify_allof_flattens_nested`) — concrete computed results, proven by
  first establishing each SUB-term's own `simplify` fact as a separate
  `have`, then discharging the outer dispatch with a targeted `simp only`
  (the four `List.attach`/`List.map` unfolding lemmas, nothing from the
  default simp set) followed by `rw` and `unfold; rfl`. This targeted
  recipe is deliberate, not incidental: `simplify`'s own generated body is
  an 8-way nested `if`-chain (the same shape a hand-written exhaustive
  switch always desugars to, SUB-R-180), and asking `simp`/`unfold` to
  unfold it AND a nested recursive call TOGETHER, in one pass, reliably
  blows Lean's own elaborator budget even at very large `maxHeartbeats`
  settings (spiked and verified by hand against the real compiler) —
  composing pre-proven facts about each sub-term keeps every individual
  step small.

Full behavioral equivalence to real qadi's own `simplify` — across ALL 8
of its real leaf tags and arbitrarily deep/wide trees, including trees
with genuine reference sharing — is validated by the differential test
(tests/differential/simplify-policy.differential.test.ts), not restated
exhaustively here; the theorems below are the representative structural
core the differential grid builds on, the same balance CCR-EL-064's own
curated-reformulation precedent (json-depth-guard.ts) already strikes.
-/

open EL.SimplifyPolicy

/-- A `HasPermission` leaf is unchanged. -/
theorem simplify_leaf_smoke : simplify (Policy.HasPermission "x") = Policy.HasPermission "x" := by
  unfold simplify
  rfl

/-- A `HasRole` leaf is unchanged — the SAME leaf treatment as every other
tag `rebuild` (real qadi's own per-tag rewrite) leaves alone; two
representative leaves, not all ten of real qadi's own (see
`simplify-policy.ts`'s own doc comment on why). -/
theorem simplify_role_smoke : simplify (Policy.HasRole "r") = Policy.HasRole "r" := by
  unfold simplify
  rfl

/-- `flattenOneAllOf` absorbs an `AllOf` child sharing the SAME
`fieldStrategy` into its own children list — general, quantified over any
child list and strategy, the load-bearing fact `simplify_allof_flattens_nested`
below exercises on a concrete pair. -/
theorem flattenOneAllOf_absorbs (children : List Policy) (fs : String) :
    flattenOneAllOf (Policy.AllOf children fs) fs = children := by
  unfold flattenOneAllOf
  split <;> simp_all

/-- A singleton `AllOf` collapses to its own sole child — the
`soleOr` (SUB-R-204) primitive's own point, exercised end to end. -/
theorem simplify_allof_singleton :
    simplify (Policy.AllOf [Policy.HasPermission "x"] "Union") = Policy.HasPermission "x" := by
  have h1 : simplify (Policy.HasPermission "x") = Policy.HasPermission "x" := by unfold simplify; rfl
  unfold simplify
  simp only [List.attach_cons, List.attach_nil, List.map_cons, List.map_nil]
  rw [h1]
  unfold flattenAllOf flattenOneAllOf
  rfl

/-- `simplify`'s own reason to exist: a nested `AllOf` under the SAME
`fieldStrategy` is absorbed into its parent, real qadi's own
`allOf([a, allOf([b, c], "Union")], "Union")` idiom collapsing to
`allOf([a, b, c], "Union")`. -/
theorem simplify_allof_flattens_nested :
    simplify (Policy.AllOf [Policy.AllOf [Policy.HasPermission "x", Policy.HasRole "y"] "Union"] "Union")
      = Policy.AllOf [Policy.HasPermission "x", Policy.HasRole "y"] "Union" := by
  have h1 : simplify (Policy.HasPermission "x") = Policy.HasPermission "x" := by unfold simplify; rfl
  have h2 : simplify (Policy.HasRole "y") = Policy.HasRole "y" := by unfold simplify; rfl
  have h3 : simplify (Policy.AllOf [Policy.HasPermission "x", Policy.HasRole "y"] "Union")
      = Policy.AllOf [Policy.HasPermission "x", Policy.HasRole "y"] "Union" := by
    unfold simplify
    simp only [List.attach_cons, List.attach_nil, List.map_cons, List.map_nil]
    rw [h1, h2]
    unfold flattenAllOf flattenOneAllOf
    rfl
  unfold simplify
  simp only [List.attach_cons, List.attach_nil, List.map_cons, List.map_nil]
  rw [h3]
  unfold flattenAllOf flattenOneAllOf
  rfl
