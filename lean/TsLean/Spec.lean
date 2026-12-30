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
- `tsl_finish` — the facade closing stage `mleave <;> simp_all +zetaDelta <;>
  try grind` on every remaining goal. It is **let-transparent**: the local
  definitions `tsl_vcgen` introduces for a program's `let`s (e.g. a loop
  state's projections `i✝ : JsNum := st.fst`) are unfolded before
  simplification, so a fact about `st` reaches a goal about `i✝` (T-P2-44).
  It never hides work: goals it cannot close stay open and fail the theorem
  loudly, so users see exactly where manual help is needed.
- The JsNum leaf specs (`TsLean.JsNum.*_int_spec`, registered `@[tsl_spec]`,
  T-P2-44): `tsl_vcgen` steps over `JsNum.lt/le/gt/ge/strictEq/neg/mod` on
  `int` operands; over `JsNum.div/floorDiv/truncDiv/pow` on `int` operands
  with an exact `if`-form precondition that states every row (the
  `unsafeNumber` and `unsupported` failures, `0 / 0 = NaN`, a
  `frac` quotient); and over `JsNum.add/sub/mul` on `int` operands under the
  EL-COMP-006 §3 safety premises, which it leaves as named goals `hi`, `hj`,
  `hij`. Operands the generator introduced as local definitions are matched
  through them (`i✝ := (JsNum.int k, JsNum.int t).fst` matches `.int k`).
  Every other row (NaN, the infinities or `frac` as an operand; an unsafe
  operand or result of `add/sub/mul`) has no registered spec: the generator
  stops there and the goal shows the operation. On an unsafe `add/sub/mul`
  the registered spec still applies and leaves a false `safeInt` goal; the
  exact triples `*_int_exact` state that row too (its `unsafeNumber` model
  failure); use them with
  `tsl_vcgen [-TsLean.JsNum.add_int_spec, TsLean.JsNum.add_int_exact]`.
- Loop bodies: `run_spec` (`TsLean.Loop`) leaves one iteration as the goal
  `hbody` *before* the invariant is known, so the loop state is abstract
  there. Destructure the invariant (`obtain ⟨k, t, rfl, …⟩ := hst`), run
  `tsl_vcgen` again — the leaf specs now match the concrete state — and
  close with `tsl_finish` plus arithmetic (`EmittedLoopProofs.sumBelow_spec`).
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

