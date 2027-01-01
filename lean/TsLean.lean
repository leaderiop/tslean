import Std
import TsLean.Result
import TsLean.Void
import TsLean.Spec
import TsLean.Num
import TsLean.String
import TsLean.Array
import TsLean.DistinctTexts
import TsLean.Map
import TsLean.Set
import TsLean.Math
import TsLean.Object
import TsLean.Fixpoint
import TsLean.Value
import TsLean.List
import TsLean.Logic
import TsLean.Lib.Effect
import TsLean.Lib.EffectOracle
import TsLean.Lib.Json
import TsLean.Oracle
import TsLean.Loop
import TsLean.Backward
import TsLean.Global
import TsLean.Regex
import TsLean.Lib.Date
import TsLean.Lib.DateOracle
import TsLean.Lib.DateZone
import TsLean.Lib.DateParse
import TsLean.Lib.Clock
import TsLean.Nullish
import TsLean.External
import TsLean.Monotone

/-!
The root module for the TsLean foundational library.

Submodules are imported here as the library grows.

`Std` is here for the proofs about generated code, which import this module only: the lemmas of its collections and
of bit vectors. No module of the library imports `Lean` as a whole (T-P6-419): that is the compiler, 1,100 modules more,
loaded by every build and twice by every audit. A proof that needs a part of it says `import Lean`.
-/
