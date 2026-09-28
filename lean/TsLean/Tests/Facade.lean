import TsLean

/-!
Facade functions the generated corpus references (T-P2-09-F1): `Logic.nullish`,
`Record.update`, `List.ofArray`, `JsString.ofUtf16`, `Inhabited TslValue`.
-/

namespace TsLean.Tests.Facade

open TsLean

structure Point where
  tag : JsString
  x : Nat
  y : Nat
  deriving DecidableEq

-- JsString.ofUtf16: literal text becomes UTF-16 units; astral scalars pair up.
#guard (JsString.ofUtf16 "ab").units == #[0x61, 0x62]
#guard (JsString.ofUtf16 "😀").units == #[0xD83D, 0xDE00]
#guard JsString.ofUtf16 "" == JsString.ofUnits #[]
#guard JsString.ofUtf16 (JsString.ofUtf16 "hi") == JsString.ofString "hi"
#guard JsString.ofUtf16 "a" ++ JsString.ofUtf16 "b" == JsString.ofString "ab"

-- Logic.nullish over Option: only none is nullish; the thunk stays lazy.
#guard Logic.nullish (some (3 : Nat)) (fun () => 7) = 3
#guard Logic.nullish (none : Option Nat) (fun () => 7) = 7
#guard Logic.nullish (some false) (fun () => true) = false
#guard Logic.nullish (some (0 : Nat)) (fun () => panic! "forced") = 0

-- Logic.nullish over TslValue: only undef is nullish.
#guard (Logic.nullish TslValue.undef (fun () => TslValue.bool true)) matches .bool true
#guard (Logic.nullish (TslValue.bool false) (fun () => TslValue.bool true)) matches .bool false
#guard (Logic.nullish (TslValue.int 0) (fun () => TslValue.nan)) matches .int 0

-- List.ofArray keeps element order.
#guard List.ofArray [1, 2, 3] = [1, 2, 3]
#guard (List.ofArray ([] : List Nat)) = []
#guard List.ofArrayData #[1, 2, 3] = [1, 2, 3]

-- Record.update: listed fields change, the rest are kept.
def base : Point := { tag := JsString.ofUtf16 "P", x := 1, y := 2 }
#guard TsLean.Record.update base { x := 5 } = { tag := JsString.ofUtf16 "P", x := 5, y := 2 }
#guard TsLean.Record.update base { tag := JsString.ofUtf16 "Q", y := 9 } =
  { tag := JsString.ofUtf16 "Q", x := 1, y := 9 }
#guard TsLean.Record.update base { } = base

-- Inhabited TslValue is undef.
#guard (default : TslValue) matches .undef

inductive Thrown where
  | boom (payload : TslValue)
  deriving Inhabited

#guard (default : Thrown) matches .boom .undef

end TsLean.Tests.Facade
