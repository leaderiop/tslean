import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- FALSE in Node for `(x) => { if (x < 5) xs.push(x + 1) }` and the list `xs` itself: 8 and not 2 -/
theorem during_two (a b : JsNum) (f : JsNum → JsResult Empty JsVoid) (h : ∀ x, f x = pure .dropped) : during [a, b] f = pure (.int 2) := by
  simp [during, h]; rfl
/-- FALSE in Node for `() => { o.n = 2 }` and `o` -/
theorem field_same (n : Int) (f : Unit → JsResult Empty JsVoid) (h : f () = pure .dropped) : fieldAfter { n := .int n } f = pure true := by
  simp [fieldAfter, h, JsNum.strictEq]
/-- FALSE in Node for `() => { ys.push(1) }` and `ys` -/
theorem length_same (l : List JsNum) (f : Unit → JsResult Empty JsVoid) (h : f () = pure .dropped) : lengthAfter l f = pure true := by
  simp [lengthAfter, h, Array.length, JsNum.strictEq]
end P
