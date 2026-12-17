import Lean.Data.Json
import TsLean.Result
import TsLean.Value
import TsLean.Set
import TsLean.Lib.Effect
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
* the answer of an Effect function (T-P5-14, EL-COMP-009 §7.6): the services
  record `R` built from scripted stub replies (`OpScript`, `callOp`), and the
  run classified on the three channels of EL-COMP-011 §2 (`observeEffect`);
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

/-- `JsNum` → captured number (EL-COMP-009 §2). A Lean `frac` has no
magnitude; it encodes as `{"frac":""}`. -/
def encNum : JsNum → TslValue
  | .int i => .int i
  | .frac => .frac
  | .nan => .nan
  | .posInf => .posInf
  | .negInf => .negInf

/-- Captured number → `JsNum`. `-0` folds to `int 0` (EL-COMP-006 §2); a
fraction keeps no magnitude (EL-COMP-006 §1) — the model only ever answers
from `frac` what holds for every finite non-integer. -/
def decNum : Dec JsNum
  | .int i => .ok (.int i)
  | .negZero => .ok (.int 0)
  | .frac => .ok .frac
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

/-- `undefined`/`void` are the unit carrier (`undef`, §1). -/
def encUnit (_ : Unit) : TslValue := .undef

def decUnit : Dec Unit
  | .undef => .ok ()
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

/-- A number literal type: `lit` is the literal's model image; a `frac`
literal accepts any fraction (both are `.frac` in the model). -/
def decLitNum (lit : JsNum) : Dec JsNum := fun v => do
  let n ← decNum v
  if n == lit then .ok n else malformed "the number literal" v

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
  literal admits every `frac` (the model has one `frac`), as `decLitNum`. -/
  | numIn (members : List JsNum)
  /-- A boolean literal key type. -/
  | boolIn (members : List Bool)
  deriving Repr

def keyAdmits : KeyKind → JsKey → Bool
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
          | .num .frac, .num .frac => .error (.outside "nonIntegral")
          | _, _ =>
            if k.sameValueZero other then .error (.malformed s!"distinct keys, got {repr k} twice")
        go rest
  go keys

def encMap {α : Type} (enc : α → TslValue) (m : JsMap α) : TslValue :=
  .mapV (m.entries.map (fun p => (p.1, enc p.2)))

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
  | .signOfZero => "signOfZero"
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

/-! ## Effect functions (T-P5-14, EL-COMP-009 §7.6, EL-COMP-011 §2, §5)

An Effect function answers `JsResult ε (EffM R E A)`: the call may throw
before an Effect exists (an ordinary `{"throw"}`), and the Effect it returns is
a function of the services record `R` (one field per port key, each an
operations record). The request carries, after the function's own arguments,
one more value: the **services script**, a record keyed by port key whose
value is a record keyed by operation name whose value is an operation script
`{rec: [["replies", {arr: [{rec: [["args", {arr: …}], ["reply", r]]}, …]}],
["default", r]]}` (both fields optional). A reply `r` mirrors the Node stub's
`StubReply`: `{rec: [["k", "succeed"], ["value", v]]}`, `{rec: [["k", "fail"],
["error", e]]}` or `{rec: [["k", "die"], ["defect", d]]}`.

