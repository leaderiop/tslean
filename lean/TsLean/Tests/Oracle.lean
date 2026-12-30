import TsLean.Oracle
import TsLean.Lib.DateOracle
/-!
Guards for the DRT oracle runtime (T-P4-02, EL-COMP-009 §7): the carrier
codecs, the outcome classification (a model failure, a thrown value and a
returned `none` are distinct outcomes, never a value) and the line protocol.
-/
namespace TsLean.Tests.Oracle

open TsLean TsLean.Oracle

/-- The JSON line `handle` answers for `line`. -/
def answer (lookup : String → Option Entry) (line : String) : String :=
  (Outcome.toJson (handle lookup line)).compress

/-- A fixture computation per outcome class. -/
def okRun : JsResult Empty JsNum := pure (.int 7)
def throwRun : JsResult JsString JsNum := throwJs (JsString.ofString "boom")
def failRun : JsResult Empty JsNum := failModel .nonIntegral
def noneRun : JsResult Empty JsNum := ExceptT.mk none

/-- A two-argument entry over numbers (`a + b` in the model). -/
def addEntry : Entry
  | [a, b] => runDecoded do
      let x ← decNum a
      let y ← decNum b
      pure (observe encNum encEmpty false (JsNum.add (ε := Empty) x y))
  | args => arity 2 args

def lookup : String → Option Entry
  | "v:t.ts#add" => some addEntry
  | "v:t.ts#ext" => some fun _ => observe encNum encEmpty true noneRun
  | "v:t.ts#throw" => some fun _ => observe encNum encStr false throwRun
  | _ => none

/-! ## Outcome classes stay distinct -/

#guard (Outcome.toJson (observe encNum encEmpty false okRun)).compress == "{\"ok\":{\"int\":\"7\"}}"
#guard (Outcome.toJson (observe encNum encStr false throwRun)).compress == "{\"throw\":\"boom\"}"
#guard (Outcome.toJson (observe encNum encEmpty false failRun)).compress == "{\"fail\":\"nonIntegral\"}"
#guard (Outcome.toJson (observe encNum encEmpty false noneRun)).compress == "{\"none\":\"divergence\"}"
#guard (Outcome.toJson (observe encNum encEmpty true noneRun)).compress == "{\"none\":\"external\"}"

/-! ## Backward mode: the post-state travels with the answer (T-RUN-06, ADR-EL-012) -/

/-- A backward-mode fixture per outcome class: one mutated parameter (`P := JsNum`). -/
def bwOk : JsResult (Empty × JsNum) (JsNum × JsNum) := pure (.int 7, .int 8)
def bwThrow : JsResult (JsString × JsNum) (JsNum × JsNum) := throwJs (JsString.ofString "boom", .int 3)
def bwFail : JsResult (Empty × JsNum) (JsNum × JsNum) := failModel .nonIntegral
def bwNone : JsResult (Empty × JsNum) (JsNum × JsNum) := ExceptT.mk none
/-- Two mutated parameters (`P := JsNum × Bool`), in parameter order. -/
def bw2Ok : JsResult (Empty × (JsNum × Bool)) (JsNum × (JsNum × Bool)) := pure (.int 1, (.int 2, true))
def bw2Throw : JsResult (JsString × (JsNum × Bool)) (JsNum × (JsNum × Bool)) := throwJs (JsString.ofString "e", (.int 5, false))
/-- Three mutated parameters, the last two equal (the post-state is positional, not a set). -/
def bw3Ok : JsResult (Empty × (JsNum × Bool × Bool)) (Unit × (JsNum × Bool × Bool)) := pure ((), (.int 9, true, true))

def encP1 : JsNum → List TslValue := fun p => [encNum p]
def encP2 : JsNum × Bool → List TslValue := fun (p, q) => [encNum p, encBool q]
def encP3 : JsNum × Bool × Bool → List TslValue := fun (p, q, r) => [encNum p, encBool q, encBool r]

