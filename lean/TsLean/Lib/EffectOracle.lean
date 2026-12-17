import TsLean.Oracle
import TsLean.Lib.Effect
/-!
# The DRT oracle runtime of Effect functions (T-P5-14, EL-COMP-009 §7.6)

The Effect half of the DRT oracle runtime: the services record `R` of an
Effect function built from scripted stub replies (`OpScript`, `callOp`), and
the run classified on the three channels of EL-COMP-011 §2 (`observeEffect`),
and the wire form of an Effect `Option`/`Result` on a channel (`encOption`,
`encResult`, T-P5-18).

It lives beside the Effect adapter (`TsLean.Lib.Effect`), not in the core
runtime `TsLean.Oracle`: no core module imports `TsLean.Lib.Effect`
(INV-EL-021, ADR-EL-016). The channel outcomes it answers (`Outcome.success`,
`failure`, `defect`, `unscripted`) and the codecs it composes are the core's.
A generated oracle of a module with an Effect function imports this module.
-/
namespace TsLean.Lib.EffectOracle

open TsLean.Oracle

/-! ## Effect functions (EL-COMP-009 §7.6, EL-COMP-011 §2, §5)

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

/-! ## An Effect `Option` or `Result` value on a channel (T-P5-18, EL-COMP-009 §7.6)

A run whose success (or typed failure) channel holds an Effect `Option A` or
`Result A E` (`Option A`, `TsLean.Lib.Effect.Either E A` in the model) answers
it as the **tagged record** the Node runner reads the runtime value as
(EL-COMP-011 §6): `{_tag: "None"}`, `{_tag: "Some", value}`,
`{_tag: "Success", success}`, `{_tag: "Failure", failure}`, the tag first, the
payload encoded at its own type. `some x` and `none` never encode alike, even
when `x` encodes as `{"undef": true}` (the tag differs). -/

/-- The tag field of an Effect `Option`/`Result` wire form. -/
def effectTag (tag : String) : String × TslValue := ("_tag", .str (JsString.ofString tag))

/-- An Effect `Option` on a channel: `{_tag: "None"}` or `{_tag: "Some", value}`. -/
def encOption {A : Type} (enc : A → TslValue) : Option A → TslValue
  | none => .recV [effectTag "None"]
  | some a => .recV [effectTag "Some", ("value", enc a)]

/-- An Effect `Result` on a channel (`Either.right` is a success, `Either.left` a failure, EL-COMP-011 §4):
`{_tag: "Success", success}` or `{_tag: "Failure", failure}`. -/
def encResult {E A : Type} (encE : E → TslValue) (enc : A → TslValue) : TsLean.Lib.Effect.Either E A → TslValue
  | .right a => .recV [effectTag "Success", ("success", enc a)]
  | .left e => .recV [effectTag "Failure", ("failure", encE e)]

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

end TsLean.Lib.EffectOracle
