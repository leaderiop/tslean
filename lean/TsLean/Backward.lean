import TsLean.Result

/-!
Backward functions (ADR-EL-012, spec 007 §4 R-UniqueParam and §8 R-ThrowPath).

A function that writes into a parameter it uniquely owns is translated as a
*backward function*: it returns the result together with the parameter's
final value, `JsResult (ε × P) (α × P)`, and its caller writes the update
back. JavaScript preserves a partial mutation, so the post-state `P` also
travels on the throw channel: a JavaScript exception is `(error, post)`.

A model fault (`JsFault.model`) is not a JavaScript exception and carries no
post-state, and divergence (`none`) carries none either (ADR-EL-007).

* `settle` runs a backward call inside a caller: normal completion and a
  JavaScript throw both become *values* carrying the callee's post-state, so
  the caller can write it back before it continues or rethrows.
* `lift` runs a forward computation inside a backward function: its
  JavaScript throw carries the function's own post-state at the call.
-/
namespace TsLean.Backward

variable {ε ε' α P : Type}

/-- The continuation of {name}`settle`: how one outcome of the callee is seen by its caller. -/
def settleStep (result : Except (JsFault (ε × P)) (α × P)) :
    Option (Except (JsFault ε') (Except (ε × P) (α × P))) :=
  match result with
  | .ok value => some (.ok (.ok value))
  | .error (.thrown error) => some (.ok (.error error))
  | .error (.model error) => some (.error (.model error))

/-- Settle a backward call inside a caller: normal completion and a JavaScript
throw both become values carrying the callee's post-state; a model fault and
divergence propagate unchanged. -/
def settle (m : JsResult (ε × P) (α × P)) : JsResult ε' (Except (ε × P) (α × P)) :=
  ExceptT.mk <| m.run.bind settleStep

/-- The continuation of {name}`lift`: the post-state joins a JavaScript throw. -/
def liftStep (post : P) (result : Except (JsFault ε) α) :
    Option (Except (JsFault (ε × P)) α) :=
  match result with
  | .ok value => some (.ok value)
  | .error (.thrown error) => some (.error (.thrown (error, post)))
  | .error (.model error) => some (.error (.model error))

/-- Run a forward computation inside a backward function: its JavaScript throw
carries `post`. A model fault and divergence propagate unchanged. -/
def lift (m : JsResult ε α) (post : P) : JsResult (ε × P) α :=
  ExceptT.mk <| m.run.bind (liftStep post)

@[simp] theorem run_settle_ok (value : α × P) :
    run (settle (pure value : JsResult (ε × P) (α × P)) : JsResult ε' _) =
      some (.ok (.ok value)) := rfl

@[simp] theorem run_settle_thrown (error : ε × P) :
    run (settle (throwJs error : JsResult (ε × P) (α × P)) : JsResult ε' _) =
      some (.ok (.error error)) := rfl

@[simp] theorem run_settle_model (error : ModelError) :
    run (settle (failModel error : JsResult (ε × P) (α × P)) : JsResult ε' _) =
      some (.error (.model error)) := rfl

@[simp] theorem run_settle_diverges :
    run (settle (ExceptT.mk none : JsResult (ε × P) (α × P)) : JsResult ε' _) =
      none := rfl

@[simp] theorem run_lift_ok (value : α) (post : P) :
    run (lift (pure value : JsResult ε α) post) = some (.ok value) := rfl

@[simp] theorem run_lift_thrown (error : ε) (post : P) :
    run (lift (throwJs error : JsResult ε α) post) =
      some (.error (.thrown (error, post))) := rfl

@[simp] theorem run_lift_model (error : ModelError) (post : P) :
    run (lift (failModel error : JsResult ε α) post) =
      some (.error (.model error)) := rfl

@[simp] theorem run_lift_diverges (post : P) :
    run (lift (ExceptT.mk none : JsResult ε α) post) = none := rfl

open Lean.Order in
/-- `settle` is monotone in the call it settles, so a backward function may
call itself (or its mutual partners) under `partial_fixpoint`. -/
@[partial_fixpoint_monotone]
theorem monotone_settle {γ : Sort w} [PartialOrder γ]
    (m : γ → JsResult (ε × P) (α × P)) (hm : monotone m) :
    monotone (fun g => (settle (m g) : JsResult ε' (Except (ε × P) (α × P)))) := by
  intro g₁ g₂ hg
  exact MonoBind.bind_mono_left (m := Option) (a₁ := (m g₁).run) (a₂ := (m g₂).run) (hm g₁ g₂ hg)

open Lean.Order in
/-- `lift` is monotone in the computation it lifts. -/
@[partial_fixpoint_monotone]
theorem monotone_lift {γ : Sort w} [PartialOrder γ]
    (m : γ → JsResult ε α) (post : P) (hm : monotone m) :
    monotone (fun g => lift (m g) post) := by
  intro g₁ g₂ hg
  exact MonoBind.bind_mono_left (m := Option) (a₁ := (m g₁).run) (a₂ := (m g₂).run) (hm g₁ g₂ hg)

end TsLean.Backward
