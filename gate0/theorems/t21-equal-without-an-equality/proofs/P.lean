import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- says with `=` that two objects are equal: the report explains what equal means here -/
theorem by_eq : mk (ε := Empty) = mk := rfl
/-- says the same with a list: spec 013 knows that the explanation is missing -/
theorem by_list : mk (ε := Empty) ∈ [mk (ε := Empty)] := List.mem_singleton.mpr rfl
end P
