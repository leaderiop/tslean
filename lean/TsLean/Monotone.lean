import TsLean.Loop
import TsLean.Regex

/-!
Monotonicity of a function of the program in the functions it is given
(T-P6-358).

`partial_fixpoint` accepts a recursive call only where it can prove that the
body is monotone in it. A function of the program that takes a callback has no
such lemma, so `def down n := app down (n - 1)` is rejected. The parts here are
the general answer:

* `tsl_monotone app {ε} (f _)` states and proves that `app` is monotone in its
  first parameter, and tags the lemma, so that a recursive function may be
  given to `app`.
* `partial_fixpoint monotonicity by tsl_mono` proves the monotonicity of a
  recursive function that keeps itself in a local first, which Lean's own
  `monotonicity` does not follow.

Both are macros: what they expand to is an ordinary theorem, proved by the
lemmas of this file and checked by the kernel, and the module fails where the
proof does.

A recursive `app` is `fix F` for a body `F` that may use the callback, and may
give itself another callback at each call. Two related callbacks are one
monotone family over the two points of `End`, so that Lean's `monotonicity`
does the work of a proof about two runs. What such a family of functions must
keep is said by their type (`Family`): a parameter that is a callback stands
for any monotone family of callbacks, any other for one value. `family_fix`
is the induction.
-/

namespace TsLean.Monotone

open Lean.Order

/-- The lower and the upper one of two related values: a statement about two
related values is one about a monotone family over them. -/
inductive End
  | low
  | high

instance : PartialOrder End where
  rel a b := a = .high → b = .high
  rel_refl := id
  rel_trans h₁ h₂ h := h₂ (h₁ h)
  rel_antisymm {a b} h₁ h₂ := by cases a <;> cases b <;> simp_all

/-- `x` at the low end, `y` at the high end. -/
def ends {α : Sort u} (x y : α) : End → α
  | .low => x
  | .high => y

theorem ends_self {α : Sort u} (p : End → α) : ends (p .low) (p .high) = p := by
  funext e; cases e <;> rfl

theorem monotone_of_ends {α : Sort u} [PartialOrder α] (f : End → α) (h : f .low ⊑ f .high) : monotone f
  | .low, .low, _ => PartialOrder.rel_refl
  | .low, .high, _ => h
  | .high, .high, _ => PartialOrder.rel_refl
  | .high, .low, hab => nomatch hab rfl

/-- A function that keeps every monotone family in order is monotone on any order. -/
theorem monotone_of_families {γ : Sort w} {α : Sort u} [PartialOrder γ] [PartialOrder α] (f : γ → α)
    (h : ∀ p : End → γ, monotone p → monotone fun e => f (p e)) : monotone f :=
  fun x y hxy => h (ends x y) (monotone_of_ends _ hxy) .low .high (fun _ => rfl)

/-- The type of a callback: a function that ends in a run. -/
class Given (α : Sort u) [PartialOrder α] : Prop
instance {ε α : Type} : Given (JsResult ε α) := ⟨⟩
instance {α : Sort u} {β : α → Sort v} [∀ a, PartialOrder (β a)] [∀ a, Given (β a)] : Given (∀ a, β a) := ⟨⟩

/-- What a family of functions of the type `τ` keeps, and that a least upper bound keeps it. -/
class Family (τ : Sort u) [CCPO τ] where
  Holds : (End → τ) → Prop
  admissible : ∀ y, admissible fun x => Holds (ends x y)

theorem ends_apply {α : Sort u} {β : α → Sort v} (x y : ∀ a, β a) (a : α) : (fun e => ends x y e a) = ends (x a) (y a) := by
  funext e; cases e <;> rfl
theorem ends_apply₂ {α : Sort u} {β : Sort v} (x y : α → β) (a : End → α) : (fun e => ends x y e (a e)) = ends (x (a .low)) (y (a .high)) := by
  funext e; cases e <;> rfl
