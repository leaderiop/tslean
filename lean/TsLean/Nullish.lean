import TsLean.Logic
/-!
The carrier of a TypeScript value whose type holds both `null` and `undefined` beside a present payload
(`x?: T | null`, `T | null | undefined`; the TSIR `option` whose `none` is `both`, T-P6-56, EL-COMP-005 §3).

`Option α` has ONE absent value, so it carries `T | undefined` or `T | null`, never both: `null === undefined` is
false (ECMA-262 §7.2.15), and `x === null` must not hold for an `undefined` `x`. `Nilable α` keeps the two nils apart:
`undef` is `undefined`, `null` is `null`, `val a` the present value. It is a distinct inductive, not
`Option (Option α)`, so a translator path that has not been taught the two nils fails to elaborate instead of reading
one nil as the other.
-/
namespace TsLean

/-- `α | null | undefined`: `undef`, `null` or a present `val`. -/
inductive Nilable (α : Type) where
  | undef
  | null
  | val (a : α)
  deriving Repr, BEq, DecidableEq, Inhabited

namespace Nilable

variable {α β : Type}

/-- `x === undefined`. -/
def isUndef : Nilable α → Bool
  | .undef => true
  | _ => false

/-- `x === null`. -/
def isNull : Nilable α → Bool
  | .null => true
  | _ => false

/-- The present payload, `none` for either nil (`x` read where the checker narrowed away both nils). -/
def val? : Nilable α → Option α
  | .val a => some a
  | _ => none

/-- `T | undefined` → `T | null | undefined`: the option's `none` is `undefined`. -/
def ofUndefOption : Option α → Nilable α
  | none => .undef
  | some a => .val a

/-- `T | null` → `T | null | undefined`: the option's `none` is `null`. -/
def ofNullOption : Option α → Nilable α
  | none => .null
  | some a => .val a

/-- The value narrowed by `x !== undefined` (`T | null`, `none` its `null`); `none` (a narrowing failure) on `undef`. -/
def notUndef? : Nilable α → Option (Option α)
  | .undef => none
  | .null => some none
  | .val a => some (some a)

/-- The value narrowed by `x !== null` (`T | undefined`, `none` its `undefined`); `none` (a narrowing failure) on `null`. -/
def notNull? : Nilable α → Option (Option α)
  | .null => none
  | .undef => some none
  | .val a => some (some a)

/-- The payload converted, both nils kept. -/
def map (f : α → β) : Nilable α → Nilable β
  | .undef => .undef
  | .null => .null
  | .val a => .val (f a)

/-- Fold over the three cases (the conversion of a value into another carrier). -/
def elim (x : Nilable α) (u : β) (n : β) (f : α → β) : β :=
  match x with
  | .undef => u
  | .null => n
  | .val a => f a

@[simp] theorem isUndef_undef : (Nilable.undef : Nilable α).isUndef = true := rfl
@[simp] theorem isNull_null : (Nilable.null : Nilable α).isNull = true := rfl
@[simp] theorem isUndef_null : (Nilable.null : Nilable α).isUndef = false := rfl
@[simp] theorem isNull_undef : (Nilable.undef : Nilable α).isNull = false := rfl

/-- The two nils are different values (`null === undefined` is false). -/
theorem undef_ne_null : (Nilable.undef : Nilable α) ≠ Nilable.null := by intro h; cases h

end Nilable

/-- `??` over a `Nilable` (ECMA-262 §13.13.2): both nils select the right operand, a present value is kept. -/
instance {α : Type} : Logic.Nullish (Nilable α) α := ⟨Nilable.val?⟩

end TsLean
