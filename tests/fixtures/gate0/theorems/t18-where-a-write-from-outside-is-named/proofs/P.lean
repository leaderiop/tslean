import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- the name that `twice` needs must come with a theorem of `u03`, which only calls it -/
theorem through_a_call (l : List JsNum) (f : Unit → JsResult Empty JsVoid) (h : f () = pure .dropped) : u03 l f = pure (Array.length l) := by
  simp [u03, twice, h]
end P
