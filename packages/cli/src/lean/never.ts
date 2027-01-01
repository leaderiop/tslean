/** An input or a premise of a theorem that never is there, so that the theorem says nothing (EL-COMP-013 §3; T-P6-848).
 *
 * `three = pure 5 → three = pure 4` is proven, and so is anything about each `i : Fin 0`. Lean is asked for a proof of `False` from that
 * one input or premise: with its own tactic, where the proposition is closed and decidable, two different constructors are said to be
 * equal, or a type has no value, after it was taken apart a few times. What is said is what the kernel takes as such a proof, on the
 * axioms that a theorem may rest on: an instance `Decidable P` by `sorry` proves nothing. Where Lean finds no proof, nobody says a word,
 * so a silent report does not mean that the premises can hold. */

/** Lean of the introspection. Needs `import Lean` and `KERNEL_AUDIT_LEAN`. */
export const NEVER_LEAN = `
namespace TslNever
open Lean Meta

/-- How many values a search takes apart, and what it may cost (a tenth of what Lean gives a declaration). -/
def parts : Nat := 12
def work : Nat := 20000 * 1000

/-- Closes \`goal\` by what its context says. A variable of \`from_\` is taken apart when the tactic finds nothing, and then what it held. -/
partial def close (goal : MVarId) (from_ : List FVarId) : StateRefT Nat MetaM Bool := do
  if ← goal.contradictionCore {} then return true
  match from_ with
  | [] => return false
  | x :: rest =>
    if (← get) == 0 then return false
    modify (· - 1)
    let saved ← Meta.saveState
    let isApart ← goal.withContext do
      let type ← whnfD (← x.getType)
      let .const c _ := type.getAppFn | return false
      let some (.inductInfo i) := (← getEnv).find? c | return false
      if i.isRec && i.numIndices == 0 then return false
      let some goals ← observing? (goal.cases x) | return false
      for g in goals do
        unless ← close g.mvarId (g.fields.toList.filterMap fun f => (g.subst.apply f).fvarId?) do return false
      return true
    if isApart then return true
    saved.restore
    close goal rest

/-- The type of a proof that no \`x\` is there, whatever the variables are that its type speaks of. -/
def claimOf (x : Expr) : MetaM Expr := do
  let type ← instantiateMVars (← inferType x)
  let mut state := collectFVars {} type
  let mut i := 0
  while i < state.fvarIds.size do
    state := collectFVars state (← instantiateMVars (← state.fvarIds[i]!.getType))
    i := i + 1
  let before := (← getLCtx).getFVars.filter fun y => state.fvarSet.contains y.fvarId!
  mkForallFVars (before.push x) (mkConst \`\`False)

/-- Is there a proof that no \`x\` is there? \`axiomsOf\`: the axioms that a constant reaches. -/
def never (axiomsOf : Name → CoreM (Array Name)) (x : Expr) : MetaM Bool := do
  let claim ← claimOf x
  let saved ← Meta.saveState
  -- Nothing of the statement is in reach: the claim has all that it speaks of, and the tactic looks at each variable around it.
  let found ← withLCtx {} {} <| tryCatchRuntimeEx
    (do
      let proof ← mkFreshExprMVar claim
      let (given, goal) ← proof.mvarId!.intros
      unless ← (close goal [given.back!]).run' parts do return none
      return some (← instantiateMVars proof))
    fun _ => return none
  saved.restore
  let some proof := found | return false
  if proof.hasMVar || proof.hasFVar then return false
  -- The kernel says that it is a proof of this.
  let asked := mkApp (mkLambda \`proof .default claim (mkBVar 0)) proof
  if (Kernel.check (← getEnv) {} asked) matches .error _ then return false
  for c in proof.getUsedConstants do
    unless (← axiomsOf c).all TslKernelAudit.allowedAxioms.contains do return false
  return true

/-- The first of the inputs and premises \`xs\` that never is there. -/
def first? (axiomsOf : Name → CoreM (Array Name)) (xs : Array Expr) : MetaM (Option Expr) :=
  withCurrHeartbeats <| withTheReader Core.Context (fun ctx => { ctx with maxHeartbeats := work }) do
    for x in xs do
      if ← never axiomsOf x then return some x
    return none

end TslNever
`
