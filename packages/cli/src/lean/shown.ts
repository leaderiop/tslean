/** What a statement uses and its printed text does not show (EL-COMP-013 §3; T-P6-469).
 *
 * Lean's notation leaves out instances, implicit arguments and types: `f n ≤ 5` is printed the same for an `LE Nat` that
 * always holds, and `(1 : Fin 1) = 0`, which is true, is printed as `1 = 0`. The rule is not a list of such cases, since a
 * case that nobody thought of would be silent:
 *
 * 1. Lean's printer says for each piece of its text which part of the term it stands for. Nothing is looked up in the text.
 * 2. Each part without a piece of its own becomes an unknown (`go`).
 * 3. The unknowns are solved from the parts that are shown (`solve`), as Lean reads a text. One that stays open, or is solved
 *    to something else than what the term has, is hidden.
 *
 * Taken as known without a piece: an instance that Lean itself finds, or that `TsLean` or the generated library declares; the
 * type `Nat` of a number of which nothing says the type (`solve`, by Lean's default instances); the parameter `ε` of a
 * function of ours (`thrown`); a proof, and which procedure decides a proposition, since neither changes what is said.
 * Lean looks in the environment that `readable` makes, where no library has declared an instance: one of the proof library
 * is never found, whatever its priority. Universe levels are not looked at. */