/-- The facade closing stage: `mleave` every goal, then `simp_all` with the
local definitions unfolded (`+zetaDelta`: the `let`-bound locals `tsl_vcgen`
introduces, such as a loop state's projections, are transparent), then
`grind` where applicable. -/
syntax (name := tsl_finish) "tsl_finish" : tactic

macro_rules
  | `(tactic| tsl_finish) => `(tactic| (all_goals (mleave <;> simp_all +zetaDelta <;> try grind)))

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

/-! ## JsNum leaf specs (T-P2-44)

Hoare triples for the `JsNum` operations (EL-COMP-006 §3, §4) in the shape
`tsl_vcgen` consumes: each is stated for an arbitrary postcondition `Q`, like
Std.Do's `Spec.pure` and `TsLean.Lib.Effect.succeed_spec`, over the
`JsResult` post-shape (`Q.1` the value, `Q.2.1` the `JsFault` channel,
`Q.2.2.1` divergence).

Registered (`@[tsl_spec]`) are only rows that are exact on `int` operands:
the comparisons, `neg` and `mod` (no premise — every `int` pair is covered),
`div`/`floorDiv`/`truncDiv`/`pow` (no premise — an `if`-form precondition
states every `int` row, failures included), and `add`/`sub`/`mul` under the
§1 safety premises, stated as the explicit
hypotheses `hi`, `hj`, `hij` (the model fails `unsafeNumber` outside them;
that row is never assumed away: it is simply not covered, and the exact
triples `*_int_exact` state it). NaN, the infinities and `frac` operands have
no registered spec, so a goal over them keeps the operation visible. The
`failModel`/`throwJs` triples are exact for every argument. -/

namespace TsLean.JsNum

open Std.Do

variable {ε : Type}

/-- The post-shape of `JsResult ε`: the `JsFault ε` channel over `Option`'s
divergence channel. -/
abbrev ResultShape (ε : Type) : PostShape := .except (JsFault ε) (.except PUnit .pure)

/-- A model failure goes to the fault channel. JS counterpart: none (leaving
the model is not a JavaScript completion; EL-COMP-006 §1). -/
@[tsl_spec] theorem failModel_spec {α : Type} {Q : PostCond α (ResultShape ε)} (e : ModelError) :
    ⦃Q.2.1 (.model e)⦄ (failModel e : JsResult ε α) ⦃Q⦄ :=
  Spec.throw_ExceptT (m := Option) (e := JsFault.model e)

/-- The first statement of a translated recursive function does nothing. -/
@[tsl_spec] theorem mayNotEnd_spec {Q : PostCond Unit (ResultShape ε)} :
    ⦃Q.1 ()⦄ (mayNotEnd : JsResult ε Unit) ⦃Q⦄ :=
  Triple.pure () .rfl

/-- A JavaScript `throw` goes to the fault channel as `thrown`. JS
counterpart: `throw` (ECMA-262 §14.14). -/
@[tsl_spec] theorem throwJs_spec {α : Type} {Q : PostCond α (ResultShape ε)} (error : ε) :
    ⦃Q.2.1 (.thrown error)⦄ (throwJs error : JsResult ε α) ⦃Q⦄ :=
  Spec.throw_ExceptT (m := Option) (e := JsFault.thrown error)

/-- JS `i < j` on integral Numbers (ECMA-262 §13.10; EL-COMP-006 §4): the
exact comparison, for every pair (no safety premise: comparing is exact at
every magnitude). -/
@[tsl_spec] theorem lt_int_spec {Q : PostCond Bool (ResultShape ε)} (i j : Int) :
    ⦃Q.1 (decide (i < j))⦄ (lt (.int i) (.int j) : JsResult ε Bool) ⦃Q⦄ :=
  Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i <= j` on integral Numbers (ECMA-262 §13.10; EL-COMP-006 §4). -/
@[tsl_spec] theorem le_int_spec {Q : PostCond Bool (ResultShape ε)} (i j : Int) :
    ⦃Q.1 (decide (i ≤ j))⦄ (le (.int i) (.int j) : JsResult ε Bool) ⦃Q⦄ :=
  Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i > j` on integral Numbers (ECMA-262 §13.10; EL-COMP-006 §4). -/
@[tsl_spec] theorem gt_int_spec {Q : PostCond Bool (ResultShape ε)} (i j : Int) :
    ⦃Q.1 (decide (i > j))⦄ (gt (.int i) (.int j) : JsResult ε Bool) ⦃Q⦄ :=
  Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i >= j` on integral Numbers (ECMA-262 §13.10; EL-COMP-006 §4). -/
@[tsl_spec] theorem ge_int_spec {Q : PostCond Bool (ResultShape ε)} (i j : Int) :
    ⦃Q.1 (decide (i ≥ j))⦄ (ge (.int i) (.int j) : JsResult ε Bool) ⦃Q⦄ :=
  Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i === j` on integral Numbers (ECMA-262 §13.11; EL-COMP-006 §4):
mathematical equality. -/
@[tsl_spec] theorem strictEq_int_spec {Q : PostCond Bool (ResultShape ε)} (i j : Int) :
    ⦃Q.1 (decide (i = j))⦄ (strictEq (.int i) (.int j) : JsResult ε Bool) ⦃Q⦄ :=
  Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS unary `-i` on an integral Number (ECMA-262 §13.5.5; EL-COMP-006 §3):
exact at every magnitude, and `-0` of 0 (§2). -/
@[tsl_spec] theorem neg_int_spec {Q : PostCond JsNum (ResultShape ε)} (i : Int) :
    ⦃Q.1 (if i = 0 then .negZero else .int (-i))⦄ (neg (.int i) : JsResult ε JsNum) ⦃Q⦄ :=
  Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i % j` on integral Numbers (ECMA-262 §13.7; EL-COMP-006 §3): the
truncated remainder, exact at every magnitude; a zero divisor gives `NaN`. -/
@[tsl_spec] theorem mod_int_spec {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃Q.1 (if j = 0 then .nan else signed (decide (i < 0)) (Int.tmod i j))⦄
      (mod (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  by_cases h : j = 0
  · subst h
    rw [ite_eq_left rfl]
    exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl
  · rw [ite_eq_right h, show (mod (.int i) (.int j) : JsResult ε JsNum) = pure (signed (decide (i < 0)) (Int.tmod i j)) by simp only [mod]; rw [ite_eq_right h]]
    exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i + j` on safe integers (ECMA-262 §13.8.1; EL-COMP-006 §1, §3): the
exact sum, under the named safety premises `hi`, `hj`, `hij` (`tsl_vcgen`
leaves them as goals). Outside them the model fails `unsafeNumber`; see
`add_int_exact`. -/
@[tsl_spec] theorem add_int_spec {Q : PostCond JsNum (ResultShape ε)} {i j : Int}
    (hi : safeInt i) (hj : safeInt j) (hij : safeInt (i + j)) :
    ⦃Q.1 (.int (i + j))⦄ (add (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  rw [add_int_safe hi hj hij]
  exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i - j` on safe integers (ECMA-262 §13.8.2; EL-COMP-006 §1, §3), under
the named safety premises; see `sub_int_exact` for the unsafe row. -/
@[tsl_spec] theorem sub_int_spec {Q : PostCond JsNum (ResultShape ε)} {i j : Int}
    (hi : safeInt i) (hj : safeInt j) (hij : safeInt (i - j)) :
    ⦃Q.1 (.int (i - j))⦄ (sub (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  rw [sub_int_safe hi hj hij]
  exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i * j` on safe integers (ECMA-262 §13.7; EL-COMP-006 §1, §3), under
the named safety premises; see `mul_int_exact` for the unsafe row. -/
@[tsl_spec] theorem mul_int_spec {Q : PostCond JsNum (ResultShape ε)} {i j : Int}
    (hi : safeInt i) (hj : safeInt j) (hij : safeInt (i * j)) (hz : i * j ≠ 0 ∨ (0 ≤ i ∧ 0 ≤ j)) :
    ⦃Q.1 (.int (i * j))⦄ (mul (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  rw [mul_int_safe hi hj hij hz]
  exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl

/-- JS `i + j` on integral Numbers, every row (ECMA-262 §13.8.1; EL-COMP-006
§1, §3): the exact sum when the operands and the sum are safe, the model
failure `unsafeNumber` otherwise (where JavaScript would round). Not
registered: pass it to `tsl_vcgen` (erasing `add_int_spec`) to reason about
the unsafe row. -/
theorem add_int_exact {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if safeInt i ∧ safeInt j ∧ safeInt (i + j) then Q.1 (.int (i + j))
      else Q.2.1 (.model .unsafeNumber)⦄ (add (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  by_cases h : safeInt i ∧ safeInt j ∧ safeInt (i + j)
  · rw [ite_eq_left h]
    exact add_int_spec h.1 h.2.1 h.2.2
  · rw [ite_eq_right h, show (add (.int i) (.int j) : JsResult ε JsNum) = failModel .unsafeNumber by
      simp only [add, ite_eq_right h]]
    exact failModel_spec _

/-- JS `i - j` on integral Numbers, every row (ECMA-262 §13.8.2; EL-COMP-006
§1, §3): `i + (-j)`, so the premise is on `i`, `-j` and the difference —
the same as on `i`, `j` and the difference (`safeInt` is symmetric). -/
theorem sub_int_exact {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if safeInt i ∧ safeInt j ∧ safeInt (i - j) then Q.1 (.int (i - j))
      else Q.2.1 (.model .unsafeNumber)⦄ (sub (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  by_cases h : safeInt i ∧ safeInt j ∧ safeInt (i - j)
  · rw [ite_eq_left h]
    exact sub_int_spec h.1 h.2.1 h.2.2
  · rw [ite_eq_right h, sub_int_unsafe h]
    exact failModel_spec _

/-- JS `i * j` on integral Numbers, every row (ECMA-262 §13.7; EL-COMP-006
§1, §3): the exact product when the operands and the product are safe, the
model failure `unsafeNumber` otherwise. -/
theorem mul_int_exact {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if safeInt i ∧ safeInt j ∧ safeInt (i * j) then Q.1 (signed (decide (i < 0 ∨ j < 0)) (i * j))
      else Q.2.1 (.model .unsafeNumber)⦄ (mul (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  by_cases h : safeInt i ∧ safeInt j ∧ safeInt (i * j)
  · rw [ite_eq_left h, show (mul (.int i) (.int j) : JsResult ε JsNum) = pure (signed (decide (i < 0 ∨ j < 0)) (i * j)) by simp only [mul, ite_eq_left h]]
    exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl
  · rw [ite_eq_right h, show (mul (.int i) (.int j) : JsResult ε JsNum) = failModel .unsafeNumber by
      simp only [mul, ite_eq_right h]]
    exact failModel_spec _

/-- JS `i / j` on integral Numbers, every row (ECMA-262 §13.8.3; EL-COMP-006
§1, §2, §3), no premise: an unsafe operand fails `unsafeNumber` (JavaScript
rounds the quotient); a zero divisor gives `NaN` for `0 / 0` and the
infinity with the sign of `i` otherwise; an exact
quotient is `Int.tdiv`, anything else is `frac`. -/
@[tsl_spec] theorem div_int_spec {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if ¬safeInt i ∨ ¬safeInt j then Q.2.1 (.model .unsafeNumber)
      else if j = 0 then (if i = 0 then Q.1 .nan else if 0 < i then Q.1 .posInf else Q.1 .negInf)
      else if j ∣ i then Q.1 (signed (decide (j < 0)) (Int.tdiv i j))
      else Q.1 (ofRatio (decide (i < 0) != decide (j < 0)) i.natAbs j.natAbs)⦄ (div (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  simp only [div]
  repeat' (first
    | exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl
    | exact failModel_spec _
    | contradiction
    | split)

/-- JS `Math.floor(i / j)` on integral Numbers, every row (EL-COMP-006 §3.1),
no premise: the `div` rows for an unsafe operand and a zero divisor, and the
floor of the exact quotient (`Int.fdiv`) otherwise. -/
@[tsl_spec] theorem floorDiv_int_spec {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if ¬safeInt i ∨ ¬safeInt j then Q.2.1 (.model .unsafeNumber)
      else if j = 0 then (if i = 0 then Q.1 .nan else if 0 < i then Q.1 .posInf else Q.1 .negInf)
      else Q.1 (signed (decide (i = 0 ∧ j < 0)) (Int.fdiv i j))⦄ (floorDiv (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  simp only [floorDiv]
  repeat' (first
    | exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl
    | exact failModel_spec _
    | contradiction
    | split)

/-- JS `Math.trunc(i / j)` on integral Numbers, every row (EL-COMP-006 §3.1),
no premise: the `div` rows for an unsafe operand and a zero divisor, and the
exact quotient truncated toward zero (`Int.tdiv`) otherwise. -/
@[tsl_spec] theorem truncDiv_int_spec {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if ¬safeInt i ∨ ¬safeInt j then Q.2.1 (.model .unsafeNumber)
      else if j = 0 then (if i = 0 then Q.1 .nan else if 0 < i then Q.1 .posInf else Q.1 .negInf)
      else Q.1 (signed (decide (i < 0 ∨ j < 0) && !decide (i < 0 ∧ j < 0)) (Int.tdiv i j))⦄ (truncDiv (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  simp only [truncDiv]
  repeat' (first
    | exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl
    | exact failModel_spec _
    | contradiction
    | split)

/-- JS `i ** j` / `Math.pow(i, j)` on integral Numbers, every row (ECMA-262
§6.1.6.1.3; EL-COMP-006 §3), no premise: a zero exponent is `1`, `1 ** j = 1`,
`(-1) ** j` by the parity of `j`; a zero base is `0` under a positive exponent,
`posInf` under a negative one; any other base under a negative exponent
fails `nonIntegral` (a fraction); a safe base under an exponent below 53 with a
safe exact power is that power; every other row fails `unsupported`. -/
@[tsl_spec] theorem pow_int_spec {Q : PostCond JsNum (ResultShape ε)} (i j : Int) :
    ⦃if j = 0 then Q.1 (.int 1)
      else if i = 1 then Q.1 (.int 1)
      else if i = -1 then Q.1 (.int (if j % 2 = 0 then 1 else -1))
      else if i = 0 then
        (if 0 < j then Q.1 (.int 0) else Q.1 .posInf)
      else if j < 0 then Q.2.1 (.model .nonIntegral)
      else if safeInt i ∧ j < 53 then
        (if safeInt (Int.pow i j.toNat) then Q.1 (.int (Int.pow i j.toNat))
         else Q.2.1 (.model .unsupported))
      else Q.2.1 (.model .unsupported)⦄ (pow (.int i) (.int j) : JsResult ε JsNum) ⦃Q⦄ := by
  simp only [pow]
  repeat' (first
    | exact Triple.pure (m := JsResult ε) _ SPred.entails.rfl
    | exact failModel_spec _
    | contradiction
    | split)

end TsLean.JsNum
