import Lean.Data.Json
import TsLean.Num
import TsLean.String
import TsLean.Map
/-!
The Lean side of `tsl-value/0` (EL-COMP-009): decode the canonical JSON
encoding into `TslValue` and encode it back. `TslValue` is the decoder's view
of a captured DRT value — numbers in the `JsNum` vocabulary (§2), strings in
one UTF-16-unit sequence (§3; `{utf16}` is only a wire form), records in declaration order, union variants
by tag, maps/sets as ordered lists (§4), shared references resolved inside a
`{shared}` envelope (§5). The JSON shapes are fixed by
`packages/tsir/src/value.ts`; the golden corpus in
`packages/tsir/test/value.golden.json` keeps both decoders aligned.

The codecs are fuel-bounded structural recursions (through `List`/`Array`
combinators), not proof objects: DRT consumes them at runtime, and their correctness is pinned
by the golden round-trip guards in `TsLean.Tests.Value`, not by totality
proofs.
-/
namespace TsLean

/-- The decoder's view of a captured value. A `frac` carries its value
(EL-COMP-006 §1). -/
inductive TslValue where
  | int (digits : Int)
  | negZero
  | frac (value : Fraction)
  | nan
  | posInf
  | negInf
  | bool (value : Bool)
  | undef
  /-- `null`: `{"null": true}`. It is not `undef` (T-P6-56, T-P6-632). -/
  | null
  /-- A `Date` by its time value in ms, `none` for the invalid one (T-P6-632): `{"date": "<digits>"}`, `{"date": "NaN"}`. -/
  | date (time : Option Int)
  | str (value : JsString)
  | arr (items : List TslValue)
  | recV (fields : List (String × TslValue))
  /-- A plain object with a key that no Lean `String` holds (a lone surrogate): `{"rec": …}` too, each such name in its
  `{utf16}` form. `ofOwnEntries` alone makes one, so a value has one encoding (T-P6-430). -/
  | dictV (entries : List (JsString × TslValue))
  | mapV (entries : List (JsKey × TslValue))
  | setV (values : List JsKey)
  | variant (tag : String) (value : TslValue)
  | ref (slot : Nat)
  deriving Repr

/-- The default captured value is `undef` (JS `undefined`); generated
`Thrown_*` exception types derive `Inhabited` through it. -/
instance : Inhabited TslValue := ⟨.undef⟩

namespace TslValue

/-- Decode UTF-16 units into a Lean `String` by pairing surrogate units into
code points; lone surrogates become their own unit value (ECMA-262 §6.1.4). -/
def unitsToString (units : Array UInt16) : String :=
  let rec go (i : Nat) (acc : String) : String :=
    if i >= units.size then acc
    else
      let u := units[i]!
      if u ≥ 0xD800 ∧ u ≤ 0xDBFF ∧ i + 1 < units.size then
        let v := units[i + 1]!
        if v ≥ 0xDC00 ∧ v ≤ 0xDFFF then
          let cp := 0x10000 + ((u.toNat - 0xD800) * 0x400) + (v.toNat - 0xDC00)
          go (i + 2) (acc.push (Char.ofNat cp))
        else
          go (i + 1) (acc.push (Char.ofNat u.toNat))
      else
        go (i + 1) (acc.push (Char.ofNat u.toNat))
  go 0 ""

/-- `JsKey` → tagged value. A map or set keeps 0 for -0 (`JsKey.canonical`). -/
def keyToValue (k : JsKey) : TslValue :=
  match k with
  | .num (.int i) => .int i
  | .num .negZero => .negZero
  | .num .nan => .nan
  | .num .posInf => .posInf
  | .num .negInf => .negInf
  | .num (.frac v) => .frac v
  | .str s => .str s
  | .bool b => .bool b

/-- A string whose units spell exactly one of the IEEE sentinels shares its
bare JSON form with that sentinel (spec 009 §1): canonically `{utf16}`,
never the plain string, so no decoder reads it as a number (T-BUG-03,
T-P4-12). -/
def isSentinelSpelling (s : String) : Bool :=
  s = "NaN" || s = "+Inf" || s = "-Inf"

/-- The `{utf16}` wire form of a string: its UTF-16 units (§3). -/
def utf16Json (s : JsString) : Lean.Json :=
  Lean.Json.mkObj [("utf16",
    .arr (s.units.map (fun u => .num (Lean.JsonNumber.fromInt (u.toNat : Int)))))]

/-- The exact value of a fraction as a decimal, `36e-1`: `m / 2 ^ k` is `m * 5 ^ k / 10 ^ k`. JavaScript's `Number` reads it as the same double. -/
def fractionText (f : Fraction) : String :=
  let k := f.scale + 1
  s!"{if f.negative then "-" else ""}{(2 * f.half + 1) * 5 ^ k}e-{k}"

/-- Encode to the canonical JSON shape (§1–§5).

