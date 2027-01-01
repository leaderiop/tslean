import Std.Tactic.Do
import TsLean.Result
import TsLean.Spec
/-!
Structured control flow of translated statements (ADR-EL-007, ADR-EL-010,
T-P2-32).

A JavaScript `while`, `for (;;)` and `do … while` loop (ECMA-262 §14.7) is
translated to `TsLean.Loop.run body state`: `body` runs ONE iteration on the
loop state (the tuple of mutable locals the loop assigns) and says how the
iteration ended — `Step.next s` (the next iteration starts from `s`) or
`Step.done c s` (the loop is left with the control outcome `c` in state `s`).
`run` is a `partial_fixpoint`: a loop that never leaves denotes `none`
(divergence), never a fabricated value, and it runs natively (the compiled
definition loops, like the JavaScript program).

The outcome `Ctl ρ` carries what the enclosing statement list must do next:
continue normally (the test failed, or `break` of this loop), `return` from the
enclosing function with a value of its result type `ρ`, or `break`/`continue`
an ENCLOSING loop, named by the translator's per-function loop number. A
`try` block whose body leaves early returns the same `Ctl` (the translator
re-dispatches it after the `try`).

`tryFinally` is JavaScript `try … finally` (ECMA-262 §14.15.3): the
finalizer runs after normal completion and after a thrown exception; a
finalizer that throws (or diverges) replaces the outcome. Model failures are
not JavaScript exceptions and propagate unchanged, like `tryCatch`.

The monotonicity lemmas let a `partial_fixpoint` function recurse from inside
a loop body or a `try` block. The reasoning principles (T-P2-35: termination
by a measure, the invariant/value rule, early exits, divergence, and the
`tsl_vcgen` loop rule) follow `monotone_run`.
-/
namespace TsLean

namespace Loop

/-- How control leaves a translated loop or `try` block (ECMA-262 §8.4
completion records, restricted to the forms a translated statement produces;
`throw` travels on the `JsResult` error channel). -/
inductive Ctl (ρ : Type) where
  /-- Normal completion: the loop test failed, or `break` of this loop. -/
  | normal
  /-- `return value` from the enclosing function (`value : ρ`, its result type). -/
  | ret (value : ρ)
  /-- `break` of the enclosing loop the translator numbered `target`. -/
  | brk (target : Nat)
  /-- `continue` of the enclosing loop the translator numbered `target`. -/
  | cont (target : Nat)
  deriving Repr, DecidableEq

/-- The end of one loop iteration: the next iteration's state, or the outcome
that leaves the loop together with the state at that point. -/
inductive Step (σ ρ : Type) where
  | next (state : σ)
  | done (ctl : Ctl ρ) (state : σ)
  deriving Repr, DecidableEq

/-- JS `while`/`for (;;)`/`do … while` (ECMA-262 §14.7.2–§14.7.4): run
iterations until one is `done`. Divergence is `none` (the least fixpoint). -/
def run {ε σ ρ : Type} (body : σ → JsResult ε (Step σ ρ)) (state : σ) :
    JsResult ε (Ctl ρ × σ) :=
  bind (body state) fun step =>
    match step with
    | .next s => run body s
    | .done c s => pure (c, s)
  partial_fixpoint

