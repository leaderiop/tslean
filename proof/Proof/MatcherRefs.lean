/-!
# MatcherRefs — proof obligations for INV-QD-011 (matcher-refs tranche, CCR-EL-053)

Hand-authored proofs over the GENERATED model in `EL.MatcherRefs`
(fixtures/apps/matcher-refs.ts — qadi's `Matcher.ts` `referencesRef` walker,
flattened to one recursive `MNode` record). Checked unit = concatenation
(Generated ++ this file) — see `effect-lean check`.

INV-QD-011: the evaluator (and the predicate translator) must ask
`referencesAction`/`referencesResource` *before* running a matcher, because a
matcher that silently resolves an absent action/resource to `undefined`
would read as an ordinary denial rather than the wiring error it is. The
proof obligation here is that the walk is exactly what its name claims: true
on the three ref-bearing leaves iff their ref names the tag asked about,
false on every non-ref leaf, and a transparent pass-through on the single
recursive wrapper (qadi's FieldMatch/SomeMatch/EveryMatch/Size, all of which
just ask their one child the same question).
-/

open EL.MatcherRefs

/-- An absent node never references anything. -/
theorem references_none (leafTag : String) :
    referencesTag none leafTag = false := by simp [referencesTag]

/-- An "eq" leaf references `leafTag` exactly when its own ref names it. -/
theorem references_eq_iff (refTag leafTag : String) :
    referencesTag (some (MNode.mk "eq" refTag none)) leafTag = decide (refTag = leafTag) := by
  simp [referencesTag]

/-- An "neq" leaf references `leafTag` exactly when its own ref names it. -/
theorem references_neq_iff (refTag leafTag : String) :
    referencesTag (some (MNode.mk "neq" refTag none)) leafTag = decide (refTag = leafTag) := by
  simp [referencesTag]

/-- A "dominates" leaf references `leafTag` exactly when its own ref names it. -/
theorem references_dominates_iff (refTag leafTag : String) :
    referencesTag (some (MNode.mk "dominates" refTag none)) leafTag = decide (refTag = leafTag) := by
  simp [referencesTag]

/-- Every non-ref, non-composite leaf (qadi's In/Exists/Gte/Lt/Contains)
references nothing, regardless of what its unused `refTag` field happens to
hold — the field is real in the type but semantically inert for these tags,
exactly as it is in the real qadi union (those variants carry no `ValueRef`
at all). -/
theorem references_other_leaf_false (tag refTag leafTag : String)
    (h1 : tag ≠ "eq") (h2 : tag ≠ "neq") (h3 : tag ≠ "dominates") (h4 : tag ≠ "wrap") :
    referencesTag (some (MNode.mk tag refTag none)) leafTag = false := by
  simp [referencesTag, h1, h2, h3, h4]

/-- The single-child composite (qadi's FieldMatch/SomeMatch/EveryMatch/Size,
collapsed to one "wrap" tag) is a transparent pass-through: it references
`leafTag` iff its one child does, whatever the child's shape — including a
missing child, which denies just as the bare `none` case does. This is the
load-bearing result: it is what makes composing matchers not lose the
reference question qadi's evaluator relies on. -/
theorem references_wrap_defers (inner : Option MNode) (refTag leafTag : String) :
    referencesTag (some (MNode.mk "wrap" refTag inner)) leafTag = referencesTag inner leafTag := by
  simp [referencesTag]

/-- Composing three wraps around a leaf changes nothing about the answer —
the pass-through in `references_wrap_defers` holds through repeated nesting,
not just once (qadi's `fieldMatch(someMatch(everyMatch(...)))` chains, in
corpus form). -/
theorem references_triple_wrap_defers (leaf : Option MNode) (r1 r2 r3 leafTag : String) :
    referencesTag
      (some (MNode.mk "wrap" r1 (some (MNode.mk "wrap" r2 (some (MNode.mk "wrap" r3 leaf))))))
      leafTag
      = referencesTag leaf leafTag := by
  simp [referencesTag]

/-- A wrap around a leaf that does reference `leafTag` still reports it —
the pass-through does not accidentally swallow a positive answer. -/
theorem references_wrap_of_matching_leaf (refTag leafTag : String) (h : refTag = leafTag) :
    referencesTag (some (MNode.mk "wrap" "unused" (some (MNode.mk "eq" refTag none)))) leafTag
      = true := by
  simp [referencesTag, h]
