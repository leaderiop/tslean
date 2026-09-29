import Std.Tactic.Do
import TsLean.Num
import TsLean.Result
import TsLean.Array

/-!
The `TsLean.Spec` verification facade (ADR-EL-011): the one stable surface
user proofs are written against, so proof code does not break when the Lean
proof machinery moves (EV-12, EV-21, R-1).

**Stable surface** (what user proofs and reports may use):

- `@[tsl_spec]` — registers a theorem as a spec lemma for `tsl_vcgen` (today
  an alias of Std.Do's `@[spec]`; the attribute name is the stable contract).
- `tsl_vcgen [f, g] invariant (fun … => …)` — verification-condition
  generation over the `JsResult` carrier: `mvcgen` on the named functions (or,
  with no list, everything registered `@[tsl_spec]`/`@[spec]`), optionally
  with one loop invariant.
- `tsl_finish` — the facade closing stage `mleave <;> simp_all <;> try grind`
  on every remaining goal. It never hides work: goals it cannot close stay
  open and fail the theorem loudly, so users see exactly where manual help is
  needed.
- The triple notation `⦃⌜P⌝⦄ f x ⦃⇓ r => ⌜Q r⌝⦄` comes from `Std.Do`; user
  files `open Std.Do` alongside `TsLean.Spec`. The notation is shared by both
  the current and the planned proof mode, so it is already migration-stable.

**Internal** (may change without notice; do not use in user proofs): the
`mvcgen`/`mleave` tactics themselves and Std.Do's goal shapes (`inv`,
`wakeUp`, …) referenced by error messages.

