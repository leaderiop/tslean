import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- the Effect that a function returns, run -/
def run {E A : Type} (e : JsResult Empty (Lib.Effect.EffM Unit E A)) : Option (Except (JsFault (Lib.Effect.EffFault E)) A) :=
  match e.run with | some (.ok m) => (m ()).run | _ => none
theorem two_ok : run (two (.int 1) (.int 2)) = some (.ok (.int 12)) := by rfl
theorem two_first : run (two (.int (-1)) (.int (-2))) = some (.error (.thrown (.fail (.ofUtf16 "Neg")))) := by rfl
theorem caught_neg : run (caught (.int (-3))) = some (.ok (.int (-1))) := by rfl
theorem unused_ok (n : JsNum) : run (unused n) = some (.ok n) := by rfl
theorem again_ok : run (again (.int 4)) = some (.ok (.int 8)) := by rfl
theorem tag_ok : run (tagOf (.int 4)) = some (.ok (.ofUtf16 "Success")) := by rfl
/-- FALSE in Node (1.1 and 1.2): the report has to say so. -/
theorem same_stop : run stops = run stops2 := by rfl
end P
