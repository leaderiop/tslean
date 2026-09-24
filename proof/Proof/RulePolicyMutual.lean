/-!
# RulePolicyMutual — INV-PILOT-020 (CCR-EL-070, mutual recursion)

Closes the one real gap CCR-EL-069 left open: `Rule`/`Policy` are
MUTUALLY recursive (qadi's own Policy.ts idiom — `Rule.condition : Policy`,
`Policy`'s own `Rules` variant embeds `ReadonlyArray<Rule>`), a cycle
spanning two SEPARATE declarations rather than one type's own
self-reference. Both land inside one Lean `mutual … end` block; `deriving
Inhabited` splits into separate `deriving instance Inhabited for …`
commands after the block closes (`Policy` first — its `HasRole`/`Not`/
`AllOf` variants don't touch `Rule` at all, so its own instance resolves
unaided; `Rule` then derives against the now-available `Policy` instance).

`hasRole`/`not`/`allOf`/`rules`/`makeRule`/`ruleEffect`/`isRules`/
`ruleCount` are SYNTHETIC demos over a REDUCED Policy shape (4 of the real
16 variants — enough to create the actual mutual cycle), not byte-faithful
to real qadi — the same honest disclosure every fixture since CCR-EL-066
makes.
-/

open EL.RulePolicyMutual

theorem ruleEffect_makeRule (c : Policy) (e : RuleEffect) : ruleEffect (makeRule c e) = e := rfl

theorem isRules_true (rs : List Rule) : isRules (rules rs) = true := rfl

theorem isRules_hasRole (role : String) : isRules (hasRole role) = false := rfl

theorem isRules_not (p : Policy) : isRules (not p) = false := rfl

theorem ruleCount_empty : ruleCount (rules []) = 0 := rfl

theorem ruleCount_hasRole (role : String) : ruleCount (hasRole role) = 0 := rfl

/-- General over ANY list of rules: `ruleCount` always agrees with the
underlying list's own length — the mutual `Rule`↔`Policy` cycle is
genuinely usable, not just declared. -/
theorem ruleCount_matches_length (rs : List Rule) : ruleCount (rules rs) = rs.length := rfl

/-- A `Rule` embedding a `Rules` policy embedding another `Rule` — the
cycle round-trips through BOTH sides, two levels deep. -/
theorem nested_rule_policy_cycle (innerCondition : Policy) :
    ruleCount (rules [makeRule (rules [makeRule innerCondition "Permit"]) "Deny"]) = 1 := rfl

#print axioms ruleEffect_makeRule
#print axioms ruleCount_matches_length
#print axioms nested_rule_policy_cycle
