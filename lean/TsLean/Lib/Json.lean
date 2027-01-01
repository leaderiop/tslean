import TsLean.Result
import TsLean.Num
import TsLean.String
import TsLean.Value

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
  | .negZero => pure (JsString.ofString "0")
  | .frac _ => failModel .nonIntegral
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

/-- `tupleCons` of a tuple that is a structure: `fst` and `snd` are its two fields (T-P6-450). -/
def tupleFields (fst : τ → α) (snd : τ → β) (enc : α → JsResult ε JsString) (rest : β → JsResult ε (List JsString)) (t : τ) :
    JsResult ε (List JsString) := do
  let part ← enc (fst t)
  let parts ← rest (snd t)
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
#guard run (stringify num (.frac ⟨false, 0, 0⟩)) = some (.error (.model .nonIntegral))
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

/-! ## `JSON.parse` (T-P5-09; ECMA-262 §25.5.1, the JSON text grammar of ECMA-404)

`JSON.parse(text)` (no reviver) reads `text` as a JSON text and builds the value it denotes, a `TsLean.Unknown`
restricted by `isJson` (H-14: no `undef`, no `other`, finite numbers, unique keys at every depth). A text that is not a
JSON text throws a `SyntaxError` (§25.5.1 step 2): the `thrown` channel, with the value the caller passes (the
translator passes `syntaxError`). The parser reads UTF-16 code units, like the JavaScript one:

* whitespace is tab, line feed, carriage return and space only;
* a string is `"` … `"`: every code unit from `0x20` up except `"` and `\` stands for itself (a lone surrogate too), and
  the escapes are `\" \\ \/ \b \f \n \r \t` and `\u` with four hexadecimal digits of either case;
* a number is `-? (0 | [1-9][0-9]*) (.[0-9]+)? ([eE][+-]?[0-9]+)?`. Its value is decided by EL-COMP-006, never by the
  mathematical value alone: a token whose exact value is a safe integer is that `int`, and a zero with a minus is -0 (§2); an
  exact value that is an integer beyond the safe range fails `unsafeNumber` (`JSON.parse("9007199254740993")` is
  `9007199254740992`: the digits are not the model's); a non-integral exact value fails `nonIntegral` (its rounding is
  not modelled);
* an object's members are own data properties made by `CreateDataProperty`: a repeated key keeps its FIRST position
  and takes its LAST value, and the keys are listed in [[OwnPropertyKeys]] order (§10.1.11.1: array indices ascending,
  then the other keys in creation order), the order `Unknown.obj` holds (`__proto__` is an ordinary own key here).

The parser is a recursion on a fuel bound (four steps per code unit) that no text exhausts; running out would be a
model failure (`unsupported`), never a claim about the text.
-/

/-- JSON whitespace (ECMA-404 §2): tab, line feed, carriage return, space. -/
def isWs (u : UInt16) : Bool := u == 0x20 || u == 0x09 || u == 0x0A || u == 0x0D

/-- The text after its leading whitespace. -/
def skipWs : List UInt16 → List UInt16
  | [] => []
  | u :: rest => if isWs u then skipWs rest else u :: rest

/-- An ASCII decimal digit. -/
def isDigit (u : UInt16) : Bool := 48 ≤ u.toNat && u.toNat ≤ 57

/-- The natural number a run of decimal digits spells. -/
def digitsValue (ds : List UInt16) : Nat := ds.foldl (fun n d => 10 * n + (d.toNat - 48)) 0

/-- The value of one hexadecimal digit, either case. -/
def hexValue (u : UInt16) : Option Nat :=
  let n := u.toNat
  if 48 ≤ n && n ≤ 57 then some (n - 48)
  else if 65 ≤ n && n ≤ 70 then some (n - 55)
  else if 97 ≤ n && n ≤ 102 then some (n - 87)
  else none

/-- The code unit of a short escape `\x` (ECMA-404 §9): `" \ / b f n r t`. -/
def shortEscape (u : UInt16) : Option UInt16 :=
  match u.toNat with
  | 34 => some 34
  | 92 => some 92
  | 47 => some 47
  | 98 => some 8
  | 102 => some 12
  | 110 => some 10
  | 114 => some 13
  | 116 => some 9
  | _ => none