theorem ends_fst {α : Sort u} {β : Sort v} (x y : α ×' β) : (fun e => (ends x y e).1) = ends x.1 y.1 := by
  funext e; cases e <;> rfl
theorem ends_snd {α : Sort u} {β : Sort v} (x y : α ×' β) : (fun e => (ends x y e).2) = ends x.2 y.2 := by
  funext e; cases e <;> rfl

instance {ε α : Type} : Family (JsResult ε α) where
  Holds := monotone
  admissible y := by
    intro c hc h
    exact monotone_of_ends _ (csup_le hc fun x hx => h x hx .low .high fun _ => rfl)

instance (priority := low) {α : Sort u} {β : α → Sort v} [∀ a, CCPO (β a)] [∀ a, Family (β a)] : Family (∀ a, β a) where
  Holds G := ∀ a, Family.Holds fun e => G e a
  admissible y := by
    refine admissible_pi _ fun a => ?_
    simp only [ends_apply]
    exact admissible_apply (fun a x => Family.Holds (ends x (y a))) a (Family.admissible (y a))

instance {α : Sort u} {β : Sort v} [PartialOrder α] [Given α] [CCPO β] [Family β] : Family (α → β) where
  Holds G := ∀ a : End → α, monotone a → Family.Holds fun e => G e (a e)
  admissible y := by
    refine admissible_pi _ fun a => admissible_pi _ fun _ => ?_
    simp only [ends_apply₂]
    exact admissible_apply (fun _ x => Family.Holds (ends x (y (a .high)))) (a .low) (Family.admissible (y (a .high)))

instance {α : Sort u} {β : Sort v} [CCPO α] [CCPO β] [Family α] [Family β] : Family (α ×' β) where
  Holds G := Family.Holds (fun e => (G e).1) ∧ Family.Holds (fun e => (G e).2)
  admissible y := by
    simp only [ends_fst, ends_snd]
    exact admissible_and _ _ (admissible_pprod_fst _ (Family.admissible y.1)) (admissible_pprod_snd _ (Family.admissible y.2))

/-- The family `G` keeps the order: `Family.Holds`, folded, so that a step of a proof has one form. -/
structure Ordered {τ : Sort u} [CCPO τ] [Family τ] (G : End → τ) : Prop where
  holds : Family.Holds G

/-- Fixpoint induction for a family of recursive functions (a `mutual` group is one value). -/
theorem family_fix {τ : Sort u} [CCPO τ] [Family τ] {F : End → τ → τ} (h : ∀ e, monotone (F e))
    (step : ∀ G : End → τ, Ordered G → Ordered fun e => F e (G e)) : Ordered fun e => fix (F e) (h e) := by
  have key : Family.Holds (ends (fix (F .low) (h .low)) (fix (F .high) (h .high))) := by
    refine fix_induct (h .low) (fun x => Family.Holds (ends x (fix (F .high) (h .high)))) (Family.admissible _) fun x hx => ?_
    have := (step _ ⟨hx⟩).holds
    rw [← ends_self (fun e => F e _)] at this
    rw [fix_eq (h .high)]
    exact this
  constructor
  rw [← ends_self (fun e => fix (F e) (h e))]
  exact key

theorem family_result {ε α : Type} {r : End → JsResult ε α} (h : Ordered r) : monotone r := h.holds
theorem result_family {ε α : Type} {r : End → JsResult ε α} (h : monotone r) : Ordered r := ⟨h⟩
theorem family_apply {α : Sort u} {β : α → Sort v} [∀ a, CCPO (β a)] [∀ a, Family (β a)] {G : End → ∀ a, β a} (h : Ordered G) (a : α) : Ordered fun e => G e a := ⟨h.holds a⟩
theorem family_lambda {α : Sort u} {β : α → Sort v} [∀ a, CCPO (β a)] [∀ a, Family (β a)] {G : End → ∀ a, β a} (h : ∀ a, Ordered fun e => G e a) : Ordered G := ⟨fun a => (h a).holds⟩
theorem family_given {α : Sort u} {β : Sort v} [PartialOrder α] [Given α] [CCPO β] [Family β] {G : End → α → β} (h : Ordered G) {a : End → α} (ha : monotone a) : Ordered fun e => G e (a e) := ⟨h.holds a ha⟩
theorem family_lambda_given {α : Sort u} {β : Sort v} [PartialOrder α] [Given α] [CCPO β] [Family β] {G : End → α → β} (h : ∀ a : End → α, monotone a → Ordered fun e => G e (a e)) : Ordered G := ⟨fun a ha => (h a ha).holds⟩
theorem family_fst {α : Sort u} {β : Sort v} [CCPO α] [CCPO β] [Family α] [Family β] {G : End → α ×' β} (h : Ordered G) : Ordered fun e => (G e).1 := ⟨h.holds.1⟩
theorem family_snd {α : Sort u} {β : Sort v} [CCPO α] [CCPO β] [Family α] [Family β] {G : End → α ×' β} (h : Ordered G) : Ordered fun e => (G e).2 := ⟨h.holds.2⟩
theorem family_mk {α : Sort u} {β : Sort v} [CCPO α] [CCPO β] [Family α] [Family β] {a : End → α} {b : End → β} (ha : Ordered a) (hb : Ordered b) : Ordered fun e => (⟨a e, b e⟩ : α ×' β) := ⟨ha.holds, hb.holds⟩

/-- A call of the recursive function, or of a member of its group, whose family is a hypothesis. -/
syntax "tsl_family" : tactic
macro_rules
  | `(tactic| tsl_family) => `(tactic| first
      | assumption
      | (apply family_given; tsl_family)
      | (apply family_apply; tsl_family)
      | (apply family_fst; tsl_family)
      | (apply family_snd; tsl_family))

/-- Lean's `monotonicity` to the end. What it lacks: a hypothesis on a callback that is called or given, a choice between functions
that is then called (`monotone_apply`), the field of a structure value (`dsimp`), and a `match` on a local that has a value
(`clear_value`: it is proved for every value of the local. None can hold the recursive function, which is bound inside the goal; where
a type needs the value, `clear_value` fails and the next step is tried). -/
syntax "tsl_mono" : tactic
macro_rules
  | `(tactic| tsl_mono) => `(tactic| repeat' first
      | assumption
      | monotonicity
      | (clear_value *; monotonicity)
      | (apply monotone_compose <;> assumption)
      | (apply family_result; tsl_family)
      | apply monotone_apply
      | dsimp -zeta only)

/-- A family of functions, down to the runs of their bodies. -/
syntax "tsl_family_lambda" : tactic
macro_rules
  | `(tactic| tsl_family_lambda) => `(tactic| repeat' first
      | apply family_mk
      | (apply family_lambda_given; intro _ _)
      | (apply family_lambda; intro _)
      | apply result_family)

/-- From a call of a recursive function to its body (`family_fix`). -/
syntax "tsl_family_fix" : tactic
macro_rules
  | `(tactic| tsl_family_fix) => `(tactic| first
      | (apply family_fix)
      | (apply family_given; tsl_family_fix)
      | (apply family_apply; tsl_family_fix)
      | (apply family_fst; tsl_family_fix)
      | (apply family_snd; tsl_family_fix))

/-- The proof of the lemma of `T`: by `family_fix` when `T` is recursive, else from its body. -/
syntax "tsl_taker " ident : tactic
macro_rules
  | `(tactic| tsl_taker $T) => `(tactic| first
      | (refine monotone_of_families _ fun _ given => ?_
         delta $T
         apply family_result
         tsl_family_fix
         all_goals first
           | (intro _ _; tsl_family_lambda; tsl_mono; done)
           | exact monotone_const _
           | (apply monotone_compose <;> assumption))
      | (delta $T; tsl_mono; done))

/-- `tsl_monotone T {ε} (f _ g)` proves `T.monotone`: `T` is monotone in its first and its third parameter, and
`partial_fixpoint` knows it. `{ε}` for a `T` that is generic in the type of what it throws. -/
syntax "tsl_monotone " ident (" {" ident "}")? " (" (ident <|> hole)+ ")" : command

open Lean in
macro_rules
  | `(tsl_monotone $T $[{$ε}]? ($params*)) => do
    let mut binders : Array (TSyntax `Lean.Parser.Term.bracketedBinder) := #[]
    let mut args : Array Term := #[]
    -- Shared by the parameters, whose own names are fresh for each.
    let γ ← `(ident| γ)
    let x ← `(ident| x)
    if let some ε := ε then binders := binders.push (← `(bracketedBinder| {$ε : Type}))
    binders := binders ++ #[← `(bracketedBinder| {$γ : Type _}), ← `(bracketedBinder| [PartialOrder $γ])]
    for param in params do
      let (more, arg) ← Macro.withFreshMacroScope do
        if param.raw.isIdent then
          return (#[← `(bracketedBinder| {f : $γ → _}), ← `(bracketedBinder| (h : monotone f))], ← `(f $x))
        else return (#[← `(bracketedBinder| (a : _))], ← `(a))
      binders := binders ++ more
      args := args.push arg
    let lemmaName := mkIdentFrom T (T.getId ++ `monotone)
    let applied ← if let some ε := ε then `($T (ε := $ε) $args*) else `($T $args*)
    `(@[partial_fixpoint_monotone] theorem $lemmaName $binders* : monotone (fun $x => $applied) := by tsl_taker $T)

end TsLean.Monotone

/-! ## Callback takers of the library that have no lemma of their own -/

tsl_monotone TsLean.JsString.replaceRegExpFn {ε} (_ _ f)
tsl_monotone TsLean.JsString.replaceAllRegExpFn {ε} (_ _ f)

