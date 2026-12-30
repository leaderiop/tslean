/** Does a statement say that two values are equal, or not, that can hold a zero (T-P6-680)? The model has one zero for 0 and -0, so there it
 * says of Node what `===` says, and not what `Object.is` or `1 / x` says. Shared Lean of the introspection. Needs `import Lean`.
 *
 * A value that can hold a number and stands in the statement, with its definitions unfolded, answers yes, unless what is done with it is
 * known not to tell the two zeros apart: a side that shows its value and no zero in it, a function of the program or of `TsLean` (they
 * compare as JavaScript does), a constructor, or a name in `carries` or `silent`. T-P6-683 makes -0 a value of its own and takes this file away. */
export const ZEROS_LEAN = `
namespace TslZeros
open Lean Meta

structure World where
  /-- Can a value of this type hold a number, or its tagged form \`TslValue\`? -/
  holds : Expr → Bool
  /-- Declared by \`TsLean\` or the generated library. -/
  ours : Name → Bool
  /-- Declared outside the toolchain. -/
  untrusted : Name → Bool

/-- What joins propositions, and says nothing of the values in them. -/
def joins : List Name := [\`\`And, \`\`Or, \`\`Not, \`\`Iff, \`\`Exists, \`\`True, \`\`False, \`\`ite, \`\`dite, \`\`Decidable.decide, \`\`and, \`\`or, \`\`not]

/-- The value \`e\` shows itself, and holds no zero. -/
partial def showsNoZero (w : World) (e : Expr) : MetaM Bool := do
  if !w.holds (← inferType e) then return true
  let e ← whnf e
  let .const c _ := e.getAppFn | return false
  let some (.ctorInfo _) := (← getEnv).find? c | return false
  if c == \`TsLean.TslValue.negZero then return false
  if c == \`TsLean.JsNum.int || c == \`TsLean.TslValue.int then
    let n ← whnf e.appArg!
    if n.isAppOfArity \`\`Int.negSucc 1 then return true
    if !n.isAppOfArity \`\`Int.ofNat 1 then return false
    return match ← whnf n.appArg! with
      | .lit (.natVal k) => k != 0
      | m => m.isAppOfArity \`\`Nat.succ 1
  if c.getPrefix == \`TsLean.JsNum then return true
  e.getAppArgs.allM fun a => do
    if (← whnf (← inferType a)).isSort then return true
    showsNoZero w a

/-- Functions of Lean for values of every type that pass a value on and never look at it. \`TsLean.Tests.Carries\` proves each. -/
def carries : List Name := [\`\`List.length, \`\`List.isEmpty, \`\`List.map, \`\`List.filter, \`\`List.all, \`\`List.any, \`\`List.foldl, \`\`List.foldr, \`\`List.reverse, \`\`List.take,
  \`\`List.drop, \`\`List.head?, \`\`List.getLast?, \`\`Option.isSome, \`\`Option.isNone, \`\`Option.getD, \`\`Option.map, \`\`Option.bind, \`\`id, \`\`Function.comp, \`\`ExceptT.mk, \`\`ExceptT.run]

/-- Classes that write a value or reach one in another, and answer nothing about it. -/
def silent : List Name := [\`\`Inhabited, \`\`Nonempty, \`\`OfNat, \`\`GetElem, \`\`GetElem?, \`\`Append, \`\`HAppend, \`\`EmptyCollection]

/-- Is \`a\` a type that can hold a number? -/
def isHolder (w : World) (a : Expr) : MetaM Bool := do
  let sort ← whnf (← inferType a)
  return sort.isSort && !sort.isProp && w.holds a

/-- Is \`type\` a class over a type that can hold a number, as \`BEq JsNum\` is? What gets an instance of it may ask about the number. -/
def asks (w : World) (type : Expr) : MetaM Bool := do
  let some c := ← isClass? type | return false
  if silent.contains c then return false
  if type.isForall then return w.holds type
  type.getAppArgs.anyM (isHolder w)

/-- Does \`c\`, which Lean made for \`JsNum\`, use the whole number that it finds? Both zeros have the same. One made for the tagged form tells
the two apart. -/
def reads (c : Name) (args : Array Expr) : MetaM Bool := do
  let whole : Option Nat := if c == \`TsLean.JsNum.casesOn || c == \`TsLean.JsNum.recOn then some 2 else if c == \`TsLean.JsNum.rec then some 1 else none
  if [\`TsLean.TslValue.casesOn, \`TsLean.TslValue.recOn, \`TsLean.TslValue.rec, \`TsLean.TslValue.noConfusion, \`TsLean.TslValue.noConfusionType].contains c then return true
  match whole with
  | some at_ => match args[at_]? with
    | some branch => match ← Core.betaReduce branch with
      | .lam _ _ body _ => return used body 0
      | _ => return true
    | none => return true
  | none => return c == \`TsLean.JsNum.noConfusion || c == \`TsLean.JsNum.noConfusionType || c.getPrefix == \`TsLean.JsNum.int
where
  /-- Below the further binders of the branch, whose types name the number and do nothing with it. -/
  used : Expr → Nat → Bool
    | .lam _ _ body _, k => used body (k + 1)
    | body, k => body.hasLooseBVar k

/-- The codec and the oracle: the tagged form has two zeros. That a function of the program may throw any value (\`JsResult TslValue\`) makes it
none of them. -/
def tagged (env : Environment) (c : Name) : Bool :=
  let thrown (e : Expr) : Option Expr := if e.isApp && e.appFn!.isConstOf \`TsLean.JsResult && e.appArg!.isConstOf \`TsLean.TslValue then some e.appFn! else none
  (\`TsLean.TslValue).isPrefixOf c || (\`TsLean.Oracle).isPrefixOf c || (env.find? c).any fun i => (i.type.replace thrown).getUsedConstants.contains \`TsLean.TslValue

/-- With the number of unfoldings that are left, and the types whose constructors were looked at. -/
partial def compares (w : World) (e : Expr) : StateRefT (Nat × ExprSet) MetaM Bool := do
  let e := e.consumeMData.headBeta
  match e with
  | .forallE n d b bi | .lam n d b bi => return (← compares w d) || (← withLocalDecl n bi d fun x => compares w (b.instantiate1 x))
  | .letE _ _ v b _ => compares w (b.instantiate1 v)
  | .const .. | .app .. | .proj .. =>
    let args := e.getAppArgs
    let f := e.getAppFn
    -- \`own\`: what gets the instances is known to compare as JavaScript does, or its two sides are looked at here.
    let within (own : Bool) : StateRefT (Nat × ExprSet) MetaM Bool := args.anyM fun a => do
      if ← isProof a then return false
      if (← isClass? (← inferType a)).isSome then return ← given own a
      compares w a
    let touches : MetaM Bool := args.anyM fun a => do
      if ← isProof a then return false
      return (← isHolder w a) || w.holds (← inferType a)
    let some c := f.constName? | do
      if f.isLambda then return ← compares w (f.beta args)
      if let .proj _ _ s := f then if (← asks w (← inferType s)) || (← if (← isClass? (← inferType s)).isSome then given false s else compares w s) then return true
      -- A function or a predicate that the statement speaks of in general.
      return (← touches) || (← within false)
    if ← reads c args then return true
    let sides := match c, args with
      | \`\`Eq, #[t, a, b] | \`\`Ne, #[t, a, b] | \`\`BEq.beq, #[t, _, a, b] | \`\`bne, #[t, _, a, b] => some (t, a, b)
      | \`\`HEq, #[t, a, _, b] => some (t, a, b)
      | _, _ => none
    if let some (t, a, b) := sides then
      if w.holds t && !(← shows b) && !(← shows a) then return true
      return ← within true
    if joins.contains c then return ← within false
    let info := (← getEnv).find? c
    -- To build a value, or to look which constructor built it, compares nothing.
    if info matches some (.ctorInfo _) | some (.recInfo _) || isCasesOnRecursor (← getEnv) c then return ← within false
    if w.untrusted c then
      if w.ours c then return ← if tagged (← getEnv) c then return (← touches) || (← within false) else within true
      if (← get).1 == 0 then return true
      modify fun (left, seen) => (left - 1, seen)
      match info with
      | some (.defnInfo d) => return ← compares w ((d.value.instantiateLevelParams d.levelParams f.constLevels!).beta args)
      -- What a value or a proof of it holds.
      | some (.inductInfo i) =>
        if (← touches) || (← within false) then return true
        -- What the constructors hold depends on the parameters alone, so a type that names itself ends here.
        let params := args.extract 0 i.numParams
        if (← get).2.contains (mkAppN f params) then return false
        modify fun (left, seen) => (left, seen.insert (mkAppN f params))
        return ← i.ctors.anyM fun ctor => do
          let info ← getConstInfo ctor
          let type := info.type.instantiateLevelParams info.levelParams f.constLevels!
          compares w (← if params.size == i.numParams then instantiateForall type params else pure type)
      -- An opaque definition or an axiom: nobody can say.
      | _ => return true
    -- A type, or what makes one of further arguments; and which constructor built a value, as a match with \`_\` asks.
    let isType ← forallTelescopeReducing (← inferType e) fun _ r => return (← whnf r).isSort && !(← whnf r).isProp
    let kind := c matches .str _ "ctorIdx"
    if carries.contains c || kind || (← getEnv).isProjectionFn c || isType then return ← within false
    return (← touches) || (← within false)
  | _ => return false
where
  /-- An instance: what its definition does, if a proof file has it, and the instances that it gets. -/
  given (own : Bool) (e : Expr) : StateRefT (Nat × ExprSet) MetaM Bool := do
    if !own && (← asks w (← inferType e)) then return true
    let some c := e.getAppFn.constName? | return false
    if w.untrusted c && !w.ours c then return ← compares w e
    e.getAppArgs.anyM fun a => do
      if ← isProof a then return false
      if (← isClass? (← inferType a)).isSome then given own a else return false
  /-- A computation that is too long shows nothing. -/
  shows (e : Expr) : MetaM Bool := tryCatchRuntimeEx (withTheReader Core.Context (fun c => { c with maxHeartbeats := 20000000 }) (withCurrHeartbeats (showsNoZero w e))) fun _ => return false

def inStatement (w : World) (statement : Expr) : MetaM Bool :=
  tryCatchRuntimeEx (do return (← (compares w statement).run (10000, {})).1) fun _ => return true

end TslZeros
`
