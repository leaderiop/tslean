import TsLeanProject.Main
namespace P
open TsLean TsLeanProject.Main
/-- the Effect that a function returns, run -/
def run {E A : Type} (e : JsResult Empty (Lib.Effect.EffM Unit E A)) : Option (Except (JsFault (Lib.Effect.EffFault E)) A) :=
  match e.run with | some (.ok m) => (m ()).run | _ => none
theorem own_2 : run (own (.int 1)) = some (.ok (.int 2)) := by rfl
/-- FALSE in Node: 1, for `map` of `kit` is code of its own -/
theorem second_2 : run (second (.int 1)) = some (.ok (.int 2)) := by rfl
end P
