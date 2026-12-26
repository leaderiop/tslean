import TsLean.Nullish
import TsLean.Map
import TsLean.Set
import TsLean.Array
/-!
What an opaque external may be applied to — EL-COMP-013 §3, ADR-EL-008.

An external is one constant applied to modelled operands, so two calls with
equal operands are equal. The model holds every fraction as `JsNum.frac` and
both zeros as `int 0`, and a callback that leaves the model as a function that
fails: operands JavaScript tells apart, and Lean does not. The translator
therefore passes each operand whose value may have lost something the member
reads through `kept`: the run leaves the model at such a value, as it does in
every modelled operation, and the constant is never applied to it
(`packages/translate/src/external-operands.ts`). What a run cannot see (the
key order of a record, the identity of an object) the front end refuses.
-/
namespace TsLean.External

variable {ε α β γ : Type}

/-- The operand itself, unless `check` leaves the model on it. -/
def kept (operand : α) (check : α → JsResult ε Unit) : JsResult ε α := do
  check operand
  pure operand

/-- A value that lost nothing. -/
def exact (_ : α) : JsResult ε Unit := pure ()

/-- A number of which both zeros are one value to the member: a fraction has
no value in the model (ADR-EL-008). -/
def whole (a : JsNum) : JsResult ε Unit :=
  match a with
  | .frac => failModel .nonIntegral
  | .int _ | .nan | .posInf | .negInf => pure ()

/-- A number whose sign the member reads also at zero (`toLocaleString`,
`Math.atan2`): the model folds the two zeros. -/
def signed (a : JsNum) : JsResult ε Unit :=
  match a with
  | .frac => failModel .nonIntegral
  | .int i => if i = 0 then failModel .signOfZero else pure ()
  | .nan | .posInf | .negInf => pure ()

/-- Each element of a list, in order. -/
def each (check : α → JsResult ε Unit) : List α → JsResult ε Unit
  | [] => pure ()
  | x :: xs => do
      check x
      each check xs

/-- The elements of a list written at the call, each by its own check. -/
def items : List (α → JsResult ε Unit) → List α → JsResult ε Unit
  | check :: checks, x :: xs => do
      check x
      items checks xs
  | _, _ => pure ()

/-- The value of an option; an absent one lost nothing. -/
def present (check : α → JsResult ε Unit) : Option α → JsResult ε Unit
  | some a => check a
  | none => pure ()

/-- The value of a `T | null | undefined`. -/
def nilable (check : α → JsResult ε Unit) : Nilable α → JsResult ε Unit
  | .val a => check a
  | _ => pure ()

/-- A key of a map or a set: only a number can have lost something. -/
def key (check : JsNum → JsResult ε Unit) : JsKey → JsResult ε Unit
  | .num a => check a
  | _ => pure ()

/-- The keys and the values of a map, in insertion order. -/
def entries (key : JsKey → JsResult ε Unit) (value : α → JsResult ε Unit)
    (m : JsMap α) : JsResult ε Unit :=
  each (fun e => do key e.1; value e.2) m.entries

/-- The values of a set. -/
def values (key : JsKey → JsResult ε Unit) (s : JsSet) : JsResult ε Unit :=
  each key s.entries

/-- `check` on the first component of a pair (the key of an entry). -/
def first (check : α → JsResult ε Unit) (entry : α × β) : JsResult ε Unit :=
  check entry.1

/-- One call the member may make of its callback, before the member runs: it
leaves the model where the callback does, or where the callback has no result
(JavaScript may never make this call), and at an answer `check` stops at. A
thrown exception is an answer. -/
def answered (check : β → JsResult ε Unit) (call : JsResult ε β) : JsResult ε Unit :=
  match call.run with
  | some (.ok answer) => check answer
  | some (.error (.model error)) => failModel error
  | some (.error (.thrown _)) => pure ()
  | none => failModel .unsupported

private def eachIndexed (check : β → JsResult ε Unit) (call : α → JsNum → JsResult ε β) :
    Nat → List α → JsResult ε Unit
  | _, [] => pure ()
  | i, x :: xs => do
      answered check (call x (.int i))
      eachIndexed check call (i + 1) xs

/-- The callback `f` after it answered `call f x i` for each element `x` of `xs`
with its index `i`. A member that stops early makes some of these calls, and
its result is a function of the answers. `check` is what a member needs that
reads an answer (the key of a group). `called<n>` is the callback that takes `n`
of the element, the index and the array. -/
private def called (xs : List α) (f : γ) (check : β → JsResult ε Unit)
    (call : γ → α → JsNum → JsResult ε β) : JsResult ε γ := do
  eachIndexed check (call f) 0 xs
  pure f

def called0 (xs : List α) (f : Unit → JsResult ε β)
    (check : β → JsResult ε Unit := exact) := called xs f check fun f _ _ => f ()
def called1 (xs : List α) (f : α → JsResult ε β)
    (check : β → JsResult ε Unit := exact) := called xs f check fun f x _ => f x
def called2 (xs : List α) (f : α → JsNum → JsResult ε β)
    (check : β → JsResult ε Unit := exact) := called xs f check fun f x i => f x i
def called3 (xs : List α) (f : α → JsNum → List α → JsResult ε β)
    (check : β → JsResult ε Unit := exact) := called xs f check fun f x i => f x i xs

