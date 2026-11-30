import TsLean.Result
import TsLean.Num
import TsLean.String

/-!
`TsLean.Lib.Json` — the Lean meaning of `JSON.stringify` (T-P5-06; ECMA-262
§25.5.2 `JSON.stringify`, EL-COMP-006 §5). JSON is a *library adapter*
(ADR-EL-016): this module lives beside the core and uses it unchanged.

The front end admits the call form `JSON.stringify(v)` (one argument, no
replacer, no indent) only on a value whose type is built from numbers,
strings, booleans, `null`, arrays, tuples and `T | null` (and, inside an array
or tuple, `T | undefined`): every such value serializes without calling user
code (no `toJSON`, no getter: R-Exact admits the value first) and without a
JavaScript throw (no cycle, no BigInt). The translator builds one *encoder*
per argument type from the combinators below and emits
`TsLean.Json.stringify enc v`.

* numbers (`SerializeJSONProperty` step 9, `Number::toString`): a safe integer
  is its base-10 digits, either zero sign is `0`; NaN and the infinities are
  `null`; an unsafe integer fails `unsafeNumber` and `frac` fails
  `nonIntegral` (EL-COMP-006 §5: their digits are not the model's);
* strings (`QuoteJSONString`, §25.5.2.3, well-formed since ES2019): `"` … `"`
  with `\b \t \n \f \r \" \\` short escapes, every other code unit below
  `0x20` and every **lone** surrogate as `\u` plus four lowercase hex digits;
  a surrogate pair is copied unchanged;
* booleans `true` / `false`; `null` (and an `undefined` array element,
  `SerializeJSONArray` step 8.b) `null`;
* arrays and tuples (`SerializeJSONArray`, no indent): `[` the elements joined
  by `,` `]`, left to right;
* records (`SerializeJSONObject`, no indent, T-P5-10): `{` the members
  `"key":value` joined by `,` `}`, in the object's RUNTIME key order, which the
  translator reads from the object literal that built the value; a member
  whose value is `undefined` is skipped.
-/
namespace TsLean
namespace Json

/-- A lowercase hexadecimal digit (`UnicodeEscape`, §25.5.2.4: `toLowerCase`). -/
def hexDigit (n : Nat) : UInt16 :=
  if n < 10 then UInt16.ofNat (48 + n) else UInt16.ofNat (87 + n)

/-- `\uXXXX` for one code unit, lowercase hex (§25.5.2.4). -/
def unicodeEscape (u : UInt16) : List UInt16 :=
  let n := u.toNat
  [92, 117, hexDigit (n / 4096 % 16), hexDigit (n / 256 % 16), hexDigit (n / 16 % 16), hexDigit (n % 16)]

/-- A leading (high) surrogate code unit. -/
def isLeading (u : UInt16) : Bool := 0xD800 ≤ u.toNat && u.toNat ≤ 0xDBFF

/-- A trailing (low) surrogate code unit. -/
def isTrailing (u : UInt16) : Bool := 0xDC00 ≤ u.toNat && u.toNat ≤ 0xDFFF

/-- One code unit that is not part of a surrogate pair (§25.5.2.3 steps 2.a–2.c,
Table 75): a short escape, `\uXXXX` below `0x20` or for a lone surrogate,
else the unit itself. -/
def escapeUnit (u : UInt16) : List UInt16 :=
  match u.toNat with
  | 8 => [92, 98]
  | 9 => [92, 116]
  | 10 => [92, 110]
  | 12 => [92, 102]
  | 13 => [92, 114]
  | 34 => [92, 34]
  | 92 => [92, 92]
  | n => if n < 32 || isLeading u || isTrailing u then unicodeEscape u else [u]

/-- The body of `QuoteJSONString` over code units: a leading surrogate
directly followed by a trailing one is a code point and is copied; every other
unit goes through `escapeUnit`. -/
def quoteUnits : List UInt16 → List UInt16
  | [] => []
  | [u] => escapeUnit u
  | u :: v :: rest =>
      if isLeading u && isTrailing v then u :: v :: quoteUnits rest
      else escapeUnit u ++ quoteUnits (v :: rest)

/-- `QuoteJSONString(s)` (§25.5.2.3). -/
def quote (s : JsString) : JsString :=
  ⟨(34 :: quoteUnits s.units.toList ++ [34]).toArray⟩

/-- `[` the parts joined by `,` `]` (`SerializeJSONArray`, no indent). -/
def bracket (parts : List JsString) : JsString :=
  ⟨(91 :: (List.intersperse [44] (parts.map (fun p : JsString => p.units.toList))).flatten ++ [93]).toArray⟩

/-- A number (`SerializeJSONProperty` step 9.a): finite → `Number::toString`,
non-finite → `null`. -/
def num (a : JsNum) : JsResult ε JsString :=
  match a with
  | .int i => do
      let digits ← JsNum.toJsStringDigits i
      pure (JsString.ofString digits)
  | .frac => failModel .nonIntegral
  | .nan | .posInf | .negInf => pure (JsString.ofString "null")

/-- A string (`SerializeJSONProperty` step 8). -/
def str (s : JsString) : JsResult ε JsString := pure (quote s)

/-- A boolean (`SerializeJSONProperty` steps 6–7). -/
def bool (b : Bool) : JsResult ε JsString := pure (JsString.ofString (if b then "true" else "false"))

/-- `null`, and an `undefined` array or tuple element (`SerializeJSONArray` step 8.b). -/
def nil (_ : Unit) : JsResult ε JsString := pure (JsString.ofString "null")

/-- `T | null` (and, as an element, `T | undefined`): the absent value is `null`. -/
def nullable (enc : α → JsResult ε JsString) : Option α → JsResult ε JsString
  | none => pure (JsString.ofString "null")
  | some a => enc a

/-- An array (`SerializeJSONArray`): every element, left to right. -/
def array (enc : α → JsResult ε JsString) (xs : List α) : JsResult ε JsString := do
  let parts ← xs.mapM enc
  pure (bracket parts)

/-- The last member of a tuple `… × α`. -/
def tupleLast (enc : α → JsResult ε JsString) (a : α) : JsResult ε (List JsString) := do
  let part ← enc a
  pure [part]

/-- A tuple member followed by the rest of the tuple (`α × β`, right-nested). -/
def tupleCons (enc : α → JsResult ε JsString) (rest : β → JsResult ε (List JsString)) (p : α × β) :
    JsResult ε (List JsString) := do
  let part ← enc p.1
  let parts ← rest p.2
  pure (part :: parts)

/-- A tuple (`SerializeJSONArray`), its members encoded by `items`. -/
def tuple (items : α → JsResult ε (List JsString)) (v : α) : JsResult ε JsString := do
  let parts ← items v
  pure (bracket parts)

/-- The empty tuple `[]` (Lean `Unit`). -/
def tupleEmpty (_ : Unit) : JsResult ε JsString := pure (JsString.ofString "[]")

/-- `{` the members joined by `,` `}` (`SerializeJSONObject`, no indent). -/
def brace (parts : List JsString) : JsString :=
  ⟨(123 :: (List.intersperse [44] (parts.map (fun p : JsString => p.units.toList))).flatten ++ [125]).toArray⟩

/-- One property of a record (`SerializeJSONObject` step 8.b, no indent):
`QuoteJSONString(key)`, `:`, the value. The member list of `object` is in the
object's RUNTIME key order, which the translator reads from the object
literal that built the value (T-P5-10). -/
def member (key : String) (enc : α → JsResult ε JsString) (get : ρ → α) (r : ρ) :
    JsResult ε (List JsString) := do
  let value ← enc (get r)
  pure [⟨(quote (JsString.ofString key)).units ++ #[58] ++ value.units⟩]

/-- A property whose value may be `undefined` (an optional field, or a
`T | undefined` one): `none` is skipped (`SerializeJSONProperty` returns
`undefined` and step 8.b adds no member). -/
def optMember (key : String) (enc : α → JsResult ε JsString) (get : ρ → Option α) (r : ρ) :
    JsResult ε (List JsString) :=
  match get r with
  | none => pure []
  | some a => member key enc (fun _ => a) r

/-- A record (`SerializeJSONObject`): every member, in the order listed. -/
def object {ρ ε : Type} (members : List (ρ → JsResult ε (List JsString))) (r : ρ) : JsResult ε JsString := do
  let parts ← members.mapM (fun m => m r)
  pure (brace parts.flatten)

/-- `JSON.stringify(v)` (§25.5.2.1, no replacer, no indent) for a value the
encoder `enc` describes. -/
def stringify (enc : α → JsResult ε JsString) (v : α) : JsResult ε JsString := enc v

/-! ## Regression checks (each against Node's `JSON.stringify`) -/

private def run (r : JsResult Unit JsString) : Option (Except (JsFault Unit) (Array UInt16)) :=
  (r.run).map (fun e => e.map (·.units))

private def ok (s : String) : Option (Except (JsFault Unit) (Array UInt16)) := some (.ok (JsString.ofString s).units)

-- JSON.stringify(-0) === "0", JSON.stringify(NaN) === "null", JSON.stringify(42) === "42"
#guard run (stringify num (.int 0)) = ok "0"
#guard run (stringify num .nan) = ok "null"
#guard run (stringify num .negInf) = ok "null"
#guard run (stringify num (.int (-42))) = ok "-42"
#guard run (stringify num .frac) = some (.error (.model .nonIntegral))
#guard run (stringify num (.int 9007199254740992)) = some (.error (.model .unsafeNumber))
-- JSON.stringify("a\"b\\c\n\u0001") === "\"a\\\"b\\\\c\\n\\u0001\""
#guard run (stringify str (JsString.ofString "a\"b\\c\n\x01")) = ok "\"a\\\"b\\\\c\\n\\u0001\""
-- JSON.stringify("\uD800") === "\"\\ud800\"", JSON.stringify("\uDFFFx") === "\"\\udfffx\""
#guard run (stringify str (JsString.ofUnits #[0xD800])) = ok "\"\\ud800\""
#guard run (stringify str (JsString.ofUnits #[0xDFFF, 120])) = ok "\"\\udfffx\""
-- a surrogate pair is copied: JSON.stringify("😀") === "\"😀\""
#guard run (stringify str (JsString.ofString "😀")) = ok "\"😀\""
-- JSON.stringify([1, null, true]) via (number | null)[] and a tuple
#guard run (stringify (array (nullable num)) [some (.int 1), none, some .posInf]) = ok "[1,null,null]"
#guard run (stringify (tuple (tupleCons str (tupleLast (nullable str)))) (JsString.ofString "s", none)) = ok "[\"s\",null]"
#guard run (stringify (array bool) []) = ok "[]"
#guard run (stringify tupleEmpty ()) = ok "[]"
-- JSON.stringify({ y: 1, x: "a\n" }) === "{\"y\":1,\"x\":\"a\\n\"}" (the literal's key order)
#guard run (stringify (object [member "y" num (fun (r : JsNum × JsString) => r.1), member "x" str (fun (r : JsNum × JsString) => r.2)])
  (.int 1, JsString.ofString "a\n")) = ok "{\"y\":1,\"x\":\"a\\n\"}"
-- JSON.stringify({ a: undefined, b: null }) === "{\"b\":null}", JSON.stringify({}) === "{}"
#guard run (stringify (object [optMember "a" num (fun (r : Option JsNum × Option JsNum) => r.1), member "b" (nullable num) (fun (r : Option JsNum × Option JsNum) => r.2)])
  (none, none)) = ok "{\"b\":null}"
#guard run (stringify (object ([] : List (Unit → JsResult Unit (List JsString)))) ()) = ok "{}"
-- a key is quoted like a string: JSON.stringify({ "a\"b": [1] }) === "{\"a\\\"b\":[1]}"
#guard run (stringify (object [member "a\"b" (array num) (fun (r : List JsNum) => r)]) [.int 1]) = ok "{\"a\\\"b\":[1]}"

end Json
end TsLean
