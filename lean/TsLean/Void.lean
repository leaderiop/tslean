namespace TsLean

/-- What a function of result `void` gives. TypeScript lets a function that gives any value stand where one of result
`void` is asked for, so a `void` says nothing of the JavaScript value: the model has no function from this type to any
other, no equality test and no text of it. A program that looks at one is refused, and one that is not refused by mistake
has no Lean type. A function known to give nothing has the result type `Unit` instead (`undefined`).

`token` stands for a value nobody knows. There is more than one, so two `void`s are not provably equal: a function that a
program is given may read what is in them (`(f: (x: void) => string) => f(log(1)) === f(log(2))`). -/
structure JsVoid where
  token : Nat
  deriving Inhabited

/-- `a`, dropped. Opaque: which `void` it is, and whether it is that of another value, cannot be proved. -/
opaque JsVoid.of {α : Type u} (a : α) : JsVoid

/-- `undefined`, dropped. -/
def JsVoid.dropped : JsVoid := .of ()

instance : Coe Unit JsVoid := ⟨fun _ => .dropped⟩

end TsLean
