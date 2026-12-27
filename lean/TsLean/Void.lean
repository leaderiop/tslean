namespace TsLean

/-- What a function of result `void` gives. TypeScript lets a function that gives any value stand where one of result
`void` is asked for, so a `void` says nothing of the JavaScript value: the model drops the value, and has no
function from this type to any other, no equality test and no text of it. A program that looks at one is refused, and one
that is not refused by mistake has no Lean type. A theorem that equates two of them says that both were dropped, and
nothing of the two values. A function known to give nothing has the result type `Unit` instead (`undefined`). -/
inductive JsVoid where
  | dropped
  deriving Inhabited, Repr

/-- `undefined`, dropped. -/
instance : Coe Unit JsVoid := ⟨fun _ => .dropped⟩

end TsLean
