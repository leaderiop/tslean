import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
theorem isList_never (o) : isList (ε := Empty) o = pure false := by rfl
theorem kind_always (o) : kind (ε := Empty) o = pure (JsString.ofUtf16 "object") := by rfl
end P