/-- The body of a string after its opening `"`: its code units (reversed into `acc`) and the text after the closing
`"`; `none` on a syntax error (an unescaped unit below `0x20`, an unknown escape, a missing closing quote). -/
def stringBody (acc : List UInt16) : List UInt16 → Option (List UInt16 × List UInt16)
  | [] => none
  | u :: tail =>
    if u == 34 then some (acc.reverse, tail)
    else if u == 92 then
      match tail with
      | [] => none
      | e :: rest =>
        if e == 117 then
          match rest with
          | a :: b :: c :: d :: rest' =>
            match hexValue a, hexValue b, hexValue c, hexValue d with
            | some a, some b, some c, some d => stringBody (UInt16.ofNat (((a * 16 + b) * 16 + c) * 16 + d) :: acc) rest'
            | _, _, _, _ => none
          | _ => none
        else
          match shortEscape e with
          | some x => stringBody (x :: acc) rest
          | none => none
    else if u.toNat < 32 then none
    else stringBody (u :: acc) tail

/-- The JsNum of a number token (EL-COMP-006, see the section header): `neg` its sign, `digits` its integer and fraction
digits together, `exp` its exponent minus the number of fraction digits. -/
def numberValue (neg : Bool) (digits : List UInt16) (exp : Int) : Except ModelError JsNum :=
  let mant := digitsValue digits
  if mant = 0 then .ok (JsNum.signed neg 0)
  else
    let width := (Nat.toDigits 10 mant).length
    let signed := fun (n : Nat) => if n ≤ JsNum.MAX_SAFE.toNat then .ok (.int (if neg then -(n : Int) else n)) else .error .unsafeNumber
    if 0 ≤ exp then
      -- at least 10^16 > MAX_SAFE when the value has more than 16 digits (no power is computed for a huge exponent)
      if width + exp.toNat > 16 then .error .unsafeNumber else signed (mant * 10 ^ exp.toNat)
    else
      let p := (-exp).toNat
      if p > width then .error .nonIntegral
      else if mant % 10 ^ p = 0 then signed (mant / 10 ^ p)
      else .error .nonIntegral

/-- One parse step: the value, the rest of the text and the first number read so far that the model does not represent
(`some e`: the value holds a placeholder there, and `parse` fails the model only once the whole text is JSON, so a later
syntax error still throws); or why there is no value: `none` a syntax error, `some e` the fuel bound. -/
abbrev Parsed (α : Type) := Except (Option ModelError) (α × List UInt16 × Option ModelError)

/-- A number token (ECMA-404 §8) at the head of the text. -/
def number (l : List UInt16) : Parsed Unknown :=
  let (neg, l1) := match l with
    | u :: r => if u == 45 then (true, r) else (false, l)
    | [] => (false, l)
  let (intDigits, l2) := l1.span isDigit
  if intDigits.isEmpty then .error none
  else if intDigits.length > 1 && intDigits.head? == some 48 then .error none
  else
    let fraction : Option (List UInt16 × List UInt16) := match l2 with
      | u :: r => if u == 46 then some (r.span isDigit) else some ([], l2)
      | [] => some ([], l2)
    match fraction with
    | none => .error none
    | some (fracDigits, l3) =>
      if l3.length != l2.length && fracDigits.isEmpty then .error none
      else
        let exponent : Option (Int × List UInt16) := match l3 with
          | u :: r =>
            if u == 101 || u == 69 then
              let (eneg, r1) := match r with
                | s :: r' => if s == 45 then (true, r') else if s == 43 then (false, r') else (false, r)
                | [] => (false, r)
              let (eDigits, r2) := r1.span isDigit
              if eDigits.isEmpty then none
              else some (if eneg then -(digitsValue eDigits : Int) else digitsValue eDigits, r2)
            else some (0, l3)
          | [] => some (0, l3)
        match exponent with
        | none => .error none
        | some (e, rest) =>
          match numberValue neg (intDigits ++ fracDigits) (e - fracDigits.length) with
          | .ok n => .ok (.num n, rest, none)
          | .error m => .ok (.num (.int 0), rest, some m)

/-- A literal name (`true`, `false`, `null`) at the head of the text. -/
def literal (word : List UInt16) (v : Unknown) (l : List UInt16) : Parsed Unknown :=
  if word.isPrefixOf l then .ok (v, l.drop word.length, none) else .error none

/-- The array index a key is (ECMA-262 §6.1.7: a canonical numeric string below 2³² − 1), if it is one. -/
def arrayIndex? (k : JsString) : Option Nat :=
  let us := k.units.toList
  if us.isEmpty || !us.all isDigit then none
  else if us.length > 1 && us.head? == some 48 then none
  else
    let n := digitsValue us
    if n < 4294967295 then some n else none

/-- `CreateDataProperty(obj, k, v)` on an object built from a JSON text: a new key is added last, a repeated key keeps
its position and takes the new value. -/
def setField (fields : List (JsString × Unknown)) (k : JsString) (v : Unknown) : List (JsString × Unknown) :=
  if fields.any (fun p => decide (p.1 = k)) then fields.map (fun p => if decide (p.1 = k) then (k, v) else p)
  else fields ++ [(k, v)]

/-- The fields in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1): the array indices ascending, then the other keys in
creation order. -/
def ownOrder (fields : List (JsString × Unknown)) : List (JsString × Unknown) :=
  let indexed := fields.filterMap (fun p => (arrayIndex? p.1).map (fun n => (n, p)))
  (indexed.mergeSort (fun a b => decide (a.1 ≤ b.1))).map (·.2) ++ fields.filter (fun p => (arrayIndex? p.1).isNone)

