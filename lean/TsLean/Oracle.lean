import TsLean.Void
import Lean.Data.Json
import TsLean.Result
import TsLean.Value
import TsLean.Nullish
import TsLean.Set
/-!
# The DRT oracle runtime (EL-COMP-009 §7, ADR-EL-014)

The Lean side of every differential-testing comparison is a native
executable that runs the **generated corpus definitions themselves** (the
same constants the proofs are about — no `implemented_by` substitute) on
decoded `tsl-value/0` arguments and reports what the model says.

This module is the hand-written runtime the generated oracles share:

* argument codecs from `TslValue` into the Lean carriers of the TSIR types
  (`JsNum`, `JsString`, `Bool`, `Unit`, `List`, `Option`, `JsMap`, `JsSet`)
  and back — generated oracles compose these with per-declaration codecs for
  records and unions (`packages/translate/src/oracle.ts`);
* the outcome classification of a `JsResult` run: a value, a thrown value,
  a model failure, or a returned `none` — each a **different** outcome, so a
  model failure or a bottom is never coerced into a value; a backward-mode
  declaration (T-OUT-03) answers its value or thrown value together with the
  post-state of each mutated parameter (`okPost`/`throwPost`, T-RUN-06);
* the channel outcomes of an Effect function's run (T-P5-14, EL-COMP-009
  §7.6, EL-COMP-011 §2): `success`, `failure`, `defect` and `unscripted`, and
  the `never` channel's decoder (`decNever`). The Effect half itself (the
  services record built from scripted stub replies, the run classified on the
  channels) lives beside the Effect adapter, in `TsLean.Lib.EffectOracle`: this
  core module never imports `TsLean.Lib.Effect` (INV-EL-021);
* the line protocol (`serve`): one JSON request per stdin line, one JSON
  outcome per stdout line, flushed after every line, one process for many
  requests (T-P4-02 instruction 2).

A divergence that the compiled code actually performs (a `partial_fixpoint`
recursion that never returns) cannot be observed here — the process simply
does not answer; the DRT runner's per-call timeout classifies it (`div?`,
T-P4-02 instruction 1).
-/
namespace TsLean.Oracle

open Lean (Json)

/-- Why a `tsl-value/0` argument could not be handed to the model.

`malformed`: the value does not inhabit the declared TypeScript type (a
harness or generator bug — the request is rejected, nothing runs).
`outside`: the value is a well-typed JavaScript value whose image in the
model loses information the model's own invariants need (e.g. two distinct
fractional `Set` keys both become `.frac`); running on the image would not
be running on the input, so the request is answered as a model failure. -/
inductive DecodeError where
  | malformed (message : String)
  | outside (reason : String)
  deriving Repr, Inhabited

/-- A decoder from the captured value to a Lean carrier. -/
abbrev Dec (α : Type) := TslValue → Except DecodeError α

/-- The canonical compact JSON text of a value, for messages. -/
def render (v : TslValue) : String := (TslValue.toJson v).compress

/-- Reject a value that does not inhabit the declared type. -/
def malformed {α : Type} (expected : String) (v : TslValue) : Except DecodeError α :=
  .error (.malformed s!"expected {expected}, got {render v}")

/-! ## Scalar carriers -/

/-- `JsNum` → captured number (EL-COMP-009 §2). A `frac` keeps
its value. -/
def encNum : JsNum → TslValue
  | .int i => .int i
  | .negZero => .negZero
  | .frac v => .frac v
  | .nan => .nan
  | .posInf => .posInf
  | .negInf => .negInf

/-- Captured number → `JsNum`: each value of its own, -0 too (EL-COMP-006 §1, §2). -/
def decNum : Dec JsNum
  | .int i => .ok (.int i)
  | .negZero => .ok .negZero
  | .frac v => .ok (.frac v)
  | .nan => .ok .nan
  | .posInf => .ok .posInf
  | .negInf => .ok .negInf
  | v => malformed "a number" v

/-- `JsString` → captured string; `TslValue.toJson` picks the `{utf16}` form
for lone surrogates (§3). -/
def encStr (s : JsString) : TslValue := .str s

/-- Captured string → `JsString` (`{utf16}` is only a wire form: the decoder
already returns a plain `.str`). -/
def decStr : Dec JsString
  | .str s => .ok s
  | v => malformed "a string" v

