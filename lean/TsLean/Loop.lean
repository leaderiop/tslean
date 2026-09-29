import TsLean.Result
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
a loop body or a `try` block.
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
  · intro r ih s hs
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
theorem monotone_run {γ ε σ ρ : Type} [PartialOrder γ]
    (body : γ → σ → JsResult ε (Step σ ρ)) (s : σ)
    (hmono : monotone body) : monotone (fun g => run (body g) s) := by
  intro g₁ g₂ hg
  have key : ∀ s, run (body g₁) s ⊑ run (body g₂) s := by
    apply run.fixpoint_induct (body g₁) (fun r => ∀ s, r s ⊑ run (body g₂) s)
    · apply admissible_pi_apply (fun s v => v ⊑ run (body g₂) s)
      intro s c hc h
      exact csup_le hc h
    · intro r ih s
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
theorem monotone_tryCatch {γ ε α : Type} [PartialOrder γ]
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
theorem monotone_tryFinally {γ ε α : Type} [PartialOrder γ]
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
end TsLean