A `frac` emits its exact value as a decimal, `{"frac":"36e-1"}`; a `.str` whose units contain lone surrogates, or that spells
exactly one of the IEEE sentinels ("NaN", "+Inf", "-Inf"), falls back to the
`{utf16}` form — a lone surrogate cannot travel as a JSON string (§3), and a
sentinel-spelled string must not share its JSON with the number sentinel.
`fuel` bounds the nesting depth; `toJson` starts it generously. -/
def toJsonWith : Nat → TslValue → Lean.Json
  | 0, _ => Lean.Json.null
  | fuel + 1, v =>
    match v with
    | .int digits => Lean.Json.mkObj [("int", .str (toString digits))]
    | .negZero => Lean.Json.mkObj [("negZero", .bool true)]
    | .frac v => Lean.Json.mkObj [("frac", .str (fractionText v))]
    | .nan => .str "NaN"
    | .posInf => .str "+Inf"
    | .negInf => .str "-Inf"
    | .bool b => .bool b
    | .undef => Lean.Json.mkObj [("undef", .bool true)]
    | .null => Lean.Json.mkObj [("null", .bool true)]
    | .date time => Lean.Json.mkObj [("date", .str ((time.map toString).getD "NaN"))]
    | .str s =>
        match JsString.toString? s with
        | some plain =>
            if isSentinelSpelling plain then utf16Json s else .str plain
        | none => utf16Json s
    | .arr items => Lean.Json.mkObj [("arr", .arr ((items.map (fun x => toJsonWith fuel x)).toArray))]
    | .recV fields =>
        Lean.Json.mkObj [("rec",
          .arr ((fields.map (fun p => .arr #[.str p.1, toJsonWith fuel p.2])).toArray))]
    | .dictV entries =>
        Lean.Json.mkObj [("rec",
          .arr ((entries.map (fun p => .arr #[((JsString.toString? p.1).map Lean.Json.str).getD (utf16Json p.1), toJsonWith fuel p.2])).toArray))]
    | .mapV entries =>
        Lean.Json.mkObj [("map",
          .arr ((entries.map (fun p => .arr #[toJsonWith fuel (keyToValue p.1), toJsonWith fuel p.2])).toArray))]
    | .setV values =>
        Lean.Json.mkObj [("set", .arr ((values.map (fun k => toJsonWith fuel (keyToValue k))).toArray))]
    | .variant tag inner => Lean.Json.mkObj [("variant", .arr #[.str tag, toJsonWith fuel inner])]
    | .ref n => Lean.Json.mkObj [("ref", .num (Lean.JsonNumber.fromInt n))]

/-- Canonical encoder (fuel 10000 ≫ any realistic capture depth). -/
def toJson (v : TslValue) : Lean.Json := toJsonWith 10000 v

/-- `JsKey` from a decoded key value (§4: map/set keys are primitives). A
`negZero` key is 0, as `Map` and `Set` keep it. -/
def keyFromValue (v : TslValue) : Option JsKey :=
  match v with
  | .int i => some (.num (.int i))
  | .negZero => some (.num (.int 0))
  | .frac v => some (.num (.frac v))
  | .nan => some (.num .nan)
  | .posInf => some (.num .posInf)
  | .negInf => some (.num .negInf)
  | .bool b => some (.bool b)
  | .str s => some (.str s)
  | _ => none

/-- The plain object with these own entries: a record, unless a name is no Lean `String` (T-P6-430). -/
def ofOwnEntries (entries : List (JsString × TslValue)) : TslValue :=
  match entries.mapM (fun p => p.1.toString?.map (·, p.2)) with
  | some fields => .recV fields
  | none => .dictV entries

/-- Reference-environment lookup: slot `n` names the `n`-th resolved slot. -/
private def deref (env : List TslValue) (n : Nat) : Option TslValue :=
  match env, n with
  | [], _ => none
  | v :: _, 0 => some v
  | _ :: rest, n + 1 => deref rest n

/-- Replace `.ref` pointers inside a parsed value with their slot values.
A forward or out-of-range reference fails the whole decode (§5). -/
private partial def resolveIn (env : List TslValue) (v : TslValue) : Option TslValue :=
  match v with
  | .ref n => deref env n
  | .arr items => do
      let items ← items.mapM (resolveIn env)
      some (.arr items)
  | .recV fields => do
      let fields ← fields.mapM (fun p => do
        let x ← resolveIn env p.2
        some (p.1, x))
      some (.recV fields)
  | .dictV entries => do
      let entries ← entries.mapM (fun p => do
        let x ← resolveIn env p.2
        some (p.1, x))
      some (.dictV entries)
  | .mapV entries => do
      let entries ← entries.mapM (fun p => do
        let k ← keyFromValue (← resolveIn env (keyToValue p.1))
        let x ← resolveIn env p.2
        some (k, x))
      some (.mapV entries)
  | .setV values => do
      let values ← values.mapM (fun k => do
        keyFromValue (← resolveIn env (keyToValue k)))
      some (.setV values)
  | .variant tag inner => do
      let x ← resolveIn env inner
      some (.variant tag x)
  | other => some other

/-- One JSON number → `UInt16`, exact via the mantissa/exponent pair. -/
private def jsonToUInt16 (j : Lean.Json) : Option UInt16 :=
  match j with
  | .num n =>
      if n.exponent == 0 ∧ 0 ≤ n.mantissa ∧ n.mantissa ≤ 65535 then
        some n.mantissa.toNat.toUInt16
      else
        none
  | _ => none

/-- An integer from its canonical digits only (spec 009 §6): `-?(0|[1-9][0-9]*)`, never `-0`. -/
private def canonicalInt (payload : Lean.Json) : Option Int := do
  let digits ← payload.getStr?.toOption
  let negative := digits.startsWith "-"
  let body := if negative then (digits.drop 1).toString else digits
  -- `String.all` is pattern-based on this toolchain (ForwardPattern typeclass), so the digit check goes through a plain fold.
  let allDigits := body.foldl (fun acc c => acc && c.isDigit) true
  let noLeadingZero := body.length == 1 || !body.startsWith "0"
  if body.isEmpty || !allDigits || !noLeadingZero || (negative && body == "0") then none else
    let magnitude := body.foldl (fun acc c => acc * 10 + (c.toNat - '0'.toNat)) 0
    some (if negative then -(magnitude : Int) else (magnitude : Int))

/-- The fraction that a JavaScript number text names (ECMA-262 §Number::toString: `0.1`, `-1.5e-7`); `none` for any other text, and where the double
is an integer. -/
def fractionOfText (text : String) : Option Fraction := do
  let negative := text.startsWith "-"
  let body := (if negative then (text.drop 1).toString else text).toList
  let mantissa := body.takeWhile (· != 'e')
  let digits := mantissa.filter (· != '.')
  if digits.isEmpty || !digits.all Char.isDigit || (mantissa.filter (· == '.')).length > 1 then none
  let decimals := ((mantissa.dropWhile (· != '.')).drop 1).length
  let power : Int ← match body.dropWhile (· != 'e') with
    | [] => some 0
    | _ :: rest =>
      let below := rest.head? == some '-'
      let own := if below || rest.head? == some '+' then rest.drop 1 else rest
      if own.isEmpty || !own.all Char.isDigit then none
      else some ((if below then (-1 : Int) else 1) * (own.foldl (fun acc c => acc * 10 + (c.toNat - '0'.toNat)) 0 : Nat))
  let whole := digits.foldl (fun acc c => acc * 10 + (c.toNat - '0'.toNat)) 0
  let down := (decimals : Int) - power
  if down ≤ 0 || down > 2000 then none
  match JsNum.ofRatio negative whole (10 ^ down.toNat) with
  | .frac f => some f
  | _ => none

/-- The name in a `{rec}` row: a JSON string, or `{utf16}` for one with a lone surrogate (§4). -/
private def rowName (decode : Lean.Json → Option TslValue) (j : Lean.Json) : Option JsString :=
  match j with
  | .str name => some (JsString.ofString name)
  | j => match j.getObjVal? "utf16", decode j with
    | .ok _, some (.str name) => some name
    | _, _ => none

-- The tagged-object decoder: `payload` must match the row selected by `tag`
-- (§1). `decode` is the recursive value decoder, already parameterised by the
-- `{shared}` environment.
def decodeTagged (decode : List TslValue → Lean.Json → Option TslValue)
    (env : List TslValue) (tag : String) (payload : Lean.Json) : Option TslValue :=
  match tag with
  | "int" => (canonicalInt payload).map .int
  | "negZero" => if payload == .bool true then some .negZero else none
  | "frac" => do
      let text ← payload.getStr?.toOption
      (fractionOfText text).map .frac
  | "undef" => if payload == .bool true then some .undef else none
  | "null" => if payload == .bool true then some .null else none
  | "date" =>
      -- The invalid date, or the digits of a time value: at most 8.64e15 in magnitude (ECMA-262 §21.4.1.1).
      if payload == .str "NaN" then some (.date none) else do
        let time ← canonicalInt payload
        if time.natAbs ≤ 8640000000000000 then some (.date (some time)) else none
  | "utf16" => do
      let arr ← payload.getArr?.toOption
      let units ← arr.toList.mapM jsonToUInt16
      some (.str (JsString.ofUnits units.toArray))
  | "arr" => do
      let arr ← payload.getArr?.toOption
      let items ← arr.toList.mapM (decode env)
      some (.arr items)
  | "rec" => do
      let arr ← payload.getArr?.toOption
      let fields ← arr.toList.mapM (fun pair => do
        let cells ← pair.getArr?.toOption
        if cells.size != 2 then none else
          let k ← rowName (decode env) cells[0]!
          let v ← decode env cells[1]!
          some (k, v))
      some (ofOwnEntries fields)
  | "map" => do
      let arr ← payload.getArr?.toOption
      let entries ← arr.toList.mapM (fun pair => do
        let cells ← pair.getArr?.toOption
        if cells.size != 2 then none else
          let kv ← decode env cells[0]!
          let k ← keyFromValue (← resolveIn env kv)
          let v ← decode env cells[1]!
          some (k, v))
      some (.mapV entries)
  | "set" => do
      let arr ← payload.getArr?.toOption
      let values ← arr.toList.mapM (fun jk => do
        let kv ← decode env jk
        keyFromValue (← resolveIn env kv))
      some (.setV values)
  | "variant" => do
      let arr ← payload.getArr?.toOption
      if arr.size != 2 then none else
        let tag ← arr[0]!.getStr?.toOption
        let v ← decode env arr[1]!
        some (.variant tag v)
  | "ref" => do
      let n ← payload.getNum?.toOption
      if n.exponent == 0 ∧ 0 ≤ n.mantissa then some (.ref n.mantissa.toNat) else none
  | _ => none

/-- Whether a `{shared}` envelope occurs anywhere inside `j` (envelopes do not
nest: spec 009 §5/§6). -/
partial def hasSharedTag : Lean.Json → Bool
  | .obj t =>
    let kvs := t.toList
    (kvs.length == 1 && kvs.head!.1 == "shared") || kvs.any (fun p => hasSharedTag p.2)
  | .arr a => a.any hasSharedTag
  | _ => false

/-- Resolve the `{shared}` slots left to right — a slot may reference earlier
slots only; a forward or out-of-range ref fails the decode (§5) — then the
root. -/
def decodeSlotsLoop (fuel : Nat) (decode : List TslValue → Lean.Json → Option TslValue)
    (env : List TslValue) (slots : List Lean.Json) (root : Lean.Json) : Option TslValue :=
  match fuel, slots with
  | 0, _ => none
  | _ + 1, [] => do
    let rv ← decode env root
    resolveIn env rv
  | _ + 1, j :: rest => do
    let v ← decode env j
    let rv ← resolveIn env v
    decodeSlotsLoop fuel decode (env ++ [rv]) rest root

/-- The value decoder: JSON strings carry the IEEE sentinels or plain
strings; booleans are values; `null`, bare JSON numbers and bare JSON arrays
are not modeled values (§1); an object must hold exactly one tag key. -/
def decodeJson (decode : List TslValue → Lean.Json → Option TslValue)
    (fuel : Nat) (env : List TslValue) (j : Lean.Json) : Option TslValue :=
  match j with
  | .null => none
  | .bool b => some (.bool b)
  | .str s =>
    match s with
    | "NaN" => some .nan
    | "+Inf" => some .posInf
    | "-Inf" => some .negInf
    | _ => some (.str (JsString.ofString s))
  | .num _ => none
  | .arr _ => none
  | .obj tree =>
    let taggedPairs := tree.toList
    if taggedPairs.length != 1 then none else
      let (tag, payload) := taggedPairs.head!
      match tag with
      | "shared" => do
        -- Exactly `{slots, root}`, and no envelope inside (§6).
        let keys := (match payload with | .obj t => t.toList.map (fun (p : String × Lean.Json) => p.1) | _ => [])
        if keys.length != 2 || !keys.contains "slots" || !keys.contains "root" then none else
        let slotsJson ← (payload.getObjVal? "slots").toOption
        let slotsArr ← slotsJson.getArr?.toOption
        let root := (payload.getObjVal? "root").toOption.getD Lean.Json.null
        if hasSharedTag slotsJson || hasSharedTag root then none else
        decodeSlotsLoop fuel decode env slotsArr.toList root
      | other => decodeTagged decode env other payload

/-- The recursive decoder; `fuel` bounds the nesting depth. -/
def fromJsonWith : Nat → List TslValue → Lean.Json → Option TslValue
  | 0, _, _ => none
  | fuel + 1, env, j => decodeJson (fun env' j' => fromJsonWith fuel env' j') fuel env j

/-- Decode a canonical `tsl-value/0` JSON string. Top-level values decode
without a reference environment; only `{shared}` envelopes resolve refs.
The fuel bound (10000) exceeds any realistic capture depth. -/
def fromJsonString (s : String) : Option TslValue := do
  let json ← (Lean.Json.parse s).toOption
  fromJsonWith 10000 [] json

end TslValue

end TsLean

/-!
## `TsLean.Unknown`: a JavaScript value typed `unknown` (T-P0-45, H-14)

The carrier of the one `unknown` construct (ADR-EL-001 boundary): a value the program only INSPECTS (`typeof`,
`Array.isArray`, `=== null` / `=== undefined`, `Object.hasOwn` / `keys` / `values`, an element or property read after
narrowing, `includes`). Unlike `TslValue` (the DRT wire view, which has no `null` and keeps records in declaration
order), it models an arbitrary JavaScript value:

* `null` and `undefined` are distinct (`undef`), numbers are `JsNum` and strings `JsString` (UTF-16 units);
* `arr` is an Array exotic object (ECMA-262 §10.4.2; `Array.isArray` is true of it and of nothing else here);
* `obj` is an ordinary object whose prototype is `Object.prototype` (a literal, a `JSON.parse` result), given by its own
  enumerable string-keyed data properties in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1: integer-like keys first,
  ascending, then insertion order). JavaScript keys are unique: `Unknown.WellFormed` states it as a predicate; it is not
  baked into the type, and a lemma that picks the first match of a key needs it;
* `other tag` is every other value, by its `typeof` tag (`object`: a `Date`, a `Map`, a class instance, …; `function`,
  `symbol`, `bigint`), so `typeof` is total over the sum. Its identity, prototype and contents are not modelled: every
  use of an `other` value beyond its `typeof` is a model failure or refused.

The carrier has no object identity, so nothing here decides by identity: `sameValueZero` of two objects is `none` (a
model failure where `includes` needs it), never a structural comparison (R-Identity, EL-COMP-007 §5).
-/

namespace TsLean

/-- The `typeof` tag of a value the carrier does not look into (`Unknown.other`). -/
inductive UnknownTag where
  | object
  | function
  | symbol
  | bigint
  deriving Repr, DecidableEq, Inhabited

/-- A JavaScript value typed `unknown` (see the section header). The derived `BEq` is equality of the carrier's
structure (tests compare a result with Node's); it is no JavaScript comparison: the translator never emits it for `===`
or `includes`, which go through `sameValueZero`. -/
inductive Unknown where
  | null
  | undef
  | bool (value : Bool)
  | num (value : JsNum)
  | str (value : JsString)
  | arr (items : List Unknown)
  | obj (fields : List (JsString × Unknown))
  | other (tag : UnknownTag)
  deriving Repr, BEq, Inhabited

/-- The result of `typeof` (ECMA-262 §13.5.3, Table 41), as a closed set. -/
inductive JsTypeof where
  | undefined
  | object
  | boolean
  | number
  | string
  | function
  | symbol
  | bigint
  deriving Repr, DecidableEq, Inhabited

namespace JsTypeof

/-- The string `typeof` returns. -/
def name : JsTypeof → JsString
  | .undefined => JsString.ofString "undefined"
  | .object => JsString.ofString "object"
  | .boolean => JsString.ofString "boolean"
  | .number => JsString.ofString "number"
  | .string => JsString.ofString "string"
  | .function => JsString.ofString "function"
  | .symbol => JsString.ofString "symbol"
  | .bigint => JsString.ofString "bigint"

end JsTypeof

namespace Unknown

/-- JavaScript keys are unique: every `obj` holds each key once, at every depth (the invariant of an ordinary object's
own properties, ECMA-262 §10.1.11). Lemmas that pick the first match of a key take it as a premise. -/
inductive WellFormed : Unknown → Prop
  | null : WellFormed .null
  | undef : WellFormed .undef
  | bool (b : Bool) : WellFormed (.bool b)
  | num (n : JsNum) : WellFormed (.num n)
  | str (s : JsString) : WellFormed (.str s)
  | arr (items : List Unknown) : (∀ v ∈ items, WellFormed v) → WellFormed (.arr items)
  | obj (fields : List (JsString × Unknown)) : (fields.map (·.1)).Nodup → (∀ p ∈ fields, WellFormed p.2) → WellFormed (.obj fields)
  | other (t : UnknownTag) : WellFormed (.other t)

/-- The `typeof` tag of `v` (ECMA-262 §13.5.3): `object` for `null`, an array, an ordinary object and an `other` object. -/
def typeTag : Unknown → JsTypeof
  | .null => .object
  | .undef => .undefined
  | .bool _ => .boolean
  | .num _ => .number
  | .str _ => .string
  | .arr _ => .object
  | .obj _ => .object
  | .other .object => .object
  | .other .function => .function
  | .other .symbol => .symbol
  | .other .bigint => .bigint

/-- `typeof v`, the string. -/
def typeOf (v : Unknown) : JsString := v.typeTag.name

/-- `Array.isArray(v)` (ECMA-262 §7.2.2). -/
def isArray : Unknown → Bool
  | .arr _ => true
  | _ => false

/-- `v === null`. -/
def isNull : Unknown → Bool
  | .null => true
  | _ => false

/-- `v === undefined`. -/
def isUndef : Unknown → Bool
  | .undef => true
  | _ => false

/-- The string a value narrowed by `typeof v === "string"` holds (`none` on any other constructor). -/
def asStr : Unknown → Option JsString
  | .str s => some s
  | _ => none

/-- The number a value narrowed by `typeof v === "number"` holds. -/
def asNum : Unknown → Option JsNum
  | .num n => some n
  | _ => none

/-- The boolean a value narrowed by `typeof v === "boolean"` holds. -/
def asBool : Unknown → Option Bool
  | .bool b => some b
  | _ => none

/-- The elements of a value narrowed by `Array.isArray(v)`. -/
def asArr : Unknown → Option (List Unknown)
  | .arr xs => some xs
  | _ => none

/-- The own entries of a value narrowed to a plain object (T-P6-74: a user predicate `v is Record<string, unknown>`, such as
`typeof v === "object" && v !== null && !Array.isArray(v)`, read where a `Record<string, unknown>` is taken), as the
string-keyed carrier `JsMap Unknown`: the `obj` fields, in their own order ([[OwnPropertyKeys]], the order the codec
keeps), each name a string key. `none` on any other constructor, an `other` object (a `Date`, a class instance) included:
its own keys are not in the carrier, so its read is a model failure, never a wrong value. -/
def asObj : Unknown → Option (JsMap Unknown)
  | .obj fs => some ⟨fs.map (fun p => (JsKey.str p.1, p.2))⟩
  | _ => none

/-- A plain object read back: the carrier `TsLean.Unknown.obj (JsMap.ownEntries m)` of a string-keyed `m` (the widening
of `Record<string, unknown>` to `unknown`, `convert.ts#intoUnknown`) narrows to `m` again. -/
theorem asObj_obj_ownEntries (m : JsMap Unknown) (h : ∀ p ∈ m.entries, ∃ s, p.1 = JsKey.str s) :
    asObj (.obj (JsMap.ownEntries m)) = some m := by
  cases m with
  | mk es =>
    simp only [asObj, JsMap.ownEntries, Option.some.injEq, JsMap.mk.injEq]
    induction es with
    | nil => rfl
    | cons e es ih =>
      obtain ⟨s, hs⟩ := h e (by simp)
      obtain ⟨k, v⟩ := e
      simp only at hs
      subst hs
      simp only [List.filterMap_cons, List.map_cons, List.cons.injEq, true_and]
      exact ih (fun p hp => h p (by simp [hp]))

/-- The value a read narrowed by `v === null` holds (the unit of `null`): `none` on any other constructor. -/
def asNull : Unknown → Option Unit
  | .null => some ()
  | _ => none

/-- The value a read narrowed by `v === undefined` holds (the unit of `undefined`): `none` on any other constructor. -/
def asUndef : Unknown → Option Unit
  | .undef => some ()
  | _ => none

/-- The canonical numeric string of an array index (`"0"`, `"12"`: ECMA-262 §7.1.21 CanonicalNumericIndexString). -/
def indexKey (i : Nat) : JsString := JsString.ofString (toString i)

/-- The own enumerable string-keyed properties of an object (ECMA-262 §7.3.23 EnumerableOwnProperties): an ordinary
object's fields, an array's elements at their index keys (its `length` is own but not enumerable). An `other` object's
properties are not modelled and a primitive has none the checker lets the program ask for: a model failure. -/
def ownFields : Unknown → JsResult ε (List (JsString × Unknown))
  | .obj fields => pure fields
  | .arr items => pure ((List.range items.length).zip items |>.map (fun p => (indexKey p.1, p.2)))
  | _ => failModel .unsupported

/-- `Object.keys(v)` (ECMA-262 §20.1.2.18) of an object: its own keys, in [[OwnPropertyKeys]] order. -/
def keys (v : Unknown) : JsResult ε (List JsString) := do
  let fields ← ownFields v
  pure (fields.map (·.1))

/-- `Object.values(v)` (ECMA-262 §20.1.2.23) of an object: its own values, in [[OwnPropertyKeys]] order. -/
def values (v : Unknown) : JsResult ε (List Unknown) := do
  let fields ← ownFields v
  pure (fields.map (·.2))

/-- `Object.hasOwn(v, k)` (ECMA-262 §20.1.2.13) of an object: an own enumerable key, or an array's `length`. -/
def hasOwn (v : Unknown) (k : JsString) : JsResult ε Bool := do
  let fields ← ownFields v
  pure (fields.any (fun p => decide (p.1 = k)) || (isArray v && decide (k = JsString.ofString "length")))

/-- `v[k]` of an object at a key: the own value. A key the object does not own would be looked up on
`Object.prototype` (`v["toString"]` is a function): a model failure, never `undefined`. -/
def getProp (v : Unknown) (k : JsString) : JsResult ε Unknown := do
  let fields ← ownFields v
  match fields.find? (fun p => decide (p.1 = k)) with
  | some p => pure p.2
  | none => failModel .unsupported

/-- The own properties of `Object.prototype` (ECMA-262 §20.1.3, with the Annex B members §B.2.2): what `k in v` finds
on every ordinary object besides its own keys. -/
def objectPrototypeKeys : List String :=
  ["constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
   "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"]

/-- `k in v` (ECMA-262 §13.10.1, HasProperty) of an ordinary object: an own key, or a property of `Object.prototype`.
`none` where the carrier cannot answer (an array, whose prototype chain holds every `Array.prototype` member; an `other`
object; a primitive, where `in` throws a `TypeError`). -/
def hasProperty (v : Unknown) (k : JsString) : Option Bool :=
  match v with
  | .obj fields => some (fields.any (fun p => decide (p.1 = k)) || objectPrototypeKeys.any (fun s => decide (JsString.ofString s = k)))
  | _ => none

/-- SameValueZero (ECMA-262 §7.2.11) of two values: `some b` where the carrier decides it, `none` where it needs what
the carrier erases (the identity of two objects of one kind, two `symbol`s or two `bigint`s), or for two fractions, which
the model does not compare. Values of different kinds are never equal, and two objects of different kinds are two objects. -/
def sameValueZero : Unknown → Unknown → Option Bool
  | .null, .null => some true
  | .undef, .undef => some true
  | .bool a, .bool b => some (a == b)
  | .num .nan, .num .nan => some true
  | .num .negZero, .num (.int i) | .num (.int i), .num .negZero => some (decide (i = 0))
  | .num (.frac _), .num (.frac _) => none
  | .num a, .num b => some (decide (a = b))
  | .str a, .str b => some (decide (a = b))
  | .arr _, .arr _ => none
  | .obj _, .obj _ => none
  | .other a, .other b => if a = b then none else some false
  | _, _ => some false

/-- `xs.includes(v)` (ECMA-262 §23.1.3.16) over a list of `unknown` values: `true` when some element is decided
SameValueZero-equal, `false` when every element is decided unequal, otherwise a model failure (an undecided pair
remains, and no decided match settles the answer). -/
def includes (xs : List Unknown) (v : Unknown) : JsResult ε Bool :=
  let answers := xs.map (fun x => sameValueZero x v)
  if answers.any (· == some true) then pure true
  else if answers.any (· == none) then failModel .unsupported
  else pure false

@[simp] theorem isArray_arr (xs : List Unknown) : isArray (.arr xs) = true := rfl
@[simp] theorem isArray_obj (fs : List (JsString × Unknown)) : isArray (.obj fs) = false := rfl
@[simp] theorem isArray_null : isArray .null = false := rfl
@[simp] theorem isArray_undef : isArray .undef = false := rfl
@[simp] theorem isArray_bool (b : Bool) : isArray (.bool b) = false := rfl
@[simp] theorem isArray_num (n : JsNum) : isArray (.num n) = false := rfl
@[simp] theorem isArray_str (s : JsString) : isArray (.str s) = false := rfl
@[simp] theorem isArray_other (t : UnknownTag) : isArray (.other t) = false := rfl
@[simp] theorem isNull_null : isNull .null = true := rfl
@[simp] theorem isUndef_undef : isUndef .undef = true := rfl

theorem isArray_eq_true {v : Unknown} : isArray v = true ↔ ∃ xs, v = .arr xs := by
  cases v <;> simp [isArray]

theorem isNull_eq_true {v : Unknown} : isNull v = true ↔ v = .null := by
  cases v <;> simp [isNull]

theorem isUndef_eq_true {v : Unknown} : isUndef v = true ↔ v = .undef := by
  cases v <;> simp [isUndef]

@[simp] theorem asStr_str (s : JsString) : asStr (.str s) = some s := rfl
@[simp] theorem asNum_num (n : JsNum) : asNum (.num n) = some n := rfl
@[simp] theorem asBool_bool (b : Bool) : asBool (.bool b) = some b := rfl
@[simp] theorem asArr_arr (xs : List Unknown) : asArr (.arr xs) = some xs := rfl

/-- `Array.isArray` narrows exactly: the array extractor succeeds iff the test holds. -/
theorem asArr_isSome {v : Unknown} : (asArr v).isSome = isArray v := by
  cases v <;> rfl

/-- `typeof v === "string"` narrows exactly: the string extractor succeeds iff the tag is `string`. -/
theorem asStr_isSome {v : Unknown} : (asStr v).isSome = decide (typeTag v = .string) := by
  cases v with
  | other t => cases t <;> rfl
  | _ => rfl

/-- `typeof v === "number"` narrows exactly: the number extractor succeeds iff the tag is `number`. -/
theorem asNum_isSome {v : Unknown} : (asNum v).isSome = decide (typeTag v = .number) := by
  cases v with
  | other t => cases t <;> rfl
  | _ => rfl

/-- `typeof v === "boolean"` narrows exactly: the boolean extractor succeeds iff the tag is `boolean`. -/
theorem asBool_isSome {v : Unknown} : (asBool v).isSome = decide (typeTag v = .boolean) := by
  cases v with
  | other t => cases t <;> rfl
  | _ => rfl

/-- `v === null` narrows exactly: the `null` extractor succeeds iff the test holds. -/
theorem asNull_isSome {v : Unknown} : (asNull v).isSome = isNull v := by
  cases v <;> rfl

/-- `v === undefined` narrows exactly: the `undefined` extractor succeeds iff the test holds. -/
theorem asUndef_isSome {v : Unknown} : (asUndef v).isSome = isUndef v := by
  cases v <;> rfl

@[simp] theorem typeTag_null : typeTag .null = .object := rfl
@[simp] theorem typeTag_undef : typeTag .undef = .undefined := rfl
@[simp] theorem typeTag_bool (b : Bool) : typeTag (.bool b) = .boolean := rfl
@[simp] theorem typeTag_num (n : JsNum) : typeTag (.num n) = .number := rfl
@[simp] theorem typeTag_str (s : JsString) : typeTag (.str s) = .string := rfl
@[simp] theorem typeTag_arr (xs : List Unknown) : typeTag (.arr xs) = .object := rfl
@[simp] theorem typeTag_obj (fs : List (JsString × Unknown)) : typeTag (.obj fs) = .object := rfl

/-- `typeof v === "object"` holds exactly of `null`, an array, an ordinary object and an `other` object. -/
theorem typeTag_eq_object {v : Unknown} :
    typeTag v = .object ↔ (v = .null ∨ (∃ xs, v = .arr xs) ∨ (∃ fs, v = .obj fs) ∨ v = .other .object) := by
  cases v with
  | other t => cases t <;> simp [typeTag]
  | _ => simp [typeTag]

/-- `typeof v === "string"` holds exactly of a string. -/
theorem typeTag_eq_string {v : Unknown} : typeTag v = .string ↔ ∃ s, v = .str s := by
  cases v with
  | other t => cases t <;> simp [typeTag]
  | _ => simp [typeTag]

@[simp] theorem keys_obj (fs : List (JsString × Unknown)) :
    (keys (.obj fs) : JsResult ε (List JsString)) = pure (fs.map (·.1)) := rfl
@[simp] theorem values_obj (fs : List (JsString × Unknown)) :
    (values (.obj fs) : JsResult ε (List Unknown)) = pure (fs.map (·.2)) := rfl
@[simp] theorem hasOwn_obj (fs : List (JsString × Unknown)) (k : JsString) :
    (hasOwn (.obj fs) k : JsResult ε Bool) = pure (fs.any (fun p => decide (p.1 = k))) := by
  simp [hasOwn, ownFields, isArray]

/-- `Object.keys` of an array lists its index keys, as many as it has elements. -/
theorem keys_arr_length (xs : List Unknown) :
    (keys (.arr xs) : JsResult ε (List JsString)) = pure ((List.range xs.length).zip xs |>.map (fun p => indexKey p.1)) := by
  simp [keys, ownFields, List.map_map]; rfl

/-- `Object.values` of an array is its elements. -/
theorem values_arr (xs : List Unknown) : (values (.arr xs) : JsResult ε (List Unknown)) = pure xs := by
  have h : ((List.range xs.length).zip xs).map Prod.snd = xs := List.map_snd_zip (by simp)
  simp only [values, ownFields, bind_pure_comp, map_pure, List.map_map]
  exact congrArg pure (by simpa [Function.comp_def] using h)

end Unknown

end TsLean

namespace TsLean

/-- A JavaScript error object built by `new Error(message)` or one of the six
NativeError constructors `EvalError`, `RangeError`, `ReferenceError`,
`SyntaxError`, `TypeError`, `URIError` (ECMA-262 §20.5.1.1, §20.5.6.1;
T-P6-17). The model keeps what a reader observes through `e.name` and
`e.message`: `name` is the constructor's (inherited from its prototype,
§20.5.3.3, §20.5.6.3.2) and `message` the string argument, or `""` when there
is none (the prototype's `message`, §20.5.3.2). One structure serves the whole
family, so a function that throws a `TypeError` and an `Error` has one thrown
type. The prototype chain is not modelled (`instanceof` has no counterpart
here), and neither are `stack` and `cause`. -/
structure JsError where
  name : JsString
  message : JsString
  deriving Repr, DecidableEq

namespace JsError

/-- The error's `tsl-value/0` view, a record of `name` then `message`: the
value a thrown error travels as under the opaque error carrier `TslValue`. -/
def toValue (error : JsError) : TslValue :=
  .recV [("name", .str error.name), ("message", .str error.message)]

/-- `new C(message)` for the error constructor named `name`, with a string
message: ToString of a string is the string, so it runs no user code and never
throws (ECMA-262 §20.5.1.1 step 3). -/
def construct (name message : JsString) : TslValue :=
  toValue { name := name, message := message }

/-- `new C()` for the error constructor named `name`: no own `message`, so a
read of it is the prototype's empty string (ECMA-262 §20.5.3.2). -/
def constructEmpty (name : JsString) : TslValue :=
  construct name (JsString.ofString "")

theorem construct_eq (name message : JsString) :
    construct name message = .recV [("name", .str name), ("message", .str message)] := rfl

theorem constructEmpty_eq (name : JsString) :
    constructEmpty name = construct name (JsString.ofString "") := rfl

end JsError

end TsLean