def encBool (b : Bool) : TslValue := .bool b

def decBool : Dec Bool
  | .bool b => .ok b
  | v => malformed "a boolean" v

/-- `undefined` is the unit carrier (`undef`, §1). -/
def encUnit (_ : Unit) : TslValue := .undef

def decUnit : Dec Unit
  | .undef => .ok ()
  | v => malformed "undefined" v

/-- A `void` is dropped whatever it is, on both sides. -/
def encVoid (_ : JsVoid) : TslValue := .undef

def decVoid : Dec JsVoid
  | .undef => .ok .dropped
  | v => malformed "undefined" v

/-- A string-literal-union (`Enum_*` = `JsString`): only a declared member
inhabits the type. -/
def decEnum (members : List String) : Dec JsString := fun v => do
  let s ← decStr v
  if members.any (fun m => JsString.ofString m == s) then .ok s
  else malformed s!"one of {members}" v

/-- A string literal type. -/
def decLitStr (lit : String) : Dec JsString := decEnum [lit]

/-- A boolean literal type. -/
def decLitBool (lit : Bool) : Dec Bool := fun v => do
  let b ← decBool v
  if b == lit then .ok b else malformed s!"the literal {lit}" v

/-- A number literal type: `lit` is the literal's model image. For TypeScript -0 has the type `0` too. -/
def decLitNum (lit : JsNum) : Dec JsNum := fun v => do
  let n ← decNum v
  if n == lit || (n == .negZero && lit == .int 0) then .ok n else malformed "the number literal" v

/-- An uninterpreted value (`lib`/`opaque` TSIR types are `TslValue` in the
model): passed through unchanged. -/
def encRaw (v : TslValue) : TslValue := v

def decRaw : Dec TslValue := fun v => .ok v

/-! ## Containers -/

def encList {α : Type} (enc : α → TslValue) (xs : List α) : TslValue := .arr (xs.map enc)

def decList {α : Type} (dec : Dec α) : Dec (List α)
  | .arr items => items.mapM dec
  | v => malformed "an array" v

/-- `T | undefined` is `Option T`; `none` is `undefined`. -/
def encOption {α : Type} (enc : α → TslValue) : Option α → TslValue
  | none => .undef
  | some x => enc x

def decOption {α : Type} (dec : Dec α) : Dec (Option α)
  | .undef => .ok none
  | v => some <$> dec v

/-- `null` alone is the unit carrier, as `undefined` is: the form says which of the two it is (T-P6-632). -/
def encNull (_ : Unit) : TslValue := .null
def decNull : Dec Unit
  | .null => .ok ()
  | v => malformed "null" v

/-- `T | null` is `Option T`; `none` is `null`, and `undefined` is no value of it (T-P6-632). -/
def encNullable {α : Type} (enc : α → TslValue) : Option α → TslValue
  | none => .null
  | some x => enc x
def decNullable {α : Type} (dec : Dec α) : Dec (Option α)
  | .null => .ok none
  | v => some <$> dec v

/-- `T | null | undefined` is `Nilable T` (T-P6-56): `undefined` and `null` are each their own value, never one
`none` (`null === undefined` is false). -/
def encNilable {α : Type} (enc : α → TslValue) : Nilable α → TslValue
  | .undef => .undef
  | .null => .null
  | .val x => enc x

def decNilable {α : Type} (dec : Dec α) : Dec (Nilable α)
  | .undef => .ok .undef
  | .null => .ok .null
  | v => Nilable.val <$> dec v

/-- Which primitive keys a TSIR `Map`/`Set` key type admits: every key of a
kind (`number`, `string`, `boolean`), or only the members of an enum or a
literal type (T-P4-11) — a key outside them does not inhabit the declared
type and is malformed, exactly as `decEnum`/`decLitStr`/`decLitNum` reject
it in every other position. -/
inductive KeyKind where
  | num
  | str
  | bool
  | any
  /-- An enum (`Enum_*`) or string literal key type: its members. -/
  | strIn (members : List String)
  /-- A number literal key type: the literal's model image. A fractional
  literal admits its own value, as `decLitNum`. -/
  | numIn (members : List JsNum)
  /-- A boolean literal key type. -/
  | boolIn (members : List Bool)
  deriving Repr