@[simp] theorem run_next {ε σ ρ : Type} (body : σ → JsResult ε (Step σ ρ)) (s s' : σ)
    (h : body s = pure (.next s')) : run body s = run body s' := by
  rw [run.eq_def, h]
  rfl

@[simp] theorem run_done {ε σ ρ : Type} (body : σ → JsResult ε (Step σ ρ)) (s s' : σ) (c : Ctl ρ)
    (h : body s = pure (.done c s')) : run body s = pure (c, s') := by
  rw [run.eq_def, h]
  rfl

open Lean.Order in
/-- **Divergence**: a loop whose every iteration from an invariant state
continues (`Step.next`) into an invariant state never leaves; it denotes
`none`, never a value. Fixpoint induction: "is `none` on the invariant" is
admissible (a chain of `none`s has supremum `none`). -/
theorem run_eq_none_of_invariant {ε σ ρ : Type} (body : σ → JsResult ε (Step σ ρ)) (P : σ → Prop)
    (hstep : ∀ s, P s → ∃ s', P s' ∧ body s = pure (.next s')) :
    ∀ s, P s → run body s = none := by
  apply run.fixpoint_induct body (fun r => ∀ s, P s → r s = none)
  · apply admissible_pi_apply (fun s v => P s → v = none)
    intro s c hc h hs
    have hle := csup_le (x := (none : JsResult ε (Ctl ρ × σ))) hc
      (fun y hy => by rw [h y hy hs]; exact PartialOrder.rel_refl)
    exact PartialOrder.rel_antisymm hle FlatOrder.rel.bot
  · intro r
    intros
    rename_i ih s hs
    obtain ⟨s', hs', hb⟩ := hstep s hs
    show (body s >>= _) = none
    rw [hb]
    exact ih s' hs'

open Lean.Order in
/-- `run` is monotone in its body, so a `partial_fixpoint` function may call
itself from inside a translated loop (ADR-EL-010). Proved by fixpoint
induction on the loop of the smaller body against the unfolding of the
larger one. -/
@[partial_fixpoint_monotone]
theorem monotone_run {γ : Sort w} {ε σ ρ : Type} [PartialOrder γ]
    (body : γ → σ → JsResult ε (Step σ ρ)) (s : σ)
    (hmono : monotone body) : monotone (fun g => run (body g) s) := by
  intro g₁ g₂ hg
  have key : ∀ s, run (body g₁) s ⊑ run (body g₂) s := by
    apply run.fixpoint_induct (body g₁) (fun r => ∀ s, r s ⊑ run (body g₂) s)
    · apply admissible_pi_apply (fun s v => v ⊑ run (body g₂) s)
      intro s c hc h
      exact csup_le hc h
    · intro r
      intros
      rename_i ih s
      rw [run.eq_def (body g₂) s]
      let k := fun (r : σ → JsResult ε (Ctl ρ × σ)) (step : Step σ ρ) =>
        match step with
        | .next s => r s
        | .done c s => (pure (c, s) : JsResult ε (Ctl ρ × σ))
      show body g₁ s >>= k r ⊑ body g₂ s >>= k (run (body g₂))
      apply PartialOrder.rel_trans (y := body g₁ s >>= k (run (body g₂)))
      · apply MonoBind.bind_mono_right
        intro step
        cases step with
        | next s' => exact ih s'
        | done c s' => exact PartialOrder.rel_refl
      · exact MonoBind.bind_mono_left (monotone_apply s body hmono g₁ g₂ hg)
  exact key s

/-! ## Reasoning principles (T-P2-35)

How to prove things about an emitted loop `run body s`. Every rule is about
the real `run` above (no re-definition); the step-indexed `runSpec` is a
separate structural function that `run` is proved EQUAL to.

* **Unfolding and early exits.** `run_unfold` is the one-step equation;
  `run_next` / `run_done` (above) take one iteration that continues or leaves
  (`Ctl.normal` = the test failed or `break`, `Ctl.ret v` = `return v`,
  `Ctl.brk`/`Ctl.cont` = `break`/`continue` of an enclosing loop);
  `run_eq_throwJs_of_body` / `run_eq_failModel_of_body` /
  `run_of_body_fault` say a throw or a
  model failure in an iteration leaves the loop with that fault (the loop
  state is dropped); `run_of_body_diverges` says a diverging iteration
  diverges the loop.
* **Termination by a measure / well-founded relation.** When every
  `continue` outcome (`Step.next s'`) from an invariant state lands in the
  invariant strictly below (`μ s' < μ s`, or `r s' s` for a well-founded
  `r`), the loop equals its step-indexed unfolding (`run_eq_runSpec`), it
  terminates whenever each iteration does (`run_run_ne_none`;
  `run_bind_run_ne_none` under `>>= k`), and it returns
  a value whenever each iteration does (`run_eq_pure`).
* **Value / invariant (Hoare) rule.** `run_sat_of_wf` (total correctness)
  and `run_sat_partial` (partial correctness, no measure, by fixpoint
  induction): an invariant established at entry and preserved by every
  `next`, plus a postcondition `ok` met by every `done`, gives `ok` of the
  loop's result; faults satisfy `err` and divergence `div`, exactly as they
  do for one iteration. `run_bind_eq_of_measure` and `run_bind_sat_of_wf` are
  the same rules in the shape emitted code has — `run body s >>= k`, the
  code after the loop dispatching on the outcome — so a proof `apply`s them
  directly to an unfolded emitted function.
* **Divergence.** `run_eq_none_of_invariant` (above), and
  `run_bind_eq_none_of_invariant` for the emitted `run body s >>= k` shape.
* **The `TsLean.Spec` triple form.** `triple_iff_sat` reads a `Std.Do`
  triple over `JsResult` as `Sat`; `run_triple` / `run_triple_wf` are the
  loop rule as triples, and `run_spec` (registered `@[tsl_spec]`) is the
  form `tsl_vcgen` applies to every `run` in an emitted function, leaving the
  loop's `Variant` (invariant + measure), its entry, and one iteration as
  goals.

Worked examples on emitted code: `TsLean/Examples/EmittedLoopProofs.lean`.

Why measure induction and not `run.fixpoint_induct` for termination: see
`TsLean.Fixpoint` — "`run ≠ none`" is not admissible on the flat order, so
fixpoint induction proves only partial correctness (`run_sat_partial`).
-/

section reasoning

variable {ε σ ρ α β : Type}

/-- The one-step unfolding of `run`: run one iteration, then either the
next one or leave with the outcome (ECMA-262 §14.7.2–§14.7.4, one pass of
the loop evaluation). -/
theorem run_unfold (body : σ → JsResult ε (Step σ ρ)) (s : σ) :
    run body s = bind (body s) fun step =>
      match step with
      | .next s' => run body s'
      | .done c s' => pure (c, s') := by
  rw [run.eq_def]

/-- A `throw` in an iteration leaves the loop with the thrown value
(ECMA-262 §14.7.1.1: LoopContinues is false for a throw completion); the
loop state is dropped. -/
@[simp] theorem run_eq_throwJs_of_body (body : σ → JsResult ε (Step σ ρ)) (s : σ) (error : ε)
    (h : body s = throwJs error) : run body s = throwJs error := by
  rw [run.eq_def, h]
  rfl

/-- A model failure in an iteration is the loop's result (not a JavaScript
completion: it is never caught and ends the loop). -/
@[simp] theorem run_eq_failModel_of_body (body : σ → JsResult ε (Step σ ρ)) (s : σ) (error : ModelError)
    (h : body s = failModel error) : run body s = failModel error := by
  rw [run.eq_def, h]
  rfl

/-- Any fault of an iteration is the loop's fault. -/
theorem run_of_body_fault (body : σ → JsResult ε (Step σ ρ)) (s : σ) (fault : JsFault ε)
    (h : TsLean.run (body s) = some (.error fault)) :
    TsLean.run (run body s) = some (.error fault) := by
  rw [run.eq_def]
  simp only [TsLean.run_bind, h]
  rfl

/-- An iteration that diverges diverges the loop. -/
theorem run_of_body_diverges (body : σ → JsResult ε (Step σ ρ)) (s : σ)
    (h : TsLean.run (body s) = none) :
    TsLean.run (run body s) = none := by
  rw [run.eq_def]
  simp only [TsLean.run_bind, h]
  rfl

/-- **Divergence, in the shape of emitted code**: the code after a loop that
never leaves never runs (`run_eq_none_of_invariant` under `>>= k`). -/
theorem run_bind_eq_none_of_invariant (body : σ → JsResult ε (Step σ ρ)) (P : σ → Prop)
    (hstep : ∀ s, P s → ∃ s', P s' ∧ body s = pure (.next s'))
    (s : σ) (hs : P s) (k : Ctl ρ × σ → JsResult ε β) :
    TsLean.run (run body s >>= k) = none := by
  rw [run_eq_none_of_invariant body P hstep s hs]
  rfl

/-! ### The three-way postcondition -/

/-- `Sat ok err div m`: the computation `m` completes normally with a value
satisfying `ok`, or faults with a fault satisfying `err`, or diverges only
if `div` holds. JS counterpart: none (a statement about a completion record,
ECMA-262 §6.2.4: normal, throw, or no completion at all). Taking `err` and
`div` to be `False` makes `Sat ok (fun _ => False) False m` total
correctness (`Sat_total_iff`). -/
def Sat (ok : α → Prop) (err : JsFault ε → Prop) (div : Prop) (m : JsResult ε α) : Prop :=
  match m.run with
  | some (.ok a) => ok a
  | some (.error f) => err f
  | none => div

@[simp] theorem Sat_pure {ok : α → Prop} {err : JsFault ε → Prop} {div : Prop} (a : α) :
    Sat ok err div (pure a : JsResult ε α) ↔ ok a := Iff.rfl

@[simp] theorem Sat_throwJs {ok : α → Prop} {err : JsFault ε → Prop} {div : Prop} (e : ε) :
    Sat ok err div (throwJs e : JsResult ε α) ↔ err (.thrown e) := Iff.rfl

@[simp] theorem Sat_failModel {ok : α → Prop} {err : JsFault ε → Prop} {div : Prop}
    (e : ModelError) :
    Sat ok err div (failModel e : JsResult ε α) ↔ err (.model e) := Iff.rfl

/-- `Sat` of a sequence: the head satisfies "the continuation satisfies the
postcondition" (the weakest-precondition rule for `bind`, ECMA-262 §6
left-to-right evaluation). -/
theorem Sat_bind {ok : β → Prop} {err : JsFault ε → Prop} {div : Prop}
    (m : JsResult ε α) (f : α → JsResult ε β) :
    Sat ok err div (m >>= f) ↔ Sat (fun a => Sat ok err div (f a)) err div m := by
  cases m with
  | none => exact Iff.rfl
  | some r => cases r <;> exact Iff.rfl

/-- `Sat` is monotone in all three postconditions. -/
theorem Sat.imp {ok ok' : α → Prop} {err err' : JsFault ε → Prop} {div div' : Prop}
    {m : JsResult ε α} (hok : ∀ a, ok a → ok' a) (herr : ∀ f, err f → err' f)
    (hdiv : div → div') : Sat ok err div m → Sat ok' err' div' m := by
  unfold Sat
  cases m.run with
  | none => exact hdiv
  | some r => cases r with
    | ok a => exact hok a
    | error f => exact herr f

/-- Total correctness as an equation: `Sat ok (fun _ => False) False m` is
"`m` returns a value satisfying `ok`". -/
theorem Sat_total_iff {ok : α → Prop} (m : JsResult ε α) :
    Sat ok (fun _ => False) False m ↔ ∃ a, m = pure a ∧ ok a := by
  unfold Sat
  cases m with
  | none => exact ⟨False.elim, fun ⟨_, h, _⟩ => nomatch h⟩
  | some r =>
    cases r with
    | error f => exact ⟨False.elim, fun ⟨_, h, _⟩ => nomatch h⟩
    | ok a =>
      refine ⟨fun h => ⟨a, rfl, h⟩, ?_⟩
      rintro ⟨b, hb, hq⟩
      cases hb
      exact hq

/-- What one iteration must establish in the loop rule: a `continue`
(`next s'`) lands in the invariant `I`, strictly below `s` in `r`; a `done`
satisfies the loop's postcondition `ok`. -/
def StepPost (I : σ → Prop) (r : σ → σ → Prop) (s : σ) (ok : Ctl ρ × σ → Prop) :
    Step σ ρ → Prop
  | .next s' => I s' ∧ r s' s
  | .done c s' => ok (c, s')

@[simp] theorem StepPost_next {I : σ → Prop} {r : σ → σ → Prop} {s s' : σ}
    {ok : Ctl ρ × σ → Prop} : StepPost I r s ok (.next s') ↔ I s' ∧ r s' s := Iff.rfl

@[simp] theorem StepPost_done {I : σ → Prop} {r : σ → σ → Prop} {s s' : σ} {c : Ctl ρ}
    {ok : Ctl ρ × σ → Prop} : StepPost I r s ok (.done c s') ↔ ok (c, s') := Iff.rfl

/-! ### Termination and value: the well-founded loop rule -/

/-- **The loop rule (total correctness).** Invariant `I`, well-founded `r`:
if from every invariant state one iteration satisfies `StepPost I r s ok`
(continuing into the invariant strictly `r`-below, or leaving with `ok`),
faults with `err`, or diverges only if `div`, then the loop from any
invariant state satisfies `ok`/`err`/`div`. Proved by well-founded induction
on the state, through the unfolding equation. -/
theorem run_sat_of_wf {r : σ → σ → Prop} (hwf : WellFounded r) (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (ok : Ctl ρ × σ → Prop) (err : JsFault ε → Prop) (div : Prop)
    (hbody : ∀ s, I s → Sat (StepPost I r s ok) err div (body s)) :
    ∀ s, I s → Sat ok err div (run body s) := by
  intro s
  induction s using hwf.induction with
  | _ s ih =>
  intro hs
  have hb := hbody s hs
  rw [run.eq_def, Sat_bind]
  revert hb
  unfold Sat
  cases body s with
  | none => exact id
  | some res =>
    cases res with
    | error f => exact id
    | ok step =>
      cases step with
      | next s' => intro h; exact ih s' h.2 h.1
      | done c s' => exact id

/-- The loop rule with a natural-number measure (`μ s' < μ s` on every
`continue`). -/
theorem run_sat_of_measure (μ : σ → Nat) (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (ok : Ctl ρ × σ → Prop) (err : JsFault ε → Prop) (div : Prop)
    (hbody : ∀ s, I s → Sat (StepPost I (fun a b => μ a < μ b) s ok) err div (body s)) :
    ∀ s, I s → Sat ok err div (run body s) :=
  run_sat_of_wf (InvImage.wf μ Nat.lt_wfRel.wf) body I ok err div hbody

/-- **Value rule, in the shape of emitted code.** The translator emits a
loop as `run body s >>= k`: the code after the loop (`k`) receives the
outcome and the final state and dispatches on it (a `return` outcome returns,
`normal` falls through). If every iteration from the invariant returns
(`body s = pure step`) and satisfies `StepPost` for the measure `μ`, and `k`
maps every outcome satisfying `ok` to `R`, the whole thing is `R`.
Designed to be `apply`d to an unfolded emitted function: `body`, `s` and `k`
are read off the goal. -/
theorem run_bind_eq_of_measure (μ : σ → Nat) (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (ok : Ctl ρ × σ → Prop) (s : σ) (k : Ctl ρ × σ → JsResult ε β)
    (R : JsResult ε β)
    (hbody : ∀ s, I s → ∃ step, body s = pure step ∧ StepPost I (fun a b => μ a < μ b) s ok step)
    (hk : ∀ v, ok v → k v = R) (hs : I s) : run body s >>= k = R := by
  have hsat := run_sat_of_measure μ body I ok (fun _ => False) False (fun s hs => by
    obtain ⟨step, hstep, hpost⟩ := hbody s hs
    rw [hstep]
    exact hpost) s hs
  obtain ⟨v, hv, hq⟩ := (Sat_total_iff _).1 hsat
  rw [hv]
  exact hk v hq

/-- The loop rule for `run body s >>= k` with a general three-way
postcondition (faults and divergence of the iterations and of `k` flow into
`err`/`div`). -/
theorem run_bind_sat_of_wf {r : σ → σ → Prop} (hwf : WellFounded r)
    (body : σ → JsResult ε (Step σ ρ)) (I : σ → Prop) (ok : Ctl ρ × σ → Prop)
    (err : JsFault ε → Prop) (div : Prop) (s : σ) (k : Ctl ρ × σ → JsResult ε β)
    (post : β → Prop)
    (hbody : ∀ s, I s → Sat (StepPost I r s ok) err div (body s))
    (hk : ∀ v, ok v → Sat post err div (k v)) (hs : I s) :
    Sat post err div (run body s >>= k) := by
  rw [Sat_bind]
  exact Sat.imp hk (fun _ h => h) id (run_sat_of_wf hwf body I ok err div hbody s hs)

/-- **Partial correctness** (the invariant rule without a measure): if every
iteration from the invariant continues into the invariant or leaves with
`ok`, and faults with `err`, then whatever the loop returns satisfies `ok`
and whatever it throws satisfies `err` — divergence is allowed. By fixpoint
induction: the predicate holds of `⊥ = none` and is admissible on the flat
order. -/
theorem run_sat_partial (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (ok : Ctl ρ × σ → Prop) (err : JsFault ε → Prop)
    (hbody : ∀ s, I s → Sat (StepPost I (fun _ _ => True) s ok) err True (body s)) :
    ∀ s, I s → Sat ok err True (run body s) := by
  apply run.fixpoint_induct body (fun f => ∀ s, I s → Sat ok err True (f s))
  · apply Lean.Order.admissible_pi_apply (fun s v => I s → Sat ok err True v)
    intro s
    apply Lean.Order.admissible_flatOrder
    intro _
    exact trivial
  · intro f
    intros
    rename_i ih s hs
    have hb := hbody s hs
    show Sat ok err True (body s >>= _)
    rw [Sat_bind]
    revert hb
    unfold Sat
    cases body s with
    | none => exact id
    | some res =>
      cases res with
      | error e => exact id
      | ok step =>
        cases step with
        | next s' => intro h; exact ih s' h.1
        | done c s' => exact id

/-- Partial correctness, as the fact proofs usually want: IF the loop
returned `v`, then `ok v`. -/
theorem ok_of_run_eq_pure (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (ok : Ctl ρ × σ → Prop) (err : JsFault ε → Prop)
    (hbody : ∀ s, I s → Sat (StepPost I (fun _ _ => True) s ok) err True (body s))
    (s : σ) (hs : I s) (v : Ctl ρ × σ) (h : run body s = pure v) : ok v := by
  have := run_sat_partial body I ok err hbody s hs
  rw [h] at this
  exact this

/-! ### The step-indexed unfolding (the `TsLean.Fixpoint` pattern) -/

/-- Step-indexed, structurally recursive unfolding of `run`:
`runSpec body k s` is what the loop computes in at most `k` iterations;
exhausted fuel is `none` (the `k`-th Kleene approximant of the fixpoint).
JS counterpart: the loop of ECMA-262 §14.7 cut off after `k` iterations. -/
def runSpec (body : σ → JsResult ε (Step σ ρ)) : Nat → σ → JsResult ε (Ctl ρ × σ)
  | 0, _ => ExceptT.mk none
  | k + 1, s => bind (body s) fun step =>
    match step with
    | .next s' => runSpec body k s'
    | .done c s' => pure (c, s')

/-- **Measure-based correctness**: from an invariant state, a loop whose
every `continue` lands in the invariant with a strictly smaller measure
EQUALS its step-indexed unfolding at any fuel above the measure. A throwing
or diverging iteration satisfies the hypothesis vacuously (it is not a
`continue`): it is the same on both sides. -/
theorem run_eq_runSpec (body : σ → JsResult ε (Step σ ρ)) (μ : σ → Nat) (I : σ → Prop)
    (hdec : ∀ s s', I s → body s = pure (.next s') → I s' ∧ μ s' < μ s) :
    ∀ k s, I s → μ s < k → run body s = runSpec body k s := by
  intro k
  induction k with
  | zero => intro s _ h; omega
  | succ k ih =>
    intro s hs hk
    rw [run.eq_def, runSpec]
    cases hb : body s with
    | none => rfl
    | some res =>
      cases res with
      | error e => rfl
      | ok step =>
        cases step with
        | next s' =>
          obtain ⟨hs', hlt⟩ := hdec s s' hs hb
          exact ih s' hs' (by omega)
        | done c s' => rfl

/-- **Termination**: every iteration from the invariant terminates and every
`continue` decreases the measure into the invariant ⇒ the loop terminates
(normally or with a fault). -/
theorem run_run_ne_none (body : σ → JsResult ε (Step σ ρ)) (μ : σ → Nat) (I : σ → Prop)
    (hdec : ∀ s s', I s → body s = pure (.next s') → I s' ∧ μ s' < μ s)
    (hbody : ∀ s, I s → TsLean.run (body s) ≠ none) (s : σ) (hs : I s) :
    TsLean.run (run body s) ≠ none := by
  have hsat := run_sat_of_measure μ body I (fun _ => True) (fun _ => True) False (fun s hs => by
    have hb := hbody s hs
    unfold Sat
    cases hbs : body s with
    | none => rw [hbs] at hb; exact hb rfl
    | some res =>
      cases res with
      | error e => trivial
      | ok step =>
        cases step with
        | next s' => exact hdec s s' hs hbs
        | done c s' => trivial) s hs
  unfold Sat at hsat
  intro h
  unfold TsLean.run at h
  rw [h] at hsat
  exact hsat

/-- **Total correctness** (termination + a value): every iteration from the
invariant returns (no fault) and every `continue` decreases the measure into
the invariant ⇒ the loop returns an outcome and a final state. -/
theorem run_eq_pure (body : σ → JsResult ε (Step σ ρ)) (μ : σ → Nat) (I : σ → Prop)
    (hdec : ∀ s s', I s → body s = pure (.next s') → I s' ∧ μ s' < μ s)
    (hbody : ∀ s, I s → ∃ step, body s = pure step) (s : σ) (hs : I s) :
    ∃ v, run body s = pure v := by
  have hsat := run_sat_of_measure μ body I (fun _ => True) (fun _ => False) False (fun s hs => by
    obtain ⟨step, hstep⟩ := hbody s hs
    rw [hstep]
    cases step with
    | next s' => exact hdec s s' hs hstep
    | done c s' => trivial) s hs
  obtain ⟨v, hv, _⟩ := (Sat_total_iff _).1 hsat
  exact ⟨v, hv⟩

/-- Termination in the shape of emitted code (`run body s >>= k`): the loop
terminates by `run_run_ne_none` and the code after it terminates on every
outcome. -/
theorem run_bind_run_ne_none (body : σ → JsResult ε (Step σ ρ)) (μ : σ → Nat) (I : σ → Prop)
    (hdec : ∀ s s', I s → body s = pure (.next s') → I s' ∧ μ s' < μ s)
    (hbody : ∀ s, I s → TsLean.run (body s) ≠ none) (s : σ) (k : Ctl ρ × σ → JsResult ε β)
    (hk : ∀ v, TsLean.run (k v) ≠ none) (hs : I s) :
    TsLean.run (run body s >>= k) ≠ none := by
  have h := run_run_ne_none body μ I hdec hbody s hs
  rw [TsLean.run_bind]
  cases hr : TsLean.run (run body s) with
  | none => exact absurd hr h
  | some res =>
    cases res with
    | error f => simp
    | ok v => simpa using hk v

/-! ### The `TsLean.Spec` triple form -/

open Std.Do in
/-- The `Std.Do` weakest precondition of a `JsResult` computation, by cases
on its outcome (`JsResult = ExceptT (JsFault ε) Option`: the first exception
slot is the fault, the second is divergence). -/
theorem wp_apply (m : JsResult ε α)
    (Q : PostCond α (.except (JsFault ε) (.except PUnit .pure))) :
    (wp⟦m⟧ Q) = (match m.run with
      | some (.ok a) => Q.1 a
      | some (.error f) => Q.2.1 f
      | none => Q.2.2.1 ⟨⟩) := by
  cases m with
  | none => rfl
  | some r => cases r <;> rfl

open Std.Do in
/-- A facade triple over `JsResult` is `Sat` of its three postconditions:
`⦃⌜P⌝⦄ m ⦃⇓ r => ⌜Q r⌝⦄` is `P → Sat Q (fun _ => False) False m` (total
correctness). -/
theorem triple_iff_sat (m : JsResult ε α) (P : Prop)
    (Q : PostCond α (.except (JsFault ε) (.except PUnit .pure))) :
    ⦃⌜P⌝⦄ m ⦃Q⦄ ↔
      (P → Sat (fun a => (Q.1 a).down) (fun f => (Q.2.1 f).down) (Q.2.2.1 ⟨⟩).down m) := by
  rw [Triple.iff, wp_apply]
  unfold Sat
  cases m with
  | none => exact Iff.rfl
  | some r => cases r <;> exact Iff.rfl

open Std.Do in
/-- **The loop rule as a facade triple** (well-founded relation): from the
invariant, one iteration continues into the invariant strictly `r`-below
or leaves satisfying the loop's postcondition `Q`; the fault and divergence
conditions of `Q` are shared by the iteration and the loop. -/
theorem run_triple_wf {r : σ → σ → Prop} (hwf : WellFounded r) (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (Q : PostCond (Ctl ρ × σ) (.except (JsFault ε) (.except PUnit .pure)))
    (hbody : ∀ s, ⦃⌜I s⌝⦄ body s ⦃(fun step => match step with
      | .next s' => ⌜I s' ∧ r s' s⌝
      | .done c s' => Q.1 (c, s'), Q.2)⦄) :
    ∀ s, ⦃⌜I s⌝⦄ run body s ⦃Q⦄ := by
  intro s
  rw [triple_iff_sat]
  intro hs
  apply run_sat_of_wf hwf body I _ _ _ _ s hs
  intro s hs
  have := (triple_iff_sat _ _ _).1 (hbody s) hs
  revert this
  unfold Sat
  cases body s with
  | none => exact id
  | some res =>
    cases res with
    | error f => exact id
    | ok step => cases step <;> exact id

open Std.Do in
/-- **The loop rule as a facade triple** (natural-number measure). -/
theorem run_triple (μ : σ → Nat) (body : σ → JsResult ε (Step σ ρ))
    (I : σ → Prop) (Q : PostCond (Ctl ρ × σ) (.except (JsFault ε) (.except PUnit .pure)))
    (hbody : ∀ s, ⦃⌜I s⌝⦄ body s ⦃(fun step => match step with
      | .next s' => ⌜I s' ∧ μ s' < μ s⌝
      | .done c s' => Q.1 (c, s'), Q.2)⦄) :
    ∀ s, ⦃⌜I s⌝⦄ run body s ⦃Q⦄ :=
  run_triple_wf (r := fun a b => μ a < μ b) (InvImage.wf μ Nat.lt_wfRel.wf) body I Q hbody

/-- A loop's proof data for `tsl_vcgen`: the invariant and the measure that
every `continue` decreases. A structure (not two loose arguments) so that the
verification-condition generator leaves it as ONE goal (`case V`) for the
user instead of instantiating the invariant with the entry state. -/
structure Variant (σ : Type) where
  /-- Holds at entry and after every `continue`. -/
  inv : σ → Prop
  /-- Strictly decreases on every `continue`. -/
  measure : σ → Nat

open Std.Do in
/-- **The loop rule, registered for `tsl_vcgen`** (`@[tsl_spec]`,
ADR-EL-011): `tsl_vcgen` on an emitted function applies it at each
`TsLean.Loop.run` and leaves three goals — `V` (the invariant and measure,
`case V => exact ⟨inv, measure⟩`), `hinit` (the precondition establishes the
invariant at entry) and `hbody` (one iteration from the invariant continues
into it with a smaller measure, or leaves satisfying what the code after the
loop needs). -/
@[tsl_spec] theorem run_spec (V : Variant σ) {body : σ → JsResult ε (Step σ ρ)} {s : σ}
    {P : Assertion (.except (JsFault ε) (.except PUnit .pure))}
    {Q : PostCond (Ctl ρ × σ) (.except (JsFault ε) (.except PUnit .pure))}
    (hinit : P ⊢ₛ ⌜V.inv s⌝)
    (hbody : ∀ s, ⦃⌜V.inv s⌝⦄ body s ⦃(fun step => match step with
      | .next s' => ⌜V.inv s' ∧ V.measure s' < V.measure s⌝
      | .done c s' => Q.1 (c, s'), Q.2)⦄) :
    ⦃P⦄ run body s ⦃Q⦄ :=
  SPred.entails.trans hinit ((Triple.iff).1 (run_triple V.measure body V.inv Q hbody s))

end reasoning

end Loop

/-- JS `try { computation } finally { finalizer }` (ECMA-262 §14.15.3): the
finalizer runs after normal completion and after a thrown exception, and its
own abrupt completion (a throw) replaces the outcome; otherwise the
computation's outcome is re-established. A model failure is not a JavaScript
completion: it propagates without running the finalizer (the execution has
already left the model). Divergence of either part is divergence. -/
def tryFinally {ε α : Type} (computation : JsResult ε α) (finalizer : JsResult ε Unit) :
    JsResult ε α :=
  ExceptT.mk <| computation.run.bind fun result =>
    match result with
    | .error (.model error) => some (.error (.model error))
    | _ => finalizer.run.bind fun done =>
      match done with
      | .ok () => some result
      | .error fault => some (.error fault)

@[simp] theorem run_tryFinally_pure {ε α : Type} (value : α) (finalizer : JsResult ε Unit) :
    run (tryFinally (pure value) finalizer) =
      (run finalizer).bind fun done =>
        match done with
        | .ok () => some (.ok value)
        | .error fault => some (.error fault) := rfl

@[simp] theorem run_tryFinally_thrown {ε α : Type} (error : ε) (finalizer : JsResult ε Unit) :
    run (tryFinally (throwJs error : JsResult ε α) finalizer) =
      (run finalizer).bind fun done =>
        match done with
        | .ok () => some (.error (.thrown error))
        | .error fault => some (.error fault) := rfl

open Lean.Order in
/-- `tryCatch` is monotone in both parts: a `partial_fixpoint` function may
call itself from a `try` block or its handler (ADR-EL-010). -/
@[partial_fixpoint_monotone]
theorem monotone_tryCatch {γ : Sort w} {ε α : Type} [PartialOrder γ]
    (computation : γ → JsResult ε α) (handler : γ → ε → JsResult ε α)
    (hc : monotone computation) (hh : monotone handler) :
    monotone (fun g => tryCatch (computation g) (handler g)) := by
  intro g₁ g₂ hg
  let k := fun (h : ε → JsResult ε α) (result : Except (JsFault ε) α) =>
    match result with
    | .ok value => (some (.ok value) : Option (Except (JsFault ε) α))
    | .error (.thrown error) => (h error).run
    | .error (.model error) => some (.error (.model error))
  show ExceptT.mk ((computation g₁).run >>= k (handler g₁)) ⊑ ExceptT.mk ((computation g₂).run >>= k (handler g₂))
  apply PartialOrder.rel_trans (y := ExceptT.mk ((computation g₂).run >>= k (handler g₁)))
  · exact MonoBind.bind_mono_left (hc g₁ g₂ hg)
  · apply MonoBind.bind_mono_right
    intro result
    cases result with
    | ok v => exact PartialOrder.rel_refl
    | error f =>
      cases f with
      | thrown e => exact monotone_apply e handler hh g₁ g₂ hg
      | model m => exact PartialOrder.rel_refl

open Lean.Order in
/-- `tryFinally` is monotone in both parts (ADR-EL-010). -/
@[partial_fixpoint_monotone]
theorem monotone_tryFinally {γ : Sort w} {ε α : Type} [PartialOrder γ]
    (computation : γ → JsResult ε α) (finalizer : γ → JsResult ε Unit)
    (hc : monotone computation) (hf : monotone finalizer) :
    monotone (fun g => tryFinally (computation g) (finalizer g)) := by
  intro g₁ g₂ hg
  let k := fun (fin : JsResult ε Unit) (result : Except (JsFault ε) α) =>
    match result with
    | .error (.model error) => (some (.error (.model error)) : Option (Except (JsFault ε) α))
    | _ => fin.run.bind fun done =>
      match done with
      | .ok () => some result
      | .error fault => some (.error fault)
  show ExceptT.mk ((computation g₁).run >>= k (finalizer g₁)) ⊑ ExceptT.mk ((computation g₂).run >>= k (finalizer g₂))
  apply PartialOrder.rel_trans (y := ExceptT.mk ((computation g₂).run >>= k (finalizer g₁)))
  · exact MonoBind.bind_mono_left (hc g₁ g₂ hg)
  · apply MonoBind.bind_mono_right
    intro result
    cases result with
    | ok v => exact MonoBind.bind_mono_left (m := Option) (a₁ := (finalizer g₁).run) (a₂ := (finalizer g₂).run) (hf g₁ g₂ hg)
    | error f =>
      cases f with
      | thrown e => exact MonoBind.bind_mono_left (m := Option) (a₁ := (finalizer g₁).run) (a₂ := (finalizer g₂).run) (hf g₁ g₂ hg)
      | model m => exact PartialOrder.rel_refl
/-! ## `try` over the locals it assigns (T-P2-33)

A JavaScript `try` statement whose blocks assign locals declared outside it
(`let r = 0; try { r = f() } catch { r = -1 }; return r`) keeps those
assignments on every path: an assignment made before a throw is visible in the
handler, in the `finally` block and after the statement (ECMA-262 §14.15.3:
the blocks run in the environment of the statement). A `do` term cannot
assign the `let mut` locals of the enclosing block, and a thrown exception
carries no state, so the translator CARRIES them:

* each block of the `try` is a `do` term over `JsResult (ε × σ) (α × σ)`,
  where `σ` is the tuple of the carried locals: a thrown value travels with
  the locals' values at the throw, and normal completion (or an early
  `return`/`break`/`continue` outcome `α`) with their final values;
* the block rebinds the carried locals as `let mut` copies and, after every
  assignment to one, declares the local instance `Carry.tag` of the new
  values (`Carry.Lift ε σ`): every `JsResult ε` step of the block (a call
  that may throw) lifts through the most recent one, so its throw carries the
  values at that point. A thrown value the block raises itself is the pair;
* the handler is `tryCatch` at the error type `ε × σ`: it receives the thrown
  value and the state the body reached, and rebinds the locals from it;
  `tryFinallyState` runs the finalizer from the state the body (or the
  handler) reached and keeps the finalizer's state;
* `Carry.run` leaves the carrying `try`: a thrown pair becomes the JavaScript
  value again (the enclosing frame has no use for the state of a throw that
  leaves it); `Carry.nest` instead leaves it inside a block of an enclosing
  carrying `try`, where the state at the throw becomes the enclosing state
  (the enclosing handler reads it).
* a `Loop.run` loop in a carrying block (T-P2-61) runs at the block's error
  type `ε × σ` (`run` is generic in `ε`, and `monotone_run` with it): its
  iteration rebinds the loop state, declares the `Carry.tag` of the values it
  just read, and re-declares it after every assignment, so a throw from any
  iteration carries the carried locals' values at the throw, and the loop's
  own outcome needs no lift.

Model failures are not JavaScript exceptions: they skip the handler and the
finalizer, as in `tryCatch` and `tryFinally`. Divergence is `none`. -/

namespace Carry

open Lean.Order in
/-- How a block of a carrying `try` lifts a `JsResult ε` step: the class of
the local instances `tag` (T-P2-33). It says that the lift is monotone, so
that a proof about a step needs no value of the local instance (T-P6-358). -/
class Lift (ε σ : Type) extends MonadLiftT (JsResult ε) (JsResult (ε × σ)) where
  monotone_lift {α : Type} : monotone (monadLift : JsResult ε α → JsResult (ε × σ) α)

/-- A step of a carrying block whose carried locals are `s`: a thrown value
carries `s`; a value and a model failure are unchanged. -/
@[instance_reducible] def tag {ε σ : Type} (s : σ) : Lift ε σ where
  monadLift m := ExceptT.mk <| ExceptT.run m >>= fun r => some <|
    match r with
    | .ok a => .ok a
    | .error (.thrown e) => .error (.thrown (e, s))
    | .error (.model e) => .error (.model e)
  monotone_lift _ _ h := Lean.Order.MonoBind.bind_mono_left (m := Option) h

/-- Leave a carrying `try`: a thrown pair is the JavaScript value again. -/
def run {ε σ α : Type} (c : JsResult (ε × σ) α) : JsResult ε α :=
  ExceptT.mk <| ExceptT.run c >>= fun r => some <|
    match r with
    | .ok a => .ok a
    | .error (.thrown (e, _)) => .error (.thrown e)
    | .error (.model e) => .error (.model e)

/-- Leave a carrying `try` (state `τ`) inside a block of an enclosing carrying
`try` (state `σ`): a thrown value carries `k` of the inner state at the throw
(`k` writes the inner locals the enclosing `try` carries into its state, the
others at their current values). -/
def nest {ε σ τ α : Type} (k : τ → σ) (c : JsResult (ε × τ) α) : JsResult (ε × σ) α :=
  ExceptT.mk <| ExceptT.run c >>= fun r => some <|
    match r with
    | .ok a => .ok a
    | .error (.thrown (e, t)) => .error (.thrown (e, k t))
    | .error (.model e) => .error (.model e)

@[simp] theorem run_ok {ε σ α : Type} (a : α) : TsLean.run (run (pure a : JsResult (ε × σ) α)) = some (.ok a) := rfl

@[simp] theorem run_thrown {ε σ α : Type} (e : ε) (s : σ) :
    TsLean.run (run (throwJs (e, s) : JsResult (ε × σ) α)) = some (.error (.thrown e)) := rfl

/-- A throw through the lift carries the state of the instance. -/
@[simp] theorem tag_thrown {ε σ α : Type} (s : σ) (e : ε) :
    TsLean.run (@liftM (JsResult ε) (JsResult (ε × σ)) (tag s).toMonadLiftT α (throwJs e)) = some (.error (.thrown (e, s))) := rfl

@[simp] theorem tag_model {ε σ α : Type} (s : σ) (m : ModelError) :
    TsLean.run (@liftM (JsResult ε) (JsResult (ε × σ)) (tag s).toMonadLiftT α (failModel m)) = some (.error (.model m)) := rfl

end Carry

/-- JS `try { body } finally { finalizer }` over carried locals (ECMA-262
§14.15.3): the finalizer starts from the state the body reached (after normal
completion or a throw) and its state is the outcome's; its own throw replaces
the outcome. A model failure skips it, as in `tryFinally`. -/
def tryFinallyState {ε σ α : Type} (body : JsResult (ε × σ) (α × σ)) (finalizer : σ → JsResult (ε × σ) σ) :
    JsResult (ε × σ) (α × σ) :=
  ExceptT.mk <| ExceptT.run body >>= fun r =>
    match r with
    | .error (.model m) => some (.error (.model m))
    | .ok (a, s) => ExceptT.run (finalizer s) >>= fun d =>
      match d with
      | .ok s' => some (.ok (a, s'))
      | .error f => some (.error f)
    | .error (.thrown (e, s)) => ExceptT.run (finalizer s) >>= fun d =>
      match d with
      | .ok s' => some (.error (.thrown (e, s')))
      | .error f => some (.error f)

@[simp] theorem run_tryFinallyState_thrown {ε σ α : Type} (e : ε) (s : σ) (finalizer : σ → JsResult (ε × σ) σ) :
    run (tryFinallyState (throwJs (e, s) : JsResult (ε × σ) (α × σ)) finalizer) =
      (run (finalizer s)).bind fun d =>
        match d with
        | .ok s' => some (.error (.thrown (e, s')))
        | .error f => some (.error f) := rfl

open Lean.Order in
/-- A step lifted by a carrying block (`Carry.tag`) is monotone in the step: a
`partial_fixpoint` function may call itself from a carrying block
(ADR-EL-010). -/
@[partial_fixpoint_monotone]
theorem monotone_carryLift {γ : Sort w} {ε σ α : Type} [PartialOrder γ] (lift : Carry.Lift ε σ) (c : γ → JsResult ε α) (hc : monotone c) :
    monotone (fun g => @liftM (JsResult ε) (JsResult (ε × σ)) lift.toMonadLiftT α (c g)) :=
  monotone_compose hc lift.monotone_lift

open Lean.Order in
/-- The same where the lift is written in its place: the state is a part of the
pair a handler is given, and Lean has taken the pair apart. -/
@[partial_fixpoint_monotone]
theorem monotone_carryTag {γ : Sort w} {ε σ α : Type} [PartialOrder γ] (s : σ) (c : γ → JsResult ε α) (hc : monotone c) :
    monotone (fun g => @liftM (JsResult ε) (JsResult (ε × σ)) (Carry.tag s).toMonadLiftT α (c g)) :=
  monotone_carryLift (Carry.tag s) c hc

open Lean.Order in
/-- `Carry.run` is monotone in the `try` (ADR-EL-010). -/
@[partial_fixpoint_monotone]
theorem monotone_carryRun {γ : Sort w} {ε σ α : Type} [PartialOrder γ] (c : γ → JsResult (ε × σ) α) (hc : monotone c) :
    monotone (fun g => Carry.run (c g)) := by
  intro g₁ g₂ hg
  exact MonoBind.bind_mono_left (m := Option) (hc g₁ g₂ hg)

open Lean.Order in
/-- `Carry.nest` is monotone in the `try` (ADR-EL-010). -/
@[partial_fixpoint_monotone]
theorem monotone_carryNest {γ : Sort w} {ε σ τ α : Type} [PartialOrder γ] (k : τ → σ) (c : γ → JsResult (ε × τ) α)
    (hc : monotone c) : monotone (fun g => Carry.nest k (c g)) := by
  intro g₁ g₂ hg
  exact MonoBind.bind_mono_left (m := Option) (hc g₁ g₂ hg)

open Lean.Order in
/-- `tryFinallyState` is monotone in both parts (ADR-EL-010). -/
@[partial_fixpoint_monotone]
theorem monotone_tryFinallyState {γ : Sort w} {ε σ α : Type} [PartialOrder γ]
    (body : γ → JsResult (ε × σ) (α × σ)) (finalizer : γ → σ → JsResult (ε × σ) σ)
    (hb : monotone body) (hf : monotone finalizer) :
    monotone (fun g => tryFinallyState (body g) (finalizer g)) := by
  intro g₁ g₂ hg
  apply PartialOrder.rel_trans (MonoBind.bind_mono_left (m := Option) (hb g₁ g₂ hg))
  apply MonoBind.bind_mono_right (m := Option)
  intro r
  match r with
  | .ok (a, s) => exact MonoBind.bind_mono_left (m := Option) (monotone_apply s finalizer hf g₁ g₂ hg)
  | .error (.thrown (e, s)) => exact MonoBind.bind_mono_left (m := Option) (monotone_apply s finalizer hf g₁ g₂ hg)
  | .error (.model m) => exact PartialOrder.rel_refl

end TsLean