mutual

/-- A JSON value (ECMA-404 §4) after optional whitespace. -/
def value (fuel : Nat) (l : List UInt16) : Parsed Unknown :=
  match fuel with
  | 0 => .error (some .unsupported)
  | fuel + 1 =>
    match skipWs l with
    | [] => .error none
    | u :: rest =>
      if u == 123 then
        match skipWs rest with
        | v :: r => if v == 125 then .ok (.obj [], r, none) else members fuel [] none (v :: r)
        | [] => .error none
      else if u == 91 then
        match skipWs rest with
        | v :: r => if v == 93 then .ok (.arr [], r, none) else elements fuel [] none (v :: r)
        | [] => .error none
      else if u == 34 then
        match stringBody [] rest with
        | some (s, r) => .ok (.str ⟨s.toArray⟩, r, none)
        | none => .error none
      else if u == 116 then literal [116, 114, 117, 101] (.bool true) (u :: rest)
      else if u == 102 then literal [102, 97, 108, 115, 101] (.bool false) (u :: rest)
      else if u == 110 then literal [110, 117, 108, 108] .null (u :: rest)
      else number (u :: rest)

/-- The elements of a non-empty array after `[` (ECMA-404 §7), `acc` the ones read (reversed). -/
def elements (fuel : Nat) (acc : List Unknown) (lossy : Option ModelError) (l : List UInt16) : Parsed Unknown :=
  match fuel with
  | 0 => .error (some .unsupported)
  | fuel + 1 =>
    match value fuel l with
    | .error e => .error e
    | .ok (v, r, m) =>
      let lossy := lossy <|> m
      match skipWs r with
      | u :: r' =>
        if u == 44 then elements fuel (v :: acc) lossy r'
        else if u == 93 then .ok (.arr (v :: acc).reverse, r', lossy)
        else .error none
      | [] => .error none

/-- The members of a non-empty object after `{` (ECMA-404 §6), `acc` the fields made so far. -/
def members (fuel : Nat) (acc : List (JsString × Unknown)) (lossy : Option ModelError) (l : List UInt16) : Parsed Unknown :=
  match fuel with
  | 0 => .error (some .unsupported)
  | fuel + 1 =>
    match skipWs l with
    | u :: r =>
      if u != 34 then .error none
      else
        match stringBody [] r with
        | none => .error none
        | some (key, r1) =>
          match skipWs r1 with
          | c :: r2 =>
            if c != 58 then .error none
            else
              match value fuel r2 with
              | .error e => .error e
              | .ok (v, r3, m) =>
                let lossy := lossy <|> m
                let fields := setField acc ⟨key.toArray⟩ v
                match skipWs r3 with
                | d :: r4 =>
                  if d == 44 then members fuel fields lossy r4
                  else if d == 125 then .ok (.obj (ownOrder fields), r4, lossy)
                  else .error none
                | [] => .error none
          | [] => .error none
    | [] => .error none

end

/-- The value `parse` throws for a text that is not JSON under an opaque thrown type (the translator's error type
`TsLean.TslValue`): the `SyntaxError` without its message, which is the text of the engine and has no model. No translated
program throws a value of this form, so whoever compares the throw with Node's can tell that only the message is not known,
and does not take it for the text `"SyntaxError"`, which a program can throw (EL-COMP-009 §8.1, T-P6-644). -/
def syntaxError : TslValue :=
  .variant "TsLean.JsError.withoutMessage" (.recV [("name", .str (JsString.ofString "SyntaxError"))])

/-- `JSON.parse(s)` (ECMA-262 §25.5.1, no reviver): the value the JSON text `s` denotes, a `SyntaxError` (`err`, the
`thrown` channel) when `s` is not a JSON text, a model failure where a number of a JSON text leaves the model (see
the section header). -/
def parse (err : ε) (s : JsString) : JsResult ε Unknown :=
  let l := s.units.toList
  match value (4 * l.length + 4) l with
  | .error none => throwJs err
  | .error (some m) => failModel m
  | .ok (v, rest, lossy) =>
    if !(skipWs rest).isEmpty then throwJs err
    else match lossy with
      | some m => failModel m
      | none => pure v

/-- A value built by `parse` (H-14): no `undefined`, no `other` value, no infinite or NaN number, every object's keys
unique, at every depth. -/
inductive isJson : Unknown → Prop
  | null : isJson .null
  | bool (b : Bool) : isJson (.bool b)
  | num (n : JsNum) : n ≠ .nan → n ≠ .posInf → n ≠ .negInf → isJson (.num n)
  | str (s : JsString) : isJson (.str s)
  | arr (items : List Unknown) : (∀ v ∈ items, isJson v) → isJson (.arr items)
  | obj (fields : List (JsString × Unknown)) : (fields.map (·.1)).Nodup → (∀ p ∈ fields, isJson p.2) → isJson (.obj fields)

/-! ### The ASSUMED cast `JSON.parse(s) as T` (T-P5-09)

The cast asserts that the parsed value is a `T`; TypeScript does not check it. The model does: a *decoder* of `T`
reads the parsed value, and a value that is not a `T` is a model failure (the ASSUMED `cast` fact violated, never a
value of `T` made up). The translator spells the decoder from `T` (`decoderOf`, `packages/translate/src/adapters/json.ts`).
A record keeps the fields it declares and drops any other key of the JSON object: the cast value is not exact
(EL-COMP-007 §6), so no reflective read sees the difference. The tag of a variant is no field of its Lean record, and a
reader takes it from the type: the decoder compares it (`dTag`), so an object with another tag, or none, is no `T`. -/

/-- A decoder: the `α` a parsed value is, if it is one. -/
abbrev Decoder (α : Type) := Unknown → Option α

/-- A number. -/
def dNum : Decoder JsNum
  | .num n => some n
  | _ => none

/-- A string. -/
def dStr : Decoder JsString
  | .str s => some s
  | _ => none

/-- A boolean. -/
def dBool : Decoder Bool
  | .bool b => some b
  | _ => none

/-- `null`. -/
def dNil : Decoder Unit
  | .null => some ()
  | _ => none

/-- `T | null`: `null` is `none`. -/
def dNullable (d : Decoder α) : Decoder (Option α)
  | .null => some none
  | v => (d v).map some

/-- An array of `T`: every element a `T`. -/
def dArray (d : Decoder α) : Decoder (List α)
  | .arr items => items.mapM d
  | _ => none

/-- A record: an object, whose fields `fields` reads. -/
def dObject (fields : List (JsString × Unknown) → Option α) : Decoder α
  | .obj fs => fields fs
  | _ => none

/-- The own value of a key. -/
def lookup (fs : List (JsString × Unknown)) (key : String) : Option Unknown :=
  (fs.find? (fun p => decide (p.1 = JsString.ofString key))).map (·.2)

/-- A required field: present, and a `T`. -/
def dField (fs : List (JsString × Unknown)) (key : String) (d : Decoder α) : Option α :=
  (lookup fs key).bind d

/-- An optional field (`k?: T`, or `k: T | undefined`): absent is `none` (the read is `undefined`), present a `T`. An
absent key that `Object.prototype` holds (`constructor`, `toString`, …) is read from the prototype in JavaScript, a
function, so it is not decoded. -/
def dOptField (fs : List (JsString × Unknown)) (key : String) (d : Decoder α) : Option (Option α) :=
  match lookup fs key with
  | some v => (d v).map some
  | none => if Unknown.objectPrototypeKeys.contains key then none else some none

/-- The value `w` and no other: the tag of a variant, which `T` says and the Lean record of the variant leaves out. Under
`dField` the key is there too. -/
def dTag (w : Unknown) : Decoder Unit := fun v => if v == w || v.sameValueZero w == some true then some () else none

/-- `JSON.parse(s) as T` for the decoder `d` of `T`: the parse, then the decoder; a parsed value that is not a `T` is a
model failure (`unsupported`). -/
def parseAs (d : Decoder α) (err : ε) (s : JsString) : JsResult ε α := do
  let v ← parse err s
  match d v with
  | some a => pure a
  | none => failModel .unsupported

/-! ## Regression checks of `JSON.parse` (each expectation is Node's `JSON.parse` of the same text; a `failsWith` row is
a text Node parses to a number the model does not represent, its value in the comment) -/