/-- No `Map` or `Set` of JavaScript holds the key -0: it is made 0 when it comes in. -/
def keyAdmits : KeyKind → JsKey → Bool
  | _, .num .negZero => false
  | .any, _ => true
  | .num, .num _ => true
  | .str, .str _ => true
  | .bool, .bool _ => true
  | .strIn ms, .str s => ms.any (fun m => JsString.ofString m == s)
  | .numIn ms, .num n => ms.any (· == n)
  | .boolIn ms, .bool b => ms.any (· == b)
  | _, _ => false

/-- Distinctness of decoded map/set keys, decided the way `new Map`/`new Set`
did on the JavaScript side (SameValueZero, ECMA-262 §7.2.11). JavaScript keys
arrive distinct; two keys that are equal here were not (malformed), and two
`frac` keys cannot be told apart by the model at all (`outside`: the model's
own `JsSet`/`JsMap` invariant — duplicate-free keys — is not decidable on the
image). -/
def checkDistinct (kind : KeyKind) (keys : List JsKey) : Except DecodeError Unit := do
  let rec go : List JsKey → Except DecodeError Unit
    | [] => .ok ()
    | k :: rest => do
        if !keyAdmits kind k then .error (.malformed s!"a key of kind {repr kind}, got {repr k}")
        for other in rest do
          match k, other with
          | .num (.frac _), .num (.frac _) => .error (.outside "nonIntegral")
          | _, _ =>
            if k.sameValueZero other then .error (.malformed s!"distinct keys, got {repr k} twice")
        go rest
  go keys

def encMap {α : Type} (enc : α → TslValue) (m : JsMap α) : TslValue :=
  .mapV (m.entries.map (fun p => (p.1, enc p.2)))

/-- A string-keyed plain object where no type says that it is one (a value thrown under the opaque carrier, T-P6-430): the
object of its own keys, in their order, as a record is written, and no `Map`. -/
def encDict {α : Type} (enc : α → TslValue) (m : JsMap α) : TslValue :=
  .ofOwnEntries (m.ownEntries.map (fun p => (p.1, enc p.2)))

def decMap {α : Type} (kind : KeyKind) (dec : Dec α) : Dec (JsMap α)
  | .mapV entries => do
      checkDistinct kind (entries.map (·.1))
      let entries ← entries.mapM (fun p => do pure (p.1, ← dec p.2))
      pure ⟨entries⟩
  | v => malformed "a Map" v

def encSet (s : JsSet) : TslValue := .setV s.entries

def decSet (kind : KeyKind) : Dec JsSet
  | .setV keys => do
      checkDistinct kind keys
      pure ⟨keys⟩
  | v => malformed "a Set" v

/-! ## `unknown` values (T-P6-412)

A value typed `unknown` (`TsLean.Unknown`) travels untyped: `null`, `undefined`, a primitive and an array as they are,
a plain object as a `Map` with string keys, in the object's own key order. -/

/-- `Unknown` → captured value. `Unknown.other` keeps only a `typeof` tag, so it has no value to give: it answers a form
that Node's encoder writes for no `unknown` value, never one that could agree with one. -/
def encUnknown : Unknown → TslValue
  | .null => .null
  | .undef => .undef
  | .bool b => encBool b
  | .num n => encNum n
  | .str s => encStr s
  | .arr xs => .arr (xs.map encUnknown)
  | .obj fs => .mapV (fs.map (fun p => (.str p.1, encUnknown p.2)))
  | .other t => .variant "TsLean.Unknown.other" (.str (JsTypeof.name (Unknown.typeTag (.other t))))
decreasing_by
  all_goals simp_wf
  · have := List.sizeOf_lt_of_mem ‹_›; omega
  · have h := List.sizeOf_lt_of_mem ‹_›
    have : sizeOf p.2 < sizeOf p := by cases p; simp +arith
    omega

/-- The key of a plain object's entry. -/
def ownKey : JsKey → Except DecodeError JsString
  | .str s => .ok s
  | k => .error (.malformed s!"a string key of a plain object, got {repr k}")

/-- Captured value → `Unknown`. A record, a `Set`, a tagged variant and a key that is there twice are no `unknown` value. -/
def decUnknown : Dec Unknown
  | .null => .ok .null
  | .undef => .ok .undef
  | .bool b => .ok (.bool b)
  | .str s => .ok (.str s)
  | .arr items => Unknown.arr <$> items.mapM decUnknown
  | .mapV entries => do
      checkDistinct .str (entries.map (·.1))
      Unknown.obj <$> entries.mapM (fun p => do pure (← ownKey p.1, ← decUnknown p.2))
  | v => match decNum v with
    | .ok n => .ok (.num n)
    | .error _ => malformed "a value typed `unknown`" v