#guard (Outcome.toJson (observeBackward encNum encEmpty encP1 false bwOk)).compress == "{\"okPost\":[{\"int\":\"7\"},[{\"int\":\"8\"}]]}"
-- The throw path carries the post-state too: JavaScript preserves a partial mutation.
#guard (Outcome.toJson (observeBackward encNum encStr encP1 false bwThrow)).compress == "{\"throwPost\":[\"boom\",[{\"int\":\"3\"}]]}"
#guard (Outcome.toJson (observeBackward encNum encEmpty encP2 false bw2Ok)).compress == "{\"okPost\":[{\"int\":\"1\"},[{\"int\":\"2\"},true]]}"
#guard (Outcome.toJson (observeBackward encNum encStr encP2 false bw2Throw)).compress == "{\"throwPost\":[\"e\",[{\"int\":\"5\"},false]]}"
#guard (Outcome.toJson (observeBackward encUnit encEmpty encP3 false bw3Ok)).compress == "{\"okPost\":[{\"undef\":true},[{\"int\":\"9\"},true,true]]}"
-- A model fault and a divergence carry no post-state: the same `fail`/`none` answers as a forward run.
#guard (Outcome.toJson (observeBackward encNum encEmpty encP1 false bwFail)).compress == "{\"fail\":\"nonIntegral\"}"
#guard (Outcome.toJson (observeBackward encNum encEmpty encP1 false bwNone)).compress == "{\"none\":\"divergence\"}"
#guard (Outcome.toJson (observeBackward encNum encEmpty encP1 true bwNone)).compress == "{\"none\":\"external\"}"
-- Each constructor is its own variant, never another: a backward answer is not an `ok`, a forward one has no post.
#guard match observeBackward encNum encEmpty encP1 false bwOk with | .okPost _ [_] => true | _ => false
#guard match observeBackward encNum encStr encP1 false bwThrow with | .thrownPost _ [_] => true | _ => false
#guard match observeBackward encNum encEmpty encP1 false bwFail with | .fail "nonIntegral" => true | _ => false
#guard match observe encNum encEmpty false okRun with | .ok _ => true | _ => false
-- An empty post-state is still a post answer (zero mutated parameters is a forward entry, but the shape is total).
#guard (Outcome.toJson (.okPost (encNum (.int 1)) [])).compress == "{\"okPost\":[{\"int\":\"1\"},[]]}"
-- A backward entry behind the line protocol: decode, run, classify; a request error is still `error`.
def bwEntry : Entry
  | [a] => runDecoded do
      let x ← decNum a
      pure (observeBackward encNum encEmpty encP1 false (do
        let r ← JsNum.add (ε := Empty × JsNum) x (.int 1)
        pure (r, x)))
  | args => arity 1 args
#guard answer (fun k => if k == "v:t.ts#bw" then some bwEntry else none) "{\"fn\":\"v:t.ts#bw\",\"args\":[{\"int\":\"2\"}]}" == "{\"okPost\":[{\"int\":\"3\"},[{\"int\":\"2\"}]]}"
#guard answer (fun k => if k == "v:t.ts#bw" then some bwEntry else none) "{\"fn\":\"v:t.ts#bw\",\"args\":[]}" == "{\"error\":\"arity: expected 1 argument(s), got 0\"}"

/-! ## The line protocol -/

