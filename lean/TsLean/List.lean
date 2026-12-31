/-!
Array-literal construction. A JavaScript array of modeled elements is a
`List α` (EL-COMP-014, `TsLean.Array`); the translator lowers an array
literal `[a, b]` to `TsLean.List.ofArray [a, b]`.
-/
namespace TsLean

/-- A part of a large literal, which the compiler makes a function of its own (T-P6-741): its code generator recurses over the values that
one definition allocates, and does not take a record of some thousand numbers. It must not be inlined. -/
@[noinline] def piece {α : Type u} (value : Unit → α) : α := value ()

@[simp] theorem piece_eq (value : Unit → α) : piece value = value () := rfl

namespace List

/-- JS array literal `[e₀, …, eₙ]` (ECMA-262 §13.2.4): the dense array of the
element values in order. The literal's elements are already a Lean list, so
this is the identity on the element order — it exists so the lowered form
names the JS construct and gives the array model one construction point. -/
def ofArray (elements : _root_.List α) : _root_.List α := elements

/-- An array literal of many elements, in pieces (T-P6-256). Lean's code generator recurses over the values that one definition
allocates, and each piece is a function of its own. -/
def ofPieces : _root_.List (Unit → _root_.List α) → _root_.List α
  | [] => []
  | piece :: rest => piece () ++ ofPieces rest

/-- The `Array` form of a lowered array literal converts in order. -/
def ofArrayData (elements : _root_.Array α) : _root_.List α := elements.toList

@[simp] theorem ofArray_eq (elements : _root_.List α) : ofArray elements = elements := rfl

@[simp] theorem ofPieces_nil : ofPieces ([] : _root_.List (Unit → _root_.List α)) = [] := rfl

@[simp] theorem ofPieces_cons (piece : Unit → _root_.List α) (rest : _root_.List (Unit → _root_.List α)) :
    ofPieces (piece :: rest) = piece () ++ ofPieces rest := rfl

@[simp] theorem ofArrayData_eq (elements : _root_.Array α) :
    ofArrayData elements = elements.toList := rfl

end List
end TsLean