decreasing_by
  all_goals simp_wf
  · have := List.sizeOf_lt_of_mem ‹_›; omega
  · have h := List.sizeOf_lt_of_mem ‹_›
    have : sizeOf p.2 < sizeOf p := by cases p; simp +arith
    omega

/-! ## Tuples

A tuple is an array on the JavaScript side and a right-nested product in
Lean (`A × B × C` = `A × (B × C)`, a one-element tuple is the element
itself). The generated codecs build the item codec from `encTupLast` /
`encTupCons` (decoders: `decTupLast` / `decTupCons`) and close it with
`encTuple` / `decTuple n`, so no generated term needs the product type
spelled out. -/

/-- The last element of a tuple. -/
def encTupLast {α : Type} (e : α → TslValue) : α → List TslValue := fun a => [e a]

/-- An element followed by the rest of the tuple. -/
def encTupCons {α β : Type} (e : α → TslValue) (rest : β → List TslValue) : α × β → List TslValue :=
  fun p => e p.1 :: rest p.2

/-- `encTupCons` of a tuple that is a structure: `fst` and `snd` are its two fields (T-P6-450). -/
def encTupFields {α β τ : Type} (fst : τ → α) (snd : τ → β) (e : α → TslValue) (rest : β → List TslValue) : τ → List TslValue :=
  fun t => e (fst t) :: rest (snd t)

def encTuple {α : Type} (items : α → List TslValue) : α → TslValue := fun a => .arr (items a)

/-- The decoder of the last element: exactly one item is left. -/
def decTupLast {α : Type} (d : Dec α) : List TslValue → Except DecodeError α
  | [v] => d v
  | _ => .error (.malformed "a tuple of the declared length")

/-- The decoder of an element followed by the rest (left to right, so the first
failure is the leftmost one). -/
def decTupCons {α β : Type} (d : Dec α) (rest : List TslValue → Except DecodeError β) :
    List TslValue → Except DecodeError (α × β)
  | v :: vs => do
      let a ← d v
      let b ← rest vs
      pure (a, b)
  | [] => .error (.malformed "a tuple of the declared length")

/-- `decTupCons` of a tuple that is a structure: `mk` is its constructor (T-P6-450). -/
def decTupFields {α β τ : Type} (mk : α → β → τ) (d : Dec α) (rest : List TslValue → Except DecodeError β) :
    List TslValue → Except DecodeError τ
  | v :: vs => do
      let a ← d v
      let b ← rest vs
      pure (mk a b)
  | [] => .error (.malformed "a tuple of the declared length")

/-- A tuple of `n` items: an array of exactly that length. -/
def decTuple {α : Type} (n : Nat) (items : List TslValue → Except DecodeError α) : Dec α
  | .arr vs => if vs.length == n then items vs else malformed s!"a tuple of {n}" (.arr vs)
  | v => malformed s!"a tuple of {n}" v

/-- The empty tuple (`Unit`). -/
def encTuple0 : Unit → TslValue := fun _ => .arr []

def decTuple0 : Dec Unit
  | .arr [] => .ok ()
  | v => malformed "an empty tuple" v

/-! ## Records

A record is `{rec: [[field, value], …]}` in the declaration's field order
(§4). The generated per-declaration codecs use these helpers. -/

/-- The field list of a captured record; duplicate or undeclared fields are
malformed. -/
def recFields (declared : List String) : TslValue → Except DecodeError (List (String × TslValue))
  | .recV fields => do
      let names := fields.map (·.1)
      for name in names do
        if !declared.contains name then .error (.malformed s!"no field {name} is declared")
        if (names.filter (· == name)).length != 1 then .error (.malformed s!"field {name} appears twice")
      pure fields
  | v => malformed "a record" v

