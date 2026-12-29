/** Does what a theorem says hold in Node as well, where the model may stop (T-P6-593)? Shared Lean of the introspection. Needs `import Lean`.
 *
 * The model can stop where Node goes on: at `xs[0]!` of an empty list Node may throw, and a `catch` around it answers 1. `run (caught [])
 * ≠ some (.ok 1)` is then proven and false of Node. `run (f x) = some (.ok 1)` cannot be: the model answered, so it did not stop. The
 * walk recognises the statements that keep their truth from the model to Node, and says of every other one that it does not know. An
 * assumption is the other way round: `run (caught []) = some (.ok 1) → 1 = 2` is proven because the model stopped, and in Node the
 * assumption holds. So behind `→` and `¬` the sides change. */
export const ANSWERS_LEAN = `
namespace TslAnswers
open Lean Meta

structure World where
  /-- The constants that can give a stop, or hide one. -/
  stopping : NameSet
  /-- Can a value of this type hold a stop? -/
  holds : Expr → Bool
  /-- And can it hold one that is no function's? A record of the program can not: no value of TypeScript is an outcome. -/
  isOutcome : Expr → Bool
  /-- Declared by \`TsLean\` or the generated library. -/
  ours : Name → Bool
  /-- Declared outside the toolchain. -/
  untrusted : Name → Bool
  /-- \`TsLean.JsFault\` -/
  fault : Name

/-- With the number of unfoldings that are left. -/
abbrev Walk := StateRefT Nat MetaM

def World.names (w : World) (e : Expr) : Bool := e.getUsedConstants.any w.stopping.contains

/-- Nothing in \`e\` can stop: no constant, no variable, nothing that a function in it takes. -/
def quiet (w : World) (e : Expr) : MetaM Bool := do
  if w.names e then return false
  for x in (collectFVars {} e).fvarIds do
    if w.holds (← instantiateMVars (← x.getType)) then return false
  return (e.find? fun
    | .lam _ d _ _ | .forallE _ d _ _ => w.holds d
    | _ => false).isNone

/-- The definition at the head of \`e\`, unfolded; \`none\` when it is of the toolchain, no definition, or no unfolding is left. -/
def unfolded? (w : World) (e : Expr) : Walk (Option Expr) := do
  let .const c us := e.getAppFn | return none
  let some (.defnInfo d) := (← getEnv).find? c | return none
  if !w.untrusted c || (← get) == 0 then return none
  modify (· - 1)
  return some ((d.value.instantiateLevelParams d.levelParams us).beta e.getAppArgs)

/-- Has a computation of \`m\` nothing but its value and an error, as in \`JsResult\` and \`EffM\`? A state may hold a stop and be written over. -/
partial def onlyAnswers (m : Expr) : MetaM Bool := do
  let .forallE n d _ bi ← whnf (← inferType m) | return false
  withLocalDecl n bi d fun a => answers a (mkApp m a)
where
  answers (a type : Expr) : MetaM Bool := do
    match ← whnf type with
    | .forallE n d b bi => withLocalDecl n bi d fun x => answers a (b.instantiate1 x)
    | .app (.const \`\`Option _) r =>
      let r ← whnf r
      return r.isAppOfArity \`\`Except 2 && r.appArg! == a
    | _ => return false

/-- What the toolchain has that hands a stop on: a \`do\` block of such a monad. -/
def handsOn (c : Name) (args : Array Expr) : MetaM Bool := do
  if ![\`\`Bind.bind, \`\`Functor.map, \`\`Seq.seq, \`\`SeqLeft.seqLeft, \`\`SeqRight.seqRight].contains c then return false
  let some m := args[0]? | return false
  onlyAnswers m

/-- Which arguments of a function of the type \`type\` are instances. -/
def instances : Expr → List Bool
  | .forallE _ _ b bi => bi.isInstImplicit :: instances b
  | _ => []

/-- \`e\` runs functions of the program and never looks at whether one stopped: a stop in it is a stop of \`e\`. -/
partial def runs (w : World) (e : Expr) : Walk Bool := do
  let e := e.consumeMData.headBeta
  if ← quiet w e then return true
  if ← isProof e then return true
  match e with
  | .fvar _ => return true
  | .lam n d b bi => withLocalDecl n bi d fun x => runs w (b.instantiate1 x)
  | .letE _ _ v b _ => runs w (b.instantiate1 v)
  | .proj _ _ s => runs w s
  | .const .. | .app .. =>
    let env ← getEnv
    let f := e.getAppFn
    let some c := f.constName? | return (← runs w f) && (← e.getAppArgs.allM (runs w))
    let some ci := env.find? c | return false
    if w.untrusted c && !w.ours c && !(ci matches .ctorInfo _) then
      let some e ← unfolded? w e | return false
      return ← runs w e
    let mut given := false
    let mut asValue := false
    for (a, i) in e.getAppArgs.toList.zip (instances ci.type ++ List.replicate e.getAppNumArgs false) do
      if i then
        if a.getUsedConstants.any fun n => w.untrusted n && !w.ours n then return false
      else
        if !(← runs w a) then return false
        if w.holds (← inferType a) then given := true
        if (← whnf (← inferType a)).isSort && w.isOutcome a && !(← whnf a).isForall then asValue := true
    if !given || ci matches .ctorInfo _ || c == \`\`ExceptT.run || c == \`\`ExceptT.mk then return true
    -- At the type of an outcome, a stop is a value like another, and may be left where it is. A function that is left has not run.
    if asValue then return false
    if ← handsOn c e.getAppArgs then return true
    -- A function that is given a stop and cannot give it back has looked at it; so has whatever takes a value apart.
    let program := match ci with
      | .defnInfo _ | .opaqueInfo _ => !c.isInternalDetail
      | _ => false
    let apart := match c with
      | .str i s => (env.find? i matches some (.inductInfo _)) && (["casesOn", "recOn", "brecOn", "binductionOn", "noConfusion"].contains s)
      | _ => false
    return w.ours c && program && !apart && w.holds (← inferType e)
  | _ => return false

/-- \`e\` is what a call gives that did not stop: a value, or an error that JavaScript throws. -/
def answered (w : World) (e : Expr) : MetaM Bool := do
  if !(← quiet w e) then return false
  let e ← whnf e
  unless e.isAppOfArity \`\`Option.some 2 do return false
  let e ← whnf e.appArg!
  if e.isAppOfArity \`\`Except.ok 3 then return true
  unless e.isAppOfArity \`\`Except.error 3 do return false
  return (← whnf e.appArg!).isAppOf (w.fault ++ \`thrown)

/-- With \`claim\`: when the model has the proposition \`e\`, Node has it. Without: when Node has it, the model has it. -/
partial def carries (w : World) (e : Expr) (claim : Bool) : Walk Bool := do
  let e := e.consumeMData.headBeta
  if ← quiet w e then return true
  match e with
  | .forallE n d b bi =>
    -- A function that is given and stops is none of Node: of all functions in the model more is said than of all in Node.
    let ok ← if ← isProp d then carries w d !claim else pure (!w.names d && (claim || !w.holds d))
    if !ok then return false
    withLocalDecl n bi d fun x => carries w (b.instantiate1 x) claim
  | .letE _ _ v b _ => carries w (b.instantiate1 v) claim
  | _ =>
    let some c := e.getAppFn.constName? | return false
    match c, e.getAppArgs with
    | \`\`Not, #[a] => carries w a !claim
    | \`\`And, #[a, b] | \`\`Or, #[a, b] => return (← carries w a claim) && (← carries w b claim)
    | \`\`Iff, #[a, b] => [(a, true), (a, false), (b, true), (b, false)].allM fun (p, side) => carries w p side
    | \`\`Exists, #[t, .lam n d b bi] =>
      if w.names t || (claim && w.holds t) then return false
      withLocalDecl n bi d fun x => carries w (b.instantiate1 x) claim
    | \`\`Ne, #[_, a, b] => if claim then return false else equal a b
    | \`\`Eq, #[_, a, b] => if claim then equal a b else return false
    | _, _ =>
      let some e ← unfolded? w e | return false
      carries w e claim
where
  equal (a b : Expr) : Walk Bool := do
    return ((← answered w b) && (← runs w a)) || ((← answered w a) && (← runs w b))

/-- Does the statement hold in Node wherever the model has it? \`false\`: it may not, or Lean could not follow it to its end. -/
def holdsInNode (w : World) (statement : Expr) : MetaM Bool :=
  tryCatchRuntimeEx (do return (← (carries w statement true).run 10000).1) fun _ => return false

end TslAnswers
`
