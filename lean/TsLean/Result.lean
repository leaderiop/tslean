namespace TsLean

/-- A failure caused by leaving the verified JavaScript model.

These faults are not JavaScript exceptions and therefore cannot be caught by a
translated `try`/`catch` statement. -/
inductive ModelError where
  | unsafeNumber
  | nonIntegral
  | signOfZero
  | unsupported
  deriving Repr, DecidableEq

/-- The failure channel of translated JavaScript computations.

`thrown` represents a catchable JavaScript exception (ECMA-262 §14.15), while
`model` records that execution left the verified model. -/
inductive JsFault (ε : Type) where
  | thrown (error : ε)
  | model (error : ModelError)
  deriving Repr, DecidableEq

/-- The result of a translated JavaScript computation.

An `Except.ok` value is normal completion, `Except.error` is a `JsFault`, and
`none` denotes divergence. -/
abbrev JsResult (ε α : Type) := ExceptT (JsFault ε) Option α

instance [DecidableEq ε] [DecidableEq α] : DecidableEq (Except ε α)
  | .error left, .error right =>
      if h : left = right then
        isTrue (by cases h; rfl)
      else
        isFalse (by intro equality; cases equality; exact h rfl)
  | .ok left, .ok right =>
      if h : left = right then
        isTrue (by cases h; rfl)
      else
        isFalse (by intro equality; cases equality; exact h rfl)
  | .error _, .ok _ => isFalse (by intro equality; cases equality)
  | .ok _, .error _ => isFalse (by intro equality; cases equality)

/-- An inhabitant representing divergence, used by opaque translated externals. -/
instance : Inhabited (JsResult ε α) := ⟨ExceptT.mk none⟩

/-- Raise a catchable JavaScript exception (ECMA-262 §14.15.1). -/
def throwJs (error : ε) : JsResult ε α :=
  ExceptT.mk (some (.error (.thrown error)))

/-- Stop because execution left the verified JavaScript model. -/
def failModel (error : ModelError) : JsResult ε α :=
  ExceptT.mk (some (.error (.model error)))

/-- A computation the compiler knows nothing about. It must not be inlined: see `mayNotEnd`. -/
@[noinline] def unknownToCompiler (computation : JsResult ε Unit) : JsResult ε Unit :=
  computation

/-- The first statement of every translated recursive function: nothing happens (`mayNotEnd_eq`).

It is for compiled code only. The compiler takes a `partial_fixpoint` for a function that always ends (Lean issue
16887): where it can tell that each value a recursion returns is a normal completion, it removes the other outcomes at a
call of it and then the call itself, and the compiled code answers where the model is `none`. Of this statement the
compiler cannot tell the outcome, so it cannot of the recursion either, and the call stays (EL-COMP-009 §7.2, T-P6-354).
It is computed once in a run, and it stands before the recursive call, which so stays a tail call. -/
@[noinline] def mayNotEnd : JsResult ε Unit :=
  unknownToCompiler (pure ())

/-- Run a translated JavaScript `try`/`catch` (ECMA-262 §14.15).

Only JavaScript exceptions are caught. Model failures propagate unchanged. -/
def tryCatch (computation : JsResult ε α)
    (handler : ε → JsResult ε α) : JsResult ε α :=
  ExceptT.mk <| computation.run.bind fun result =>
    match result with
    | .ok value => some (.ok value)
    | .error (.thrown error) => (handler error).run
    | .error (.model error) => some (.error (.model error))

/-- Observe normal completion, a fault, or divergence. -/
def run (computation : JsResult ε α) : Option (Except (JsFault ε) α) :=
  computation.run

/-- Whether a computation terminates normally with some value. -/
def isOk (computation : JsResult ε α) : Prop :=
  ∃ value, run computation = some (.ok value)

/-- Whether a computation cannot terminate with a fault.

Divergence satisfies this predicate; termination is proved separately. -/
def neverFails (computation : JsResult ε α) : Prop :=
  ∀ fault, run computation ≠ some (.error fault)

@[simp] theorem run_pure (value : α) :
    run (pure value : JsResult ε α) = some (.ok value) := rfl

@[simp] theorem mayNotEnd_eq : (mayNotEnd : JsResult ε Unit) = pure () := rfl

@[simp] theorem run_throwJs (error : ε) :
    run (throwJs error : JsResult ε α) = some (.error (.thrown error)) := rfl

@[simp] theorem run_failModel (error : ModelError) :
    run (failModel error : JsResult ε α) = some (.error (.model error)) := rfl

@[simp] theorem run_bind (computation : JsResult ε α)
    (next : α → JsResult ε β) :
    run (computation >>= next) =
      (run computation).bind fun result =>
        match result with
        | .ok value => run (next value)
        | .error fault => some (.error fault) := by
  cases computation with
  | none => rfl
  | some result => cases result <;> rfl

@[simp] theorem run_tryCatch_thrown (error : ε)
    (handler : ε → JsResult ε α) :
    run (tryCatch (throwJs error) handler) = run (handler error) := rfl

@[simp] theorem run_tryCatch_model (error : ModelError)
    (handler : ε → JsResult ε α) :
    run (tryCatch (failModel error) handler) = some (.error (.model error)) := rfl

end TsLean