**Migration note (Std.WP, T-P1-11 trigger).** `mvcgen` is experimental on
Lean 4.34.0 (EV-21: it prints "experimental … avoid in production"), and the
`Std.Do` proof mode was deprecated 2026-09-24 in favour of `Std.WP`/`vcgen`
(EV-12). Once the pinned toolchain ships `Std.WP` (lean4 #15290), the
`macro_rules` below re-point from `mvcgen` to `vcgen`; `tsl_finish` is
unchanged. User proofs and the `@[tsl_spec]` attribute are untouched by that
migration (ADR-EL-011). Until then the experimental warning from `mvcgen` is
expected and MUST NOT be suppressed globally; it is tracked as KPI evidence
TSL-E4.
-/

namespace Lean.Parser.Tactic

/-- `tsl_vcgen` — the TsLean facade over `mvcgen` (ADR-EL-011): the stable
proof entry point. Grammar: an optional `@[tsl_spec]`-lemma list and an
optional single loop invariant. Follow it with `tsl_finish` to discharge the
remaining goals; anything automation cannot close stays visible for manual
work instead of being hidden. The `macro_rules` are the only thing that
changes in the `Std.WP`/`vcgen` migration. -/
syntax (name := tsl_vcgen) "tsl_vcgen"
  (" [" withoutPosition((simpStar <|> simpErase <|> simpLemma),*,?) "] ")?
  (" invariant " colGt term)? : tactic

macro_rules
  | `(tactic| tsl_vcgen [$[$lems],*] invariant $inv:term) =>
      `(tactic| (mvcgen [$[$lems],*] invariants · $inv))
  | `(tactic| tsl_vcgen [$[$lems],*]) =>
      `(tactic| (mvcgen [$[$lems],*]))
  | `(tactic| tsl_vcgen invariant $inv:term) =>
      `(tactic| (mvcgen invariants · $inv))
  | `(tactic| tsl_vcgen) =>
      `(tactic| mvcgen)

/-- The facade closing stage: `mleave` every goal, then `simp_all`, then
`grind` where applicable. -/
syntax (name := tsl_finish) "tsl_finish" : tactic

macro_rules
  | `(tactic| tsl_finish) => `(tactic| (all_goals (mleave <;> simp_all <;> try grind)))

end Lean.Parser.Tactic

namespace TsLean.Spec

/-- Register a theorem as a spec lemma usable by `tsl_vcgen` (ADR-EL-011).

Today this is Std.Do's `@[spec]`; the alias exists so the user-facing name
survives the `Std.WP`/`vcgen` migration unchanged. -/
macro "tsl_spec" : attr => `(attr| spec)

/-! ## Inversion lemmas over the `JsResult` carrier (T-P2-22)

Proof-side helpers every proof over generated code needs: the carrier is
`ExceptT (JsFault ε) Option`, whose `pure`/`bind` `simp` cannot see through.
They were re-proved in several proof files; this is their single home. -/

variable {ε α β : Type}

/-- `pure` is injective on the ok outcome (the carrier is `ExceptT _ Option`,
whose `pure` `simp` cannot see through). JS counterpart: none (a fact about the
model carrier: two `return`s are equal exactly when their values are).
Not a global `simp` lemma (it would change every downstream `simp`); a proof
file that wants it writes `attribute [local simp] TsLean.Spec.pure_inj`. -/
theorem pure_inj {a b : α} :
    ((pure a : JsResult ε α) = pure b) ↔ a = b := by
  constructor
  · intro h
    have := congrArg run h
    simpa using this
  · rintro rfl; rfl

/-- Inversion of a bind that returned a value: the head returned some `a`
and the continuation on `a` returned the value. JS counterpart: none (a fact
about the model carrier's sequencing, ECMA-262 §6 evaluation order). -/
theorem bind_eq_pure_iff (m : JsResult ε α) (f : α → JsResult ε β) (b : β) :
    (m >>= f) = pure b ↔ ∃ a, m = pure a ∧ f a = pure b := by
  constructor
  · intro h
    cases m with
    | none => cases h
    | some res =>
      cases res with
      | error e => cases h
      | ok a => exact ⟨a, rfl, h⟩
  · rintro ⟨a, rfl, h⟩
    simpa using h

/-- Pointwise relation between two lists (`List.Forall₂` is not in core Lean):
`Pw R xs ys` holds when the lists have the same length and `R` relates the
elements position by position. Used to state what `TsLean.Array.mapM` returned. -/
inductive Pw {α β : Type} (R : α → β → Prop) : List α → List β → Prop
  | nil : Pw R [] []
  | cons {a b as bs} : R a b → Pw R as bs → Pw R (a :: as) (b :: bs)

/-- `Pw` is monotone in its relation. -/
theorem Pw.imp {α β : Type} {R S : α → β → Prop} (h : ∀ a b, R a b → S a b) :
    ∀ {xs ys}, Pw R xs ys → Pw S xs ys
  | _, _, .nil => .nil
  | _, _, .cons hab t => .cons (h _ _ hab) (Pw.imp h t)

/-- `TsLean.Array.mapM` (JS `xs.map(f)` with a monadic callback) that returned
a list returned it pointwise: `f x` returned the matching element for every
position. JS counterpart: `Array.prototype.map` (ECMA-262 §23.1.3.21). -/
theorem mapM_eq_pure (f : α → JsResult ε β) :
    ∀ (xs : List α) (ys : List β), TsLean.Array.mapM f xs = pure ys →
      Pw (fun x y => f x = pure y) xs ys := by
  intro xs
  induction xs with
  | nil =>
    intro ys h
    have : ys = [] := (pure_inj (a := ([] : List β)) (b := ys)).1 h |>.symm
    subst this; exact .nil
  | cons x xs ih =>
    intro ys h
    simp only [TsLean.Array.mapM] at h
    obtain ⟨y, hy, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    obtain ⟨ys', hys', h3⟩ := (bind_eq_pure_iff _ _ _).1 h2
    have := pure_inj.1 h3
    subst this
    exact .cons hy (ih _ hys')

/-- `TsLean.Array.mapM` with a pointwise-total callback returns a list. JS
counterpart: `Array.prototype.map` (ECMA-262 §23.1.3.21). -/
theorem mapM_total (f : α → JsResult ε β) :
    ∀ (xs : List α), (∀ x ∈ xs, ∃ y, f x = pure y) →
      ∃ ys, TsLean.Array.mapM f xs = pure ys := by
  intro xs
  induction xs with
  | nil => intro _; exact ⟨[], rfl⟩
  | cons x xs ih =>
    intro h
    obtain ⟨y, hy⟩ := h x (by simp)
    obtain ⟨ys, hys⟩ := ih (fun z hz => h z (by simp [hz]))
    exact ⟨y :: ys, by simp [TsLean.Array.mapM, hy, hys]⟩

end TsLean.Spec