private def parseRun (t : JsString) : Option (Except (JsFault Unit) Unknown) := (parse () t : JsResult Unit Unknown).run

private def parses (t : JsString) (v : Unknown) : Bool :=
  match parseRun t with
  | some (.ok w) => w == v
  | _ => false

private def throwsSyntax (t : JsString) : Bool :=
  match parseRun t with
  | some (.error (.thrown ())) => true
  | _ => false

private def failsWith (t : JsString) (m : ModelError) : Bool :=
  match parseRun t with
  | some (.error (.model e)) => e == m
  | _ => false

-- JSON.parse("1")
#guard parses (JsString.ofString "1") (.num (.int 1))
-- JSON.parse(" -0 \n")
#guard parses (JsString.ofString " -0 \n") (.num .negZero)
-- JSON.parse("[1,\"a\",null,true,false]")
#guard parses (JsString.ofString "[1,\"a\",null,true,false]") (.arr [(.num (.int 1)), (.str (JsString.ofString "a")), .null, (.bool true), (.bool false)])
-- JSON.parse("{\"b\":1,\"a\":[]}")
#guard parses (JsString.ofString "{\"b\":1,\"a\":[]}") (.obj [((JsString.ofString "b"), (.num (.int 1))), ((JsString.ofString "a"), (.arr []))])
-- JSON.parse("{\"b\":1,\"2\":0,\"a\":1,\"1\":0}")
#guard parses (JsString.ofString "{\"b\":1,\"2\":0,\"a\":1,\"1\":0}") (.obj [((JsString.ofString "1"), (.num (.int 0))), ((JsString.ofString "2"), (.num (.int 0))), ((JsString.ofString "b"), (.num (.int 1))), ((JsString.ofString "a"), (.num (.int 1)))])
-- JSON.parse("{\"a\":1,\"b\":2,\"a\":3}")
#guard parses (JsString.ofString "{\"a\":1,\"b\":2,\"a\":3}") (.obj [((JsString.ofString "a"), (.num (.int 3))), ((JsString.ofString "b"), (.num (.int 2)))])
-- JSON.parse("\"\\ud800x\"")
#guard parses (JsString.ofString "\"\\ud800x\"") (.str (JsString.ofUnits #[55296, 120]))
-- JSON.parse("\"\\u00E9\\n\\/\\t\\\"\\\\\\b\\f\\r\"")
#guard parses (JsString.ofString "\"\\u00E9\\n\\/\\t\\\"\\\\\\b\\f\\r\"") (.str (JsString.ofString "é\n/\t\"\\\x08\x0c\r"))
-- JSON.parse("\"\ud800\"")
#guard parses (JsString.ofUnits #[34, 55296, 34]) (.str (JsString.ofUnits #[55296]))
-- JSON.parse("\"😀\"")
#guard parses (JsString.ofUnits #[34, 55357, 56832, 34]) (.str (JsString.ofUnits #[55357, 56832]))
-- JSON.parse("9007199254740991")
#guard parses (JsString.ofString "9007199254740991") (.num (.int 9007199254740991))
-- JSON.parse("-9007199254740991")
#guard parses (JsString.ofString "-9007199254740991") (.num (.int (-9007199254740991)))
-- JSON.parse("9007199254740993")
#guard failsWith (JsString.ofString "9007199254740993") .unsafeNumber -- Node: 9007199254740992
-- JSON.parse("1e2")
#guard parses (JsString.ofString "1e2") (.num (.int 100))
-- JSON.parse("1.5")
#guard failsWith (JsString.ofString "1.5") .nonIntegral -- Node: 1.5
-- JSON.parse("1.50e1")
#guard parses (JsString.ofString "1.50e1") (.num (.int 15))
-- JSON.parse("-0.0")
#guard parses (JsString.ofString "-0.0") (.num .negZero)
-- JSON.parse("1E400")
#guard failsWith (JsString.ofString "1E400") .unsafeNumber -- Node: null
-- JSON.parse("1e-400")
#guard failsWith (JsString.ofString "1e-400") .nonIntegral -- Node: 0
-- JSON.parse("0e99999999999")
#guard parses (JsString.ofString "0e99999999999") (.num (.int 0))
-- JSON.parse("25e-1")
#guard failsWith (JsString.ofString "25e-1") .nonIntegral -- Node: 2.5
-- a lossy number inside an array or an object fails the model too (Node: [1, 1.5], {"a": 9007199254740992})
#guard failsWith (JsString.ofString "[1, 1.5]") .nonIntegral
#guard failsWith (JsString.ofString "{\"a\": 9007199254740993}") .unsafeNumber
-- the first lossy number decides the failure
#guard failsWith (JsString.ofString "[1.5, 1e400]") .nonIntegral
-- JSON.parse("2500e-2")
#guard parses (JsString.ofString "2500e-2") (.num (.int 25))
-- JSON.parse("[1, 1.5, ]")
#guard throwsSyntax (JsString.ofString "[1, 1.5, ]")
-- JSON.parse("")
#guard throwsSyntax (JsString.ofString "")
-- JSON.parse(" ")
#guard throwsSyntax (JsString.ofString " ")
-- JSON.parse("01")
#guard throwsSyntax (JsString.ofString "01")
-- JSON.parse("1.")
#guard throwsSyntax (JsString.ofString "1.")
-- JSON.parse(".5")
#guard throwsSyntax (JsString.ofString ".5")
-- JSON.parse("+1")
#guard throwsSyntax (JsString.ofString "+1")
-- JSON.parse("[1,]")
#guard throwsSyntax (JsString.ofString "[1,]")
-- JSON.parse("{\"a\":1,}")
#guard throwsSyntax (JsString.ofString "{\"a\":1,}")
-- JSON.parse("{a:1}")
#guard throwsSyntax (JsString.ofString "{a:1}")
-- JSON.parse("'a'")
#guard throwsSyntax (JsString.ofString "'a'")
-- JSON.parse("\"\t\"")
#guard throwsSyntax (JsString.ofString "\"\t\"")
-- JSON.parse("nul")
#guard throwsSyntax (JsString.ofString "nul")
-- JSON.parse("true false")
#guard throwsSyntax (JsString.ofString "true false")
-- JSON.parse("[")
#guard throwsSyntax (JsString.ofString "[")
-- JSON.parse("\"abc")
#guard throwsSyntax (JsString.ofString "\"abc")
-- JSON.parse("1e")
#guard throwsSyntax (JsString.ofString "1e")
-- JSON.parse("-")
#guard throwsSyntax (JsString.ofString "-")
-- JSON.parse("\"\\x\"")
#guard throwsSyntax (JsString.ofString "\"\\x\"")
-- JSON.parse(" 1")
#guard throwsSyntax (JsString.ofString " 1")
-- JSON.parse("\"\\u12\"")
#guard throwsSyntax (JsString.ofString "\"\\u12\"")
-- JSON.parse("{\"a\" 1}")
#guard throwsSyntax (JsString.ofString "{\"a\" 1}")
-- JSON.parse("[1 2]")
#guard throwsSyntax (JsString.ofString "[1 2]")
-- JSON.parse("{\"__proto__\":1}")
#guard parses (JsString.ofString "{\"__proto__\":1}") (.obj [((JsString.ofString "__proto__"), (.num (.int 1)))])
-- JSON.parse("{\"4294967295\":1,\"4294967294\":2,\"01\":3,\"0\":4}")
#guard parses (JsString.ofString "{\"4294967295\":1,\"4294967294\":2,\"01\":3,\"0\":4}") (.obj [((JsString.ofString "0"), (.num (.int 4))), ((JsString.ofString "4294967294"), (.num (.int 2))), ((JsString.ofString "4294967295"), (.num (.int 1))), ((JsString.ofString "01"), (.num (.int 3)))])
-- JSON.parse("{}")
#guard parses (JsString.ofString "{}") (.obj [])
-- JSON.parse("[]")
#guard parses (JsString.ofString "[]") (.arr [])
-- JSON.parse(" [ [ ] , { } ] ")
#guard parses (JsString.ofString " [ [ ] , { } ] ") (.arr [(.arr []), (.obj [])])
-- JSON.parse("{\"x\":{\"y\":[null]}}")
#guard parses (JsString.ofString "{\"x\":{\"y\":[null]}}") (.obj [((JsString.ofString "x"), (.obj [((JsString.ofString "y"), (.arr [.null]))]))])
-- JSON.parse("\"\\uDBFF\\uDFFF\"")
#guard parses (JsString.ofString "\"\\uDBFF\\uDFFF\"") (.str (JsString.ofUnits #[56319, 57343]))
-- JSON.parse("truex")
#guard throwsSyntax (JsString.ofString "truex")
-- JSON.parse("[1e400, \"x\"")
#guard throwsSyntax (JsString.ofString "[1e400, \"x\"")