#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[{\"int\":\"2\"},{\"int\":\"40\"}]}" == "{\"ok\":{\"int\":\"42\"}}"
-- `-0` enters the model as `int 0` (EL-COMP-006 §2).
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[{\"negZero\":true},{\"int\":\"1\"}]}" == "{\"ok\":{\"int\":\"1\"}}"
-- A fraction reaches `add` as `frac`; the model fails instead of guessing a value.
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[{\"frac\":\"0.5\"},{\"int\":\"1\"}]}" == "{\"fail\":\"nonIntegral\"}"
-- Beyond the safe range the model fails `unsafeNumber`.
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[{\"int\":\"9007199254740991\"},{\"int\":\"1\"}]}" == "{\"fail\":\"unsafeNumber\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[\"NaN\",\"+Inf\"]}" == "{\"ok\":\"NaN\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#ext\",\"args\":[]}" == "{\"none\":\"external\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#throw\",\"args\":[]}" == "{\"throw\":\"boom\"}"
-- Request errors: nothing runs.
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[{\"int\":\"1\"}]}" == "{\"error\":\"arity: expected 2 argument(s), got 1\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[true,{\"int\":\"1\"}]}" == "{\"error\":\"malformed argument: expected a number, got true\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#add\",\"args\":[null,{\"int\":\"1\"}]}" == "{\"error\":\"malformed argument: not a tsl-value/0 value: null\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#nope\",\"args\":[]}" == "{\"error\":\"unknown function v:t.ts#nope\"}"
#guard answer lookup "{\"fn\":\"v:t.ts#add\"}" == "{\"error\":\"request must be {\\\"fn\\\": string, \\\"args\\\": [tsl-value, …]}\"}"
#guard (answer lookup "not json").startsWith "{\"error\":\"request is not JSON"

/-! ## Carrier codecs -/

#guard (decStr (.str (JsString.ofUnits #[0xD800]))).toOption == some (JsString.ofUnits #[0xD800])
#guard (Outcome.toJson (.ok (encStr (JsString.ofUnits #[0xD800])))).compress == "{\"ok\":{\"utf16\":[55296]}}"
#guard ((decEnum ["Allow", "Deny"]) (.str (JsString.ofString "Allow"))).toOption == some (JsString.ofString "Allow")
#guard ((decEnum ["Allow", "Deny"]) (.str (JsString.ofString "Maybe"))).toOption == none
#guard ((decOption decNum) .undef).toOption == some none
#guard ((decOption decNum) (.int 3)).toOption == some (some (.int 3))
#guard ((decList decBool) (.arr [.bool true, .bool false])).toOption == some [true, false]
#guard ((decLitNum (.int 1)) (.int 2)).toOption == none
#guard (decUnit .undef).toOption == some ()
#guard (decUnit (.bool true)).toOption == none
-- A `void` is dropped on both sides, and two of them need not be equal (T-P6-262).
example : ¬ ∀ a b : JsVoid, a = b := fun h => nomatch congrArg JsVoid.token (h ⟨0⟩ ⟨1⟩)
#guard (encVoid .dropped).toJson.compress == (encUnit ()).toJson.compress
#guard match decVoid .undef with | .ok _ => true | _ => false
#guard match decVoid (.bool true) with | .ok _ => false | _ => true

-- Map/Set keys arrive distinct; two `frac` keys are not compared by the model.
#guard match (decSet .num) (.setV [.num (.frac .oneHalf), .num (.frac .oneHalf)]) with
  | .error (.outside "nonIntegral") => true
  | _ => false
#guard match (decSet .num) (.setV [.num (.int 0), .num (.int 0)]) with
  | .error (.malformed _) => true
  | _ => false
#guard match (decSet .str) (.setV [.num (.int 0)]) with
  | .error (.malformed _) => true
  | _ => false
#guard ((decSet .any) (.setV [.num (.frac .oneHalf), .num (.int 1)])).toOption.map (·.entries) ==
  some [.num (.frac .oneHalf), .num (.int 1)]
#guard (runDecoded (do let _ ← (decSet .num) (.setV [.num (.frac .oneHalf), .num (.frac .oneHalf)]); pure (.ok .undef))) matches .fail "input:nonIntegral"

-- Enum / literal key types admit their members only (T-P4-11): a non-member
-- key is malformed, as the same value is in any other position.
#guard ((decSet (.strIn ["a", "b"])) (.setV [.str (JsString.ofString "a"), .str (JsString.ofString "b")])).toOption.isSome
#guard match (decSet (.strIn ["a", "b"])) (.setV [.str (JsString.ofString "zz")]) with
  | .error (.malformed _) => true
  | _ => false
#guard match (decSet (.strIn ["a", "b"])) (.setV [.num (.int 1)]) with
  | .error (.malformed _) => true
  | _ => false
#guard ((decMap (.strIn ["a"]) decNum) (.mapV [(.str (JsString.ofString "a"), .int 1)])).toOption.isSome
#guard match (decMap (.strIn ["a"]) decNum) (.mapV [(.str (JsString.ofString "zz"), .int 1)]) with
  | .error (.malformed _) => true
  | _ => false
#guard ((decSet (.numIn [.int 1, .int 2])) (.setV [.num (.int 2)])).toOption.isSome
#guard match (decSet (.numIn [.int 1, .int 2])) (.setV [.num (.int 3)]) with
  | .error (.malformed _) => true
  | _ => false
#guard ((decSet (.boolIn [true])) (.setV [.bool true])).toOption.isSome
#guard match (decSet (.boolIn [true])) (.setV [.bool false]) with
  | .error (.malformed _) => true
  | _ => false
-- The membership check keeps SameValueZero distinctness and `outside` for two fractions.
#guard match (decSet (.strIn ["a"])) (.setV [.str (JsString.ofString "a"), .str (JsString.ofString "a")]) with
  | .error (.malformed _) => true
  | _ => false
#guard match (decSet (.numIn [(.frac .oneHalf)])) (.setV [.num (.frac .oneHalf), .num (.frac .oneHalf)]) with
  | .error (.outside "nonIntegral") => true
  | _ => false

-- Records: declared fields only, each at most once; optional fields absent or `undefined` are `none`.
#guard ((recFields ["a"]) (.recV [("a", .undef), ("b", .undef)])).toOption.isNone
#guard ((recFields ["a"]) (.recV [("a", .undef), ("a", .undef)])).toOption.isNone
#guard (optField [("a", .undef)] "a" decNum).toOption == some none
#guard (optField [] "a" decNum).toOption == some none
#guard (optField [("a", .int 1)] "a" decNum).toOption == some (some (.int 1))
#guard (reqField [] "a" decNum).toOption.isNone
#guard (optEnc "a" encNum none).isEmpty
#guard (optEnc "a" encNum (some (.int 2))).map (·.1) == ["a"]

/-! ## Tuples (right-nested products) -/

#guard (decTuple 2 (decTupCons decNum (decTupLast decBool)) (.arr [.int 3, .bool true])).toOption == some (JsNum.int 3, true)
#guard (decTuple 2 (decTupCons decNum (decTupLast decBool)) (.arr [.int 3])).toOption == none
#guard (decTuple 2 (decTupCons decNum (decTupLast decBool)) (.arr [.int 3, .bool true, .bool true])).toOption == none
#guard (decTuple 2 (decTupCons decNum (decTupLast decBool)) (.arr [.int 3, .int 4])).toOption == none
#guard (decTuple 3 (decTupCons decBool (decTupCons decBool (decTupLast decBool))) (.arr [.bool true, .bool false, .bool true])).toOption == some (true, false, true)
#guard (decTuple 1 (decTupLast decBool) (.arr [.bool true])).toOption == some true
#guard (decTuple 1 (decTupLast decBool) (.bool true)).toOption == none
#guard (TslValue.toJson (encTuple (encTupCons encNum (encTupCons encBool (encTupLast encNum))) (JsNum.int 1, true, JsNum.int 2))).compress == "{\"arr\":[{\"int\":\"1\"},true,{\"int\":\"2\"}]}"
#guard (TslValue.toJson (encTuple (encTupLast encBool) true)).compress == "{\"arr\":[true]}"
#guard (TslValue.toJson (encTuple0 ())).compress == "{\"arr\":[]}"
#guard (decTuple0 (.arr [])).toOption == some ()
#guard (decTuple0 (.arr [.bool true])).toOption == none

/-! ## Structural union encoding -/

#guard (TslValue.toJson (encTagged "_tag" "A" (.recV [("n", .int 1)]))).compress == "{\"rec\":[[\"_tag\",\"A\"],[\"n\",{\"int\":\"1\"}]]}"
#guard (TslValue.toJson (encTagged "kind" "B" (.recV []))).compress == "{\"rec\":[[\"kind\",\"B\"]]}"
#guard (TslValue.toJson (encTaggedWith "success" (.bool true) (.recV [("n", .int 1)]))).compress == "{\"rec\":[[\"success\",true],[\"n\",{\"int\":\"1\"}]]}"

/-! ## The answer of a function that is handed in (T-P6-610) -/

/-- Values and their numbers. `packages/drt/test/handed.test.ts` reads this list and holds the numbers of Node to it. -/
def digests : List (String × UInt32) := [
  ("{\"int\":\"0\"}", 30176069),
  ("{\"negZero\":true}", 369915874),
  ("{\"int\":\"-9007199254740993\"}", 1250624214),
  ("{\"frac\":\"0.5\"}", 1160407067),
  ("{\"frac\":\"-0.5\"}", 2340935511),
  ("{\"frac\":\"0.1\"}", 3395769230),
  ("{\"frac\":\"5e-324\"}", 417452763),
  ("\"NaN\"", 101473970),
  ("\"+Inf\"", 17585875),
  ("\"-Inf\"", 808256),
  ("true", 51141113),
  ("false", 34363494),
  ("{\"undef\":true}", 218917303),
  ("{\"null\":true}", 202139684),
  ("{\"date\":\"NaN\"}", 336360636),
  ("{\"date\":\"0\"}", 2699506116),
  ("{\"date\":\"-1\"}", 2413195163),
  ("\"\"", 2374983655),
  ("\"ab\"", 1745475986),
  ("{\"utf16\":[55296]}", 2582672956),
  ("{\"utf16\":[78,97,78]}", 2573495147),
  ("{\"arr\":[]}", 1737287038),
  ("{\"arr\":[{\"int\":\"1\"},{\"int\":\"2\"}]}", 869631543),
  ("{\"arr\":[{\"int\":\"2\"},{\"int\":\"1\"}]}", 3625572001),
  ("{\"rec\":[[\"a\",{\"int\":\"1\"}],[\"b\",{\"undef\":true}]]}", 203462161),
  ("{\"rec\":[[\"a\",{\"int\":\"1\"}]]}", 203462161),
  ("{\"rec\":[[{\"utf16\":[55296]},{\"int\":\"1\"}]]}", 2309587416),
  ("{\"map\":[[\"k\",{\"int\":\"1\"}],[{\"int\":\"2\"},true]]}", 369702767),
  ("{\"set\":[\"k\",{\"int\":\"2\"}]}", 1493132379),
  ("{\"variant\":[\"A\",{\"rec\":[[\"n\",{\"int\":\"1\"}]]}]}", 2758235429)]

#guard digests.all fun (json, number) => (TslValue.fromJsonString json).map (digest 2166136261) == some number
-- The text of the request comes first. `handed.test.ts` has the same rows.
#guard ["", "s", "t"].map (fun salt => callback ("a", "b", "c", JsString.ofString salt) []) == ["b", "a", "b"]
#guard ["", "s", "t"].map (fun salt => [.int 0, .int 1, .int 2, .int 3].map fun n => callback (0, 1, 2, JsString.ofString salt) [encNum n, encBool true])
  == [[0, 2, 1, 1], [2, 1, 1, 0], [2, 2, 0, 1]]

/-! ## The two nils and `Date` (T-P6-632) -/

/-- Whether `dec` reads `v` and `enc` writes it back as it was. -/
def back {α : Type} (dec : Dec α) (enc : α → TslValue) (v : TslValue) : Bool :=
  match dec v with
  | .ok x => render (enc x) == render v
  | .error _ => false

-- `T | null` holds `null` and no `undefined`, `T | undefined` the reverse; `null` alone and `undefined` alone take the other for malformed.
#guard [TslValue.null, .int 3].all (back (decNullable decNum) (encNullable encNum))
#guard [TslValue.undef, .int 3].all (back (decOption decNum) (encOption encNum))
#guard !back (decNullable decNum) (encNullable encNum) .undef && !back (decOption decNum) (encOption encNum) .null
#guard back decNull encNull .null && !back decNull encNull .undef && !back decUnit encUnit .null
-- A date comes back as it was, the invalid one and both ends too; what is no time value has no cell.
#guard [none, some 0, some (-1), some 8640000000000000, some (-8640000000000000)].all fun t => back JsDate.decCell JsDate.encCell (.date t)
#guard [TslValue.date (some 8640000000000001), .int 0, .nan, .null, .undef].all fun v => !back JsDate.decCell JsDate.encCell v
#guard back (decNullable JsDate.decCell) (encNullable JsDate.encCell) .null && back (decNullable JsDate.decCell) (encNullable JsDate.encCell) (.date none)

end TsLean.Tests.Oracle
