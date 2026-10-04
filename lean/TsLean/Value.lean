import Lean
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

/-- The decoder's view of a captured value. `frac` carries no magnitude
(EL-COMP-006 §1) — the comparator, not the encoder, decides what a `frac`
on each side means (§2). -/
inductive TslValue where
  | int (digits : Int)
  | negZero
  | frac
  | nan
  | posInf
  | negInf
  | bool (value : Bool)
  | undef
  | str (value : JsString)
  | arr (items : List TslValue)
  | recV (fields : List (String × TslValue))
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

/-- `JsKey` → tagged value. Zeros arrive folded (`JsNum` has no `-0`,
EL-COMP-006 §2), so there is no `negZero` row here. -/
def keyToValue (k : JsKey) : TslValue :=
  match k with
  | .num (.int i) => .int i
  | .num .nan => .nan
  | .num .posInf => .posInf
  | .num .negInf => .negInf
  | .num .frac => .frac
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

/-- Encode to the canonical JSON shape (§1–§5).

A Lean `frac` emits `{"frac":""}` — the magnitude is erased on this side by
design (§2); a `.str` whose units contain lone surrogates, or that spells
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
    | .frac => Lean.Json.mkObj [("frac", .str "")]
    | .nan => .str "NaN"
    | .posInf => .str "+Inf"
    | .negInf => .str "-Inf"
    | .bool b => .bool b
    | .undef => Lean.Json.mkObj [("undef", .bool true)]
    | .str s =>
        match JsString.toString? s with
        | some plain =>
            if isSentinelSpelling plain then utf16Json s else .str plain
        | none => utf16Json s
    | .arr items => Lean.Json.mkObj [("arr", .arr ((items.map (fun x => toJsonWith fuel x)).toArray))]
    | .recV fields =>
        Lean.Json.mkObj [("rec",
          .arr ((fields.map (fun p => .arr #[.str p.1, toJsonWith fuel p.2])).toArray))]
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
`negZero` key folds to `.num (.int 0)` per EL-COMP-006 §2. -/
def keyFromValue (v : TslValue) : Option JsKey :=
  match v with
  | .int i => some (.num (.int i))
  | .negZero => some (.num (.int 0))
  | .frac => some (.num .frac)
  | .nan => some (.num .nan)
  | .posInf => some (.num .posInf)
  | .negInf => some (.num .negInf)
  | .bool b => some (.bool b)
  | .str s => some (.str s)
  | _ => none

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

-- The tagged-object decoder: `payload` must match the row selected by `tag`
-- (§1). `decode` is the recursive value decoder, already parameterised by the
-- `{shared}` environment.
def decodeTagged (decode : List TslValue → Lean.Json → Option TslValue)
    (env : List TslValue) (tag : String) (payload : Lean.Json) : Option TslValue :=
  match tag with
  | "int" => do
      -- Canonical digits only (spec 009 §6): `-?(0|[1-9][0-9]*)`, never `-0`.
      let digits ← payload.getStr?.toOption
      let negative := digits.startsWith "-"
      let body := if negative then (digits.drop 1).toString else digits
      -- `String.all` is pattern-based on this toolchain (ForwardPattern typeclass),
      -- so the digit check goes through a plain fold.
      let allDigits := body.foldl (fun acc c => acc && c.isDigit) true
      let noLeadingZero := body.length == 1 || !body.startsWith "0"
      if body.isEmpty || !allDigits || !noLeadingZero || (negative && body == "0") then none else
        let magnitude := body.foldl (fun acc c => acc * 10 + (c.toNat - '0'.toNat)) 0
        some (.int (if negative then -(magnitude : Int) else (magnitude : Int)))
  | "negZero" => if payload == .bool true then some .negZero else none
  | "frac" => do
      -- The magnitude is erased on this side (§2), but the payload must still be a string.
      let _ ← payload.getStr?.toOption
      some .frac
  | "undef" => if payload == .bool true then some .undef else none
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
          let k ← cells[0]!.getStr?.toOption
          let v ← decode env cells[1]!
          some (k, v))
      some (.recV fields)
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