The oracle builds a PURE `R` from the script: an operation called with an
argument list answers the reply of the row whose arguments have the same model
image (decoded at the operation's parameter types and encoded again), else the
default. An operation is a function of its arguments, as `R` is in the model:
a reply never depends on how often or in which order the operation was called
(EL-COMP-009 §7.6, decision 1). A call no row and no default scripts dies with
the sentinel defect `unscriptedDefect`, which no translated program can build
(a translated program's thrown values are structural: a `variant` never heads
one) and no combinator catches (a defect propagates, EL-COMP-011 §2); the run
is answered `{"unscripted": …}` naming the call (decision 2: the calls the
model makes are observed through the script, not through a log). -/

/-- One scripted reply of a port operation, at the operation's channels. -/
inductive Reply (E A : Type) where
  | succeed (value : A)
  | fail (error : E)
  | die (defect : TslValue)

/-- The effect a reply stands for (`Effect.succeed`, `Effect.fail`, `Effect.die`, as the Node stub answers). -/
def Reply.toEff {E A : Type} : Reply E A → TsLean.Lib.Effect.EffM Unit E A
  | .succeed a => TsLean.Lib.Effect.succeed a
  | .fail e => TsLean.Lib.Effect.fail e
  | .die d => TsLean.Lib.Effect.die d

/-- The decoder of a `never` channel (`_root_.Empty`): no reply can be decoded at it. -/
def decNever (channel : String) : Dec Empty := fun v =>
  .error (.malformed s!"no {channel} reply: the channel is `never`, got {render v}")

/-- A reply `{rec: [["k", kind], [payload field, value]]}`. -/
def decReply {E A : Type} (decE : Dec E) (decA : Dec A) : Dec (Reply E A) := fun v => do
  let kind ← (do
    let fields ← recFields ["k", "value", "error", "defect"] v
    reqField fields "k" (decEnum ["succeed", "fail", "die"]))
  if kind == JsString.ofString "succeed" then
    let fields ← recFields ["k", "value"] v
    Reply.succeed <$> reqField fields "value" decA
  else if kind == JsString.ofString "fail" then
    let fields ← recFields ["k", "error"] v
    Reply.fail <$> reqField fields "error" decE
  else
    let fields ← recFields ["k", "defect"] v
    Reply.die <$> reqField fields "defect" decRaw

/-- An operation's script: rows keyed by the rendered model image of an argument list, and a default. -/
structure OpScript (E A : Type) where
  rows : List (String × Reply E A)
  default : Option (Reply E A)

/-- The arity error of a scripted argument list. -/
def argCount {α : Type} (expected : Nat) (got : List TslValue) : Except DecodeError α :=
  .error (.malformed s!"a scripted argument list of {expected} value(s), got {got.length}")

/-- Decode an operation's script. `canon` decodes a scripted argument list at the operation's parameter types and
encodes it again: its model image, the key a call's own encoded arguments are looked up by. Two rows with one model
image must carry the same reply (compared as captured values); otherwise the model cannot tell their calls apart and
the request is outside it. -/
def decOpScript {E A : Type} (canon : List TslValue → Except DecodeError (List TslValue)) (decE : Dec E) (decA : Dec A) :
    Dec (OpScript E A) := fun v => do
  let fields ← recFields ["replies", "default"] v
  let rows ← match fields.lookup "replies" with
    | none => pure []
    | some (.arr items) => items.mapM fun item => do
        let row ← recFields ["args", "reply"] item
        let args ← reqField row "args" (decList decRaw)
        let key ← canon args
        let raw ← reqField row "reply" decRaw
        let reply ← decReply decE decA raw
        pure (render (.arr key), render raw, reply)
    | some other => malformed "a list of scripted replies" other
  let rec distinct : List (String × String × Reply E A) → Except DecodeError Unit
    | [] => .ok ()
    | (key, raw, _) :: rest => do
        for (key', raw', _) in rest do
          if key == key' && raw != raw' then .error (.outside "portReplyAmbiguous")
        distinct rest
  distinct rows
  let default ← optField fields "default" (decReply decE decA)
  pure ⟨rows.map (fun (k, _, r) => (k, r)), default⟩

/-- The services script: a record of the port keys of `R`, no other. Every key is required (`decPort` reads each): a
port the script does not bind would be the runtime's own defect on Node (`Service not found`). -/
def decServices (keys : List String) : Dec (List (String × TslValue)) := recFields keys

/-- One port of the services script, required: a record of the port's operations, no other (each operation is required
where the entry reads its script, `reqField`). -/
def decPort (services : List (String × TslValue)) (key : String) (ops : List String) :
    Except DecodeError (List (String × TslValue)) :=
  reqField services key (recFields ops)

/-- The sentinel tag of an unscripted call's defect (`unscriptedDefect`). -/
def unscriptedTag : String := "tsl:unscripted-port-call"

/-- The defect an unscripted call dies with: the port key, the operation and the call's encoded arguments. -/
def unscriptedDefect (key op : String) (args : List TslValue) : TslValue :=
  .variant unscriptedTag (.recV [("key", .str (JsString.ofString key)), ("op", .str (JsString.ofString op)), ("args", .arr args)])

/-- A port operation of the oracle's `R`: the call's encoded arguments look up the script (a row, else the default);
an unscripted call dies with `unscriptedDefect`. Building the effect never throws (the Node stub returns an Effect). -/
def callOp {ε E A : Type} (key op : String) (args : List TslValue) (script : OpScript E A) :
    JsResult ε (TsLean.Lib.Effect.EffM Unit E A) :=
  match script.rows.lookup (render (.arr args)) with
  | some reply => pure reply.toEff
  | none =>
    match script.default with
    | some reply => pure reply.toEff
    | none => pure (TsLean.Lib.Effect.die (unscriptedDefect key op args))

/-- Classify one run of a translated Effect function (EL-COMP-011 §2): the call (`JsResult ε`, which may throw before
an Effect exists), then the Effect run on `services`: `success` at `A`, `failure` (a typed `EffFault.fail`) at `E`,
`defect` (`EffFault.die`), each distinct, never coerced into another; an unscripted port call is `unscripted`; a model
failure and a returned `none` are classified as by `observe`, at either stage. -/
def observeEffect {ε R E A : Type} (enc : A → TslValue) (encE : E → TslValue) (encErr : ε → TslValue)
    (reachesExternal : Bool) (computation : JsResult ε (TsLean.Lib.Effect.EffM R E A)) (services : R) : Outcome :=
  let bottom := Outcome.bottom (if reachesExternal then "external" else "divergence")
  match computation.run with
  | some (.ok eff) =>
    match (eff services).run with
    | some (.ok value) => .success (enc value)
    | some (.error (.thrown (.fail e))) => .failure (encE e)
    | some (.error (.thrown (.die d))) =>
      match d with
      | .variant tag call => if tag == unscriptedTag then .unscripted call else .defect d
      | _ => .defect d
    | some (.error (.model m)) => .fail (modelErrorName m)
    | none => bottom
  | some (.error (.thrown e)) => .thrown (encErr e)
  | some (.error (.model m)) => .fail (modelErrorName m)
  | none => bottom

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