-- The cast `JSON.parse(s) as T`: a value that is a `T` decodes; one that is not is a model failure, never a made-up `T`.
private def castRun (d : Decoder α) (t : String) : Option (Except (JsFault Unit) α) := (parseAs d () (JsString.ofString t) : JsResult Unit α).run

#guard castRun (dArray dNum) "[1,2]" = some (.ok [.int 1, .int 2])
#guard castRun (dArray dNum) "[1,\"2\"]" = some (.error (.model .unsupported))
#guard castRun (dNullable dStr) "null" = some (.ok none)
#guard castRun (dNullable dStr) "\"a\"" = some (.ok (some (JsString.ofString "a")))
#guard castRun dBool "1" = some (.error (.model .unsupported))
#guard castRun dNil "null" = some (.ok ())
#guard castRun dNum "[" = some (.error (.thrown ()))
-- a record `{ x: number; y?: string }`: an extra key is dropped (the value is not exact), an absent optional field is
-- `none`, a missing required one or a `null` optional one is a model failure
#guard castRun (dObject fun fs => (dField fs "x" dNum).bind fun x => (dOptField fs "y" dStr).map fun y => (x, y))
  "{\"z\":true,\"x\":1}" = some (.ok (.int 1, none))
#guard castRun (dObject fun fs => (dField fs "x" dNum).bind fun x => (dOptField fs "y" dStr).map fun y => (x, y))
  "{\"y\":\"a\",\"x\":1}" = some (.ok (.int 1, some (JsString.ofString "a")))