/** Lean of the introspection. Needs `import Lean` and `INSPECT_LEAN`. */
export const SHOWN_LEAN = `
namespace TslShown
open Lean Meta PrettyPrinter

/-- Why a part that has no text of its own is asked for. In the order in which they are reported. -/
inductive Kind where
  | bound (name : Name)
  | numeral (n : Expr)
  | made (e : Expr)
  | leftOut
  | implicit (name : Name) (f : Expr)
  | inst
  deriving Inhabited

structure Part where
  kind : Kind
  /-- The unknown that stands for it, and what the term has there. -/
  unknown : Expr
  real : Expr
  lctx : LocalContext
  insts : LocalInstances
  deriving Inhabited

/-- Two types that have to be equal, asked again once more is known. -/
structure Wait where
  a : Expr
  b : Expr
  lctx : LocalContext
  insts : LocalInstances

structure Ctx where
  /-- What the printer's text has at a place of the term. -/
  texts : SubExpr.PosMap Syntax
  /-- The places that have a piece of the text somewhere in them. -/
  around : Std.HashSet Nat
  /-- The pieces that the printer made, those that it left out or took into another one included. -/
  made : SubExpr.PosMap Elab.Info
  /-- Does the toolchain declare this constant? -/
  leans : Name → Bool
  /-- Does \`TsLean\` or the generated library declare it? -/
  ours : Name → Bool
  /-- An instance that \`TsLean\` or the generated library declares as one. -/
  own : Name → Bool

/-- \`receiver.field\`, which stands for the constant. -/
structure Read where
  const : Name
  field : Name
  receiver : Expr
  lctx : LocalContext
  insts : LocalInstances

structure State where
  parts : Array Part := #[]
  /-- Types to be made equal once more is known. -/
  later : Array Wait := #[]
  reads : Array Read := #[]
  /-- What is hidden for sure: constants whose name the text does not have, types that were needed before anything gave them. -/
  names : Array String := #[]

abbrev M := ReaderT Ctx (StateRefT State MetaM)

def stxAt (pos : SubExpr.Pos) : M (Option Syntax) := return (← read).texts.get? pos

/-- The printer marks each piece of its text with the place in the term that it stands for. It also makes pieces that it leaves
out in the end, like an argument with its default value: only what is in the text counts. -/
partial def textsOf (stx : Syntax) (found : SubExpr.PosMap Syntax := {}) : SubExpr.PosMap Syntax :=
  let found := match stx.getInfo? with
    | some (.synthetic a b _) => if a == b && !found.contains a.byteIdx then found.insert a.byteIdx stx else found
    | _ => found
  stx.getArgs.foldl (fun found s => textsOf s found) found

/-- Is the place \`inner\` the place \`pos\`, or one in it? -/
partial def within (pos : SubExpr.Pos) (inner : Nat) : Bool :=
  inner == pos || (Nat.blt pos inner && within pos (inner / SubExpr.Pos.maxChildren))

/-- A notation of Lean can take the text of a part into its own: \`∃ a b, p\`, \`[a, b]\`. What is in the part is still shown. -/
def absorbed (pos : SubExpr.Pos) : M Bool := return (← read).around.contains pos

partial def headOf (stx : Syntax) : Syntax :=
  if stx.isOfKind \`\`Parser.Term.app then headOf stx[0]
  else if stx.isOfKind \`\`Parser.Term.explicit then headOf stx[1]
  else if stx.isOfKind \`\`Parser.Term.explicitUniv then headOf stx[0]
  else if stx.isOfKind \`\`Parser.Term.paren then headOf stx[1]
  else stx

def unknown (type : Option Expr) (kind : Kind) (real : Expr) : M Expr := do
  let m ← mkFreshExprMVar type (kind := .natural)
  let part := { kind, unknown := m, real, lctx := ← getLCtx, insts := ← getLocalInstances }
  modify fun s => { s with parts := s.parts.push part }
  return m

def same (a b : Expr) : MetaM Bool := do
  try tryCatchRuntimeEx (approxDefEq <| isDefEq a b) fun _ => return false catch _ => return false

def wait (a b : Expr) : M Unit := do
  let w := { a, b, lctx := ← getLCtx, insts := ← getLocalInstances }
  modify fun s => { s with later := s.later.push w }

/-- \`a\` and \`b\` have to be equal: now if Lean finds it, else later. -/
def equal (a b : Expr) : M Unit := do
  unless ← same a b do wait a b

def isDecidable (type : Expr) : MetaM Bool := forallTelescopeReducing type fun _ t => return t.getAppFn.isConstOf \`\`Decidable

/-- Is the variable \`i\` of \`e\` applied, or a field of it read? -/
partial def isUsed (e : Expr) (i : Nat) : Bool := match e with
  | .app f a => f.isBVar && f.bvarIdx! == i || isUsed f i || isUsed a i
  | .proj _ _ b => b.isBVar && b.bvarIdx! == i || isUsed b i
  | .lam _ d b _ | .forallE _ d b _ => isUsed d i || isUsed b (i + 1)
  | .letE _ t v b _ => isUsed t i || isUsed v i || isUsed b (i + 1)
  | .mdata _ b => isUsed b i
  | _ => false

/-- What the text says of the type of a variable that it applies: that it is a function, not from what to what. -/
partial def arrow (real : Expr) : MetaM (Option Expr) := do
  let .forallE n _ b bi ← whnf real | return none
  if b.hasLooseBVars then return none
  let result ← match ← arrow b with
    | some r => pure r
    | none => mkFreshTypeMVar (kind := .natural)
  return some (.forallE n (← mkFreshTypeMVar (kind := .natural)) result bi)

def print (e : Expr) : MetaM String := TslInspect.shown e "a term that Lean cannot print"

/-- An instance by its name, with the instances that it is made of behind it: the name alone may be one of Lean's. -/
def instanceText (real : Expr) : MetaM String := do
  let .const c us := real.getAppFn | print real
  if (← getEnv).isConstructor c || isMatcherCore (← getEnv) c then return ← print real
  let (_, bis, _) ← forallMetaBoundedTelescope (← inferType (.const c us)) real.getAppNumArgs
  let mut parts := #[]
  for a in real.getAppArgs, bi in bis do
    if bi.isInstImplicit then
      let text ← print a
      parts := parts.push (if text.contains ' ' && !text.startsWith "{" then s!"({text})" else text)
  let name ← print real
  -- An explicit argument is in the text already.
  return String.intercalate " " (name :: parts.toList)

def describe (p : Part) : MetaM String := do
  let real ← instantiateMVars p.real
  match p.kind with
  | .bound n => return s!"the type {← print real} of {n.eraseMacroScopes}"
  | .numeral n => return s!"the type {← print real} of the number {← print (← instantiateMVars n)}"
  | .made e => return s!"{← print (← instantiateMVars e)}, of the type {← print real}"
  | .leftOut => return s!"{← print real}, which the text leaves out"
  | .implicit n f => return s!"{n.eraseMacroScopes} := {← print real}, an argument of {← print f}"
  | .inst => return s!"the instance {← instanceText real} of {← print (← instantiateMVars (← inferType real))}"

/-- The type \`t\` is needed now. When it is an unknown, nothing gave it: it is reported, and what the term has is taken. -/
def needed (t : Expr) : M Unit := do
  let t ← instantiateMVars t
  unless t.getAppFn.isMVar do return
  for p in (← get).parts do
    if (← instantiateMVars p.unknown) == t then
      let text ← describe p
      if ← same t p.real then
        modify fun s => { s with names := s.names.push text }
        return

/-- The term at \`pos\` with an unknown for each part that has no text, and its type. -/
partial def go (e : Expr) (pos : SubExpr.Pos) (nil := false) (expected : Option Expr := none) : M (Expr × Expr) := do
  if (← stxAt pos).any fun stx => stx.isOfKind \`\`Parser.Term.omission then return ← unseen e
  match e with
  | .mdata _ e => go e pos
  | .forallE n d b bi =>
    let shown := (← stxAt pos.pushBindingDomain).isSome
    let d' ← if shown then Prod.fst <$> go d pos.pushBindingDomain else if ← grouped d b pos.pushBindingBody then pure d else unknown (some (← inferType d)) (.bound n) d
    withLocalDecl n bi d' fun x => do
      let (b', _) ← go (b.instantiate1 x) pos.pushBindingBody
      return (← mkForallFVars #[x] b', ← inferType e)
  | .lam n d b bi =>
    let shown := (← stxAt pos.pushBindingDomain).isSome
    let d' ← if shown then Prod.fst <$> go d pos.pushBindingDomain else unknown (some (← inferType d)) (.bound n) d
    let expected ← expected.mapM (whnf ·)
    if let some (.forallE _ t _ _) := expected then discard <| same d' t
    if isUsed b 0 then
      let now ← instantiateMVars d'
      if now.getAppFn.isMVar then
        match ← arrow d with
        | some t => discard <| same now t
        | none => needed now
    withLocalDecl n bi d' fun x => do
      let expected := match expected with | some (.forallE _ _ t _) => some (t.instantiate1 x) | _ => none
      let (b', t) ← go (b.instantiate1 x) pos.pushBindingBody (expected := expected)
      return (← mkLambdaFVars #[x] b', ← mkForallFVars #[x] t)
  | .letE n t v b _ =>
    let shown := (← stxAt pos.pushLetVarType).isSome
    let t' ← if shown then Prod.fst <$> go t pos.pushLetVarType else unknown (some (← inferType t)) (.bound n) t
    let (v', tv) ← go v pos.pushLetValue
    equal tv t'
    withLetDecl n t' v' fun x => do
      let (b', tb) ← go (b.instantiate1 x) pos.pushLetBody
      return (← mkLetFVars #[x] b', tb.replaceFVar x v')
  | .proj s i b =>
    let (b', t) ← go b pos.pushProj
    let real ← inferType b
    equal t (← unknown (some (← inferType real)) (.made b) real)
    return (.proj s i b', ← inferType e)
  | .app .. => app e pos nil
  | .const n _ => if (← read).leans n && (← stxAt pos).isNone then return ← unseen e
                  name n e pos; return (e, ← inferType e)
  | .bvar _ | .mvar _ => return (e, ← inferType e)
  | .fvar _ | .sort _ | .lit _ => if (← stxAt pos).isSome then return (e, ← inferType e) else unseen e
where
  /-- Nothing in the text stands for \`e\`. -/
  unseen (e : Expr) : M (Expr × Expr) := do
    let type ← inferType e
    return (← unknown (some type) .leftOut e, type)
  /-- \`(a b : T)\`: the type stands behind the last name. -/
  grouped (d b : Expr) (pos : SubExpr.Pos) : M Bool := do
    let .forallE _ d' b' _ := b | return false
    if d' != d then return false
    return (← stxAt pos.pushBindingDomain).isSome || (← grouped d b' pos.pushBindingBody)
  /-- The type of the values that a function of ours throws is a parameter \`ε\` of it. The translator leaves it open where the
  function throws none of the program's. -/
  thrown (n : Name) (d f : Expr) : M Bool := do
    let .const c _ := f | return false
    return n == \`ε && d.isSort && (← read).ours c
  /-- The text at \`pos\` has to have the name \`n\`. -/
  name (n : Name) (e : Expr) (pos : SubExpr.Pos) : M Unit := do
    if (← read).leans n then return
    let some stx ← stxAt pos | note n
    let user := (privateToUserName? n).getD n
    if user != n && (← getEnv).contains user then return ← note n
    match headOf stx with
    | .ident _ _ x _ => if x.eraseMacroScopes != user && x != \`_root_ ++ user then note n
    | _ => note n
  note (n : Name) : M Unit := do
    let text := toString ((privateToUserName? n).getD n)
    modify fun s => if s.names.contains text then s else { s with names := s.names.push text }
  app (e : Expr) (pos : SubExpr.Pos) (nil : Bool) : M (Expr × Expr) := do
    let f := e.getAppFn
    let args := e.getAppArgs
    let env ← getEnv
    let argPos (i : Nat) := pos.pushNaryArg args.size i
    let stx ← match ← stxAt pos with
      | some stx => pure stx
      | none =>
        if !nil && !(← absorbed pos) then return ← unseen e
        pure <| match (← read).made.get? pos with
          | some (.ofTermInfo i) => i.stx
          | some (.ofDelabTermInfo i) => i.stx
          | _ => .missing
    let kind := (headOf stx).getKind
    if let .const c us := f then
      if let (\`\`OfNat.ofNat, #[t, .lit n, i]) := (c, args) then
        let n := Expr.lit n
        let t' ← unknown (some (mkSort us[0]!.succ)) (.numeral e) t
        let i' ← unknown (some (mkApp2 (.const \`\`OfNat us) t' n)) .inst i
        return (mkApp3 f t' n i', t')
      if let some (.ctorInfo ctor) := env.find? c then
        if args.size == ctor.numParams + ctor.numFields && (kind == \`\`Parser.Term.structInst || kind == \`\`Parser.Term.anonymousCtor) then
          -- \`{ a := x }\`, \`(a, b)\`: neither the structure nor its constructor has a name in the text.
          let real ← inferType e
          let t' ← unknown (some (← inferType real)) (.made e) real
          let mut type ← instantiateForall (← inferType f) (args.extract 0 ctor.numParams)
          for i in [ctor.numParams : args.size] do
            let .forallE _ d b _ ← whnf type | break
            unless ← isProof args[i]! do
              let (_, ta) ← go args[i]! (argPos i)
              equal ta d
            type := b.instantiate1 args[i]!
          return (e, t')
    let isMatch := isMatcherCore env (f.constName?.getD .anonymous) && kind == \`\`Parser.Term.match
    -- \`1.5\` is \`OfScientific.ofScientific 15 true 1\` and \`'a'\` is \`Char.ofNat 97\`: the text has all of it. A raw number elsewhere is
    -- a part like any other.
    let isLiteral := (f.isConstOf \`\`OfScientific.ofScientific && kind == scientificLitKind) || (f.isConstOf \`\`Char.ofNat && kind == charLitKind)
    let isRead := kind == \`\`Parser.Term.proj
    -- The field, and where the term has what stands before it.
    let mut field : Option (Name × Nat) := none
    let mut (f', type) ← if f.isConst then pure (f, ← inferType f) else go f (pos.pushNaryFn args.size)
    if let .const c _ := f then
      if !isMatch && !isRead then name c e pos
      if isRead then
        if let .ident _ _ x _ := (headOf stx)[2] then
          let receiver := match (headOf stx)[0].getInfo? with | some (.synthetic a _ _) => a.byteIdx | _ => 0
          field := some (x.eraseMacroScopes, receiver)
        else note c
    let info? ← if isMatch then getMatcherInfo? f.constName! else pure none
    for a in args, i in [0:args.size] do
      needed (← whnf type)
      let .forallE n d b bi ← whnf type | throwError "an argument of no function"
      -- \`[a, b]\` ends without a piece for its end.
      let nil := a.isAppOfArity \`\`List.nil 1 && (f.isConstOf \`\`List.cons || f.isConstOf \`\`List.toArray)
      let shown := nil || (← stxAt (argPos i)).isSome || (bi.isExplicit && (← absorbed (argPos i)))
      let a' ← if ← isProof a then pure a
        else if ← isDecidable (← inferType a) then pure a
        else if info?.any (·.getMotivePos == i) then
          -- The type of what a \`match\` gives.
          lambdaTelescope a fun xs t => do
            if t.hasAnyFVar (fun v => xs.contains (.fvar v)) then return a
            mkLambdaFVars xs (← unknown (some (← inferType t)) (.made e) t)
        else if shown then
          let (a', ta) ← go a (argPos i) nil d
          if let some (x, _) := field.filter fun (_, receiver) => receiver == 0 || within (argPos i) receiver then
            field := none
            let r := { const := f.constName!, field := x, receiver := a', lctx := ← getLCtx, insts := ← getLocalInstances }
            modify fun s => { s with reads := s.reads.push r }
            wait ta d
          else equal ta d
          pure a'
        else if isLiteral && bi.isExplicit then pure a
        else if ← thrown n d f then pure a
        else unknown (some d) (if bi.isInstImplicit then .inst else .implicit n f) a
      f' := mkApp f' a'
      type := b.instantiate1 a'
    return (f', type)

/-- \`u.x\` is the constant: no type on the way from that of \`u\` to the one that the constant belongs to has an \`x\` of its own. -/
def meant (r : Read) : MetaM Bool := do
  let user := (privateToUserName? r.const).getD r.const
  let mut t := (← instantiateMVars (← inferType r.receiver)).consumeMData.headBeta
  repeat
    let .const s _ := t.getAppFn | return false
    let s := (privateToUserName? s).getD s
    if s ++ r.field == user then return true
    if (← getEnv).contains (s ++ r.field) then return false
    match ← delta? t with
      | some t' => t := t'.headBeta
      | none => return false
  return false

/-- An instance that Lean or one of our libraries declares, whose type fixes all of it but the instances in it, and these are such
ones too; or a variable of the statement. -/
partial def standard (own leans : Name → Bool) (i : Expr) : MetaM Bool := do
  let i ← instantiateMVars i
  let f := i.getAppFn
  if f.isFVar then return i.isFVar
  let .const c us := f | return false
  -- The \`sizeOf\` that Lean makes for a type is one, though its module does not say so.
  let sizes := c matches .str _ "_sizeOf_inst" && leans c
  unless own c || sizes || isInstanceCore (← getEnv) c do return false
  let (xs, bis, t) ← forallMetaBoundedTelescope (← inferType (.const c us)) i.getAppNumArgs
  unless ← same t (← inferType i) do return false
  for x in xs, bi in bis, a in i.getAppArgs do
    if ← isProof a then continue
    if ← isDecidable (← inferType a) then continue
    if bi.isInstImplicit then
      unless ← standard own leans a do return false
    else
      if (← instantiateMVars x).hasExprMVar then return false
      unless ← same x a do return false
  return true

/-- An instance for the class \`type\`: the one that Lean finds, if any. It looks through reducible names alone, and only its own
modules say here which those are. -/
def find (leans : Name → Bool) (type : Expr) : MetaM (Option Expr) := do
  let type ← deltaExpand type (!leans ·)
  match ← (try trySynthInstance type catch _ => pure .undef) with
  | .some i => return some i
  | _ => return none

/-- Is it the instance that Lean finds for its class, or one of ours, which Lean does not know here? -/
def usual (own leans : Name → Bool) (real : Expr) : MetaM Bool := do
  if let some i ← find leans (← instantiateMVars (← inferType real)) then
    if ← same i real then return true
    let c := real.getAppFn.constName?.getD .anonymous
    if !(own c || i.getAppFn.isConstOf c) then return false
  standard own leans real

/-- Makes known what follows from what is shown; the parts that do not. -/
def solve (own leans : Name → Bool) (s : State) : MetaM (Array String) := do
  let mut parts := s.parts
  let mut later := s.later
  let mut out := s.names
  let rank : Kind → Int | .bound _ => 0 | .numeral _ => 1 | .made _ | .leftOut => 2 | .implicit .. => 3 | .inst => 4
  repeat
    let mut moved := false
    -- What waits.
    let mut left := #[]
    for w in later do
      let a ← instantiateMVars w.a
      if a.getAppFn.isMVar then left := left.push w
      else if ← withLCtx w.lctx w.insts (do same (← Core.betaReduce a) (← Core.betaReduce (← instantiateMVars w.b))) then moved := true
      else left := left.push w
    later := left
    -- Instances that Lean finds, and those that are ours.
    let mut rest := #[]
    for p in parts do
      -- Whether it is known and right, and whether this says more than before.
      let (r, more) ← withLCtx p.lctx p.insts do
        let u ← instantiateMVars p.unknown
        if !u.hasExprMVar then
          return (some (← same u p.real), true)
        unless p.kind matches .inst do return (none, false)
        let type ← instantiateMVars (← inferType u)
        if let some i ← find leans type then
          -- With an unknown in it, it is as far as the text goes: what the term has there is not taken from the comparison.
          if ← withoutModifyingState (same i p.real) then
            if i.hasExprMVar then return (none, u.isMVar && (← same u i))
            discard <| same u i
            return (some true, true)
        if type.hasExprMVar then return (none, false)
        return (some ((← usual own leans p.real) && (← same u p.real)), true)
      if more then moved := true
      match r with
      | some true => pure ()
      | some false =>
        out := out.push (← withLCtx p.lctx p.insts (describe p))
        withLCtx p.lctx p.insts <| discard <| same p.unknown p.real
      | none => rest := rest.push p
    parts := rest
    if moved then continue
    -- What Lean takes when nothing else says.
    for p in parts do
      if moved then break
      unless p.kind matches .inst && (← instantiateMVars p.unknown).getAppFn.isMVar do continue
      let some c := p.real.getAppFn.constName? | continue
      let some cls := (← inferType p.real).getAppFn.constName? | continue
      unless (← getDefaultInstances cls).any (·.1 == c) do continue
      moved ← withLCtx p.lctx p.insts do
        let i ← mkConstWithFreshMVarLevels c
        let (xs, _, t) ← forallMetaTelescope (← inferType i)
        if ← same (← inferType p.unknown) t then same p.unknown (mkAppN i xs) else return false
    if moved then continue
    if parts.isEmpty then break
    -- Nothing says it: it is reported, and what follows from it is not.
    -- One that waits for another is not the reason.
    let mut k := 0
    let mut best : Int := 100
    for p in parts, i in [0:parts.size] do
      let r ← if p.kind matches .inst then
          -- One that nobody would take for this class is a reason of its own, whatever else is open.
          pure (if ← withLCtx p.lctx p.insts (usual own leans p.real) then rank p.kind else -1)
        else pure (rank p.kind + (if (← instantiateMVars p.unknown).getAppFn.isMVar then 0 else 10))
      if r < best then (k, best) := (i, r)
    let p := parts[k]!
    out := out.push (← withLCtx p.lctx p.insts (describe p))
    unless ← withLCtx p.lctx p.insts (same p.unknown p.real) do parts := parts.eraseIdx! k
  for r in s.reads do
    unless ← withLCtx r.lctx r.insts (meant r) do out := out.push (toString ((privateToUserName? r.const).getD r.const))
  return out.foldl (fun once x => if once.contains x then once else once.push x) #[]

/-- \`e\` with everything written out: each argument, the type of each variable and number, no notation. -/
def full (e : Expr) (unprinted : String) : MetaM String :=
  withOptions (fun o => (((((o.setBool \`pp.explicit true).setBool \`pp.funBinderTypes true).setBool \`pp.numericTypes true).setBool
    \`pp.structureInstances false).setBool \`pp.letVarTypes true).setBool \`pp.deepTerms true) do
    TslInspect.shown e unprinted

/-- What the text of \`e\` does not show. \`type\`: that of the whole, when the reader has it. -/
def hidden (own leans ours : Name → Bool) (e : Expr) (type : Option Expr := none) : MetaM (Array String) := do
  let e := TslInspect.plain e
  let (text, made) ← withOptions (·.setBool \`pp.structureInstances.defaults true) <| PrettyPrinter.delabCore e (delab := PrettyPrinter.Delaborator.delab)
  let texts := textsOf text
  let mut around : Std.HashSet Nat := {}
  for (pos, _) in texts do
    let mut p : Nat := pos
    while p > 0 && !around.contains p do
      around := around.insert p
      p := p / SubExpr.Pos.maxChildren
  let walk : M Unit := do
    let (_, found) ← go e .root (expected := type)
    if let some type := type then equal found type
  let (_, s) ← (walk.run { texts, around, made, leans, own, ours }).run {}
  solve own leans s

/-- What the text of the definition \`value\` does not show. Its signature \`type\` has the types of its parameters and its result. -/
partial def hiddenInValue (own leans ours : Name → Bool) (type value : Expr) : MetaM (Array String) := do
  match type, value with
  | .forallE _ d t _, .lam n _ b bi => withLocalDecl n bi d fun x => hiddenInValue own leans ours (t.instantiate1 x) (b.instantiate1 x)
  | _, _ => hidden own leans ours value type

end TslShown
`
