/** A theorem that says nothing, because nobody can give all its inputs and premises (EL-COMP-013 §3; T-P6-848).
 *
 * `three = pure 5 → three = pure 4` is proven, and so is anything about each `i : Fin 0`. When the kernel has accepted a theorem, Lean is asked for
 * a proof of `False` from its inputs and premises alone: by what they say at once (two different constructors are equal, or the same one
 * with different arguments, a closed and decidable proposition is false, a type has no value), by two equalities with one side in common, by arithmetic on whole numbers, and by these again after a
 * value was taken apart. It is said only when the kernel takes the proof, on the axioms that a theorem may rest on. Where Lean finds none, nobody
 * says a word, so a silent report does not mean that the premises can hold.
 *
 * It is a program of its own (`says-nothing.ts`), which starts when the verdict is there: nothing is searched in the process that says what is
 * proven. */

/** Lean of the search. Needs `INSPECT_LEAN`, `KERNEL_AUDIT_LEAN` and `INTROSPECT_LEAN` before it (`judge-library.ts`). */
export const NEVER_LEAN = `
namespace TslNever
open Lean Meta

/-- How many values one search takes apart; what one theorem may cost (a tenth of what Lean gives a declaration), and all of them together. -/
def parts : Nat := 12
def work : Nat := 20000 * 1000
def workOfAll : Nat := 20 * work

/-- \`act\`, or \`false\` with nothing changed when it throws or says so. -/
def attempt (act : MetaM Bool) : MetaM Bool := do
  let saved ← Meta.saveState
  if ← tryCatchRuntimeEx act fun _ => return false then return true
  saved.restore
  return false

/-- By arithmetic on whole numbers. -/
def byArithmetic (goal : MVarId) : MetaM Bool := goal.withContext do
  let mut facts : List Expr := []
  for d in ← getLCtx do
    if !d.isImplementationDetail && (← isProp d.type) then facts := d.toExpr :: facts
  if facts.isEmpty then return false
  Elab.Tactic.Omega.omega facts goal
  return true

/-- By what one fact says at once, or what it says of the arguments where both sides of an equality have the same constructor. -/
def atOnce (goal : MVarId) : MetaM Bool := do
  if ← attempt (goal.contradictionCore {}) then return true
  attempt do
    match ← injections goal with
    | .solved => return true
    | .subgoal inside .. => byArithmetic inside

/-- Two equalities with one side in common, whose other sides cannot be equal. -/
def byTwoEqualities (goal : MVarId) : MetaM Bool := goal.withContext do
  let mut sides : Array (Expr × Expr × Expr) := #[]
  for d in ← getLCtx do
    if d.isImplementationDetail then continue
    if let some (_, a, b) := (← instantiateMVars d.type).eq? then
      sides := (sides.push (a, b, d.toExpr)).push (b, a, ← mkEqSymm d.toExpr)
  for i in [0:sides.size] do
    for j in [i + 1:sides.size] do
      let ((a, b, p), (c, d, q)) := (sides[i]!, sides[j]!)
      if a != c || b == d then continue
      if ← attempt (do
          let between ← mkEqTrans (← mkEqSymm p) q
          let (_, next) ← (← goal.assert \`between (← mkEq b d) between).intro1
          atOnce next) then return true
  return false

/-- Closes \`goal\` by what its context says. A variable of \`from_\` is taken apart when nothing is found, and then what it held. -/
partial def close (goal : MVarId) (from_ : List FVarId) : StateRefT Nat MetaM Bool := do
  if (← attempt (atOnce goal)) || (← attempt (byTwoEqualities goal)) then return true
  apart from_
where
  /-- The first of these that can be taken apart is, and what it held waits behind the others: \`0 < n\` can be taken apart without end. What the others say is looked for in each of its forms, so nothing is lost by it. -/
  apart : List FVarId → StateRefT Nat MetaM Bool
    | [] => return false
    | x :: rest => do
      if (← get) == 0 then return false
      let some goals ← goal.withContext (forms? x) | apart rest
      modify (· - 1)
      for g in goals do
        let others := rest.filterMap fun f => (g.subst.apply (.fvar f)).fvarId?
        unless ← close g.mvarId (others ++ g.fields.toList.filterMap (·.fvarId?)) do return false
      return true
  forms? (x : FVarId) : MetaM (Option (Array CasesSubgoal)) := do
    let .const c _ := (← whnfD (← x.getType)).getAppFn | return none
    let some (.inductInfo i) := (← getEnv).find? c | return none
    -- A value of such a type says nothing of itself, and has another one inside.
    if i.isRec && i.numIndices == 0 then return none
    -- Nor does one of a type with several forms, unless it is a premise: the equalities on it are found without that.
    if i.ctors.length > 1 && !(← isProp (← x.getType)) then return none
    observing? (goal.cases x)

/-- Is \`proof\` a proof of \`claim\` that counts? The kernel says so, in \`env\` as the libraries gave it, and it rests on no axiom that a theorem may
not rest on. This alone decides, whatever the search says of itself. \`axiomsOf\`: the axioms that a constant reaches. -/
def accepted (env : Environment) (axiomsOf : Name → CoreM (Array Name)) (levels : List Name) (claim proof : Expr) : CoreM Bool := do
  if claim.hasFVar || claim.hasMVar || proof.hasFVar || proof.hasMVar then return false
  let decl := Declaration.thmDecl { name := \`_tslNever, levelParams := levels, type := claim, value := proof }
  if (env.addDeclCore work.toUSize 0 decl none) matches .error _ then return false
  for c in claim.getUsedConstants ++ proof.getUsedConstants do
    unless (← axiomsOf c).all TslKernelAudit.allowedAxioms.contains do return false
  return true

/-- What the search gives as a proof of \`claim\`. Nobody has checked it. -/
def found? (claim : Expr) : MetaM (Option Expr) := do
  let saved ← Meta.saveState
  -- Nothing of the statement is in reach but what the claim speaks of.
  let found ← withLCtx {} {} <| tryCatchRuntimeEx
    (do
      let proof ← mkFreshExprMVar claim
      let (given, goal) ← proof.mvarId!.intros
      unless ← (close goal given.toList).run' parts do return none
      return some (← instantiateMVars proof))
    fun _ => return none
  saved.restore
  return found

/-- \`x\`, after those of \`xs\` that its type speaks of. -/
def withWhatItNeeds (xs : Array Expr) (x : Expr) : MetaM (Array Expr) := do
  let mut state := collectFVars {} (← instantiateMVars (← inferType x))
  let mut i := 0
  while i < state.fvarIds.size do
    state := collectFVars state (← instantiateMVars (← state.fvarIds[i]!.getType))
    i := i + 1
  return (xs.filter fun y => state.fvarSet.contains y.fvarId!).push x

/-- Reports each of the theorems \`names\` of which nobody can give all inputs and premises: with the place of the one that never is there, or with
nothing where it takes more than one. \`search\` is another one in the tests only. -/
def run (env : Environment) (names : Array Name) (report : String → IO Unit) (search : Expr → MetaM (Option Expr) := found?) : CoreM Unit := do
  let here ← getEnv
  let out := TslKernelAudit.outsideDecls env (← TslKernelAudit.toolchainModules env)
  setEnv (← TslInspect.onlyBorneOut here env)
  let start ← IO.getNumHeartbeats
  for n in names do
    if (← IO.getNumHeartbeats) - start > workOfAll then break
    let some ci := env.find? n | continue
    let asked : CoreM (Option Json) := MetaM.run' <| forallTelescope ci.type fun xs _ => do
      let cannot (ys : Array Expr) : MetaM Bool := do
        let claim ← instantiateMVars (← mkForallFVars ys (mkConst \`\`False))
        let some proof ← search claim | return false
        accepted env (TslVerifyIntrospect.axiomsOf out) ci.levelParams claim proof
      if xs.isEmpty then return none
      unless ← cannot xs do return none
      for (x, i) in xs.zipIdx do
        if ← cannot (← withWhatItNeeds xs x) then return some (toJson i)
      return some Json.null
    let found ← withCurrHeartbeats <| withReader (fun ctx => { ctx with openDecls := [], currNamespace := .anonymous, maxHeartbeats := work }) <|
      tryCatchRuntimeEx asked fun _ => return none
    if let some one := found then
      report s!"TSL_NEVER {(Json.mkObj [("theorem", Json.str n.toString), ("one", one)]).compress}"

end TslNever
`
