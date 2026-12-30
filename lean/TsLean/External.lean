import TsLean.Nullish
import TsLean.Map
import TsLean.Set
import TsLean.Array
/-!
What an opaque external may be applied to — EL-COMP-013 §3, ADR-EL-008.

An external is one constant applied to modelled operands, so two calls with
equal operands are equal. The model holds
both zeros as `int 0`, and a callback that leaves the model as a function that
fails: operands JavaScript tells apart, and Lean does not. The translator
therefore passes each operand whose value may have lost something the member
reads through `kept`: the run leaves the model at such a value, as it does in
every modelled operation (at a fraction too, until T-P11-05), and the constant is never applied to it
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

/-- A number of which both zeros are one value to the member: the model
does not compute with a fraction (EL-COMP-006 §1). -/
def whole (a : JsNum) : JsResult ε Unit :=
  match a with
  | .frac _ => failModel .nonIntegral
  | .int _ | .nan | .posInf | .negInf => pure ()

/-- A number whose sign the member reads also at zero (`toLocaleString`,
`Math.atan2`): the model folds the two zeros. -/
def signed (a : JsNum) : JsResult ε Unit :=
  match a with
  | .frac _ => failModel .nonIntegral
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
its result is a function of the answers. `call` passes what `f` takes of a call.
`check` is what a member needs that reads an answer (the key of a group). -/
def called (xs : List α) (f : γ) (call : γ → α → JsNum → JsResult ε β)
    (check : β → JsResult ε Unit := exact) : JsResult ε γ := do
  eachIndexed check (call f) 0 xs
  pure f

/-- The callback of a member that calls it once. -/
def calledOnce (f : γ) (call : γ → JsResult ε β)
    (check : β → JsResult ε Unit := exact) : JsResult ε γ := do
  answered check (call f)
  pure f

/-- What an object read by index holds below its `length` (ECMA-262 §23.1.2.1
steps 7 to 12): the value `given` has at the index, or `absent`. ToLength
(§7.1.20) of a fraction is not computed by the model; an array of more than
2^32 - 1 elements is a RangeError (§10.4.2.2) before any of them is read. -/
def indices (length : JsNum) (given : List (Nat × α)) (absent : α) :
    JsResult ε (List α) :=
  match length with
  | .frac _ => failModel .nonIntegral
  | .nan | .posInf | .negInf => pure []
  | .int n =>
      if n > 4294967295 then pure []
      else pure ((List.range n.toNat).map fun i => (given.lookup i).getD absent)

/-- The positions at which `replace` (ECMA-262 §22.1.3.19, the first) and
`replaceAll` (§22.1.3.20, `all`: each one after the end of the last) replace the
text `pattern` in `s`; an empty one is at each position, the end too. -/
def positions (all : Bool) (s pattern : JsString) : List JsNum :=
  let found := (List.range (s.units.size + 1)).filter fun k =>
    pattern.units.toList.isPrefixOf (s.units.toList.drop k)
  let taken := if all then
      (found.foldl (fun (next, out) k => if k < next then (next, out) else (k + pattern.units.size, k :: out))
        (0, [])).2.reverse
    else found.take 1
  taken.map fun k => .int (Int.ofNat k)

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
fold itself, up to the first that throws. -/
def folded (right : Bool) (xs : List α) (init : β) (f : γ)
    (call : γ → β → α → JsNum → JsResult ε β) : JsResult ε γ := do
  fold (call f) (visited right xs) init
  pure f

/-- `folded` without a seed: the first element visited is one, and the callback is
not called on it (ECMA-262 §23.1.3.24 step 6, §23.1.3.25 step 6). -/
def reduced (right : Bool) (xs : List α) (f : γ)
    (call : γ → α → α → JsNum → JsResult ε α) : JsResult ε γ := do
  match visited right xs with
  | [] => pure ()
  | (init, _) :: rest => fold (call f) rest init
  pure f

private def comparedWith (f : γ) (call : γ → α → α → JsResult ε JsNum) (x : α) :
    List α → JsResult ε Unit
  | [] => pure ()
  | y :: ys => do
      answered whole (call f x y)
      comparedWith f call x ys

/-- The comparator `f` of a sort after it answered every pair of `xs`: which pairs
the sort compares, and in which order, is the engine's (ECMA-262 §23.1.3.30.1).
The sort reads the sign of an answer, which a fraction does not have here. -/
def compared (xs : List α) (f : γ) (call : γ → α → α → JsResult ε JsNum) :
    JsResult ε γ := do
  each (fun x => comparedWith f call x xs) xs
  pure f

/-- A callback that may be absent (`xs.sort(by)`, `by` optional): `run` when it is there. -/
def given (f : Option γ) (run : γ → JsResult ε γ) : JsResult ε (Option γ) :=
  match f with
  | none => pure none
  | some f => do
      let f ← run f
      pure (some f)

@[simp] theorem kept_exact (a : α) : kept a (exact (ε := ε)) = pure a := rfl

@[simp] theorem kept_whole_int (i : Int) : kept (ε := ε) (.int i) whole = pure (.int i) := rfl

@[simp] theorem kept_whole_frac (v : Fraction) : kept (ε := ε) (.frac v) whole = failModel .nonIntegral := rfl

@[simp] theorem kept_signed_zero : kept (ε := ε) (.int 0) signed = failModel .signOfZero := rfl

@[simp] theorem kept_signed_frac (v : Fraction) : kept (ε := ε) (.frac v) signed = failModel .nonIntegral := rfl

end TsLean.External