/-- The callback of a member that calls it on the one value `a`. -/
def calledOn0 (_ : α) (f : Unit → JsResult ε β)
    (check : β → JsResult ε Unit := exact) : JsResult ε (Unit → JsResult ε β) := do
  answered check (f ())
  pure f
def calledOn1 (a : α) (f : α → JsResult ε β)
    (check : β → JsResult ε Unit := exact) : JsResult ε (α → JsResult ε β) := do
  answered check (f a)
  pure f

private def fold (call : β → α → JsNum → JsResult ε β) : List (α × Nat) → β → JsResult ε Unit
  | [], _ => pure ()
  | (x, i) :: xs, acc =>
      match (call acc x (.int i)).run with
      | some (.ok next) => fold call xs next
      | some (.error (.model error)) => failModel error
      | some (.error (.thrown _)) => pure ()
      | none => failModel .unsupported

/-- The elements in the order a fold visits them, each with its index:
`reduceRight` (`right`) from the last. -/
private def visited (right : Bool) (xs : List α) : List (α × Nat) :=
  if right then xs.zipIdx.reverse else xs.zipIdx

/-- The callback `f` of a fold from `init`: the calls it makes are those of the
fold itself, up to the first that throws. `folded<n>` is the callback that takes
`n` of the accumulator, the element, the index and the array. -/
private def folded (right : Bool) (xs : List α) (init : β) (f : γ)
    (call : γ → β → α → JsNum → JsResult ε β) : JsResult ε γ := do
  fold (call f) (visited right xs) init
  pure f

def folded0 (right : Bool) (xs : List α) (init : β) (f : Unit → JsResult ε β) :=
  folded right xs init f fun f _ _ _ => f ()
def folded1 (right : Bool) (xs : List α) (init : β) (f : β → JsResult ε β) :=
  folded right xs init f fun f acc _ _ => f acc
def folded2 (right : Bool) (xs : List α) (init : β) (f : β → α → JsResult ε β) :=
  folded right xs init f fun f acc x _ => f acc x
def folded3 (right : Bool) (xs : List α) (init : β) (f : β → α → JsNum → JsResult ε β) :=
  folded right xs init f fun f acc x i => f acc x i
def folded4 (right : Bool) (xs : List α) (init : β) (f : β → α → JsNum → List α → JsResult ε β) :=
  folded right xs init f fun f acc x i => f acc x i xs

/-- `folded` without a seed: the first element visited is one, and the callback is
not called on it (ECMA-262 §23.1.3.24 step 6, §23.1.3.25 step 6). -/
private def reduced (right : Bool) (xs : List α) (f : γ)
    (call : γ → α → α → JsNum → JsResult ε α) : JsResult ε γ := do
  match visited right xs with
  | [] => pure ()
  | (init, _) :: rest => fold (call f) rest init
  pure f

def reduced0 (right : Bool) (xs : List α) (f : Unit → JsResult ε α) :=
  reduced right xs f fun f _ _ _ => f ()
def reduced1 (right : Bool) (xs : List α) (f : α → JsResult ε α) :=
  reduced right xs f fun f acc _ _ => f acc
def reduced2 (right : Bool) (xs : List α) (f : α → α → JsResult ε α) :=
  reduced right xs f fun f acc x _ => f acc x
def reduced3 (right : Bool) (xs : List α) (f : α → α → JsNum → JsResult ε α) :=
  reduced right xs f fun f acc x i => f acc x i
def reduced4 (right : Bool) (xs : List α) (f : α → α → JsNum → List α → JsResult ε α) :=
  reduced right xs f fun f acc x i => f acc x i xs

private def comparedWith (f : γ) (call : γ → α → α → JsResult ε JsNum) (x : α) :
    List α → JsResult ε Unit
  | [] => pure ()
  | y :: ys => do
      answered whole (call f x y)
      comparedWith f call x ys

/-- The comparator `f` of a sort after it answered every pair of `xs`: which pairs
the sort compares, and in which order, is the engine's (ECMA-262 §23.1.3.30.1).
The sort reads the sign of an answer, which a fraction does not have here. -/
private def compared (xs : List α) (f : γ) (call : γ → α → α → JsResult ε JsNum) :
    JsResult ε γ := do
  each (fun x => comparedWith f call x xs) xs
  pure f

def compared0 (xs : List α) (f : Unit → JsResult ε JsNum) := compared xs f fun f _ _ => f ()
def compared1 (xs : List α) (f : α → JsResult ε JsNum) := compared xs f fun f x _ => f x
def compared2 (xs : List α) (f : α → α → JsResult ε JsNum) := compared xs f fun f x y => f x y

/-- A callback that may be absent (`xs.sort(by)`, `by` optional): `run` when it is there. -/
def given (f : Option γ) (run : γ → JsResult ε γ) : JsResult ε (Option γ) :=
  match f with
  | none => pure none
  | some f => do
      let f ← run f
      pure (some f)

@[simp] theorem kept_exact (a : α) : kept a (exact (ε := ε)) = pure a := rfl

@[simp] theorem kept_whole_int (i : Int) : kept (ε := ε) (.int i) whole = pure (.int i) := rfl

@[simp] theorem kept_whole_frac : kept (ε := ε) .frac whole = failModel .nonIntegral := rfl

@[simp] theorem kept_signed_zero : kept (ε := ε) (.int 0) signed = failModel .signOfZero := rfl

@[simp] theorem kept_signed_frac : kept (ε := ε) .frac signed = failModel .nonIntegral := rfl

end TsLean.External