#guard castRun (dObject fun fs => (dField fs "x" dNum).bind fun x => (dOptField fs "y" dStr).map fun y => (x, y))
  "{\"y\":\"a\"}" = some (.error (.model .unsupported))
#guard castRun (dObject fun fs => (dField fs "x" dNum).bind fun x => (dOptField fs "y" dStr).map fun y => (x, y))
  "{\"x\":1,\"y\":null}" = some (.error (.model .unsupported))
-- a variant `{ _tag: "A"; x: number }`: another tag, a tag of another kind or none is a model failure
#guard castRun (dObject fun fs => (dField fs "_tag" (dTag (.str (JsString.ofString "A")))).bind fun _ => dField fs "x" dNum)
  "{\"x\":1,\"_tag\":\"A\"}" = some (.ok (.int 1))
#guard castRun (dObject fun fs => (dField fs "_tag" (dTag (.str (JsString.ofString "A")))).bind fun _ => dField fs "x" dNum)
  "{\"_tag\":\"Q\",\"x\":1}" = some (.error (.model .unsupported))
#guard castRun (dObject fun fs => (dField fs "_tag" (dTag (.str (JsString.ofString "A")))).bind fun _ => dField fs "x" dNum)
  "{\"_tag\":true,\"x\":1}" = some (.error (.model .unsupported))
#guard castRun (dObject fun fs => (dField fs "_tag" (dTag (.str (JsString.ofString "A")))).bind fun _ => dField fs "x" dNum)
  "{\"x\":1}" = some (.error (.model .unsupported))
#guard castRun (dObject fun fs => dField fs "ok" (dTag (.bool true))) "{\"ok\":true}" = some (.ok ())
#guard castRun (dObject fun fs => dField fs "ok" (dTag (.bool true))) "{\"ok\":false}" = some (.error (.model .unsupported))
-- an absent optional `toString` is `Object.prototype.toString` in JavaScript (a function): not decoded
#guard castRun (dObject fun fs => dOptField fs "toString" dStr) "{}" = some (.error (.model .unsupported))
#guard castRun (dObject fun fs => dOptField fs "label" dStr) "{}" = some (.ok none)

end Json
end TsLean