/-- A required field (present; an `undefined` value is decoded by the
field's own decoder, e.g. an `Option` field). -/
def reqField {α : Type} (fields : List (String × TslValue)) (name : String) (dec : Dec α) :
    Except DecodeError α :=
  match fields.lookup name with
  | some v => dec v
  | none => .error (.malformed s!"missing required field {name}")

/-- An optional field (`name?: T`): absent, or present with `undefined`, is
`none` — the model has one `none` for both (EL-COMP-009 §7.4). -/
def optField {α : Type} (fields : List (String × TslValue)) (name : String) (dec : Dec α) :
    Except DecodeError (Option α) :=
  match fields.lookup name with
  | none => .ok none
  | some .undef => .ok none
  | some v => some <$> dec v

/-- Encode an optional field: `none` is an absent field. -/
def optEnc {α : Type} (name : String) (enc : α → TslValue) : Option α → List (String × TslValue)
  | none => []
  | some x => [(name, enc x)]

/-- The structural encoding of a union value: the variant's record with the
tag field in front (the object an unguided capture of the JavaScript value
gives, `ValueCodec.encodeUntyped`; a Lean variant record does not carry the
tag). Used for a value thrown under the opaque error carrier. The tag is the
encoded literal: a string, or a boolean (`success: true`, T-P6-14). -/
def encTaggedWith (tagField : String) (tag : TslValue) : TslValue → TslValue
  | .recV fields => .recV ((tagField, tag) :: fields)
  | v => v

/-- `encTaggedWith` for a string tag. -/
def encTagged (tagField tag : String) : TslValue → TslValue :=
  encTaggedWith tagField (encStr (JsString.ofString tag))

/-! ## Outcomes -/

/-- What one oracle request produced. Every constructor is a distinct JSON
shape (EL-COMP-009 §7.2); none of them is ever coerced into another. -/
inductive Outcome where
  /-- Normal completion with this value (`{"ok": v}`). -/
  | ok (value : TslValue)
  /-- A JavaScript exception with this thrown value (`{"throw": v}`). -/
  | thrown (value : TslValue)
  /-- Normal completion of a backward-mode declaration (T-OUT-03, ADR-EL-012): the value and the post-state of each
  mutated parameter, in parameter order (`{"okPost": [v, [p₁, …, pₖ]]}`). -/
  | okPost (value : TslValue) (post : List TslValue)
  /-- A JavaScript exception thrown by a backward-mode declaration: the thrown value and the post-state of each
  mutated parameter at the throw, in parameter order (`{"throwPost": [e, [p₁, …, pₖ]]}`). JavaScript preserves a
  partial mutation, so the post-state on the throw path is part of the function (ADR-EL-012). -/
  | thrownPost (value : TslValue) (post : List TslValue)
  /-- Execution left the verified model (`{"fail": "<ModelError>"}`), or an
  argument could not enter it (`{"fail": "input:<reason>"}`). -/
  | fail (reason : String)
  /-- The run returned `none` (`{"none": "external"|"divergence"}`):
  `external` when the function reaches an unmodelled library operation (an
  `opaque` whose compiled default is `none`; the model leaves the value
  undetermined), `divergence` otherwise (the model denotes ⊥). -/
  | bottom (reason : String)
  /-- The request itself is wrong (`{"error": "<message>"}`): unknown
  function, wrong arity, a malformed argument. Nothing ran. -/
  | error (message : String)
  /-- An Effect function's run succeeded with this value at `A` (`{"success": v}`, T-P5-14, EL-COMP-011 §2). -/
  | success (value : TslValue)
  /-- An Effect function's run failed TYPED with this value at `E` (`{"failure": e}`): `EffFault.fail`. -/
  | failure (error : TslValue)
  /-- An Effect function's run died with this defect (`{"defect": d}`): `EffFault.die`, the untyped payload. -/
  | defect (defect : TslValue)
  /-- An Effect function's run called a port operation with an argument list its script has no reply for
  (`{"unscripted": {rec: [key, op, args]}}`, EL-COMP-009 §7.6): never an agreement. Naming an argument-checked
  operation (no default, rows exactly Node's calls to it) it is a DRT divergence of the arguments; naming any other
  operation it is a gap in the harness's script (a harness failure). -/
  | unscripted (call : TslValue)
  deriving Repr, Inhabited

/-- The name of a model failure, as the protocol reports it. -/
def modelErrorName : ModelError → String
  | .unsafeNumber => "unsafeNumber"
  | .nonIntegral => "nonIntegral"
  | .unsupported => "unsupported"

/-- Classify one run of a translated computation. `reachesExternal` is the
generator's static fact that the function's call closure contains an
unmodelled external. -/
def observe {ε α : Type} (enc : α → TslValue) (encErr : ε → TslValue) (reachesExternal : Bool)
    (computation : JsResult ε α) : Outcome :=
  match computation.run with
  | some (.ok value) => .ok (enc value)
  | some (.error (.thrown e)) => .thrown (encErr e)
  | some (.error (.model m)) => .fail (modelErrorName m)
  | none => .bottom (if reachesExternal then "external" else "divergence")

/-- Classify one run of a translated BACKWARD-mode computation (T-OUT-03, ADR-EL-012): it completes with the result
paired with the mutated parameters' post-state, or throws the error paired with it. `encPost` encodes the post-state
`P` as one value per mutated parameter, in parameter order. A model fault and divergence carry no post-state
(ADR-EL-007, ADR-EL-014): they are `fail` and `none`, exactly as for `observe`. -/
def observeBackward {ε α P : Type} (enc : α → TslValue) (encErr : ε → TslValue) (encPost : P → List TslValue)
    (reachesExternal : Bool) (computation : JsResult (ε × P) (α × P)) : Outcome :=
  match computation.run with
  | some (.ok (value, post)) => .okPost (enc value) (encPost post)
  | some (.error (.thrown (e, post))) => .thrownPost (encErr e) (encPost post)
  | some (.error (.model m)) => .fail (modelErrorName m)
  | none => .bottom (if reachesExternal then "external" else "divergence")

/-- Classify one run of a member on the object that the constructor `made` gives (T-P6-610). What stops the constructor is
the outcome of the whole call. -/
def onMade {ε α : Type} (encErr : ε → TslValue) (reachesExternal : Bool)
    (made : JsResult ε α) (member : α → Outcome) : Outcome :=
  match made.run with
  | some (.ok self) => member self
  | some (.error (.thrown e)) => .thrown (encErr e)
  | some (.error (.model m)) => .fail (modelErrorName m)
  | none => .bottom (if reachesExternal then "external" else "divergence")

/-- One step of the digest (FNV-1a over 32 bits). -/
def mix (h n : UInt32) : UInt32 := (h ^^^ n) * 16777619

def textDigest (h : UInt32) (text : JsString) : UInt32 :=
  text.units.foldl (fun h unit => mix h unit.toUInt32) (mix h text.units.size.toUInt32)

/-- The number of `v` after what gave `h` (T-P6-610): the same arithmetic as `digest` of `packages/drt/src/handed.ts`. It keeps apart
what the model does: not a field that is absent and one that holds `undefined`. -/
partial def digest (h : UInt32) : TslValue → UInt32
  | .int digits => textDigest (mix h 1) (JsString.ofString (toString digits))
  | .negZero => mix h 19
  | .frac f => textDigest (mix h 2) (JsString.ofString (TslValue.fractionText f))
  | .nan => mix h 3
  | .posInf => mix h 4
  | .negInf => mix h 5
  | .bool value => mix h (if value then 6 else 7)
  | .undef => mix h 8
  | .null => mix h 9
  | .date none => mix h 17
  | .date (some time) => textDigest (mix h 18) (JsString.ofString (toString time))
  | .str value => textDigest (mix h 10) value
  | .arr items => items.foldl digest (mix (mix h 11) items.length.toUInt32)
  | .recV fields => digest h (.dictV (fields.map fun (name, value) => (JsString.ofString name, value)))
  | .dictV entries =>
    let there := entries.filter fun | (_, .undef) => false | _ => true
    there.foldl (fun h (name, value) => digest (textDigest h name) value) (mix (mix h 12) there.length.toUInt32)
  | .mapV entries => entries.foldl (fun h (key, value) => digest (digest h (TslValue.keyToValue key)) value) (mix (mix h 13) entries.length.toUInt32)
  | .setV values => values.foldl (fun h value => digest h (TslValue.keyToValue value)) (mix (mix h 14) values.length.toUInt32)
  | .variant tag value => digest (textDigest (mix h 15) (JsString.ofString tag)) value
  | .ref _ => mix h 16

/-- What a drawn function answers (T-P6-610): a request holds three answers and a text. One number of the text and all the
arguments picks an answer. The text changes from case to case, so no two calls with other arguments share their answer in every case. -/
def callback {ρ : Type} (answers : ρ × ρ × ρ × JsString) (args : List TslValue) : ρ :=
  match args.foldl digest (digest 2166136261 (.str answers.2.2.2)) % 3 with
  | 0 => answers.1
  | 1 => answers.2.1
  | _ => answers.2.2.1

/-- A decode failure as an outcome: malformed input is a request error;
input outside the model is a model failure tagged `input:`. -/
def ofDecodeError : DecodeError → Outcome
  | .malformed message => .error s!"malformed argument: {message}"
  | .outside reason => .fail s!"input:{reason}"

/-- Run a decoded call: a decode error becomes its outcome, otherwise the
outcome of the run. -/
def runDecoded (call : Except DecodeError Outcome) : Outcome :=
  match call with
  | .ok outcome => outcome
  | .error e => ofDecodeError e

/-- An `Empty` thrown value never exists; generic-`ε` functions are run at
`ε := Empty` so no thrown outcome can be fabricated for them. -/
def encEmpty (e : Empty) : TslValue := nomatch e

/-- The JSON line of an outcome. -/
def Outcome.toJson : Outcome → Json
  | .ok v => Json.mkObj [("ok", TslValue.toJson v)]
  | .thrown v => Json.mkObj [("throw", TslValue.toJson v)]
  | .okPost v post => Json.mkObj [("okPost", .arr #[TslValue.toJson v, .arr (post.map TslValue.toJson).toArray])]
  | .thrownPost v post => Json.mkObj [("throwPost", .arr #[TslValue.toJson v, .arr (post.map TslValue.toJson).toArray])]
  | .fail r => Json.mkObj [("fail", .str r)]
  | .bottom r => Json.mkObj [("none", .str r)]
  | .error m => Json.mkObj [("error", .str m)]
  | .success v => Json.mkObj [("success", TslValue.toJson v)]
  | .failure e => Json.mkObj [("failure", TslValue.toJson e)]
  | .defect d => Json.mkObj [("defect", TslValue.toJson d)]
  | .unscripted c => Json.mkObj [("unscripted", TslValue.toJson c)]

/-- The decoder of a `never` channel (`_root_.Empty`): no reply can be decoded at it. -/
def decNever (channel : String) : Dec Empty := fun v =>
  .error (.malformed s!"no {channel} reply: the channel is `never`, got {render v}")

/-! ## Dispatch and the line protocol -/

/-- One callable: the decoded argument list to an outcome. -/
abbrev Entry := List TslValue → Outcome

/-- An arity error. -/
def arity (expected : Nat) (got : List TslValue) : Outcome :=
  .error s!"arity: expected {expected} argument(s), got {got.length}"

/-- Decode the arguments of a request (each a `tsl-value/0` JSON value). -/
def decodeArgs (args : Array Json) : Except String (List TslValue) :=
  args.toList.mapM fun j =>
    match TslValue.fromJsonWith 10000 [] j with
    | some v => .ok v
    | none => .error s!"not a tsl-value/0 value: {j.compress}"

/-- Answer one request line `{"fn": "<TSIR decl id>", "args": [v, …]}`. -/
def handle (lookup : String → Option Entry) (line : String) : Outcome :=
  match Json.parse line with
  | .error e => .error s!"request is not JSON: {e}"
  | .ok request =>
    match request.getObjValAs? String "fn", request.getObjVal? "args" with
    | .ok fn, .ok (.arr args) =>
      match lookup fn with
      | none => .error s!"unknown function {fn}"
      | some entry =>
        match decodeArgs args with
        | .error e => .error s!"malformed argument: {e}"
        | .ok values => entry values
    | _, _ => .error "request must be {\"fn\": string, \"args\": [tsl-value, …]}"

/-- The request loop: one outcome line per request line, flushed at once;
blank lines are ignored; end of input ends the process. -/
partial def serve (lookup : String → Option Entry) : IO Unit := do
  let stdin ← IO.getStdin
  let stdout ← IO.getStdout
  let rec loop : IO Unit := do
    let line ← stdin.getLine
    if line.isEmpty then return
    let trimmed := line.trimAscii.toString
    if !trimmed.isEmpty then
      stdout.putStrLn (Outcome.toJson (handle lookup trimmed)).compress
      stdout.flush
    loop
  loop

end TsLean.Oracle
