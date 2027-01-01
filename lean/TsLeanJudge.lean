import Lean

namespace TslInspect
open Lean

def setting (name : String) : IO String := do
  let some value ← IO.getEnv name | throw (IO.userError s!"{name} is not set")
  return value

/-- Runs `act` with the function that writes a line of the report. A run that
throws leaves the report without its closing line. No definition is unfolded by
the constant `_sunfold` beside it, which any library can declare. -/
def reporting (act : (String → IO Unit) → CoreM Unit) : CoreM Unit := do
  let key ← setting "TSL_INSPECT_KEY"
  let out ← IO.FS.Handle.mk (← setting "TSL_INSPECT_REPORT") .write
  let count ← IO.mkRef 0
  out.putStrLn s!"BEGIN {key}"
  withOptions (·.setBool `smartUnfolding false) <| act fun line => do
    count.modify (· + 1)
    out.putStrLn line
  out.putStrLn s!"END {key} {← count.get}"
  out.flush

/-- For a function that gives back a field of its last argument: the type of
that argument, the number of arguments before it, and the place of the field. -/
def projection? (env : Environment) (name : Name) : Option (Name × Nat × Nat) := do
  let rec body (e : Expr) (binders : Nat) : Option (Name × Nat × Nat) :=
    match e with
    | .lam _ _ e _ => body e (binders + 1)
    | .proj s i (.bvar 0) => if binders == 0 then none else some (s, binders - 1, i)
    | _ => none
  body (← (← env.find? name).value? (allowOpaque := true)) 0

/-- What the kernel's constants say of the structure `name`: its fields are the
arguments of its one constructor, by their names and in their order, and
`name.field` is a function that gives back that argument. `none` when one of
these functions does something else, or is not there (a private field).

No field is said to be a parent. Lean leaves a parent out where it can
(`s.toA.x` is shown as `s.x`), and `s.x` may be another function. -/
def structureOf? (env : Environment) (name : Name) : Option StructureInfo := do
  let some (.inductInfo { ctors := [ctor], numIndices := 0, .. }) := env.find? name | none
  let some (.ctorInfo c) := env.find? ctor | none
  let rec arguments (e : Expr) (left : Nat) (found : Array Name) : Option (Array Name) :=
    match left, e with
    | 0, _ => some found
    | n + 1, .forallE x _ body _ => arguments body n (found.push x)
    | _, _ => none
  let fields := (← arguments c.type (c.numParams + c.numFields) #[]).extract c.numParams
  for (field, i) in fields.zipIdx do
    guard (field.isAtomic && projection? env (name ++ field) == some (name, c.numParams, i))
  let info := fields.map fun field => { fieldName := field, projFn := name ++ field, subobject? := none, binderInfo := .default }
  return { structName := name, fieldNames := fields, fieldInfo := info.qsort StructureFieldInfo.lt }

/-- The structures that the modules of `env` name, as the kernel's constants
have them. The toolchain's are no exception: a library can add a function
`S.x` to a structure `S` of the toolchain. -/
unsafe def structuresUnsafe (env : Environment) (entries : Array (Array EnvExtensionEntry)) : Array (Array EnvExtensionEntry) :=
  let said : Array (Array StructureInfo) := unsafeCast entries
  unsafeCast (said.map (·.filterMap (structureOf? env ·.structName)))

@[implemented_by structuresUnsafe]
opaque structures (env : Environment) (entries : Array (Array EnvExtensionEntry)) : Array (Array EnvExtensionEntry)

/-- Is `m` a module of Lean's? `here` is the environment of this program, which has our own module too when that is loaded and not
read as text, and a library can have a module of that name. -/
def ofLean (here : Environment) (m : Name) : Bool := m != `TsLeanJudge && (here.getModuleIdx? m).isSome

/-- `f` for every extension: its entries, by module, and its state. -/
def withEntries (env : Environment) (f : Name → Array (Array EnvExtensionEntry) → Array (Array EnvExtensionEntry)) : IO Environment := do
  let mut env := env
  for ext in ← persistentEnvExtensionsRef.get do
    env := ext.toEnvExtension.modifyState (asyncMode := .sync) env fun own => { own with importedEntries := f (privateToUserName ext.name) own.importedEntries }
  return env

/-- The state of every environment extension as the toolchain alone has it
(`here`, which imports nothing else): a notation, an unexpander or an option
of a library is not there. What its modules say of their own constants is in
their entries, as data (`onlyBorneOut`). -/
def withToolchainExtensions (here env : Environment) : IO Environment := do
  let mut env := env
  for ext in ← persistentEnvExtensionsRef.get do
    let state := (ext.toEnvExtension.getState (asyncMode := .sync) here).state
    env := ext.toEnvExtension.modifyState (asyncMode := .sync) env fun own => { own with state }
  return env

/-- `env` with two things only of what the modules of a library say of their
constants:

- which type is a structure: what else there is to know of it comes from the
  kernel's constants (`structureOf?`);
- which constant Lean made as a `casesOn` with fewer cases: the introspection
  asks it of the generated library alone, whose modules are ours, to leave these
  out of what a function reaches (`sharedAux`).

Whatever else they say, for the printer, for the unfolding of a type or for a
tactic, is as if it had not been said. Lean keeps a second copy of the entries,
for the level `server`, which this leaves alone. It is asked for three things
that say nothing of what a declaration is: its place in the source (reported as
a line), its documentation, and the notes of linters. -/
def onlyBorneOut (here env : Environment) : IO Environment :=
  let toolchain := env.header.moduleNames.map (ofLean here)
  let ofToolchain (i : Nat) : Bool := toolchain[i]?.getD false
  withEntries env fun name entries =>
    if name == `Lean.structureExt then structures env entries
    else if name == `Lean.sparseCasesOnExt then entries
    else entries.mapIdx fun i own => if ofToolchain i then own else #[]

/-- What Lean itself makes of the patterns of the matcher `name`, when the
kernel finds both equal; `none` when they differ or Lean makes nothing. -/
def checkedMatcher (name : Name) (info : Meta.Match.MatcherInfo) : MetaM (Option Meta.Match.MatcherInfo) := do
  let own := `_tslMatch.match_1
  let env ← getEnv
  try
    setEnv (Meta.Match.Extension.addMatcherInfo env name info)
    tryCatchRuntimeEx
      (do
        let ci ← getConstInfo name
        Meta.forallBoundedTelescope ci.type info.arity fun xs _ => do
          let theirs := mkAppN (← mkConstWithLevelParams name) xs
          let some app ← Meta.matchMatcherApp? theirs | return none
          let made ← Meta.Match.mkMatcher { ← Meta.Match.getMkMatcherInputInContext app (unfoldNamed := true) with matcherName := own }
          let ours ← instantiateMVars made.matcher
          made.addMatcher
          let some mine ← Meta.getMatcherInfo? own | return none
          let ours := mkAppN ours (xs.extract info.numParams xs.size)
          if mine.numParams != info.numParams || xs.size != info.arity || ours.hasMVar then return none
          return if Kernel.isDefEqGuarded (← getEnv) (← getLCtx) theirs ours then some mine else none)
      fun _ => return none
  finally
    setEnv env

/-- The environment that the theorems are read from: `env`, with no more of what
a library says than `onlyBorneOut` leaves, and with the matchers of the modules
outside the toolchain, without which a `match` is printed as a call. A module
says which constant is one, and Lean prints its arguments as the arms of a
`match`, whatever the constant does with them: so only one that does what
Lean's own does for the same patterns is taken (`checkedMatcher`), and any other
is printed as the call it is. For this Lean may use all that the module says:
the kernel compares what it makes. -/
def readable (here env : Environment) : CoreM Environment := do
  let options := fun (o : Options) => o.set `bootstrap.genMatcherCode false
  let before ← getEnv
  setEnv env
  let mut found ← onlyBorneOut here env
  try
    for (i, m) in env.header.moduleNames.mapIdx (·, ·) do
      if ofLean here m then continue
      for e in Meta.Match.Extension.extension.getModuleEntries env i do
        if env.getModuleIdxFor? e.name != some i then continue
        if let some info ← withOptions options <| (checkedMatcher e.name e.info).run' then
          found := Meta.Match.Extension.addMatcherInfo found e.name info
  finally
    setEnv before
  return found

/-- `e` without metadata at any depth. -/
partial def plain (e : Expr) : Expr :=
  e.replace fun
    | .mdata _ e => some (plain e)
    | _ => none

/-- An expression as text, or `unprinted` when Lean cannot print it, which it
says of a deep one. Its metadata goes first: options for the printer
are kept there, and one of them can leave out what the statement is about.
A field that has its default value is shown: Lean finds that value by the name
of a constant, which any library can declare. -/
def shown (e : Expr) (unprinted : String) : MetaM String := do
  withOptions (·.setBool `pp.structureInstances.defaults true) do
    tryCatchRuntimeEx (toString <$> PrettyPrinter.ppExpr (plain e)) fun _ => return unprinted

/-- The libraries that declare `modules`, as data. -/
def libraries (modules : Array Name) : CoreM Environment := do
  searchPathRef.set (System.SearchPath.parse (← setting "TSL_INSPECT_PATH"))
  let here ← getEnv
  let env ← importModules (modules.map ({ module := · })) {} (loadExts := false)
  withToolchainExtensions here env

end TslInspect


namespace TslKernelAudit
open Lean

def sortNames (xs : Array Name) : Array Name := xs.qsort (·.toString < ·.toString)

def moduleOf (env : Environment) (n : Name) : Option Name :=
  (env.getModuleIdxFor? n).map fun i => env.header.moduleNames[i.toNat]!

/-- The running toolchain's library directory (`<sysroot>/lib/lean`). -/
def toolchainLibDir : IO System.FilePath := do
  let sysroot := (← IO.appDir).parent.getD "."
  IO.FS.realPath (sysroot / "lib" / "lean")

/-- The modules of the Lean toolchain: their `.olean` is under the running
`lean`'s `lib/lean`. Trusted, never replayed. -/
def toolchainModules (env : Environment) : IO NameSet := do
  let pre := (← toolchainLibDir).toString ++ System.FilePath.pathSeparator.toString
  let mut out : NameSet := {}
  for m in env.header.moduleNames do
    let path ← IO.FS.realPath (← findOLean m)
    if path.toString.startsWith pre then out := out.insert m
  return out

/-- Modules loaded from outside the toolchain under a name the toolchain also
has: such a module replaces the trusted one, so nothing is trusted. -/
def shadowedModules (env : Environment) (trusted : NameSet) : IO (Array Name) := do
  let dir ← toolchainLibDir
  let mut out := #[]
  for m in env.header.moduleNames do
    if !trusted.contains m && (← (modToFilePath dir m "olean").pathExists) then out := out.push m
  return out

/-- The prefix of the fresh names the replay gives theorem copies. It is
reserved: a constant outside the toolchain under it could collide with a
copy and replace it in the replay set, so such a constant is refused
(`Outside.reserved`). -/
def auditCopyPrefix : Name := `_tslAuditCopy

/-- The fresh name under which a copy of theorem `n` is replayed. -/
def auditCopyName (n : Name) : Name := auditCopyPrefix ++ n

/-- A theorem renamed for the replay (its proof checked against its type). -/
def renamedTheorem (fresh : Name) : ConstantInfo → Option ConstantInfo
  | .thmInfo t => some (.thmInfo { t with name := fresh, all := [fresh] })
  | _ => none

/-- The constants the modules outside the toolchain declare, read from each
module's OWN `.olean` data (`ModuleData.constNames` / `constants`), not
from the merged environment. `importModules` (`finalizeImport`, v4.34.0)
accepts a second declaration of a name when one "subsumes" the other (a
theorem over an axiom of the same name, type and universe levels; a theorem
over a theorem with the same `all`), keeps the FIRST module as the owner
(`const2ModIdx.insertIfNew`) and may keep the LATER constant: a module that
re-declares a toolchain axiom as a theorem would otherwise be shown by
`env.find?` / `getModuleIdxFor?` as the toolchain's constant, trusted and
never replayed.

- A second copy of a theorem with the same type, universe levels and `all`
  as the owner module's copy (Lean realizes an equation lemma such as
  `f.eq_1` in every module that needs it) is accepted: every such copy is
  in `copies` and is replayed under a fresh name, so its proof is checked
  whichever copy the environment kept.
- Every other re-declaration is in `redeclared`, and refused.
- A constant under the reserved `auditCopyPrefix` is in `reserved`, and
  refused: its name could equal a copy's fresh name. -/
structure Outside where
  consts : Std.HashMap Name ConstantInfo := {}
  /-- The module whose `.olean` declares the constant (the first one). -/
  declModule : Std.HashMap Name Name := {}
  /-- The accepted theorem copies of a name, renamed (see `auditCopyName`). -/
  copies : Std.HashMap Name (Array ConstantInfo) := {}
  /-- (constant, re-declaring module, module the environment attributes it to) -/
  redeclared : Array (Name × Name × Name) := #[]
  /-- (constant, declaring module) for each constant under `auditCopyPrefix` -/
  reserved : Array (Name × Name) := #[]

def Outside.contains (o : Outside) (n : Name) : Bool := o.consts.contains n

/-- The constant as the module outside the toolchain declares it, else as the
environment has it. -/
def Outside.find? (o : Outside) (env : Environment) (n : Name) : Option ConstantInfo :=
  match o.consts[n]? with
  | some ci => some ci
  | none => env.find? n

/-- The constant `n` as module `j`'s own `.olean` declares it. -/
def ownCopy (env : Environment) (j : ModuleIdx) (n : Name) : Option ConstantInfo := do
  let md ← env.header.moduleData[j.toNat]?
  let k ← md.constNames.findIdx? (· == n)
  md.constants[k]?

def sameTheorem (a b : ConstantInfo) : Bool :=
  match a, b with
  | .thmInfo x, .thmInfo y => x.name == y.name && x.type == y.type && x.levelParams == y.levelParams && x.all == y.all
  | _, _ => false

def outsideDecls (env : Environment) (trusted : NameSet) : Outside := Id.run do
  let mut out : Outside := {}
  let mut copyIdx : Nat := 0
  for m in env.header.moduleNames do
    if trusted.contains m then continue
    let some i := env.getModuleIdx? m | continue
    let some md := env.header.moduleData[i.toNat]? | continue
    for n in md.constNames, ci in md.constants do
      if auditCopyPrefix.isPrefixOf n then
        out := { out with reserved := out.reserved.push (n, m) }
      let some j := env.getModuleIdxFor? n
        | out := { out with redeclared := out.redeclared.push (n, m, `«<none>») }
      if j.toNat == i.toNat then
        out := { out with consts := out.consts.insert n ci, declModule := out.declModule.insert n m }
        continue
      let owner := env.header.moduleNames[j.toNat]!
      match ownCopy env j n with
      | some orig =>
        if sameTheorem ci orig then
          copyIdx := copyIdx + 1
          let fresh := auditCopyName (Name.mkNum (`copy ++ m) copyIdx ++ n)
          if let some c := renamedTheorem fresh ci then
            out := { out with copies := out.copies.insert n ((out.copies.getD n #[]).push c),
                              declModule := out.declModule.insert fresh m }
        else
          out := { out with redeclared := out.redeclared.push (n, m, owner) }
      | none => out := { out with redeclared := out.redeclared.push (n, m, owner) }
  return out

def redeclaredMessage (r : Name × Name × Name) : String :=
  s!"{r.1} (module {r.2.1}) redeclares a constant of module {r.2.2}"

def reservedDetail : String :=
  s!"a constant under the prefix {auditCopyPrefix}, which the kernel replay reserves for the fresh names of theorem copies"

def reservedMessage (r : Name × Name) : String :=
  s!"{r.1} (module {r.2}): {reservedDetail}"

/-- Every constant outside the toolchain reached from `roots` (roots
included), following used constants, mutual blocks, constructors and
recursors: what the replay must re-check for the roots to be kernel-checked. -/
def closureOutside (out : Outside) (roots : List Name) : Std.HashMap Name ConstantInfo := Id.run do
  let mut consts : Std.HashMap Name ConstantInfo := {}
  let mut seen : NameSet := {}
  let mut work := roots
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      -- Every accepted copy of a theorem reached is replayed too.
      for c in out.copies.getD n #[] do
        consts := consts.insert c.name c
        work := c.getUsedConstantsAsSet.toList ++ work
      let some ci := out.consts[n]? | continue
      consts := consts.insert n ci
      let mut more := ci.getUsedConstantsAsSet.toList
      match ci with
      | .inductInfo i => more := i.all ++ i.ctors ++ more
      | .ctorInfo c => more := c.induct :: more
      | .recInfo r => more := r.all ++ more
      | _ => pure ()
      work := more ++ work
  return consts

/-- The declaration named in the innermost `while replaying declaration '…'`
of a replay error: the one the kernel rejected (its dependencies are replayed
first, so the innermost name is the culprit, not a dependent). -/
def rejectedName (err : String) : String :=
  match (err.splitOn "while replaying declaration '").getLast? with
  | some tail => if err.startsWith tail then "" else String.ofList (tail.toList.takeWhile (· != '\''))
  | none => ""

/-- Replay `consts` through the kernel into a fresh environment importing only
the `trusted` modules. `none`: every constant was accepted. -/
def replay (trusted : NameSet) (consts : Std.HashMap Name ConstantInfo) : IO (Option String) := do
  let base ← importModules (sortNames trusted.toList.toArray |>.map ({ module := · })) {} (loadExts := false)
  for m in base.header.moduleNames do
    if !trusted.contains m then
      return some s!"the replay base imports {m}, which is not a toolchain module"
  -- A theorem whose name the toolchain also declares (an equation lemma both
  -- realized) is replayed under a fresh name: `replay` skips a theorem that
  -- is already in the environment with the same statement, unchecked. Any
  -- other constant of a toolchain name is rejected by the kernel as declared.
  let mut todo : Std.HashMap Name ConstantInfo := {}
  for (n, ci) in consts.toList do
    match (if base.contains n then renamedTheorem (auditCopyName n) ci else none) with
    | some c => todo := todo.insert c.name c
    | none => todo := todo.insert n ci
  match ← (base.toKernelEnv.replay todo).toBaseIO with
  | .ok _ => return none
  | .error err => return some (toString err)

end TslKernelAudit



namespace TslLookalike
open Lean

/-- What each character looks like (`lookalikes-table.ts`). -/
def table : String := "y=13 13,11=4w 1b 6f4,1c=27,1d=30,21=30,2o=13,31=36 32,3g=30,4g=w,4h=2x,4i=2r mw,4l=2h mt,4m=6fj,4t=,4v=jt,4y=43i,50=13,51=qk,54=18,55=4xf,56=4w,58=30 1b 1g,59=30 1b 1e,5a=1f 1b 1g,5c=1t lc,5d=1t ld,5e=1t le,5f=1t lf,5g=1t lk,5h=1t lm,5i=1t 1x,5j=1v me,5k=1x lc,5l=1x ld,5m=1x le,5n=1x lk,5o=30 lc,5p=30 ld,5q=30 le,5r=30 lk,5s=1w mt,5t=26 lf,5u=27 lc,5v=27 ld,5w=27 le,5x=27 lf,5y=27 lk,5z=3c,60=27 mw,61=2d lc,62=2d ld,63=2d le,64=2d lk,65=2h ld,68=2p lc,69=2p ld,6a=2p le,6b=2p lf,6c=2p lk,6d=2p lm,6e=2p 2t,6f=2r me,6g=2t lc,6h=2t ld,6i=2t le,6j=2t lk,6k=2x lc,6l=2x ld,6m=2x le,6n=2x lk,6o=6pu mt,6p=32 lf,6q=33 lc,6r=33 ld,6s=33 le,6t=33 lf,6u=33 lk,6w=33 mw,6x=39 lc,6y=39 ld,6z=39 le,70=39 lk,71=3d ld,72=34,73=3d lk,74=1t lg,75=2p lg,76=1t li,77=2p li,78=1t mg,79=2p mg,7a=1v ld,7b=2r ld,7c=1v le,7d=2r le,7e=1v lj,7f=2r lj,7g=1v li,7h=2r li,7i=1w li,7j=2s li,7k=1w mt,7l=2s mt,7m=1x lg,7n=2t lg,7o=1x li,7p=2t li,7q=1x lj,7r=2t lj,7s=1x mg,7t=2t mg,7u=1x li,7v=2t li,7w=1z le,7x=2v le,7y=1z li,7z=2v li,80=1z lj,81=2v lj,82=1z me,83=2v me,84=20 le,85=2w le,86=20 mt,87=2w mt,88=30 lf,89=2x lf,8a=30 lg,8b=2x lg,8c=30 li,8d=2x li,8e=30 mg,8f=2x mg,8g=30 lj,8h=2x,8i=30 22,8j=2x 2y,8k=22 le,8l=2y le,8m=23 me,8n=2z me,8p=24 ld,8q=30 ld,8r=24 me,8s=30 me,8t=24 li,8u=30 li,8v=24 53,8w=30 53,8x=24 mw,8y=30 mw,8z=26 ld,90=32 ld,91=26 me,92=32 me,93=26 li,94=32 li,95=13 32,97=32 mh,98=27 lg,99=33 lg,9a=27 li,9b=33 li,9c=27 ld ld,9d=33 ld ld,9e=27 1x,9f=33 2t,9g=2a ld,9h=36 ld,9i=2a me,9j=36 me,9k=2a li,9l=36 li,9m=2b ld,9n=37 ld,9o=2b le,9p=37 le,9q=2b me,9r=37 me,9s=2b li,9t=37 li,9u=2c me,9v=38 me,9w=2c li,9x=38 li,9y=2c mt,9z=38 mt,a0=2d lf,a1=39 lf,a2=2d lg,a3=39 lg,a4=2d li,a5=39 li,a6=2d lm,a7=39 lm,a8=2d ld ld,a9=39 ld ld,aa=2d mg,ab=39 mg,ac=2f le,ad=3b le,ae=2h le,af=3d le,ag=2h lk,ah=2i ld,ai=3e ld,aj=2i lj,ak=3e lj,al=2i li,am=3e li,an=2u,ao=2q mt,ap=13 1u,aq=2q lg,ar=2q lg,as=2q,av=1v 13,ax=1w mt,ay=13 1w,az=2s lg,b0=2s lg,b1=2v,b5=1y me,b6=2u,b7=1z 13,ba=30,bb=30 mt,bc=23 13,bd=2z lw,be=30 mt,bf=qj mw,bh=26 me,bi=32 mh,bj=27 mt,bk=27 m3,bl=33 m3,bo=13 28,bp=34 lw,bq=2a,br=1e,bv=38 me,bw=13 2c,bx=38 lw,by=2c mg,bz=2d m3,c0=39 m3,c3=13 2h,c4=3d lw,c5=2i mt,c6=3e mt,c7=1f,cb=1e mt,cc=1h,cd=37,cf=34,cg=30,ch=30 30,cj=x,ck=1w 2i li,cl=1w 3e li,cm=2s 3e li,cn=24 22,co=24 2y,cp=30 2y,cq=26 22,cr=26 2y,cs=32 2y,ct=1t li,cu=2p li,cv=30 li,cw=2x li,cx=27 li,cy=33 li,cz=2d li,d0=39 li,d1=2d lk lg,d2=39 lk lg,d3=2d lk ld,d4=39 lk ld,d5=2d lk li,d6=39 lk li,d7=2d lk lc,d8=39 lk lc,da=1t lk lg,db=2p lk lg,dc=1t lj lg,dd=2p lj lg,de=1t 1x lg,df=2p 2t lg,dg=1z mt,dh=2v mt,di=1z li,dj=2v li,dk=23 li,dl=2z li,dm=27 mg,dn=33 mg,do=27 mg lg,dp=33 mg lg,dq=1f li,dr=f1 li,ds=2y li,dt=1w 2i,du=1w 3e,dv=2s 3e,dw=1z ld,dx=2v ld,e0=26 lc,e1=32 lc,e2=1t lm ld,e3=2p lm ld,e4=1t 1x ld,e5=2p 2t ld,e6=27 mw ld,e7=33 mw ld,e8=1t lr,e9=2p lr,ea=1t le,eb=2p le,ec=1x lr,ed=2t lr,ee=1x le,ef=2t le,eg=30 lr,eh=2x lr,ei=30 le,ej=2x le,ek=27 lr,el=33 lr,em=27 le,en=33 le,eo=2a lr,ep=36 lr,eq=2a le,er=36 le,es=2d lr,et=39 lr,eu=2d le,ev=39 le,ew=2b me,ex=37 me,ey=2c me,ez=38 me,f0=1f,f2=20 li,f3=2w li,f6=1k,f7=1k,f8=2i me,f9=3e me,fa=1t lj,fb=2p lj,fc=1x me,fd=2t me,fe=27 lk lg,ff=33 lk lg,fg=27 lf lg,fh=33 lf lg,fi=27 lj,fj=33 lj,fk=27 lj lg,fl=33 lj lg,fm=2h lg,fn=3d lg,fr=2y,ft=hk,fw=2r mw,fy=2c mw,g1=1r,g4=2d mt,g6=1x mw,g7=2t mw,g8=22 mt,g9=2y mt,gc=2a,gd=36 mt,ge=2h mt,gf=3d mt,gh=2p,gj=2q lw,gm=2s mg,gn=2s lw,gp=d9,gq=d9 ke,gr=x3n,gv=2y mt,gw=2v lw,gx=2v,gz=3d,h2=2w lw,h4=2x mt,h5=2x,h6=2x,h7=30 ms,h9=30 mg,ha=30 f1,hb=3b,hd=36 32 me,he=32 me,hf=32 mg,hh=33 mt,hi=33 5qf,hl=2mpc,ho=36 mh,hp=36 mg,hu=37 mg,hw=2u,i3=39,i7=3d,i8=3e mg,ia=f1,ic=1r,id=x5a,io=35 lw,ir=2s 3e,is=2s f1,it=2s i9,iu=38 37,iv=38 hv,iw=38 gl,ix=2u 32 mh,iy=30 37,iz=30 3e,j6=2mvh,j7=4xg,jc=2mv5,jd=13,je=13 13,jf=13,jg=13,jh=13,ji=13,jj=121,jm=1o,jn=1q,jo=2m,jq=2m,js=13,ju=13,jv=13,k0=1m,k1=53,k3=121,k7=19,k8=jr,k9=1v5,ka=4w,kc=3i,kd=13 13,kh=4xf,ki=4xh,kj=2mv7,kk=jl,kt=4fz,ku=13 13,l0=13,l2=13 13,l4=1m,l7=kq,lh=lg,ll=nk,ln=ld ld,lo=li,lp=2tk,ls=li lj,lt=le,lx=lv,lz=18w,m2=5bd,m8=mp,m9=me,ma=mg,mf=me,mm=1jz6,mu=mt,mv=mw,mx=me,n4=lc,n5=ld,n6=lf,n7=lv,n8=lk ld,n9=mg,nb=mr,nc=1hiy,nj=,nr=nk,ns=lj,o5=2mxb,o6=lm,oe=li,og=8s5,ok=13,ol=jz,om=t4,on=5qm,oq=kb,or=gk,ot=x1b,ou=1n,ov=22,p0=13,p1=4o ld,p2=1t ld,p3=53,p4=1x ld,p5=20 ld,p6=30 ld,p8=27 ld,pa=2h ld,pb=q1 ld,pc=2x lk ld,pd=1t,pe=1u,ph=1x,pi=2i,pj=20,pk=27 mt,pl=30,pm=23,pn=g5,po=25,pp=26,pr=27,pt=28,pv=bt,pw=2c,px=2h,pz=2g,q2=30 lk,q3=2h lk,q4=2p ld,q5=x3n ld,q6=32 mh ld,q7=2x ld,q8=39 lk ld,q9=2p,qa=67,qb=3d,qc=61r,qd=x3n,qf=32 mh,qg=27 mt,qh=2x,qi=8o,ql=3a,qn=33,qp=34,qr=33,qs=5qz,qt=39,qu=hk,qy=2x lk,qz=39 lk,r0=33 ld,r1=39 ld,r2=qx ld,r4=67,r5=27 mt,r6=2h,r7=2h ld,r8=2h lk,r9=hk,ra=qo,rf=qq,rg=1y,ro=tj,rp=uf,rs=1e,rt=bs,rw=1i,rx=33,s0=8o,s1=34,s2=2r,s3=2y,s4=27 mt,s5=x3n,s7=66,s8=34,s9=1v,sa=25,sd=au,sf=x1a,sg=1x lc,sh=1x lk,sj=pf ld,sk=x3m,sl=2b,sm=30,sn=30 lk,so=22,ss=23 ld,st=t4 lc,su=2h li,sw=1t,sx=2q lg,sy=1u,sz=pf,t1=1x,t3=1f,t5=t4 li,t6=23,t7=g5,t8=25,t9=20,ta=27,tb=ps,tc=28,td=1v,te=2c,tf=2h,tg=py,th=2g,tn=2q 30,to=2q,tq=30 27,ts=2p,tt=1i,tu=ih,tv=36,tx=2t,tz=gs,u0=5qm,u1=5qm li,u2=8o,u4=i5,u5=ik,u6=33,u7=qo,u8=34,u9=2r,ua=5qz,ub=3d,uc=hk,ud=3c,ug=3b,ui=jt 2q,uj=at 2x,uk=at,un=5qx,uo=2t lc,up=2t lk,ur=36 ld,us=x3n,ut=37,uu=2x,uv=2x lk,uw=2y,uz=2w mt,v0=8o ld,v1=5qm lc,v2=3d li,v3=39 mh,v5=3b,v6=2q mt,v7=2q mt,vk=q0,vl=qw,vm=27 mt,vn=33 mt,vo=2e,vp=3a,vq=2e lr,vr=3a lr,vs=27 3d,vt=33 3d,vw=v4 w6 w7,vx=3b w6 w7,wa=t4 me li,wb=5qm me li,wc=2q mt,wd=2q mt,wg=pf 13,wh=36 13,wi=pf mt,wj=36 mt,wm=t2 mh,wn=ty mh,wo=1f me,wp=gs me,wq=23 mh,wr=8o mh,wu=23 mt,wv=8o mt,wy=20 mh,wz=ik mh,x6=1v me,x7=2r me,x8=2c mh,x9=5qz mh,xa=2h,xb=3d,xc=2h mt,xd=3d mt,xe=2g mh,xm=2w,xn=2w,xp=2t,xq=xo mg,xr=2t mg,xs=30,xt=t2 li,xu=ty li,xx=g5 me,xy=u3 me,xz=20 me,y0=ik me,y1=20 me,y2=ik me,y3=xi,y4=xj,y5=25 me,y6=i5 me,y7=30,y8=1t li,y9=2p li,ya=1t lk,yb=2p lk,yc=1t 1x,yd=2p 2t,ye=1x li,yf=2t li,yg=b3,yh=d9,yi=b3 lk,yj=d9 lk,yk=t2 lk,yl=ty lk,ym=1f lk,yn=gs lk,yo=1f,yp=f1,yq=t4 lg,yr=5qm lg,ys=t4 lk,yt=5qm lk,yu=27 lk,yv=33 lk,yw=27 mt,yx=33 mt,yy=27 mt lk,yz=33 mt lk,z0=tp lk,z1=ul lk,z2=2h lg,z3=3d lg,z4=2h lk,z5=3d lk,z6=2h ld ld,z7=3d ld ld,z8=tj lk,z9=uf lk,zc=2q 30 lk,zd=at 2x lk,zl=2s,zu=dy,zw=1z,zx=gy,100=b4,101=x3n,10a=29,10b=35,10c=2f,10d=3b,117=3ou,11g=3k6,11h=1f,11m=3s3,11o=3mp,11p=2d,11r=2b,11v=py,11x=27,122=13,123=13,125=13,128=36 32,129=3b,12b=35,12e=35,12m=61r,12o=2w,12q=32 mh,12t=2y,12w=32,12y=hc,130=32,131=39,135=2v,136=2x,138=2u,139=33,13a=10,13b=12d 2x,13d=1m,13w=ld,13x=ld,144=13u,148=13t,14d=13q,14e=13s,14f=lm,14g=154,14k=mb,14p=lj,14q=lj,14s=155,14w=30,14x=lj,14y=lj,14z=1m,150=lj,151=mb,15h=30,15k=3a,15l=13,15r=30,15t=33,168=30 30,169=30 13,16a=13 13,16b=13,16c=13 13,16x=4w 1b 6f4 6f4,16y=4w 1b 6f4 6f4 6f4,171=18,173=189,17c=ld,17d=lv,17e=18w,17g=,17m=30 lf,17n=30 190,17o=18o 190,17p=30 191,17q=18p 190,17r=30,17t=33 lk,17v=18p 1cr,184=183 1cr,18d=18p le,18f=18p 1cr,18g=2n,18n=33,18q=18p,18r=ld ld,18u=ld,18v=lv,18x=1h5z,18y=lm,18z=lf,192=mh,193=lu,194=li,195=lg,196=li,197=le,198=mb,199=lw,19b=191,19c=1a,19d=30,19h=33,19j=2e,19k=g5,19m=4w 1b 6f4,19n=18,19o=170,19p=16,19q=18p,19r=1b5,19s=2tk,19u=30 19w,19v=30 191,19x=30 19w,19y=18o 19w,19z=18o lv 19w,1a0=18p 19w,1a1=18p 179,1a2=17u,1a6=18p 1cr,1a9=17x 190,1ad=17x 1cr,1ag=17z 179,1aj=1ai 179,1am=17z 1cr,1an=17z 1cr,1ap=181 179,1aq=181 li,1aw=181 1cr,1b2=185 1cr,1b3=187 1cr,1b8=1b5 1cr,1bb=18h,1bc=1b5 1cr,1bd=18j,1be=18j,1bh=18j 1cr,1bo=1bj 1cr,1bp=18k li,1br=18k 1cr,1bu=18p,1bv=18p 179,1bx=18p 1cr,1by=33,1c0=33 190,1c1=33,1c2=33 190,1c3=33 lk,1c4=1c5,1c6=18o li,1c7=18o lv,1c8=18o 2tk,1c9=18o le,1cb=18o 1cr,1cc=18p,1ce=18p li,1cg=1a3,1ch=18p 1cr,1ci=18p,1cj=18p 190,1ck=19,1cl=33,1cv=lm,1d4=li lj,1d8=lj,1da=17z le,1db=181 le,1dc=1a,1dd=30,1de=19e,1df=19f,1dg=19g,1dh=33,1di=19i,1dj=2e,1dk=g5,1dl=19l,1dp=17l 1hiy,1dq=18l 1hiy,1dr=33 le,1dt=1a,1du=1a,1dv=1m,1dw=1m,1fg=mb,1fk=lj,1fl=lj,1fm=mb,1fr=ld,1g1=17s 1cr,1g2=18p 1cr,1g6=18p li,1gi=1bg,1gj=18j 1cr,1gn=1g4,1go=18m 179,1gp=18m li,1gs=181 190,1gx=1av 179,1gy=17x 190,1ha=183 le,1ie=ld,1if=ld ld,1ig=18w,1ih=18w 18w,1ii=nk,1ij=nk nk,1il=1ik 1ik,1im=1ik nk,1io=lm,1j4=27,1je=30,1jf=33,1jg=2h,1jn=1y,1jp=2q,1k0=2c,1k1=pg,1kb=lg,1kd=lj,1ke=le,1ki=mb,1kj=lk,1kk=13,1kl=13,1kq=2n,1ln=lf,1m4=lm,1m8=53,1m9=1m,1mo=33,1n3=18j,1nc=189,1ne=mp,1nf=mb,1nl=2a8,1nr=181,1ov=18p lm,1pd=17s 190,1pg=1b6 1cr,1pj=18l 1cr,1pk=18p 19w,1pl=1g4,1pq=17z mc mb,1pr=185 mc mb,1ps=1bj,1pt=18o,1pu=182 le,1py=17s 1cy,1pz=18p 1cr 1cy,1q1=181 li lj,1q2=18p li lj,1q3=1b5,1q4=1b5,1q5=18p,1q6=18p 1cr li,1q7=17u li,1q8=18p 179 li,1q9=1ae li,1qa=18j li,1r9=18s,1rc=18s,1re=lj,1rf=lk,1rh=mb,1ri=mc,1rk=ld ld,1rl=18s,1rm=18t,1rn=lv,1rs=nk,1rt=no,1ru=np,1rz=nk,1s0=nm,1s1=li lj,1s2=lj,1s3=1m,1s4=1s5 1ty,1s6=1s5 1jo1,1s8=1tc 1u5 1s7,1sd=1sf li,1se=1sf 1ty,1sg=1sf 1jz8,1sh=1s5 1jo1 li,1si=1s5 1jo1 1ty,1sj=1s5 1jo1 1jz8,1sk=1s5 1jo1 1u0,1t5=1t4 mb,1tb=1jnr,1td=1tc mb,1tg=1tf mb,1tn=1jo1 1tm,1to=mb,1tq=1jo1,1tr=1xb,1tx=li,1tz=1jz8,1u1=1jo1 li,1ua=mp,1ub=lc,1uc=ld,1ue=1jz6,1uf=1jz6 1jz6,1ug=1sl mb,1uh=1sm mb,1ui=1sn mb,1uj=1ss mb,1uk=1sx mb,1ul=1sy mb,1um=1t7 mb,1un=1jnr mb,1us=30,1ut=30 30,1uu=33,1uv=19l,1ux=1f,1v4=4w,1v6=1s5 li,1v7=1s5 1tm,1v8=1s5 1jo1 1tm,1v9=1s5 1u7,1vf=1sn mp,1vg=1ss mp,1vh=1r,1vi=1sx mp,1vj=1t8 mp,1vl=li lj,1vq=1vp 1xa,1x8=mb,1xn=1xj 1xa,1xo=1xj 1xz,1y4=1wh mb,1y5=1wi mb,1y7=1wv mb,1y8=1vv 1xf,1y9=1vv 1xf,1ye=33,1yi=1k,1yl=1l,1yo=1ww,1z1=4w,1z6=lj,1z7=1vn,1za=1z9 20u,1zb=1t6 1u5 1sv 1xb,1zc=1t6 1u5 1sv 20w,1zd=22b 1jz6,1ze=22b 1jz6 1jz6,1zj=1t6 1u5 1sv 1jz8,1zk=1z9 1u0,1zo=1z9 218,1zp=1th,1zw=1t0 1u5 1t0,1zz=1sv,200=1sw,204=1s9,207=1t6,20b=1sy,20e=1t9,20j=20i mb,20l=1tl,20m=1ta mb,20o=1ta,20s=mb,20v=1xb,20x=1jz6,20y=1jz6 1jz6,213=1jz8,214=1u0,217=1ty,219=1u5,21l=1zq mb,21m=1zr mb,21n=1t0 1u5 1t0 mb,21q=1sy mb,21y=33,21z=1l,222=1k,22a=1t6 1u5 1sv,22e=53,22p=li lj,22q=lj,22r=1m,22u=22t 24e,231=22t 24l,233=22t 24n,234=22t 24o,235=22t 24e 24l,237=22t 24e 24n,238=22t 24e 24o,23u=uf,240=1uw,24c=mb,24d=1tp,24h=1tt,24i=1tu,24t=1u5,25i=33,25k=1uw,25l=1f,25m=1uy,25n=uf,25q=1v2,25s=4w,269=li lj,26b=1k,26e=26d 27y,274=27,27w=mb,288=287 28m,28b=287 27y,28c=287 28n,28j=lj,28k=lk,28s=275 mb,28t=276 mb,292=33,294=1l,29u=lm,2a2=2a1 2b7,2ac=2aa 2b7,2ak=2a8,2ay=1kug,2b4=2a0,2bc=2ba,2bi=2a0,2bs=2ax,2bu=2bq 2a0,2bv=2br 2a0,2bw=2bq 2b7,2bx=lj,2c7=2b7,2cm=33,2cn=2ad,2co=2a1,2cq=2ai,2cr=2a0 2bl,2cs=2ai 2bl,2ct=2a6,2cu=29x,2cw=2b3,2cy=2ai 2bm,2d0=2b2 2bk,2d1=2cz,2d3=2a6 2b9,2d4=2bb,2d6=2aw 2bk,2dc=li lj,2de=33,2df=1vn,2dg=lm,2dv=2du 2fp,2dw=2du 2fg,2dy=2hi mb,2e8=2eo 155,2ea=2e9 mb,2ed=2ef 155,2el=2ek mb,2em=2et 2f5,2ev=2et mb,2ex=2et 2f2,2f6=2f5 2f2,2f8=2f7 2f2,2fc=2fa 2fq,2g0=2dn 2f2,2g1=2do 2f2,2g6=33,2gx=li lj,2gy=33,2gz=1vn,2h1=2dh,2h2=2di,2h3=2dj,2hc=2ds,2he=2du,2hf=2du 2fp,2hg=2du 2fg,2hj=2dz,2ho=2e4,2hp=2e5,2hq=2e6,2hr=2e7,2hv=2eb,2hy=2ee,2i0=2eg,2i7=2en,2i8=2eo,2i9=2ep,2ia=2eq,2ib=2er,2in=2f3,2io=2f3 2j9,2ip=2f5,2ir=2f7,2iv=2iu 2j9,2iw=2iu 2ja,2iy=2iu 2iq,2iz=2iu 2iq 2j9,2jg=2fw,2jl=2h8 2im,2jq=27,2jr=2g7,2js=2g8,2jz=2gf,2kg=lm,2kh=li lj,2ki=33,2kj=1vn,2ko=2kn 2mv,2kp=2a1,2kq=2a1 2mv,2ks=2lk 2m9,2kw=2bq 2ku,2kz=2ky 2m6,2l0=2ky 2mv,2l2=2b9,2l5=2lk 2m9,2l8=2a8,2lb=37,2lc=33,2lf=2ar,2lh=2b2,2lt=2ls,2lw=2b8,2ly=2ba,2m2=2an 2bj,2m7=2bj,2m8=2bj,2ma=2m9,2mb=2m9,2me=2bq,2mf=2br,2mg=2bq 2bq,2mi=2bq 2m6,2mj=2br 2m6,2mk=2bq 2mv,2mm=1v5,2my=2lk 2ml 2lq,2n3=33 2ls 33,2n5=2la,2na=33,2ne=2ls 2ml,2nf=2li 2ml 2ls,2ng=2lk 2ml 2lk,2nh=1l,2ni=2lx 2ml 2ls,2nj=2lk 2ml,2nq=2m1 2ml 2lq,2nt=2lk 2m9,2nu=2ar 2ml,2nv=2lk 2ml,2nw=2ls 2ml,2nx=2lu 2ml,2ny=2lv 2ml,2o2=33,2o3=1vn,2od=2pv 2qg,2oi=2oh 2q2,2oj=2oh 2qh,2ph=2oh,2pi=2or,2pl=2ok,2ps=2ow,2pw=2pj,2qi=2qh 2q2,2qj=2qh 2qh,2qk=2qh 2q7,2ql=2qh 2q7 2q2,2qm=2qh 2qn,2qx=2qw 2q7,2qy=2oy,2qz=2pb,2r3=2qw 2qb,2r6=2qg 2qg,2rn=2rm,2rv=2ru,2rz=2ry,2s4=2ro,2s5=2ro,2s7=2s1,2sh=2rq,2sm=2sg,2sp=2w9,2sz=lm 2sy,2t6=mb,2td=2tc 2tc,2th=2sy,2tp=lm,2ts=33,2vc=2rs,2vh=2si,2vu=2sa,2vv=2sb,2vx=2sd,2vy=2se,2vz=2sf,2wj=lm 2wi,2wo=2t4,2wp=2t5,2wq=mb,2wx=2ww 2ww,2x4=2tk,2x5=2tl,2x6=2tm,2x7=2tn,2x9=lm,2xc=33,2xo=2wb 2vt,2xp=2wb 2w1,2yo=31k 324 lm,2yq=31c 31w 32a 1vn,2yr=31c 31w 32a 2z8,2z0=2yz,2z2=2z1 2z1,2zf=2ze 2ze,2zi=2zh 2zh,2zj=2ze 2zh,307=md,30j=30i 33r,30t=30s 33r,30y=30x 33r,313=312 33r,315=30l 309,316=30m 309,317=30n 309,318=30n 309 33r,31l=30g 33p,31m=31e,31v=31t 31u,31x=31t 31w,31y=33m 328,31z=33m 31t 328,320=33n 328,321=33n 31t 328,323=322 322,325=324 324,326=lm,327=1vn,329=31t 328,32r=32q 33r,331=330 33r,336=335 33r,33b=33a 33r,33g=33f 33r,33k=31t,33t=32o 33p,34e=2zh 2ze,34l=ggg,34m=ggd,35s=2ls 370,35u=2ls,35w=2r,368=33 370,36g=37l 370,36l=33,36n=36d 370,36q=391 370,36r=2ls 370 37d 2ls 370,36u=36t 372,36x=36m 37g,36y=36m 37g 287 370 37e,375=287,37a=lm,37b=md,37c=1vn,37k=33,37u=30,37v=30 30,38a=2r,38h=36j 37i,38l=37l,38m=36d 37i,38v=36d 370 37i,38w=35v 37i,38z=le,39a=399 37i,39d=2ls 37i,3a6=39f lm,3a8=x3a,3ax=2w,3b1=2b,3bb=1e,3bh=2i,3br=33 370,3bs=2ls,3c7=3d,3cj=f1,3ct=2b,3cv=33,3cx=3cw 3cw,3d0=3cz 3cz,3d4=3d3 3d3,3d6=3d5 3d5,3d7=33,3d9=3d8 3d8,3df=3cy 3cw,3dg=3cy 3cy,3dh=3cy 3cz,3di=3cy 3d3,3dj=3cz 3cw,3dk=3d1 3cy,3dl=3d1 3d1,3dm=3d1 3de,3dn=3d1 33,3do=3d2 3d3,3dp=3d2 33,3dq=3d3 3cw,3dr=3d3 3cy,3ds=3d3 3cz,3dt=3d3 3d5,3du=3d3 3d5 3cw,3dv=3d3 3d5 3cz,3dw=3d3 3d5 3d3,3dx=3d3 3d5 3d5,3dy=3d3 3d5 3d8,3dz=3d3 3d8,3e0=3d3 3da,3e1=3d3 3dc,3e2=3d3 3dd,3e3=3d3 33,3e4=3d3 3d3 33,3e5=3d5 3cw,3e6=3d5 3cy,3e7=3d5 3cz,3e8=3d5 3d1,3e9=3d5 3d2,3ea=3d5 3d3,3eb=3d5 3d3 3cw,3ec=3d5 3d5 3d5,3ed=3d5 33,3ee=3d5 3d8,3ef=3d5 3da,3eg=3d5 3db,3eh=3d5 3dc,3ei=3d5 3dd,3ej=3d1 3de,3el=3ek 3ek,3en=3em 3em,3ep=33 3cw,3eq=33 3cz,3er=33 3d2,3es=33 3d3,3et=33 3d5,3eu=33 3eo,3ev=33 33,3ew=33 3d8,3ex=33 3da,3ey=33 3dc,3ez=33 3dd,3f1=3d8 33,3f3=3f2 3f2,3f5=3f4 3f4,3f6=3da 3db,3f7=3da 3de,3fa=3dd 3d3,3fb=3dd 33,3fc=3de 3de,3fe=3cw 3cz,3ff=3cy 3d5,3fg=3cy 3d8,3fh=3cy 3de,3fi=3cz 3d1,3fj=,3fk=,3fm=3fl ffs,3fo=3fn ffs,3fq=3fp ffs,3fs=3fr ffs,3fu=3ft 3fl,3fv=3ft 3fl ffs,3fw=3ft ffs,3fz=3fy 3fp,3g0=3fy 3fp ffs,3g1=3fy ffs,3g3=9oc,3g4=9oc ffs,3g5=ffs,3g6=3fl 3ft,3g7=3fl 3fy,3g8=3fn 3ft,3g9=3fn 3fx,3ga=3fp 3ft,3gb=3fp 3fy,3gc=3fp 9oc,3gd=3fr 3ft,3ge=3fr 3fy,3gf=3ft 3fp,3gg=3ft 3fp ffs,3gh=3ft 3fr ffs,3gi=3ft 3ft,3gj=3ft 3fy,3gk=3fx 3fn,3gl=3fx 3fn ffs,3gm=3fx 3fn,3gn=3fx 3ft,3go=3fx ffs,3gp=3fy 3fl,3gq=3fy 3fl ffs,3gr=3fy 3fp 9oc,3gs=3fy 3fr ffs,3gt=3fy 3fy,3gu=3g2 3fl,3gv=3g2 3fp,3gw=3g2 3fp ffs,3gx=3g2 3fr,3gy=3g2 3fr ffs,3gz=3g2 3fy,3h0=3g2 ffs,3h1=9oc 3fy,3h2=9oc 9oc,3h3=9oc ffs 3fy,3h4=ffs 3fl,3h5=ffs 3fn,3h6=ffs 3ft,3h7=ffs 3fy,3h8=ffs 9oc,3h9=ffs 3ha,3hb=3ha 3fp,3hc=3ha 3fy,3hd=3ha ffs,3he=3ha 3ha,3hf=3fl 9oc,3hg=3fn 3fy,3hh=3fr 3fn,3hi=3ft 3fn,3hj=3ft 3fn ffs,3hk=3cw,3hl=3cw 3cw,3hm=3cw 3d5,3hn=3cy,3ho=3cy 3d8,3hp=3cy 3de,3hq=3cz,3hr=3d1,3hs=3d1 3cw,3ht=3d1 3d2,3hu=3d1 3d3,3hv=3d1 3d5,3hw=3d1 3dc,3hx=3d1 3dd,3hy=3d1 3de,3hz=3d2,3i0=3d3,3i1=3d3 3d5,3i2=3d5,3i3=3d5 3d5,3i4=33,3i5=3d8,3i6=3da,3i7=3db,3i8=3dc,3i9=3dd,3ia=3de,3ib=3cw 3d1,3ic=3cw 3d5 3cw,3id=3cy 3cw,3ie=3cy 3cz,3if=3cy 3d5,3ig=3cy 3eo,3ih=3cy 3dc,3ii=3cz 3cw,3ij=3cz 3d1,3ik=3d1 3cw 3d5,3il=3d1 3cy,3im=3d1 3cz,3in=3d1 3cz 3de,3io=3d1 3d1,3ip=3d1 3d2 3cw,3iq=3d1 3d2 3d5,3ir=3d1 3d3 3d5,3is=3d1 3d3 3de,3it=3d1 3d3 33,3iu=3d1 3d5 3d5,3iv=3d1 3eo,3iw=3d1 3db,3ix=3d1 3fd,3iy=3d2 3cw,3iz=3d2 3d1,3j0=3d2 3d3,3j1=3d2 3d5,3j2=3d2 3d5 3d5,3j3=3d2 3eo,3j4=3d2 3da,3j5=3d2 3de,3j6=3d2 33,3j7=3d3 3d1,3j8=3d3 3dd,3j9=3d3 3de,3ja=3d3 33,3jb=3d5 3cw,3jc=3d5 3cz,3jd=3d5 3d1,3je=3d5 3d3,3jf=3eo,3jg=33 3cw,3jh=33 3cw 3cw,3ji=33 33,3jj=33 3db,3jk=3f0,3jl=33 3d5,3jm=33 3eo,3jn=3dd 3d3,3jo=3dd 33,3jp=3de 3cy,3jq=3de 3d1,3jr=3de 3d2,3js=3de 3d3,3jt=3fd,3ju=3cw 3cy,3jv=3cw 3d3,3jw=3cw 3da,3jx=3cw 3db,3jy=3cw 3de,3jz=3cy 3cy,3k0=2d,3kz=hc,3ls=py,3mo=11k,3o4=12p,3ps=27,3sw=27 mt,3tq=lj,3tr=lk,3tt=1m,3tx=6v,3v7=1m,3vk=1w,3vl=2a,3vm=2c,3vo=27 m3,3vp=2x,3vs=8s5,3vt=2h,3vu=1t,3vv=22,3vw=1x,3vy=1r,3w0=8s5,3w1=pf,3w3=2f,3w7=25,3wb=20,3wd=2h,3we=27 mt,3wf=38 me,3wg=1z,3wi=2w,3wj=2i,3wn=v4,3wr=b4,3ws=2d mt,3wu=1g,3wv=2q,3wy=2a,3x0=2f,3x1=2b,3x5=2e,3x6=2b,3xa=24,3xb=1v,3xe=28,3xi=23,3xj=2s,3xn=27 mt,3xq=1i,3xs=67,3xu=2w lw,3xv=1z,3xw=1u,3y3=gy,3y4=ih,3y8=1p,3yb=pg,3yk=53 3y9,3yl=3y9 53,3ym=53 pg,3yn=pg 53,3yo=53 3yc,3yp=3yc 53,3yq=53 3yd,3yr=3yd 53,3ys=53 3ye,3yt=3ye 53,3yv=53 3yi,3yw=3yi 53,3yx=53 3yj,3yy=3yj 53,3z8=4w,3zb=53,3zc=jt,3zd=17,3zf=3y9 3z4,3zg=pg 3z4,3zh=3yd 3z4,3zi=3yi 3z4,3zj=2e,3zl=g5,3zn=1q,3zr=53 1q,3zs=1o,3zu=53 2e,3zv=2e 53,3zw=53 g5,3zx=g5 53,3zy=53 3zm,3zz=3zm 53,400=53 1q,401=1q 53,402=53 3zo,403=3zo 53,404=53 1o,405=1o 53,406=53 3zt,407=3zt 53,40a=13,40c=2d,40e=11k,40k=53 40g,40n=53 2d,40o=2d 53,40p=53 11k,40q=11k 53,40r=53 40f,40s=40f 53,40t=53 40g,40u=40g 53,40v=53 40h,40w=40h 53,40x=53 40l,40y=40l 53,40z=53 40m,410=40m 53,413=2d 13,414=11k 13,415=40g 13,416=40l 13,419=28,41b=2s,41e=2q,41f=2q lj,41g=53 417,41h=417 53,41i=53 28,41j=34 53,41k=53 41a,41l=41a 53,41m=53 2s,41n=2s 53,41o=53 41c,41p=41c 53,41q=53 2q,41r=2q 53,41s=53 2q lj,41t=2q lj 53,41x=417 13,41y=28 13,41z=2s 13,420=2q 13,425=22,42a=53 421,42b=421 53,42c=53 423,42d=423 53,42e=53 424,42f=424 53,42g=53 22,42h=22 53,42i=53 426,42j=426 53,42k=53 428,42l=428 53,42m=53 429,42n=429 53,42t=pf,42y=24,430=53 42r,431=42r 53,432=53 pf,433=pf 53,434=53 42u,435=42u 53,436=53 42v,437=42v 53,438=53 42w,439=42w 53,43a=53 24,43b=24 53,43c=53 42z,43d=42z 53,43j=1e,43t=53 43k,43u=43k 53,43v=53 43r,43w=43r 53,43x=53 43s,43y=43s 53,441=3z5,44c=53 443,44d=443 53,44e=53 445,44f=445 53,44g=53 446,44h=446 53,44i=53 447,44j=447 53,44k=53 448,44l=448 53,44m=53 44a,44n=44a 53,44o=53 44b,44p=44b 53,452=53 44t,453=44t 53,454=53 44v,455=44v 53,456=53 44w,457=44w 53,458=53 44x,459=44x 53,45a=53 44y,45b=44y 53,45c=53 450,45d=450 53,45e=53 451,45f=451 53,45o=45n 1o,45p=45n 40l,45q=45n 2q,45r=45n 428,45z=53 45s,460=45s 53,461=53 45t,462=45t 53,463=53 45u,464=45u 53,465=53 45v,466=45v 53,467=53 45w,468=45w 53,469=53 45x,46a=45x 53,46b=53 45y,46c=45y 53,46n=53 1g,46o=1g 53,46p=53 46g,46q=46g 53,46r=53 46h,46s=46h 53,46t=53 46i,46u=46i 53,46v=53 46j,46w=46j 53,46x=53 46l,46y=46l 53,46z=53 46m,470=46m 53,474=17,475=3c,47i=53 47g,47j=47g 53,47v=53 47u,47w=47u 53,488=53 487,489=487 53,48f=16 16,48n=61r,48s=20,48t=3c,48u=47k 418,48v=47k 28,48w=47k 41a,48x=47k 2s,48y=47k 41c,48z=47k 2q,490=47k 2q lj,491=47k 41v,492=tr,493=2a,49a=49h 422,49b=49h 423,49c=49h 424,49d=49h 22,49e=49h 426,49f=49h 428,49g=49h 429,4a7=2q,4ac=1y,4ad=6k2,4af=x6j,4as=8rz,4at=1t,4bi=1w,4bu=1w,4bz=v4,4c0=25,4c7=1u,4ci=428,4cj=421,4ck=443,4cn=44a,4d2=1e,4de=477,4df=47a,4dg=47e,4dq=c1,4dr=q1,4dw=c1,4dx=q1,4fh=2g,4fi=3c,4fj=47k 417,4fk=49h 421,4fl=49i 423,4fm=49i 424,4fn=49i 22,4fo=49i 426,4fp=49i 428,4fq=49i 429,4fr=49z 53,4fs=4a0 53,4ft=4a1 53,4fu=4a2 53,4fv=4a3 53,4fw=4a4 53,4fx=4a5 53,4g0=w,4h2=66,4he=1o,4hj=2g,4ht=30,4hu=4hp,4hx=30 mw,4i4=13,4i8=30,4id=23,4ie=25,4ig=q0,4ip=4ho,4iz=53,4j0=1m,4j1=17,4j4=py,4jm=1f,4kq=1j,4l0=4k5,4l1=1b,4lp=19,4lu=lg,4mb=3c,4nj=4ne,4o1=4nl 4pe 4no,4o3=4o2,4o4=4o2 4om,4og=4nq 4pe 4nm,4ok=,4ol=,4on=2t0,4oo=2t1,4op=2t2,4oq=2t3,4ou=4ox 2t1,4p0=4ox 4om,4p2=lm,4p3=1vn,4p7=2tk,4pf=lm,4pg=2sv,4ph=2u2,4pl=2tr,4pm=2u3,4ps=33,4qr=1m,4qx=1m,4qz=,4r0=,4r1=,4r2=,4r3=,4t1=4s5,4uu=4t8,4vn=53 4vl,4vq=53 4vo,4vt=53 4vs,4w2=53 4w0,4w6=53 43m,4w7=43m 53,4w8=53 43n,4w9=43n 53,4wa=53 43o,4wb=43o 53,4wc=53 43p,4wd=43p 53,4we=53 477,4wf=53 47a,4wg=53 47b,4wh=53 47c,4wi=53 47d,4wj=53 47f,4wk=2m,4wr=4xh,4ws=1v5 3z2,4wt=3z2 1v5,4wu=4w,4wv=1v5,4ww=477 53,4wz=47y 53,4x0=486 53,4x1=48b 53,4x4=tr 53,4x6=49j 53,4x9=v4 53,4xc=4c4 53,4xe=4d7 53,4z9=uf,521=38d,53k=526,53l=52p,55s=2ls 370,55v=2ls,56a=33 370,56f=36d,56l=37l 370,56n=36i,56t=33,56w=36m,578=37j,579=37g,57a=37d 36k,57h=37d 36d,57i=37d 36m,57k=37d,57m=378,57n=370,57o=36z,584=lm,58f=md,58g=33,58w=33,59l=59k 59k,59n=59m 59k,59w=1cr,59z=mg,5ax=5ae,5b6=lg,5bb=5b9,5bc=lg lg,5c6=5c5 5dh,5c8=5c7 5dh,5ca=5c9 5dh,5cc=5cb 5dh,5ce=5cd 5dh,5ci=5ch 5dh,5dn=5dm 5dh,5dp=5do 5dh,5ds=5dq 5dh,5dt=5dr 5dh,5dv=5du 5dh,5ea=5cd,5eb=5ch,5eg=5d4,5ek=5e8,5en=5em 5em,5fk=lm,5hj=9oc,5ii=33,5ik=3c,5ir=19,5ke=lk,5kn=mb,5ks=5kr 5kr,5mn=5mm 5mm,5mq=33,5mr=2r,5ms=1j,5n9=1f,5o7=1e,5od=2b,5of=27,5ow=le,5oy=lg,5oz=13 13,5p1=mj,5p4=1jz6,5p5=ml,5p6=lq,5p8=mh,5p9=mb,5pa=mc,5pp=ly,5pw=li,5px=2g,5q0=lm,5qc=2r,5qg=gs,5qj=8o,5ql=i5,5qn=33,5qo=gk,5qp=33,5qs=d9 33,5r0=39,5r4=3a,5r5=3b,5r6=3e,5r8=bs,5ra=36,5rb=i4,5rc=qo,5rd=5qw,5rf=u3,5rp=2mvk,5rr=2mux,5ry=4wm,5s0=2mv4,5s3=2muo,5s9=2mut,5sa=2mvf,5sc=2muv,5si=4w,5sm=2mv2,5sy=2mw8,5t7=39 2t,5ta=2u ms,5tb=36 32 ms,5tc=32 ms,5te=36 ms,5tf=hq ms,5tg=37 ms,5th=38 ms,5ti=3e ms,5tk=5ro,5tn=2x mt,5to=2x mt,5tp=34 mt,5tq=39 mt,5tr=i2 mt,5tv=2v,5u4=3d,5u7=2mp5,5u8=gb,5uh=2mpn,5uk=2mv3,5un=2muv,5uq=5sd,5v5=2mvi,5v6=2mv6,5ve=2m,5vf=4ee,5wo=5ay,5wu=92k,5xa=1ik,5xc=1t md,5xd=2p md,5xe=1u lj,5xf=2q lj,5xg=1u mb,5xh=2q mb,5xi=1u mp,5xj=2q mp,5xk=1v me ld,5xl=2r me ld,5xm=1w lj,5xn=2s lj,5xo=1w mb,5xp=2s mb,5xq=1w mp,5xr=2s mp,5xs=1w me,5xt=2s me,5xu=1w ml,5xv=2s ml,5xw=1x lg lc,5xx=2t lg lc,5xy=1x lg ld,5xz=2t lg ld,5y0=1x ml,5y1=2t ml,5y2=1x mo,5y3=2t mo,5y4=1x me li,5y5=2t me li,5y6=1y lj,5y7=2u lj,5y8=1z lg,5y9=2v lg,5ya=20 lj,5yb=2w lj,5yc=20 mb,5yd=2w mb,5ye=20 lk,5yf=2w lk,5yg=20 me,5yh=2w me,5yi=20 1jz6,5yj=2w 1jz6,5yk=30 mo,5yl=2x mo,5ym=30 lk ld,5yn=2x lk ld,5yo=23 ld,5yp=2z ld,5yq=23 mb,5yr=2z mb,5ys=23 mp,5yt=2z mp,5yu=24 mb,5yv=30 mb,5yw=24 mb lg,5yx=30 mb lg,5yy=24 mp,5yz=30 mp,5z0=24 ml,5z1=30 ml,5z2=25 ld,5z3=36 32 ld,5z4=25 lj,5z5=36 32 lj,5z6=25 mb,5z7=36 32 mb,5z8=26 lj,5z9=32 lj,5za=26 mb,5zb=32 mb,5zc=26 mp,5zd=32 mp,5ze=26 ml,5zf=32 ml,5zg=27 lf ld,5zh=33 lf ld,5zi=27 lf lk,5zj=33 lf lk,5zk=27 lg lc,5zl=33 lg lc,5zm=27 lg ld,5zn=33 lg ld,5zo=28 ld,5zp=34 ld,5zq=28 lj,5zr=34 lj,5zs=2a lj,5zt=36 lj,5zu=2a mb,5zv=36 mb,5zw=2a mb lg,5zx=36 mb lg,5zy=2a mp,5zz=36 mp,600=2b lj,601=37 lj,602=2b mb,603=37 mb,604=2b ld lj,605=37 ld lj,606=2b li lj,607=37 li lj,608=2b mb lj,609=37 mb lj,60a=2c lj,60b=38 lj,60c=2c mb,60d=38 mb,60e=2c mp,60f=38 mp,60g=2c ml,60h=38 ml,60i=2d mc,60j=39 mc,60k=2d mo,60l=39 mo,60m=2d ml,60n=39 ml,60o=2d lf ld,60p=39 lf ld,60q=2d lg lk,60r=39 lg lk,60s=2e lf,60t=3a lf,60u=2e mb,60v=3a mb,60w=2f lc,60x=3b lc,60y=2f ld,60z=3b ld,610=2f lk,611=3b lk,612=2f lj,613=3b lj,614=2f mb,615=3b mb,616=2g lj,617=3c lj,618=2g lk,619=3c lk,61a=2h lj,61b=3d lj,61c=2i le,61d=3e le,61e=2i mb,61f=3e mb,61g=2i mp,61h=3e mp,61i=2w mp,61j=38 lk,61k=3b lm,61l=3d lm,61m=2p 13,61n=2u lj,61p=2u,61q=67,61s=1t mb,61t=2p mb,61u=1t nk,61v=2p nk,61w=1t le ld,61x=2p le ld,61y=1t le lc,61z=2p le lc,620=1t le nk,621=2p le nk,622=1t le lf,623=2p le lf,624=1t mb le,625=2p mb le,626=1t li ld,627=2p li ld,628=1t li lc,629=2p li lc,62a=1t li nk,62b=2p li nk,62c=1t li lf,62d=2p li lf,62e=1t mb li,62f=2p mb li,62g=1x mb,62h=2t mb,62i=1x nk,62j=2t nk,62k=1x lf,62l=2t lf,62m=1x le ld,62n=2t le ld,62o=1x le lc,62p=2t le lc,62q=1x le nk,62r=2t le nk,62s=1x le lf,62t=2t le lf,62u=1x mb le,62v=2t mb le,62w=30 nk,62x=2x nk,62y=30 mb,62z=2x mb,630=27 mb,631=33 mb,632=27 nk,633=33 nk,634=27 le ld,635=33 le ld,636=27 le lc,637=33 le lc,638=27 le nk,639=33 le nk,63a=27 le lf,63b=33 le lf,63c=27 mb le,63d=33 mb le,63e=27 m3 ld,63f=33 m3 ld,63g=27 m3 lc,63h=33 m3 lc,63i=27 m3 nk,63j=33 m3 nk,63k=27 m3 lf,63l=33 m3 lf,63m=27 m3 mb,63n=33 m3 mb,63o=2d mb,63p=39 mb,63q=2d nk,63r=39 nk,63s=2d m3 ld,63t=39 m3 ld,63u=2d m3 lc,63v=39 m3 lc,63w=2d m3 nk,63x=39 m3 nk,63y=2d m3 lf,63z=39 m3 lf,640=2d m3 mb,641=39 m3 mb,642=2h lc,643=3d lc,644=2h mb,645=3d mb,646=2h nk,647=3d nk,648=2h lf,649=3d lf,64a=30 24,64f=3d,64g=2p lv,64h=2p lw,64i=2p lv lc,64j=2p lw lc,64k=2p lv ld,64l=2p lw ld,64m=2p lv lf,64n=2p lw lf,64o=1t lv,64p=1t lw,64q=1t lv lc,64r=1t lw lc,64s=1t lv ld,64t=1t lw ld,64u=1t lv lf,64v=1t lw lf,64w=x3n lv,64x=x3n lw,64y=x3n lv lc,64z=x3n lw lc,650=x3n lv ld,651=x3n lw ld,654=1x lv,655=1x lw,656=1x lv lc,657=1x lw lc,658=1x lv ld,659=1x lw ld,65c=32 mh lv,65d=32 mh lw,65e=32 mh lv lc,65f=32 mh lw lc,65g=32 mh lv ld,65h=32 mh lw ld,65i=32 mh lv lf,65j=32 mh lw lf,65k=20 lv,65l=20 lw,65m=20 lv lc,65n=20 lw lc,65o=20 lv ld,65p=20 lw ld,65q=20 lv lf,65r=20 lw lf,65s=2x lv,65t=2x lw,65u=2x lv lc,65v=2x lw lc,65w=2x lv ld,65x=2x lw ld,65y=2x lv lf,65z=2x lw lf,660=30 lv,661=30 lw,662=30 lv lc,663=30 lw lc,664=30 lv ld,665=30 lw ld,666=30 lv lf,667=30 lw lf,668=33 lv,669=33 lw,66a=33 lv lc,66b=33 lw lc,66c=33 lv ld,66d=33 lw ld,66g=27 lv,66h=27 lw,66i=27 lv lc,66j=27 lw lc,66k=27 lv ld,66l=27 lw ld,66o=39 lv,66p=39 lw,66q=39 lv lc,66r=39 lw lc,66s=39 lv ld,66t=39 lw ld,66u=39 lv lf,66v=39 lw lf,66x=2h lw,66z=2h lw lc,671=2h lw ld,673=2h lw lf,674=qx lv,675=qx lw,676=qx lv lc,677=qx lw lc,678=qx lv ld,679=qx lw ld,67a=qx lv lf,67b=qx lw lf,67c=q1 lv,67d=q1 lw,67e=q1 lv lc,67f=q1 lw lc,67g=q1 lv ld,67h=q1 lw ld,67i=q1 lv lf,67j=q1 lw lf,67k=2p lc,67l=2p ld,67m=x3n lc,67n=x3n ld,67o=32 mh lc,67p=32 mh ld,67q=2x lc,67r=2x ld,67s=33 lc,67t=33 ld,67u=39 lc,67v=39 ld,67w=qx lc,67x=qx ld,680=2p mg lv,681=2p mg lw,682=2p mg lv lc,683=2p mg lw lc,684=2p mg lv ld,685=2p mg lw ld,686=2p mg lv lf,687=2p mg lw lf,688=1t mg lv,689=1t mg lw,68a=1t mg lv lc,68b=1t mg lw lc,68c=1t mg lv ld,68d=1t mg lw ld,68e=1t mg lv lf,68f=1t mg lw lf,68g=32 mg mh lv,68h=32 mg mh lw,68i=32 mg mh lv lc,68j=32 mg mh lw lc,68k=32 mg mh lv ld,68l=32 mg mh lw ld,68m=32 mg mh lv lf,68n=32 mg mh lw lf,68o=20 mg lv,68p=20 mg lw,68q=20 mg lv lc,68r=20 mg lw lc,68s=20 mg lv ld,68t=20 mg lw ld,68u=20 mg lv lf,68v=20 mg lw lf,68w=qx mg lv,68x=qx mg lw,68y=qx mg lv lc,68z=qx mg lw lc,690=qx mg lv ld,691=qx mg lw ld,692=qx mg lv lf,693=qx mg lw lf,694=q1 mg lv,695=q1 mg lw,696=q1 mg lv lc,697=q1 mg lw lc,698=q1 mg lv ld,699=q1 mg lw ld,69a=q1 mg lv lf,69b=q1 mg lw lf,69c=2p li,69d=2p lg,69e=2p mg lc,69f=2p mg,69g=2p mg ld,69i=2p lf,69j=2p mg lf,69k=1t li,69l=1t lg,69m=1t lc,69n=1t ld,69o=1t mg,69p=13,69q=2x,69r=13,69s=3i,69t=4o lf,69u=32 mg mh lc,69v=32 mg mh,69w=32 mg mh ld,69y=32 mh lf,69z=32 mg mh lf,6a0=1x lc,6a1=1x ld,6a2=20 lc,6a3=20 ld,6a4=20 mg,6a5=13 lc,6a6=13 ld,6a7=13 lf,6a8=2x li,6a9=2x lg,6aa=2x lk lc,6ab=2x lk ld,6ae=2x lf,6af=2x lk lf,6ag=30 li,6ah=30 lg,6ai=30 lc,6aj=30 ld,6al=13 lc,6am=13 ld,6an=13 lf,6ao=39 li,6ap=39 lg,6aq=39 lk lc,6ar=39 lk ld,6as=34 lv,6at=34 lw,6au=39 lf,6av=39 lk lf,6aw=2h li,6ax=2h lg,6ay=2h lc,6az=2h ld,6b0=28 lw,6b1=4o lc,6b2=4o ld,6b3=13,6b6=qx mg lc,6b7=qx mg,6b8=qx mg ld,6ba=qx lf,6bb=qx mg lf,6bc=27 lc,6bd=27 ld,6be=q1 lc,6bf=q1 ld,6bg=q1 mg,6bh=13,6bi=13,6bk=w,6bl=w,6bm=w,6bn=w,6bo=w,6bp=w,6bq=w,6br=w,6bs=w,6bt=w,6bu=w,6bv=,6bw=,6bx=,6by=,6bz=,6c0=19,6c1=19,6c2=19,6c3=19,6c4=9oc,6c5=9oc,6c6=30 30,6c8=13,6c9=13,6ca=18,6cb=13,6cc=13 13,6cd=13 13,6cf=13 13,6ci=53,6ck=1a,6cl=1a 1a,6cm=1a 1a 1a,6cn=53,6co=w,6cp=w,6cq=,6cr=,6cs=,6ct=,6cu=,6cv=w,6cw=4w 1b 6f4 6f4,6cx=4w 1b 6f4 6f4 6f4,6cy=13,6cz=13 13,6d0=13 13 13,6d1=13,6d2=13 13,6d3=13 13 13,6d5=1o,6d6=1q,6d8=x x,6da=jt,6dd=1b,6df=19,6dg=1b,6dj=1r 1r,6dk=1r x,6dl=x 1r,6dq=16,6du=4w 1b 6f4,6dv=3i,6dz=13 13 13 13,6e2=1m,6e5=8yf,6e6=8xu,6e7=w,6e8=,6e9=,6ea=,6eb=,6ec=,6ed=,6ee=,6ef=,6eg=,6eh=,6ei=,6ej=,6ek=,6el=,6em=,6en=,6eo=4w,6ep=2mvg,6ex=x2o,6f0=4fz,6fk=2mvl,6fl=2mvq,6fm=2mvw,6fn=2mw1,6fv=2mw9,6g1=1v 6i3,6g4=4j,6g5=36 32 mw,6g8=2a 37,6g9=2f mt,6gb=2s mt mp,6gc=x3m,6gd=23 mt,6ge=2c 6i3,6gm=30 38,6gt=11w,6gx=181 18p 30 18k,6hn=1cr,6io=2p 1b 2r,6ip=2p 1b 37,6iq=1v,6ir=4w 1v,6it=2r 1b 33,6iu=2r 1b 39,6iv=b4,6iw=tp,6ix=4w 1y,6iy=2v,6iz=20,6j0=20,6j1=20,6j2=2w,6j3=2w mt,6j4=30,6j5=30,6j6=24,6j7=30,6j9=26,6ja=26 33,6jd=28,6je=29,6jf=2a,6jg=2a,6jh=2a,6jl=2c 1x 24,6jo=2i,6jq=q1,6jr=c1,6js=2i,6jt=hr,6ju=23,6jv=1t lm,6jw=1u,6jx=1v,6jy=2t,6jz=2t,6k0=1x,6k1=1y,6k3=25,6k4=33,6k5=15c,6k6=15d,6k7=15e,6k8=15f,6k9=2x,6kb=1y 1t 2g,6kc=qo,6kd=3d,6ke=pf,6kf=ps,6kg=bt,6kh=wko,6ki=wl2,6kj=20hs,6kl=1w,6km=2s,6kn=2t,6ko=2x,6kp=2y,6kz=30 1b 1f,6l0=1e 1b 1f,6l1=30 1b 1h,6l2=1e 1b 1h,6l3=1f 1b 1h,6l4=1g 1b 1h,6l5=30 1b 1i,6l6=1h 1b 1i,6l7=30 1b 1k,6l8=1f 1b 1k,6l9=1h 1b 1k,6la=1j 1b 1k,6lb=30 1b,6lc=30,6ld=30 30,6le=30 30 30,6lf=30 2e,6lg=2e,6lh=2e 30,6li=2e 30 30,6lj=2e 30 30 30,6lk=30 2g,6ll=2g,6lm=2g 30,6ln=2g 30 30,6lo=24,6lp=1v,6lq=1w,6lr=25,6ls=2x,6lt=2x 2x,6lu=2x 2x 2x,6lv=2x 3a,6lw=3a,6lx=3a 2x,6ly=3a 2x 2x,6lz=3a 2x 2x 2x,6m0=2x 3c,6m1=3c,6m2=3c 2x,6m3=3c 2x 2x,6m4=30,6m5=2r,6m6=2s,6m7=36 32,6mb=au,6mc=gk,6mi=xv0,6mp=4i7,6mt=4iw,6my=6mo mw,6mz=6mq mw,6ni=6ms mw,6np=6nm,6nu=2q6m,6ny=4ii,6nz=30,6o4=2rps,6oc=2rpt,6od=6og mw,6oe=6ok mw,6of=6oi mw,6ps=8rz,6pv=b2,6pw=b2 mw,6px=27 mw,6py=pg,6q1=6q0 mw,6q4=6q3 mw,6q7=ps,6q9=bt,6qa=19,6qc=17 lj,6qd=1b,6qe=2k,6qf=16,6qg=4w,6qh=53,6qm=33 33,6qr=30,6qs=30 mw,6qt=30 30,6qu=30 30 mw,6qw=3a,6qx=11k,6qy=2d,6qz=hv,6r0=hv hv,6r1=hv hv hv,6r3=6r2 6r2,6r4=6r2 6r2 6r2,6ra=1m,6rb=1m 1m,6rc=19 lj,6rg=3i,6rl=3i mw,6ro=6rn mw,6rr=6rp mw,6rt=6rs mw,6s0=1p lj,6s1=1p mb lj,6s4=1m 1p,6s5=1p 1m,6s7=1p lm,6s9=1p le,6sa=1p li,6se=1p ob,6sg=1p mw,6si=6sh mw,6sj=6sh,6sq=1o 1o,6sr=1q 1q,6st=6rx mw,6su=1o mw,6sv=1q mw,6sw=6sk mw,6sx=6sl mw,6t0=6sy mw,6t1=6sz mw,6t4=6t2 mw,6t5=6t3 mw,6tc=6t6 mw,6td=6t7 mw,6te=40l,6tf=40g,6tg=40l mw,6th=40g mw,6tk=6ti mw,6tl=6tj mw,6tx=1f3c,6ty=27 mt,6u1=ig,6u5=27 mt,6uc=2c,6ud=wk5,6uk=6ua mw,6ul=6ug mw,6um=6uh mw,6un=6uj mw,6v4=6qv,6v5=3a,6v6=11k,6v7=2d,6v8=4ik,6v9=53,6vc=4im,6vq=1o 53,6vr=53 1q,6vs=1o 1o 1o,6vt=1q 1q 1q,6w0=6t8 mw,6w1=6t9 mw,6w2=6tt mw,6w3=6tu mw,6wa=6uq mw,6wb=6ur mw,6wc=6us mw,6wd=6ut mw,6we=8yf,6wf=53 53 53,6wk=x3n,6wv=1x,6ww=27 mw,6xx=6xw,6y1=7sc,6y2=7sd,6yp=9j0,6zd=pg mq,6ze=4ik mq,6zg=4w mq,6zj=6u3,6zl=2c lk,6zm=6pz lk,6zn=6va lk,6zo=4w lk,6zp=27 lk,6zq=qw,6zs=3i lk,6zt=3zp,6zv=6pz ms,6zw=27 mt,703=2x,704=34,705=qx,706=2p mq,707=x3n mq,708=2x mq,709=qx mq,70a=2p,70f=4hp,718=ffs,71b=ffs,71e=ffs,71h=ffs,71m=ffs,71q=ffs,729=6z9,72a=6z2,72b=6yz,72e=6zx,73c=6f5 6f4,73w=73v,73x=30,73y=7jy,762=2k 2k,76o=7sw,76p=7sx,76q=7sy,76r=7sz,76s=7t0,76t=7t1,76u=7t2,76v=7t3,76w=7t4,76x=7t5,778=14 30 15,779=14 1e 15,77a=14 1f 15,77b=14 1g 15,77c=14 1h 15,77d=14 1i 15,77e=14 1j 15,77f=14 1k 15,77g=14 1l 15,77h=14 30 27 15,77i=14 30 30 15,77j=14 30 1e 15,77k=14 30 1f 15,77l=14 30 1g 15,77m=14 30 1h 15,77n=14 30 1i 15,77o=14 30 1j 15,77p=14 30 1k 15,77q=14 30 1l 15,77r=14 1e 27 15,77s=30 1a,77t=1e 1a,77u=1f 1a,77v=1g 1a,77w=1h 1a,77x=1i 1a,77y=1j 1a,77z=1k 1a,780=1l 1a,781=30 27 1a,782=30 30 1a,783=30 1e 1a,784=30 1f 1a,785=30 1g 1a,786=30 1h 1a,787=30 1i 1a,788=30 1j 1a,789=30 1k 1a,78a=30 1l 1a,78b=1e 27 1a,78c=14 2p 15,78d=14 2q 15,78e=14 2r 15,78f=14 2s 15,78g=14 2t 15,78h=14 2u 15,78i=14 2v 15,78j=14 2w 15,78k=14 2x 15,78l=14 2y 15,78m=14 2z 15,78n=14 30 15,78o=14 36 32 15,78p=14 32 15,78q=14 33 15,78r=14 34 15,78s=14 35 15,78t=14 36 15,78u=14 37 15,78v=14 38 15,78w=14 39 15,78x=14 3a 15,78y=14 3b 15,78z=14 3c 15,790=14 3d 15,791=14 3e 15,794=4p,79h=6jb,79j=4u,7a3=79a,7ai=2q6l,7b4=9oc,7b5=9oc,7b6=30,7b7=30,7bj=7bg,7c3=7bw,7e2=ci,7e9=1b,7ea=2k,7eb=2g,7ew=6q6,7f4=7f0,7f8=jt,7fb=7fa,7fh=7fc,7fk=6q6,7fu=6q6,7g1=739,7g3=pg,7g7=6ur,7g8=7g6,7ga=7g6,7gd=1f3w,7gh=6uq,7gn=4ik,7gq=4ik,7gr=4w,7gu=6ym,7hc=6xe,7hi=4w,7ih=ig,7io=7fl,7j9=1ggu,7jk=pq,7js=70o,7k3=2k1j,7ke=6rz,7kn=2s0l,7kt=2s0n,7ky=4ik,7l5=2jx4 2jxh,7l6=2jx4 2jxh 2jxq,7n0=4w,7s8=14,7s9=15,7se=1o,7sf=1q,7si=14,7sj=15,7sk=3f,7sl=3h,7th=17,7ti=19,7tj=6v,7uq=wk5,7uw=2k 40l,7ux=40g 1b,7uz=1b,7v1=2k,7vd=2c,7vs=7sc,7vt=7sd,7wg=w,83j=2jfk,84r=3c,84s=3c,86b=30 4ii,86d=6o3 6o2,86m=30 6o2,86n=6o3 4ii,876=1vn,87f=2j mp,87g=2l mp,87t=8xu,88g=6yx,88l=2jg0,88u=6ym,890=9j0,891=6yq,893=6yj,89i=1f40,89l=87u,89u=3b,8ac=1m 6mq,8ad=2k,8ae=1b lg,8ag=1b,8ah=2k,8ao=ig,8ap=1f3c,8aq=6tz,8ar=6tp,8as=6tq,8at=6tv,8au=6tw,8b0=hv hv hv hv,8bh=4im,8bk=1q 1q,8bl=4ii,8bm=17 lm,8bn=17 le,8bo=17 lf,8bp=17 mb,8bq=17 mo,8br=17 6f6,8bt=19 lv,8bu=19 mb,8bz=3c,8c0=3c lj,8cd=6xl,8ce=8bj,8cf=6q8,8di=1p mb,8dm=3i lj,8dq=1p 6i8,8dw=1m 1m 1p,8dx=1p 1p,8dy=1p 1p 1p,8f9=1q 1o,8fe=4b9,8ff=4b6,8gn=40g 40l,8gs=8gt mw,8hn=1b 1b 1b,8hp=1b 1b,8ly=1p 59u,8ns=2l 53 2j,8oc=6n2,8od=6n3,8oe=6n4,8of=6n5,8rr=20 mh,8rt=23 mh,8rv=2i,8rw=3e,8si=1u,8sj=ih,8sk=pf,8sl=36,8sm=pg,8so=x3m,8sp=x3n,8sr=qq,8ss=2i,8st=3e,8su=20,8sv=ik,8sw=27 mt,8sx=33 mt,8sy=30,8sz=2x,8t0=23,8t1=8o,8t2=qj,8t3=i4,8t4=25,8t5=i5,8t6=26,8t7=hg,8t8=1f,8t9=ib,8ta=27,8tb=33,8tc=ps,8td=qo,8te=28,8tf=34,8tg=1v,8th=2r,8ti=2c,8tj=5qz,8tk=2h,8tl=3d,8tm=py,8tn=hk,8to=2g,8tp=qv,8tq=q0,8tr=qw,8ts=wuk,8tt=qx,8tu=19 lj,8tv=19 lj,8tw=1o 53,8tx=1o 53,8ty=pq,8tz=6sh,8u2=19,8u3=19,8u4=tk,8u5=3b,8u8=11w,8u9=sc,8uc=1f,8ud=f1,8ue=1b,8uf=1b,8ui=1l,8uj=1l,8uk=1f,8ul=f1,8um=28,8un=34,8uo=24,8up=in,8uq=1i,8ur=1i,8v0=1i,8v1=61r,8v4=hk,8v5=hk,8v8=rb,8vc=11w,8vd=7jb,8vt=2k 2k,8vz=13,8x9=3e,8xd=27 mt,8xj=g5,8xk=2e,8xl=1x,8xm=b2,8xt=27 mw,8y0=53 53 53,8y1=bt,8y2=30,8y7=30,8y9=x,8yc=27,8yd=29,8yh=ig,8yl=2g,8yo=pg,8yr=4j3,8yu=1o,92g=5wf,92i=lm,92l=o8,92m=5az,92n=of,92u=o3,92v=o4,93m=18,93u=19 lk,93y=3i lj,93z=3i mb,946=40l,947=40g,948=14 14,949=15 15,94a=6r9,94b=6r8,94c=1m 1m,94e=17j,94g=4w,94h=53,94i=170,94l=17f,94p=61r,94t=8xu,94v=52,94w=1p,95u=14,95v=15,96p=ghu,96q=fh7,96r=fh6,96t=fjv,96u=g3m,96v=2uco,96x=g76,96y=ggs,96z=aim,972=g1s,973=i77,974=i76,975=2yma,976=ik3,977=inu,978=itt,979=its,97a=ix0,97b=b96,97c=jf0,97d=jzp,97f=k4h,97h=kco,97i=l8a,97j=lal,97k=lch,97l=ldh,97m=ldm,97n=m7g,97o=mjv,97p=mjv,97q=ffw,97s=mnh,97t=mtn,97u=38d0,97v=p5e,97w=ny2,97x=ny3,97y=3b2v,97z=oop,980=p0f,981=p5f,982=p5e,983=af5,984=g47,985=3ckr,986=p6y,987=3cr0,988=3cqz,989=paa,98a=pds,98b=pdr,98d=3dxt,98e=prt,98f=prt,98g=prt,98h=qj2,98i=qxw,98j=r5s,98k=r5r,98l=r7l,98m=r82,98n=3gz6,98o=rkw,98p=rvh,98q=3id3,98r=sbq,98s=sdy,98t=sdy,98u=sdy,98v=tnh,98w=tc5,98x=3dc 9oc 3cy 3d8,98y=tiw,98z=tj3,990=tm0,991=3l73,992=tnh,994=tw2,995=u06,996=u45,997=u6m,998=u72,999=u73,99a=3mv3,99b=u74,99c=uar,99d=3n68,99e=ui4,99f=ujs,99g=unw,99h=uws,99i=v8f,99j=gh0,99k=vc6,99l=vd0,99m=vem,99n=k21,99o=vgw,99p=l7z,99q=vi7,99r=o9o,99s=vix,99t=vj0,99u=fi8,99v=vj3,9a8=9oc,9a9=ffs,9aa=2k,9ab=1b,9ac=fh5,9ad=fid,9ae=fik,9af=fj4,9ag=fju,9ah=g1r,9ai=g2t,9aj=g2z,9ak=g3m,9al=g46,9am=g4r,9an=g68,9ao=g6t,9ap=g74,9aq=gbf,9ar=ge1,9as=get,9at=gey,9au=gfs,9av=gg1,9aw=ggs,9ax=gh5,9ay=ghu,9az=gja,9b0=gjs,9b1=gkj,9b2=gkj,9b3=h7j,9b4=h7j,9b5=hky,9b6=hl6,9b7=hlh,9b8=hlz,9b9=ho3,9ba=i1c,9bb=i2o,9bc=i60,9bd=i6n,9be=i76,9bf=i7s,9bg=i9a,9bh=i9d,9bi=ijf,9bj=ijp,9bk=ik1,9bl=ike,9bm=inm,9bn=inu,9bo=inz,9bp=ir8,9bq=iri,9br=irv,9bs=is3,9bt=its,9bu=iu9,9bv=iur,9bw=iwz,9bx=jd4,9by=jee,9bz=jez,9c0=jzj,9c1=jzo,9c2=k1z,9c3=k2f,9c4=k2s,9c5=k3d,9c6=k4g,9c7=k4l,9c8=k4l,9c9=kco,9ca=kdk,9cb=l5s,9cc=l7m,9cd=l89,9ce=l9v,9cf=laj,9cg=las,9ch=laz,9ci=lcf,9cj=lck,9ck=ldg,9cl=m7f,9cm=mju,9cn=mk6,9co=mkb,9cp=3cy 3fy ffs,9cq=mkn,9cr=ml5,9cs=ml7,9ct=mng,9cu=mtg,9cv=mtl,9cw=n30,9cx=n3a,9cy=n4o,9cz=n4v,9d0=n54,9d1=n5c,9d2=n7v,9d3=n82,9d4=nee,9d5=nel,9d6=nfy,9d7=ngf,9d8=nhq,9d9=nob,9da=noi,9db=noz,9dc=ny2,9dd=o1k,9de=o1q,9df=o6s,9dg=o97,9dh=oah,9di=okz,9dj=ooo,9dk=p4m,9dl=p5d,9dm=p6y,9dn=p8d,9do=pa9,9dp=pak,9dq=paq,9dr=pbn,9ds=pdr,9dt=pe1,9du=pnn,9dv=pnu,9dw=po3,9dx=poc,9dy=pos,9dz=pp7,9e0=ppb,9e1=pri,9e2=prm,9e3=prs,9e4=qj1,9e5=qjv,9e6=qww,9e7=qx8,9e8=qxv,9e9=r5q,9ea=r63,9eb=r82,9ec=r9c,9ed=rp3,9ee=rpi,9ef=rpx,9eg=rqw,9eh=rrx,9ei=rxg,9ej=rxs,9ek=rzn,9el=s6j,9em=s7e,9en=sd7,9eo=sds,9ep=sdx,9eq=sk1,9er=sp5,9es=ssm,9et=sss,9eu=ssx,9ev=3dc 9oc 3cy 3d8,9ew=tj4,9ex=tng,9ey=trq,9ez=trt,9f0=tt4,9f1=tw1,9f2=twe,9f3=twi,9f4=twp,9f5=tzf,9f6=u0d,9f7=u0j,9f8=u0x,9f9=u5k,9fa=u6z,9fb=u73,9fc=uc6,9fd=uc9,9fe=ucs,9ff=ujs,9fg=ul4,9fh=ulb,9fi=un9,9fj=unj,9fk=unm,9fl=unw,9fm=uoq,9fn=uzp,9fo=vat,9fp=vb3,9fq=vc5,9fr=vcr,9fs=vcz,9ft=vd9,9fu=vdd,9fv=veh,9fw=vel,9fx=vf2,9fy=vf7,9fz=vfk,9g0=vgb,9g1=vgq,9g2=vgy,9g3=vil,9g4=vj0,9g5=vj4,9hc=w,9he=kz,9hf=13 13,9hj=27,9hk=7sc,9hl=7sd,9hu=6go,9hw=14,9hx=15,9i2=7vq,9i3=7vr,9i4=3i,9ik=lm,9il=md,9ir=1b,9iu=6go,9iw=gg1,9ix=prt,9iy=gg5,9jg=9jf 1ehq,9ji=9jh 1ehq,9jj=7sc,9jk=7sc 1ehq,9jm=9jl 1ehq,9jo=9jn 1ehq,9jq=9jp 1ehq,9js=9jr 1ehq,9ju=9jt 1ehq,9jw=9jv 1ehq,9jy=9jx 1ehq,9k0=9jz 1ehq,9k2=9k1 1ehq,9k5=9k4 1ehq,9k7=9k6 1ehq,9k9=9k8 1ehq,9kg=9kf 1ehq,9kh=9kf lm,9kj=9ki 1ehq,9kk=9ki lm,9km=9kl 1ehq,9kn=9kl lm,9kp=9ko 1ehq,9kq=9ko lm,9ks=9kr 1ehq,9kt=9kr lm,9lg=9ja 1ehq,9ll=1ehq,9lm=lm,9ln=1ehq,9lo=lm,9lq=9lp 1ehq,9ls=1p,9lw=fjv,9m0=ijp,9m3=gbf,9m4=gbf 1ehq,9m6=9m5 1ehq,9m8=9m7 1ehq,9ma=9m9 1ehq,9mc=9mb 1ehq,9me=9md 1ehq,9mg=9mf 1ehq,9mi=9mh 1ehq,9mk=9mj 1ehq,9mm=9ml 1ehq,9mn=hlh,9mo=hlh 1ehq,9mq=9mp 1ehq,9mt=9ms 1ehq,9mv=9mu 1ehq,9mw=ggs,9mx=ggs 1ehq,9mz=fik,9n1=ny3,9n2=1b,9n3=g2z,9n4=g2z 1ehq,9n5=g2z lm,9n6=get,9n7=get 1ehq,9n8=get lm,9na=9n9 1ehq,9nb=9n9 lm,9nc=9ko,9nd=9ko 1ehq,9ne=9ko lm,9ng=9nf 1ehq,9nh=9nf lm,9nk=gja,9ns=its,9nx=gkj,9o4=9ly 1ehq,9o7=9nz 1ehq,9o8=9o0 1ehq,9o9=9o1 1ehq,9oa=9o2 1ehq,9ob=53,9oe=9od 1ehq,9ox=7sc,9oy=2c,9p6=2h,9pi=g1r,9pt=3cw,9pu=3cw 3cw,9pv=3cw 3d5,9pw=3cy,9px=3cy 3d8,9py=3cy 3de,9pz=3cz,9q0=3cz 3cz,9q1=3d1,9q2=3d1 3cw,9q3=3d1 3d2,9q4=3d1 3d3,9q5=3d1 3d5,9q6=3d1 3dc,9q7=3d1 3dd,9q8=3d1 3de,9q9=3d2,9qa=3d3,9qb=3d3 3d3,9qc=3d3 3d5,9qd=3d5,9qe=3d5 3d5,9qf=33,9qg=3d8,9qh=3d8 3d8,9qi=3da,9qj=3db,9qk=3dc,9ql=3dd,9qm=3de,9qn=3fl,9qo=3fl ffs,9qp=3fn,9qq=3fn ffs,9qr=3fp,9qs=3fp ffs,9qt=3fr,9qu=3fr ffs,9qv=3ft,9qw=3ft 3fl,9qx=3ft 3fl ffs,9qy=3ft ffs,9qz=3fx,9r0=3fy,9r1=3fy 3fp,9r2=3fy 3fp ffs,9r3=3fy ffs,9r4=3g2,9r5=9oc,9r6=9oc ffs,9r7=ffs,9r8=,9r9=3cy 3cy,9ra=3cy 3cz,9rb=3cy 3d5,9rc=3cy 3eo,9rd=3d1 3cw 3d5,9re=3d1 3cz,9rf=3d1 3d3 3d5,9rg=3d1 3eo,9rh=3d1 3fd,9ri=3d2 3d3,9rj=3d2 3d5,9rk=3d2 3eo,9rl=3d2 33,9rm=3d3 3cw,9rn=3d3 3cz,9ro=3d3 3d5 3cw,9rp=3d3 3d5 3cz,9rq=3d3 3d8,9rr=3d3 3dc,9rs=3d3 33,9rt=3d3 3d3 33,9ru=3d5 3cw,9rv=3d5 3cy,9rw=3d5 3cz,9rx=3d5 3d3,9ry=3d5 3d8,9rz=3eo,9s0=33 33,9s1=3f0,9s2=33 3d5,9s3=33 3eo,9s4=3dd 33,9s5=3de 3de,9s6=3fd,9s7=3fx 3fn,9s8=3fx 3fn ffs,9s9=3fx ffs,9sa=3g2 3fr,9sb=3g2 3fr ffs,9sc=3g2 ffs,9sd=3ha,9se=3ha ffs,9si=9oc,9sm=fey,9t0=9mj,9ty=2tak,9u7=fgg,9u8=9oc,9u9=ffs,9ua=1b,9ub=1b,9uc=2k,9ud=2tal,9ue=fh7,9uf=2tai,9ug=2tam,9uh=2tcc,9ui=fid,9uj=7sc,9uk=2taj,9ul=fgg,9um=2tap,9un=fh6,9uo=fh5,9up=2tce,9vk=14 3cw 15,9vl=14 3cy 15,9vm=14 3cz 15,9vn=14 3d1 15,9vo=14 3d2 15,9vp=14 3d3 15,9vq=14 3d5 15,9vr=14 33 15,9vs=14 3d8 15,9vt=14 3da 15,9vu=14 3db 15,9vv=14 3dc 15,9vw=14 3dd 15,9vx=14 3de 15,9vy=14 3cw 3fl 15,9vz=14 3cy 3fl 15,9w0=14 3cz 3fl 15,9w1=14 3d1 3fl 15,9w2=14 3d2 3fl 15,9w3=14 3d3 3fl 15,9w4=14 3d5 3fl 15,9w5=14 33 3fl 15,9w6=14 3d8 3fl 15,9w7=14 3da 3fl 15,9w8=14 3db 3fl 15,9w9=14 3dc 3fl 15,9wa=14 3dd 3fl 15,9wb=14 3de 3fl 15,9wc=14 3d8 3fy 15,9wd=14 33 3ft 3d8 3fp 3cy 15,9we=14 33 3ft 3de 3fy 15,9wg=14 9oc 15,9wh=14 fik 15,9wi=14 fex 15,9wj=14 h5n 15,9wk=14 fis 15,9wl=14 g31 15,9wm=14 fer 15,9wn=14 g2z 15,9wo=14 fh9 15,9wp=14 gg1 15,9wq=14 kco 15,9wr=14 m7f 15,9ws=14 ldg 15,9wt=14 kdk 15,9wu=14 ssx 15,9wv=14 h7j 15,9ww=14 k4l 15,9wx=14 kkq 15,9wy=14 kcp 15,9wz=14 ny6 15,9x0=14 glp 15,9x1=14 mm1 15,9x2=14 rs1 15,9x3=14 nz1 15,9x4=14 gc4 15,9x5=14 fkz 15,9x6=14 gos 15,9x7=14 i1y 15,9x8=14 nhf 15,9x9=14 flt 15,9xa=14 rt3 15,9xb=14 ggk 15,9xc=14 nzh 15,9xd=14 fm9 15,9xe=14 pnu 15,9xf=14 po3 15,9xs=28 2c 1x,a0w=30 kco,a0x=1e kco,a0y=1f kco,a0z=1g kco,a10=1h kco,a11=1i kco,a12=1j kco,a13=1k kco,a14=1l kco,a15=30 27 kco,a16=30 30 kco,a17=30 1e kco,a18=20 2v,a19=2t 36 2v,a1a=2t 2e,a1b=24 2c 1w,a2n=fl0 gp8,a54=27 m9l,a55=30 m9l,a56=1e m9l,a57=1f m9l,a58=1g m9l,a59=1h m9l,a5a=1i m9l,a5b=1j m9l,a5c=1k m9l,a5d=1l m9l,a5e=30 27 m9l,a5f=30 30 m9l,a5g=30 1e m9l,a5h=30 1f m9l,a5i=30 1g m9l,a5j=30 1h m9l,a5k=30 1i m9l,a5l=30 1j m9l,a5m=30 1k m9l,a5n=30 1l m9l,a5o=1e 27 m9l,a5p=1e 30 m9l,a5q=1e 1e m9l,a5r=1e 1f m9l,a5s=1e 1g m9l,a5t=2w 28 2p,a5u=2s 2p,a5v=1t 2d,a5w=2q 2p 36,a5x=33 2e,a5y=34 2r,a5z=2s 36 32,a62=30 2d,a63=inn jdc,a64=k6l gp8,a65=hlz 2kc6,a66=k5q lh7,a68=34 1t,a69=32 1t,a6a=qk 1t,a6b=36 32 1t,a6c=2z 1t,a6d=23 1u,a6e=25 1u,a6f=1z 1u,a6g=2r 2p 30,a6h=2z 2r 2p 30,a6i=34 1y,a6j=32 1y,a6k=qk 1y,a6l=qk 2v,a6m=36 32 2v,a6n=2z 2v,a6o=20 3e,a6p=2z 20 3e,a6q=25 20 3e,a6r=1z 20 3e,a6s=2c 20 3e,a6t=qk 30,a6u=36 32 30,a6v=2s 30,a6w=2z 30,a6x=2u 36 32,a6y=32 36 32,a6z=qk 36 32,a70=36 32 36 32,a71=2r 36 32,a72=2z 36 32,a7b=36 32 1b 37,a7d=28 2p,a7e=2z 28 2p,a7f=25 28 2p,a7g=1z 28 2p,a7h=36 2p 2s,a7i=36 2p 2s 1b 37,a7k=34 37,a7l=32 37,a7m=qk 37,a7n=36 32 37,a7o=34 2e,a7p=32 2e,a7q=qk 2e,a7r=36 32 2e,a7s=2z 2e,a7t=25 2e,a7u=34 2f,a7v=32 2f,a7w=qk 2f,a7x=36 32 2f,a7y=2z 2f,a7z=25 2f,a80=2z q1,a81=25 q1,a82=2p 1a 36 32 1a,a83=1u 35,a84=2r 2r,a85=2r 2s,a86=1v 1b 2z 2v,a87=1v 33 1a,a88=2s 1u,a89=1z 3d,a8a=2w 2p,a8b=20 28,a8c=2x 32,a8d=23 23,a8e=23 25,a8f=2z 38,a8g=30 36 32,a8h=30 32,a8i=30 33 2v,a8j=30 3c,a8k=36 32 2q,a8l=36 32 2x 30,a8m=36 32 33 30,a8n=28 20,a8o=34 1a 36 32 1a,a8p=28 28 25,a8q=28 2a,a8r=37 36,a8s=2b 3a,a8t=2f 2q,a8u=2e 1b 36 32,a8v=1t 1b 36 32,a8w=30 k4l,a8x=1e k4l,a8y=1f k4l,a8z=1g k4l,a90=1h k4l,a91=1i k4l,a92=1j k4l,a93=1k k4l,a94=1l k4l,a95=30 27 k4l,a96=30 30 k4l,a97=30 1e k4l,a98=30 1f k4l,a99=30 1g k4l,a9a=30 1h k4l,a9b=30 1i k4l,a9c=30 1j k4l,a9d=30 1k k4l,a9e=30 1l k4l,a9f=1e 27 k4l,a9g=1e 30 k4l,a9h=1e 1e k4l,a9i=1e 1f k4l,a9j=1e 1g k4l,a9k=1e 1h k4l,a9l=1e 1i k4l,a9m=1e 1j k4l,a9n=1e 1k k4l,a9o=1e 1l k4l,a9p=1f 27 k4l,a9q=1f 30 k4l,a9r=2v 2p 30,a9x=9pk,aa3=aa2,asv=43sr,azm=9oz,beb=app,bpb=3tbq,c6d=43x6,ce3=43yj,ce7=43yo,cnl=4405,cw2=440x,dcr=ako,dgg=bp7,dlh=444j,dxx=3gz2,f2m=f2l,fcp=i9a,fcu=34br,feo=9oc,feq=9ou,fet=2c,ff9=3d8 3ft,fff=3d5 3d5 9oc,fft=9ow,ffv=2h,fg6=2k,fgf=1b,fgk=9nl,fim=2dk2,fit=2dk8,fka=3d5 9oc 3cw,fl6=43qv,fsy=fp1,fuk=ftw,g29=g24,g2a=20oj,g5s=lta,gg4=prt,ggt=prt,ggv=3d2 3fl,glk=3d5 9oc 3d2,gms=gmr,gnd=gmr,gv3=gur,h5j=gkj,hgr=hgh,hkb=h7j,hkv=hij,hnw=hns,hq2=hq1,htb=hsr,htd=hsr,hz4=hwv,i1v=43to,ifm=gx2,ijg=9ot,ikg=9pp,iki=ikf,ilu=ild,imo=bp6,iv8=43uj,j0y=j0m,j3a=j2d,j7c=3tbz,jef=jee,jeg=jee,ji2=ji1,jml=jl5,jpu=jlr,jqv=jlr,jrd=bi9,jrq=jqy,jt3=jqy,jzg=3zyc,k0q=k0j,k6h=k6f,k83=cov,k89=k7u,kc0=k4l,kc6=bmi,kcq=deb,kdi=dhf,kdl=9nf,kdn=kdm,khm=bpt,kjj=kfi,kox=koi,kx5=bs3,kyv=kv1,l5x=3ti6,l7n=2kc6,le2=43wj,lgs=lgr,lne=lnb,lsa=g5t,ltf=afn,luv=g5v,lv4=g5u,lvo=g5w,lvp=afp,lwt=afq,lz0=g5z,lzo=afr,lzt=lu0,m18=g60,m1r=g64,m1w=g61,m2n=g62,m37=m2q,m4m=g67,m9o=43xf,mkf=3cy 3fy ffs,mry=hns,n06=mzo,nis=396b,nj0=niz,nrj=npw,o3y=o3p,ore=ord,os6=or9,ouu=ouq,pem=41zf,peu=kcs,pfu=kcw,pg0=kcv,ph2=bp1,phd=kcz,pif=kd4,pip=pij,pj5=ph8,plz=kdf,pte=4a3s,pvt=pvj,qbj=q6l,qip=qif,qol=qnv,qze=duo,ra6=dyu,rct=ram,re4=re2,rhd=rhc,rkf=rk6,rqb=rq4,rye=ry7,s1m=s11,s63=s5z,s6q=s6p,s9z=s8v,sfn=444g,sk7=ed0,skj=444p,snd=smv,snp=smv,t0t=sz7,t66=t65,tcn=4452,tiv=3dc 9oc 3cy 3d8,tiy=446c,tru=i4p,u75=lsc,u7m=u7i,ucu=lus,upz=f2d,v9f=v9e,vde=vdd,vj1=cy3,vk3=cop,wic=w5p,wik=vr4,wim=vnu,wiv=wgo,wiw=vua,wj0=vo0,wj4=wci,wje=wcf,wji=w4x,wjj=w2h,wjk=wbv,wjm=wc5,wk0=1u,wk1=28,wk2=2s,wk3=1w,wk4=2c,wk6=1z,wk7=23,wk9=22,wka=1v,wkb=au,wkc=2i,wkd=1y,wke=6k2,wkf=25,wkg=26,wkh=24,wki=2b,wkj=2a,wkl=g5,wkm=2e,wkn=20,wkq=2f,wkr=2g,wks=2h,wkt=4ca,wku=1t,wkv=8rz,wkw=1x,wkx=b2,wky=30,wkz=27,wl0=2d,wl1=11k,wl3=4bl,wl4=1a,wl5=18,wl6=1a 1a,wl7=1a 18,wl9=1m,wla=19 1a,wlb=1p,wln=2c,wly=30 30 30,wn7=1i,wno=pg,wnr=1u,wof=30,wom=2b,wp5=1k,wqz=1x,wr3=61r,wss=1p,wsu=1a,wsz=b4,wuc=1e,wud=bs,wuf=2x,wul=qx,wuo=tm 30,wup=jt 2q 2x,wvc=ig,wvj=6i1,wvw=li,wvy=jr,wwc=2c mg,wwd=5qz,wwl=2w lw,wwo=27 27,wwp=33 33,wwq=1f3c,wwt=5s7,wwx=t4,wwy=33 lg lg,wx3=9mh,wxc=4hl,wxd=8s5,wxe=2h lj,wy1=2i,wy5=ip,wy6=g5,wyj=ps,wyl=1l 53,wyn=2e,wyz=1r,wz3=1e,wz4=le,wz5=lg,wz8=wz7 wz7,x04=kr,x06=kq,x0o=2c 1f,x0p=38 f1,x0q=b4,x0x=37,x0y=1t 1t,x0z=2p 2p,x10=1t 27,x11=2p 33,x12=1t 2d,x13=2p 39,x14=1t 2e,x15=2p 3a,x16=1t 2e,x17=2p 3a,x18=1t 2h,x19=2p 3d,x1c=23 mt,x1m=27 mt,x1n=33 mt,x1q=27 27,x1r=33 33,x22=1e,x29=3b me,x2i=1f,x2j=f1,x2m=1l,x2n=1l,x2v=38 2u,x2w=12,x2y=x2x,x35=30,x3d=1m,x3e=1p,x3f=13,x3g=13,x3j=53,x3p=x0n,x3s=1y,x3t=2u,x3u=1fde,x3v=1fei,x3x=ii,x3y=wkk,x3z=39,x4b=1f,x4e=30,x4h=wk5,x4i=22,x4j=2g,x4k=1u,x4l=67,x4m=wuk,x4n=qx,x51=2b mg,x5b=x5a,x5e=x5f,x5g=x5h,x5i=67,x5j=67,x5m=g5,x5n=qj,x5o=g5 mw,x5u=pf,x69=4xh,x6a=43g,x6f=9oc,x6i=3b,x6m=30,x6z=lm,x80=30,x86=4w,xce=30,xcf=30 30,xdh=1uw li lj,xdi=1f li lj,xgg=3cz 3d2,xgh=3cz 3d3,xgi=3cz 3d5,xgj=3cz 3d8,xgk=3d1 3cw,xgl=3d1 3cw 3cw,xgm=3d1 3cz,xgn=3d1 3cz 3cz,xgo=3d1 3d2,xgp=3d1 3d3,xgq=3d1 3d3 3d3,xgr=3d1 3d3 33,xgs=3d1 3d5,xgt=3d1 3d8,xgu=3d1 3db,xgv=3d2 3cw,xgw=3d2 3cz,xgx=3d2 3d5,xgy=3d3 3d5 3dc,xgz=3d3 3db,xh0=3d3 3de,xh1=3d5 3d5 3d3,xh2=33 3d1,xh3=33 3de,xh4=3d8 3d8 3de,xh5=3dc 3dc,xh6=3dd 3de,xh7=3de 3d5,xh8=3fd 3fd,xhu=8qn,xib=xi5,xja=xjk,xjj=19e,xn7=xkx,xna=xlv,xnh=30,xnq=38c 370,xoc=lg,xod=19,xoe=35t 37f 37i,xof=35y 37f 37i,xte=2t,xth=2u,xtp=33,xtq=33 mw,xtr=gk mw,xtt=d9 33 mw,xtu=d9 33 mt,xtv=2r 33,xtw=2r 33 mw,xtz=36,xu0=36,xu5=hv,xu6=39,xu9=36 32 mb,xua=39,xub=qv,xud=qv,xui=3d,xuo=ux,xuq=gk 2t,xur=39 33,xus=2p,xv4=5qd,xv5=hs,xv6=5qz,xv8=33 m3,xv9=2x,xve=5q8,xvf=5qi,xvg=5qf,xvi=g2,xvk=8s6,xvl=36,xvn=3b,xvr=i5,xvv=ik,xvy=33 mt,xw0=gy,xw3=3e,xwb=x3n,xwc=39 mt,xwe=1g,xwf=at,xwi=hs,xwk=3b,xwp=3a,xwq=37,xwu=in,xwv=2r,xwy=5qw,xx2=8o,xx7=33 mt,xxa=1i,xyk=1a,16ls=3ft 3fr,16lt=3ft 3ft ffs,16lu=3fx 3fl,16lv=3fx 3fl ffs,16lw=3fx 3fp,16lx=3fy 3fr,16ly=3fy ffs ffs,16lz=3g2 3fl ffs,16m0=3g2 3ft,16m1=9oc 3fl,16m2=9oc 3fp,16m3=9oc 3fp ffs,16m4=9oc 3ft,16m5=ffs 3fn 3ft,16m6=ffs 3fn ffs,16m7=ffs 3fr,16m8=ffs 3fr ffs,16m9=ffs 3ft ffs,16ma=ffs 3fx,16mb=ffs 3g2,16mc=ffs ffs,16md=3ha 3fl,16me=3ha 3fp ffs,16mj=3cy 3d1,16mk=3cy 3da,16ml=3cz 3cz,16mm=3cz 3cz 3d3,16mn=3cz 3d3,16mo=3cz 3d5,16mp=3cz 3d5 3cw,16mq=3cz 3d8,16mr=3cz 3da,16ms=3cz 3dc,16mt=3d1 3cw 3cw,16mu=3d1 3cw 3de,16mv=3d1 3d1 3db,16mw=3d1 3d2 3de,16mx=3d1 3d3 3cz,16my=3d1 3d3 3dd,16mz=3d1 3f0,16n0=3d1 3fd 3de,16n1=3d1 33,16n2=3d2 3cy,16n3=3d2 3cy 3cy,16n4=3d2 3d2,16n5=3d2 3d3 3d5,16n6=3d2 3d8,16n7=3d3 3cz,16n8=3d3 3d1 3dd,16n9=3d3 3d2,16na=3d3 3d3,16nb=3d3 3d5 3cz,16nc=3d3 3d8,16nd=3d3 3da,16ne=3d5 3d2,16nf=3d5 3d3 33,16ng=3d5 3d5 3cw,16nh=3d5 3d5 3cz,16ni=3d5 3eo,16nj=3d5 3d8,16nk=3d5 3da,16nl=3d5 3dc,16nm=3d1 3de,16nn=3eo 3d3,16no=3eo 3d3 33,16np=3f0 3d2,16nq=3f0 3de,16nr=3d8 3d3,16ns=3d8 3d3 3d3,16nt=3d8 3d8,16nu=3dd 3d5,16nv=3dd 3dc,1d6o=rpk,1d6p=kc4,1d6q=s7e,1d6r=rt4,1d6s=lw1,1d6t=fg2,1d6u=gkl,1d6v=vj0,1d6w=vj0,1d6x=hn5,1d6y=ssx,1d6z=gw7,1d70=hmw,1d71=jcm,1d72=ne1,1d73=p6t,1d74=qin,1d75=qt6,1d76=r20,1d77=sjz,1d78=kxu,1d79=ljv,1d7a=mah,1d7b=mvy,1d7c=q4d,1d7d=sq2,1d7e=uep,1d7f=fia,1d7g=ghh,1d7h=l50,1d7i=mjf,1d7j=qi5,1d7k=v8e,1d7l=ifk,1d7m=m3v,1d7n=qfh,1d7o=r50,1d7p=jih,1d7q=pnc,1d7r=qvz,1d7s=iq2,1d7t=kd3,1d7u=lm2,1d7v=mpo,1d7w=slq,1d7x=fpi,1d7y=g53,1d7z=gda,1d80=jwk,1d81=l3n,1d82=mj4,1d83=nhj,1d84=pa9,1d85=qh2,1d86=qjg,1d87=s1b,1d88=tv6,1d89=upb,1d8a=v7e,1d8b=nt8,1d8c=nzz,1d8d=otc,1d8e=q15,1d8f=t1g,1d8g=vb3,1d8h=rfa,1d8i=hjz,1d8j=iro,1d8k=okg,1d8l=pdq,1d8m=mle,1d8n=nuy,1d8o=rsy,1d8p=ttj,1d8q=hjs,1d8r=i8y,1d8s=kyb,1d8t=lp6,1d8u=lxr,1d8v=oq7,1d8w=oxj,1d8x=tor,1d8y=gcy,1d8z=pe3,1d90=g64,1d91=g5o,1d92=o4c,1d93=ou6,1d94=q29,1d95=tpx,1d96=rk0,1d97=jin,1d98=kxu,1d99=rge,1d9a=fg9,1d9b=i5j,1d9c=iz6,1d9d=mtj,1d9e=n74,1d9f=gev,1d9g=nwb,1d9h=fr3,1d9i=iw9,1d9j=ff1,1d9k=lho,1d9l=k1k,1d9m=opu,1d9n=gjn,1d9o=hge,1d9p=ni9,1d9q=q4p,1d9r=re2,1d9s=la2,1d9t=sds,1d9u=lfs,1d9v=jjy,1d9w=put,1d9x=jog,1d9y=n6t,1d9z=fji,1da0=g2x,1da1=g5l,1da2=kn5,1da3=oo7,1da4=prj,1da5=rf6,1da6=ssv,1da7=gdx,1da8=gn6,1da9=ho3,1daa=ir0,1dab=k3p,1dac=m4e,1dad=nxm,1dae=tkd,1daf=ui2,1dag=vbr,1dah=vda,1dai=gbf,1daj=kau,1dak=l87,1dal=sbm,1dam=ino,1dan=j9s,1dao=jcw,1dap=jve,1daq=lyb,1dar=mdl,1das=n0p,1dat=o22,1dau=ovo,1dav=pdb,1daw=s9y,1dax=q9a,1day=sgz,1daz=t3e,1db0=g7r,1db1=gbn,1db2=gql,1db3=ma0,1db4=r0i,1db5=re2,1db6=iq1,1db7=iyd,1db8=jnf,1db9=l9q,1dba=oji,1dbb=mt1,1dbc=fl0,1dbd=h6h,1dbe=i5j,1dbf=iii,1dbg=izg,1dbh=muq,1dbi=mzt,1dbj=p7e,1dbk=pc6,1dbl=svo,1dbm=tti,1dbn=tvs,1dbo=u1k,1dbp=fpn,1dbq=o1a,1dbr=ss4,1dbs=trs,1dbt=j4x,1dbu=fie,1dbv=fyy,1dbw=i5q,1dbx=i7z,1dby=k2h,1dbz=kxu,1dc0=mha,1dc1=ncy,1dc2=q9o,1dc3=sjg,1dc4=vil,1dc5=k94,1dc6=tny,1dc7=gax,1dc8=kfv,1dc9=kj7,1dca=lkx,1dcb=luk,1dcc=mx5,1dcd=n6h,1dce=nsb,1dcf=opc,1dcg=u3i,1dch=g31,1dci=je6,1dcj=tq0,1dck=fu3,1dcl=ie1,1dcm=lpm,1dcn=sa2,1dco=ivf,1dcp=j7o,1dcq=kk7,1dcr=mtj,1dcs=tqe,1dct=g89,1dcu=glr,1dcv=i91,1dcw=k5v,1dcx=kem,1dcy=ko8,1dcz=lid,1dd0=mx2,1dd1=naa,1dd2=p6h,1dd3=r0v,1dd4=r1d,1dd5=sss,1dd6=tsy,1dd7=gfz,1dd8=lve,1dd9=gm5,1dda=mhc,1ddb=n14,1ddc=qgq,1ddd=tr7,1dde=uvr,1ddf=vbz,1ddg=kgn,1ddh=lor,1ddi=pns,1ddj=o97,1ddk=obk,1ddl=olu,1ddm=mo0,1ddn=m8p,1ddo=riw,1ddp=fk0,1ddq=px2,1ddr=g8q,1dds=g7b,1ddt=ip2,1ddu=jir,1ddv=onq,1ddw=i2t,1ddx=ljy,1ddy=kac,1ddz=saj,1de0=qx8,1de1=tot,1de2=r63,1de3=iqb,1de4=g1s,1de5=gxs,1de8=hga,1dea=k8k,1ded=g66,1dee=mqy,1def=ngq,1deg=ny4,1deh=nz2,1dei=nz9,1dej=o0f,1dek=tw6,1del=on2,1dem=p8d,1deo=qhe,1deq=rg8,1det=shk,1deu=sn1,1dey=u7j,1dez=u7w,1df0=u94,1df1=v5g,1df2=sm6,1df3=trr,1df4=fqm,1df5=fzb,1df6=g25,1df7=gcp,1df8=gdg,1df9=ggh,1dfa=gwt,1dfb=gzq,1dfc=h2g,1dfd=hfk,1dfe=hig,1dff=i90,1dfg=i9a,1dfh=j2s,1dfi=j8o,1dfj=j9q,1dfk=jci,1dfl=k0f,1dfm=k4i,1dfn=k9d,1dfo=kn9,1dfp=lmf,1dfq=lqy,1dfr=lya,1dfs=mem,1dft=mjv,1dfu=mxu,1dfv=ntd,1dfw=ny6,1dfx=nyh,1dfy=nyg,1dfz=nyo,1dg0=nyu,1dg1=nz1,1dg2=o0d,1dg3=o0e,1dg4=o5c,1dg5=o75,1dg6=og0,1dg7=ovo,1dg8=ow9,1dg9=oxt,1dga=p6a,1dgb=pad,1dgc=pnx,1dgd=prt,1dge=prt,1dgf=q53,1dgg=r2o,1dgh=r6e,1dgi=rgh,1dgj=ri1,1dgk=rtf,1dgl=ruw,1dgm=sdy,1dgn=shk,1dgo=tsz,1dgp=u0v,1dgq=u2j,1dgr=j1x,1dgs=36cu,1dgt=pp4,1dgw=ffq,1dgx=g51,1dgy=g2w,1dgz=fpc,1dh0=g1x,1dh1=g3k,1dh2=gcn,1dh3=ge2,1dh4=gwt,1dh5=gut,1dh6=gwp,1dh7=gyq,1dh8=hga,1dh9=hir,1dha=hms,1dhb=hn8,1dhc=huq,1dhd=i08,1dhe=iqa,1dhf=iqh,1dhg=iuh,1dhh=iwd,1dhi=j4o,1dhj=j7y,1dhk=j60,1dhl=j9q,1dhm=j8g,1dhn=jci,1dho=jec,1dhp=jpg,1dhq=jrw,1dhr=jte,1dhs=k0m,1dht=k8k,1dhu=kd3,1dhv=kd7,1dhw=keu,1dhx=l89,1dhy=la2,1dhz=lkx,1di0=lwb,1di1=lvv,1di2=lya,1di3=m5a,1di4=mem,1di5=nmv,1di6=mk5,1di7=mnj,1di8=mqy,1di9=n01,1dia=n46,1dib=n5n,1dic=nbx,1did=nbz,1die=ngq,1dif=nh7,1dig=nhw,1dih=nka,1dii=nk0,1dij=nv0,1dik=o8h,1dil=og0,1dim=ol7,1din=orf,1dio=ovo,1dip=p4u,1diq=pad,1dir=pxu,1dis=q27,1dit=qrd,1diu=r41,1div=r5y,1diw=r6e,1dix=ren,1diy=rg8,1diz=rez,1dj0=rgh,1dj1=rge,1dj2=rfx,1dj3=ri1,1dj4=rka,1dj5=ruw,1dj6=sag,1dj7=sj6,1dj8=srd,1dj9=sxi,1dja=tq4,1djb=tsz,1djc=tw6,1djd=tzv,1dje=u0v,1djf=u17,1djg=u2j,1djh=umq,1dji=vj0,1djj=313e,1djk=3138,1djl=33dh,1djm=brx,1djn=cns,1djo=cop,1djp=39e1,1djq=3bgw,1djr=3i6r,1djs=vgj,1djt=vim,1dkw=2u 2u,1dkx=2u 2x,1dky=2u 30,1dkz=2u 2u 2x,1dl0=2u 2u 30,1dl1=2u 38,1dl2=37 38,1dlf=12s 12u,1dlg=12s 12d,1dlh=12s 12j,1dli=132 12u,1dlj=12s 12l,1dlp=13 mb,1dlr=13 13 14n,1dls=15u,1dlt=15c,1dlu=15f,1dlv=15g,1dlw=15n,1dlx=15o,1dly=15p,1dlz=160,1dm0=162,1dm1=19 lj,1dm2=161 lj,1dm3=161 lj,1dm4=161 155 lj,1dm5=161 155 lj,1dm6=15c 14n,1dm7=15c 14o,1dm8=15c 155,1dm9=15d 155,1dma=15e 155,1dmb=15f 155,1dmc=15g 155,1dmd=30 155,1dme=15i 155,1dmg=3a 155,1dmh=13 155,1dmi=15m 155,1dmj=15n 155,1dmk=15o 155,1dmm=15q 155,1dmo=15s 155,1dmp=33 155,1dmr=15v 155,1dms=15w 155,1dmu=15y 155,1dmv=15z 155,1dmw=160 155,1dmx=161 155,1dmy=162 155,1dmz=30 lj,1dn0=15d 14v,1dn1=15n 14v,1dn2=15w 14v,1dn3=15c 15o,1dn4=19t,1dn5=19t,1dn6=1a3,1dn7=1a3,1dn8=1a3,1dn9=1a3,1dna=18p 1cr,1dnb=18p 1cr,1dnc=18p 1cr,1dnd=18p 1cr,1dne=1a8,1dnf=1a8,1dng=1a8,1dnh=1a8,1dni=17u,1dnj=17u,1dnk=17u,1dnl=17u,1dnm=1a7,1dnn=1a7,1dno=1a7,1dnp=1a7,1dnq=18p 179,1dnr=18p 179,1dns=18p 179,1dnt=18p 179,1dnu=1b5 1cr,1dnv=1b5 1cr,1dnw=1b5 1cr,1dnx=1b5 1cr,1dny=1ba,1dnz=1ba,1do0=1ba,1do1=1ba,1do2=1ac,1do3=1ac,1do4=1ac,1do5=1ac,1do6=1ab,1do7=1ab,1do8=1ab,1do9=1ab,1doa=1ae,1dob=1ae,1doc=1ae,1dod=1ae,1doe=1af,1dof=1af,1dog=1af,1doh=1af,1doi=1al,1doj=1al,1dok=1ak,1dol=1ak,1dom=17z 1cr,1don=17z 1cr,1doo=17z 179,1dop=17z 179,1doq=181 1cr,1dor=181 1cr,1dos=181 179,1dot=181 179,1dou=18j,1dov=18j,1dow=18j,1dox=18j,1doy=1bj,1doz=1bj,1dp0=1bj,1dp1=1bj,1dp2=1bn,1dp3=1bn,1dp4=1bn,1dp5=1bn,1dp6=1bl,1dp7=1bl,1dp8=1bl,1dp9=1bl,1dpa=18p,1dpb=18p,1dpc=18p 179,1dpd=18p 179,1dpe=18p 179,1dpf=18p 179,1dpg=33 190,1dph=33 190,1dpi=33,1dpj=33,1dpk=33,1dpl=33,1dpm=33,1dpn=33,1dpo=33,1dpp=33,1dpq=18p,1dpr=18p,1dps=18p 19w,1dpt=18p 19w,1dqr=18j 1cr,1dqs=18j 1cr,1dqt=18j 1cr,1dqu=18j 1cr,1dqv=18o lv,1dqw=18o lv,1dqx=18o li,1dqy=18o li,1dqz=18o 2tk,1dr0=18o 2tk,1dr1=18o lv 19w,1dr2=18o 1cr,1dr3=18o 1cr,1dr4=1c5,1dr5=1c5,1dr6=18o le,1dr7=18o le,1dr8=1a3,1dr9=1a3,1dra=1a3,1drb=1a3,1drc=18p,1drd=18p,1dre=18p 190 30,1drf=18p 190 30,1drg=18p 190 33,1drh=18p 190 33,1dri=18p 190 18o,1drj=18p 190 18o,1drk=18p 190 18o lv,1drl=18p 190 18o lv,1drm=18p 190 18o li,1drn=18p 190 18o li,1dro=18p 190 18o 2tk,1drp=18p 190 18o 2tk,1drq=18p 190 1a3,1drr=18p 190 1a3,1drs=18p 190 1a3,1drt=18p 190 18p,1dru=18p 190 18p,1drv=18p 190 18p,1drw=18p,1drx=18p,1dry=18p,1drz=18p,1ds0=18p 190 17w,1ds1=18p 190 17x,1ds2=18p 190 18l,1ds3=18p 190 18p,1ds4=18p 190 18p,1ds5=17s 17w,1ds6=17s 17x,1ds7=17s 17y,1ds8=17s 18l,1ds9=17s 18p,1dsa=17s 18p,1dsb=17u 17w,1dsc=17u 17x,1dsd=17u 17y,1dse=17u 18l,1dsf=17u 18p,1dsg=17u 18p,1dsh=18p 1cr 17w,1dsi=18p 1cr 18l,1dsj=18p 1cr 18p,1dsk=18p 1cr 18p,1dsl=17w 17x,1dsm=17w 18l,1dsn=17x 17w,1dso=17x 18l,1dsp=17y 17w,1dsq=17y 17x,1dsr=17y 18l,1dss=183 17w,1dst=183 17x,1dsu=183 17y,1dsv=183 18l,1dsw=185 17x,1dsx=185 18l,1dsy=186 17w,1dsz=186 17x,1dt0=186 17y,1dt1=186 18l,1dt2=187 17x,1dt3=187 18l,1dt4=188 18l,1dt5=189 17w,1dt6=189 18l,1dt7=18a 17w,1dt8=18a 18l,1dt9=18h 17w,1dta=18h 17x,1dtb=18h 17y,1dtc=18h 18l,1dtd=18h 18p,1dte=18h 18p,1dtf=18i 17x,1dtg=18i 18l,1dth=18i 18p,1dti=18i 18p,1dtj=18j 30,1dtk=18j 17w,1dtl=18j 17x,1dtm=18j 17y,1dtn=18j 18k,1dto=18j 18l,1dtp=18j 18p,1dtq=18j 18p,1dtr=18k 17w,1dts=18k 17x,1dtt=18k 17y,1dtu=18k 18l,1dtv=18k 18p,1dtw=18k 18p,1dtx=18l 17w,1dty=18l 17x,1dtz=18l 17y,1du0=18l 18l,1du1=18l 18p,1du2=18l 18p,1du3=17s 17y,1du4=18m 17x,1du5=18m 17y,1du6=18m 18l,1du7=18m 18p,1du8=18m 18p,1du9=33 17w,1dua=33 18l,1dub=33 18p,1duc=33 18p,1dud=18p 17w,1due=18p 17x,1duf=18p 17y,1dug=18p 18l,1duh=18p 18p,1dui=18p 18p,1duj=180 2tk,1duk=181 2tk,1dul=18p 2tk,1dum=1e9e 1h5z,1dun=1e9g 1h5z,1duo=1e9i 1h5z,1dup=1e9k 1h5z,1duq=1e9m 1h5z,1dur=1e9o 2tk,1dus=18p 190 181,1dut=18p 190 182,1duu=18p 190 18l,1duv=18p 190 18m,1duw=18p 190 18p,1dux=18p 190 18p,1duy=17s 181,1duz=17s 182,1dv0=17s 18l,1dv1=17s 18m,1dv2=17s 18p,1dv3=17s 18p,1dv4=17u 181,1dv5=17u 182,1dv6=17u 18l,1dv7=17u 18m,1dv8=17u 18p,1dv9=17u 18p,1dva=18p 1cr 181,1dvb=18p 1cr 182,1dvc=18p 1cr 18l,1dvd=18p 1cr 18m,1dve=18p 1cr 18p,1dvf=18p 1cr 18p,1dvg=18h 18p,1dvh=18h 18p,1dvi=18i 18p,1dvj=18i 18p,1dvk=18j 30,1dvl=18j 18k,1dvm=18j 18l,1dvn=18j 18p,1dvo=18j 18p,1dvp=18k 18l,1dvq=18k 18p,1dvr=18k 18p,1dvs=18l 30,1dvt=18l 18l,1dvu=18m 181,1dvv=18m 182,1dvw=18m 18l,1dvx=18m 18m,1dvy=18m 18p,1dvz=18m 18p,1dw0=18p 2tk,1dw1=18p 181,1dw2=18p 182,1dw3=18p 18l,1dw4=18p 18m,1dw5=18p 18p,1dw6=18p 18p,1dw7=18p 190 17w,1dw8=18p 190 17x,1dw9=18p 190 17y,1dwa=18p 190 18l,1dwb=18p 190 33,1dwc=17s 17w,1dwd=17s 17x,1dwe=17s 17y,1dwf=17s 18l,1dwg=17s 33,1dwh=17u 17w,1dwi=17u 17x,1dwj=17u 17y,1dwk=17u 18l,1dwl=17u 33,1dwm=18p 1cr 18l,1dwn=17w 17x,1dwo=17w 18l,1dwp=17x 17w,1dwq=17x 18l,1dwr=17y 17w,1dws=17y 18l,1dwt=183 17w,1dwu=183 17x,1dwv=183 17y,1dww=183 18l,1dwx=185 17x,1dwy=185 17y,1dwz=185 18l,1dx0=186 17w,1dx1=186 17x,1dx2=186 17y,1dx3=186 18l,1dx4=187 17x,1dx5=188 18l,1dx6=189 17w,1dx7=189 18l,1dx8=18a 17w,1dx9=18a 18l,1dxa=18h 17w,1dxb=18h 17x,1dxc=18h 17y,1dxd=18h 18l,1dxe=18i 17x,1dxf=18i 18l,1dxg=18j 17w,1dxh=18j 17x,1dxi=18j 17y,1dxj=18j 18k,1dxk=18j 18l,1dxl=18k 17w,1dxm=18k 17x,1dxn=18k 17y,1dxo=18k 18l,1dxp=18k 33,1dxq=18l 17w,1dxr=18l 17x,1dxs=18l 17y,1dxt=18l 18l,1dxu=17s 17y,1dxv=18m 17x,1dxw=18m 17y,1dxx=18m 18l,1dxy=18m 33,1dxz=33 17w,1dy0=33 18l,1dy1=33 2tk,1dy2=18p 17w,1dy3=18p 17x,1dy4=18p 17y,1dy5=18p 18l,1dy6=18p 33,1dy7=18p 190 18l,1dy8=18p 190 33,1dy9=17s 18l,1dya=17s 33,1dyb=17u 18l,1dyc=17u 33,1dyd=18p 1cr 18l,1dye=18p 1cr 33,1dyf=183 18l,1dyg=183 33,1dyh=183 1cr 18l,1dyi=183 1cr 33,1dyj=18j 18k,1dyk=18j 18l,1dyl=18k 18l,1dym=18m 18l,1dyn=18m 33,1dyo=18p 18l,1dyp=18p 33,1dyq=2n ld 1h5z,1dyr=2n lv 1h5z,1dys=2n 18w 1h5z,1dyt=187 18p,1dyu=187 18p,1dyv=189 18p,1dyw=189 18p,1dyx=18a 18p,1dyy=18a 18p,1dyz=183 18p,1dz0=183 18p,1dz1=183 1cr 18p,1dz2=183 1cr 18p,1dz3=17x 18p,1dz4=17x 18p,1dz5=17w 18p,1dz6=17w 18p,1dz7=17y 18p,1dz8=17y 18p,1dz9=185 18p,1dza=185 18p,1dzb=186 18p,1dzc=186 18p,1dzd=183 1cr 17w,1dze=183 1cr 17x,1dzf=183 1cr 17y,1dzg=183 1cr 18l,1dzh=183 1cr 181,1dzi=183 181,1dzj=185 181,1dzk=186 181,1dzl=187 18p,1dzm=187 18p,1dzn=189 18p,1dzo=189 18p,1dzp=18a 18p,1dzq=18a 18p,1dzr=183 18p,1dzs=183 18p,1dzt=183 1cr 18p,1dzu=183 1cr 18p,1dzv=17x 18p,1dzw=17x 18p,1dzx=17w 18p,1dzy=17w 18p,1dzz=17y 18p,1e00=17y 18p,1e01=185 18p,1e02=185 18p,1e03=186 18p,1e04=186 18p,1e05=183 1cr 17w,1e06=183 1cr 17x,1e07=183 1cr 17y,1e08=183 1cr 18l,1e09=183 1cr 181,1e0a=183 181,1e0b=185 181,1e0c=186 181,1e0d=183 1cr 17w,1e0e=183 1cr 17x,1e0f=183 1cr 17y,1e0g=183 1cr 18l,1e0h=183 33,1e0i=183 1cr 33,1e0j=187 18l,1e0k=183 17w,1e0l=183 17x,1e0m=183 17y,1e0n=183 1cr 17w,1e0o=183 1cr 17x,1e0p=183 1cr 17y,1e0q=187 18l,1e0r=188 18l,1e0s=30 ld ld,1e0t=30 ld ld,1e0u=14,1e0v=15,1e1c=17u 17w 18l,1e1d=17u 17x 17w,1e1e=17u 17x 17w,1e1f=17u 17x 18l,1e1g=17u 17y 18l,1e1h=17u 18l 17w,1e1i=17u 18l 17x,1e1j=17u 18l 17y,1e1k=17w 18l 17x,1e1l=17w 18l 17x,1e1m=17x 18l 18p,1e1n=17x 18l 18p,1e1o=183 17x 17w,1e1p=183 17w 17x,1e1q=183 17w 18p,1e1r=183 18l 17x,1e1s=183 18l 17x,1e1t=183 18l 17w,1e1u=183 18l 18l,1e1v=183 18l 18l,1e1w=185 17x 17x,1e1x=185 17x 17x,1e1y=185 18l 18l,1e1z=183 1cr 17x 18l,1e20=183 1cr 17x 18l,1e21=183 1cr 17w 18p,1e22=183 1cr 18l 17y,1e23=183 1cr 18l 17y,1e24=183 1cr 18l 18l,1e25=183 1cr 18l 18l,1e26=186 17x 18p,1e27=186 17y 18l,1e28=186 17y 18l,1e29=187 18l 17x,1e2a=187 18l 17x,1e2b=187 18l 18l,1e2c=187 18l 18p,1e2d=189 17w 18l,1e2e=189 18l 18l,1e2f=189 18l 18l,1e2g=189 18l 18p,1e2h=18a 18l 18l,1e2i=18a 18l 18p,1e2j=18a 18l 18p,1e2k=18h 17y 18l,1e2l=18h 17y 18l,1e2m=18i 18l 17x,1e2n=18i 18l 18l,1e2o=18k 17x 18l,1e2p=18k 17x 18p,1e2q=18k 17x 18p,1e2r=18k 17w 17w,1e2s=18k 17w 17w,1e2t=18k 17y 18l,1e2u=18k 17y 18l,1e2v=18k 18l 17x,1e2w=18k 18l 17x,1e2x=18l 17x 17w,1e2y=18l 17x 18l,1e2z=18l 17x 18p,1e30=18l 17w 17x,1e31=18l 17w 18l,1e32=18l 17y 17w,1e33=18l 17y 18l,1e36=18l 17w 17y,1e37=33 18l 17w,1e38=33 18l 18l,1e39=18m 17x 18l,1e3a=18m 17x 18p,1e3b=18m 17w 18l,1e3c=18m 17w 18l,1e3d=18m 17w 18p,1e3e=18m 18l 18p,1e3f=18m 18l 18p,1e3g=18p 18l 18l,1e3h=18p 18l 18l,1e3i=17s 17y 18p,1e3j=17u 17w 18p,1e3k=17u 17w 18p,1e3l=17u 17y 18p,1e3m=17u 17y 18p,1e3n=17u 18l 18p,1e3o=17u 18l 18p,1e3p=17w 18l 18p,1e3q=17w 17x 18p,1e3r=17w 18l 18p,1e3s=183 17y 18p,1e3t=185 17x 18p,1e3u=183 1cr 17x 18p,1e3v=186 17x 18p,1e3w=18k 17w 18p,1e3x=18k 18l 18p,1e3y=18p 17x 18p,1e3z=18p 17w 18p,1e40=18p 18l 18p,1e41=18l 18l 18p,1e42=18i 18l 18p,1e43=18m 17x 18p,1e44=18i 18l 17x,1e45=18k 17x 18l,1e46=189 18l 18p,1e47=18j 18l 18p,1e48=18m 17w 17x,1e49=18l 17y 18p,1e4a=18k 17w 18l,1e4b=18j 18l 18l,1e4c=18k 17w 18l,1e4d=18m 17w 17x,1e4e=17w 17x 18p,1e4f=17x 17w 18p,1e4g=18l 17w 18p,1e4h=18h 18l 18p,1e4i=17s 17x 18p,1e4j=18j 18l 18l,1e4k=189 17w 18l,1e4l=185 18l 18l,1e4m=183 17y 18p,1e4n=18m 17w 18p,1e5s=185 18k 18p,1e5t=18i 18k 18p,1e5u=30 18k 18k 2tk 1h5z 33,1e5v=30 18j 17s 181,1e5w=18l 17x 18l 17z,1e5x=185 18k 189 18l,1e5y=181 183 18o 18k,1e5z=189 18k 18p 33,1e60=18o 183 18k 18l,1e61=185 18k 18p,1e62=185 18k 18p w 30 18k 18k 33 w 189 18k 18p 33 w 18o 183 18k 18l,1e63=17w 18k w 17w 18k 30 18k 33,1e64=181 18p 30 18k,1e68=,1e69=,1e6a=,1e6b=,1e6c=,1e6d=,1e6e=,1e6f=,1e6g=,1e6h=,1e6i=,1e6j=,1e6k=,1e6l=,1e6m=,1e6n=,1e6p=9hd,1e6r=1m,1e6s=1n,1e6t=x,1e6u=1r,1e6x=8yf,1e7k=1m,1e7l=30,1e7o=6x3,1e7p=730,1e7q=731,1e7r=732,1e7s=733,1e7t=734,1e7u=735,1e7z=2m,1e89=jt,1e8a=jt,1e8b=jt,1e8c=jt,1e8d=2n,1e8e=2n,1e8f=2n,1e8g=18,1e8h=9hd,1e8i=1a,1e8k=1n,1e8l=1m,1e8m=1r,1e8n=x,1e8o=19,1e8p=14,1e8q=15,1e8r=3f,1e8s=3h,1e8t=14,1e8u=15,1e8v=z,1e8w=12,1e8x=16,1e8y=17,1e8z=19,1e90=1o,1e91=1q,1e92=1p,1e94=2k,1e95=10,1e96=4w 1b 6f4,1e97=1s,1e9d=2n ld ld,1e9j=2n ld,1e9l=2n lv,1e9n=2n 18w,1e9p=2n 1h5z,1e9r=2n lm,1e9s=17l,1e9t=30 lf,1e9u=30 lf,1e9v=30 19w,1e9w=30 19w,1e9x=18o 19w,1e9y=18o 19w,1e9z=30 191,1ea0=30 191,1ea1=18p 19w,1ea2=18p 19w,1ea3=18p 19w,1ea4=18p 19w,1ea5=30,1ea6=30,1ea7=17s,1ea8=17s,1ea9=17s,1eaa=17s,1eab=33 lk,1eac=33 lk,1ead=17u,1eae=17u,1eaf=17u,1eag=17u,1eah=18p 1cr,1eai=18p 1cr,1eaj=18p 1cr,1eak=18p 1cr,1eal=17w,1eam=17w,1ean=17w,1eao=17w,1eap=17x,1eaq=17x,1ear=17x,1eas=17x,1eat=17y,1eau=17y,1eav=17y,1eaw=17y,1eax=17z,1eay=17z,1eaz=180,1eb0=180,1eb1=181,1eb2=181,1eb3=182,1eb4=182,1eb5=183,1eb6=183,1eb7=183,1eb8=183,1eb9=183 1cr,1eba=183 1cr,1ebb=183 1cr,1ebc=183 1cr,1ebd=185,1ebe=185,1ebf=185,1ebg=185,1ebh=186,1ebi=186,1ebj=186,1ebk=186,1ebl=187,1ebm=187,1ebn=187,1ebo=187,1ebp=188,1ebq=188,1ebr=188,1ebs=188,1ebt=189,1ebu=189,1ebv=189,1ebw=189,1ebx=18a,1eby=18a,1ebz=18a,1ec0=18a,1ec1=18h,1ec2=18h,1ec3=18h,1ec4=18h,1ec5=18i,1ec6=18i,1ec7=18i,1ec8=18i,1ec9=18j,1eca=18j,1ecb=18j,1ecc=18j,1ecd=18k,1ece=18k,1ecf=18k,1ecg=18k,1ech=18l,1eci=18l,1ecj=18l,1eck=18l,1ecl=18m,1ecm=18m,1ecn=18m,1eco=18m,1ecp=33,1ecq=33,1ecr=33,1ecs=33,1ect=18o,1ecu=18o,1ecv=18p,1ecw=18p,1ecx=18p,1ecy=18p,1ecz=18p,1ed0=18p,1ed1=18k 30 lf,1ed2=18k 30 lf,1ed3=18k 30 190,1ed4=18k 30 190,1ed5=18k 30 191,1ed6=18k 30 191,1ed7=18k 30,1ed8=18k 30,1edb=,1edd=x,1ede=13 13,1edf=z,1edg=10,1edh=4w 1b 6f4,1edi=12,1edj=13,1edk=14,1edl=15,1edm=16,1edn=17,1edo=18,1edp=9oc,1edq=1a,1edr=1b,1eds=27,1edt=30,1edu=1e,1edv=1f,1edw=1g,1edx=1h,1edy=1i,1edz=1j,1ee0=1k,1ee1=1l,1ee2=1m,1ee3=1n,1ee4=1o,1ee5=1p,1ee6=1q,1ee7=1r,1ee8=1s,1ee9=1t,1eea=1u,1eeb=1v,1eec=1w,1eed=1x,1eee=1y,1eef=1z,1eeg=20,1eeh=30,1eei=22,1eej=23,1eek=24,1eel=25,1eem=26,1een=27,1eeo=28,1eep=29,1eeq=2a,1eer=2b,1ees=2c,1eet=2d,1eeu=2e,1eev=2f,1eew=2g,1eex=2h,1eey=2i,1eez=2j,1ef0=2k,1ef1=2l,1ef2=2m,1ef3=2n,1ef4=13,1ef5=2p,1ef6=2q,1ef7=2r,1ef8=2s,1ef9=2t,1efa=2u,1efb=2v,1efc=2w,1efd=2x,1efe=2y,1eff=2z,1efg=30,1efh=36 32,1efi=32,1efj=33,1efk=34,1efl=35,1efm=36,1efn=37,1efo=38,1efp=39,1efq=3a,1efr=3b,1efs=3c,1eft=3d,1efu=3e,1efv=3f,1efw=30,1efx=3h,1efy=3i,1efz=879,1eg0=87a,1eg1=kz,1eg2=9ho,1eg3=9hp,1eg4=9hd,1eg5=53,1eg6=9o2,1eg7=9lt,1eg8=9lv,1eg9=9lx,1ega=9lz,1egb=9m1,1egc=9nn,1egd=9np,1ege=9nr,1egf=9mr,1egg=9oc,1egh=9lu,1egi=fjv,1egj=9ly,1egk=ijp,1egl=9m2,1egm=gbf,1egn=9m5,1ego=9m7,1egp=9m9,1egq=9mb,1egr=9md,1egs=9mf,1egt=9mh,1egu=9mj,1egv=9ml,1egw=hlh,1egx=9mp,1egy=9ms,1egz=9mu,1eh0=ggs,1eh1=9my,1eh2=fik,1eh3=9n0,1eh4=ny3,1eh5=1b,1eh6=g2z,1eh7=get,1eh8=9n9,1eh9=9ko,1eha=9nf,1ehb=9ni,1ehc=9nj,1ehd=gja,1ehe=9nl,1ehf=9nm,1ehg=9no,1ehh=9nq,1ehi=its,1ehj=9nt,1ehk=9nu,1ehl=9nv,1ehm=9nw,1ehn=gkj,1eho=9nz,1ehp=9o3,1ehr=lm,1ehs=,1eht=3cw,1ehu=3cw 3cw,1ehv=3cw 3d5,1ehw=3cy,1ehx=3cy 3d8,1ehy=3cy 3de,1ehz=3cz,1ei0=3cz 3cz,1ei1=3d1,1ei2=3d1 3cw,1ei3=3d1 3d2,1ei4=3d1 3d3,1ei5=3d1 3d5,1ei6=3d1 3dc,1ei7=3d1 3dd,1ei8=3d1 3de,1ei9=3d2,1eia=3d3,1eib=3d3 3d3,1eic=3d3 3d5,1eid=3d5,1eie=3d5 3d5,1eif=33,1eig=3d8,1eih=3d8 3d8,1eii=3da,1eij=3db,1eik=3dc,1eil=3dd,1eim=3de,1eiq=3fl,1eir=3fl ffs,1eis=3fn,1eit=3fn ffs,1eiu=3fp,1eiv=3fp ffs,1eiy=3fr,1eiz=3fr ffs,1ej0=3ft,1ej1=3ft 3fl,1ej2=3ft 3fl ffs,1ej3=3ft ffs,1ej6=3fx,1ej7=3fy,1ej8=3fy 3fp,1ej9=3fy 3fp ffs,1eja=3fy ffs,1ejb=3g2,1eje=9oc,1ejf=9oc ffs,1ejg=ffs,1ejk=2r mw,1ejl=4j,1ejm=4s,1ejn=jt,1ejo=6fj,1ejp=2h mt,1ejq=2f mt,1ejs=30,1ejt=6mo,1eju=4i7,1ejv=6mq,1ejw=6mr,1ejx=6q6,1ejy=4w,1ek0=,1ek1=,1ek2=,1ek3=,1ek4=,1ek5=,1ek6=,1ek7=,1ek8=,1erl=53,1etc=15,1etd=14,1eu3=1m,1eup=4i1,1ev2=2u,1ev6=x1e,1evf=2s,1evi=26 lm,1evk=1p,1evl=19,1evq=2g mt,1evr=2e mt,1evs=30 mt 30 mt 2b mt,1evt=30 mt 30 mt,1ew0=11w,1f2a=1u,1f2d=pg,1f2e=1x,1f2f=1y,1f2i=30,1f2l=g5,1f2o=2g,1f2q=27,1f2s=4ik,1f2t=28,1f2u=2b,1f2v=2c,1f2z=17,1f34=1t,1f35=1u,1f36=1v,1f37=pg,1f39=1y,1f3f=27,1f3h=rc,1f3k=25,1f3l=2c,1f3m=2h,1f3n=py,1f3o=2g,1f3p=q0,1f3q=q1,1f3s=8xs,1f4f=20,1f4x=17z,1f50=18o,1f54=187,1f5e=185,1f5h=2i,1f5t=1u,1f5u=1v,1f61=30,1f67=27,1f69=25,1f6a=rc,1f6d=2c,1f6f=2g,1f6i=1k,1f6k=2q,1f6n=16,1f6o=30,1f6q=2g,1f71=1o,1fbl=1f9e,1fbn=1f9v,1fcx=b4,1fd0=27,1fdd=wl2,1fdh=1v,1fdn=24,1fdr=8s0,1fds=2b,1fdv=au,1fdx=t4,1fe1=x3n,1fe2=ii,1fe4=33,1fel=2r,1fen=hj,1feq=gu,1fer=in,1few=37,1fez=gk,1ff1=5qm,1fhc=1fgm,1fhs=g5,1fhw=2a,1fi4=xv,1fia=27,1fib=ig,1fic=66,1fil=sr,1fim=2d,1fio=4iu,1fip=q0,1fiq=1j,1fiw=i4,1fiz=qj,1fje=33,1fjf=wvd,1fjq=39,1fjt=qw,1fk7=2i,1fkd=t4,1fke=30,1fkf=pf,1fkg=g5,1fkj=26,1fkm=27,1fkn=ps,1fko=23,1fkr=1v,1fkt=2e,1fku=27 mt,1fl1=1y,1fl2=24,1fl3=2g,1fpl=1fpu lj,1fqc=1fq2 lj,1g3h=43g,1gdb=53,1gdd=4ca,1gdi=30,1gdo=33,1gjz=lk,1gl4=lg,1gl6=mb,1gls=1a,1glz=1gly 1gly,1gpx=lk,1gqd=1m,1gyb=2g,1gyf=27,1gyn=2e,1gyo=2h,1gyp=25,1gzi=30,1h1e=2g,1h2d=30,1h36=3c,1h4q=30,1h4s=2g,1h53=33,1h54=18j,1h55=18h,1h5f=18k,1h5o=1b5 1cr,1hhi=18m,1hhj=1a8,1hhq=lm,1hhs=4w mq,1hir=li lj ld,1his=18w 1hiz,1hit=li lj lv,1hl2=mb,1hl4=lj,1hl5=lk,1hq9=lj,1hqa=1m,1hs7=30,1hs8=30 30,1hsb=9oc,1hsj=1p,1hsl=17,1htt=lj,1htu=1m,1hui=1huh mb,1huk=1huj mb,1huz=1hut mb,1hve=mb,1hvf=4w,1hvk=30,1hvl=30 30,1hxd=lj,1hxe=lk,1hxf=37l 370,1hxl=2ls,1hxm=37j,1hxy=33 370,1hxz=369,1hy3=36d,1hy5=36f,1hyb=36k,1hyc=33,1hyf=378,1hyg=371,1hyi=373,1hym=1hyp 378,1hyn=1hyq 378,1hyr=37d,1hz5=30,1hz6=30 30,1i0j=mb,1i0k=53,1i0x=lj,1i0y=1m,1i2t=30,1i2u=30 30,1i2v=53,1i2y=mb,1i2z=1tm,1i3f=xdo,1i3g=xdn,1i3i=6rs,1i62=1m,1i65=4w,1ian=lj,1iax=mb,1ibk=lm,1ibl=li lj,1ibm=33,1ibn=1vn,1ibt=2a1,1ibu=2a1 2b7,1icc=2a8,1icj=2ar,1ick=2as,1ico=2aw,1icv=2b3,1id1=2b9,1id2=2ba,1id5=2bd,1id7=mb,1id8=mc,1ida=2a0,1idb=2bj,1idc=2bk,1idd=2bl,1ide=2bm,1idj=2bq,1idn=2bq 2a0,1ido=2bq 1idz,1if7=1if6 1ih5,1if9=1if8 1igr,1ifi=1iff 1igy,1ifl=1ifk 1ih5,1ih1=1igy 1igy,1ih3=1igy 1igo,1ih4=1igy 1ih5,1ihg=30,1ihh=30 30,1ij7=1ik4 1iki 1ij6,1ijd=1ik4 1iki 1ijc,1ijo=1ik4 1iki 1ijn,1iju=1ik4 1iki 1ijt,1ijx=1ik4 1iki 1ijw,1ijz=1ik4 1iki 1ijy,1ikk=lm,1ikl=1k,1ikm=mb,1ikr=30,1iks=30 30,1ikv=4w,1imj=1vz,1imk=1w0,1iml=1w3,1imm=1w4,1imn=1w5,1imo=1w6,1imp=1w7,1imq=1w8,1ims=1wa,1imu=1wc,1imw=1we,1imx=1wf,1imz=1wh,1in1=1wy,1in2=1wk,1in3=1wl,1in4=1wm,1in5=1wn,1in6=1wo,1in7=1wq,1inb=1wu,1inc=1wv,1ind=1ws,1ine=1wj,1inf=1ww,1inh=1x3,1ini=1x4,1ink=1xa,1inl=1xb,1int=1xj,1inv=1xj 1inu,1inw=1xj 1xa,1inx=1xz,1iny=1xj 1xz,1inz=li lj,1io0=lm,1io1=1vn,1io2=1xp,1io3=mb,1io4=1x9,1io5=3b lj,1io6=4w,1iog=33,1ioh=1yf,1ioi=1yg,1iom=1yk,1iuy=1iuw 1iun,1iuz=1iux 1iun,1iv1=lj,1iv2=1m,1iv4=mb,1iv8=53,1iv9=30,1ivs=1ite,1ivt=1ite,1ivu=1itf,1ivv=1itg,1ivw=1iuq,1ivx=1iur,1iyl=lj,1iyp=30,1iyq=30 30,1iyr=4w,1j1n=lj,1j1o=1m,1j1z=mb,1j21=53,1j40=36 32,1j46=3a,1j4a=3b,1j4e=3b,1j4f=3b,1jcn=lj,1jco=1m,1jcp=1u5,1jcq=mb,1jcr=4w,1jfk=2e,1jfm=1y,1jfn=24,1jfo=2h,1jfq=1x,1jfs=6pz,1jft=2i,1jfw=1l,1jfy=1x,1jfz=1g,1jg2=24,1jg5=27,1jg7=4ik,1jg8=2d,1jgb=1h,1jgc=2c,1jgg=3a,1jgh=37,1jgi=1y,1jgj=2x,1jgk=3d,1jgm=1j,1jgo=33,1jgq=1f,1jgs=1l,1jgu=x3n,1jh1=1i,1jh2=1l,1jh3=33,1jh4=39,1jh8=3d,1jhc=27,1jhf=36 32,1jhg=19l,1jhh=2i,1jhi=2f,1jhl=1v,1jho=2g,1jhr=2f,1jhu=1v,1jjs=1jjp 1jjk,1jnm=1t6,1jnu=1th,1joa=1jz8,1job=1u0,1jof=1vn,1jqw=lm,1jqx=1vn,1jti=lm,1juk=2i,1jum=26,1jvq=1jvp 1jvz,1jvr=1jvp 1jw0,1jvs=1jvp 1jvp,1jvt=1jvp 1jvp 1jvz,1jvu=1jvp 1jvp 1jw0,1jvw=1jvv 1jvz,1jvx=1jvv 1jvv,1jvy=1jvv 1jvv 1jvz,1jw4=1jw3 1jvz,1jw5=1jw3 1jw0,1jw6=1jw3 1jw3,1jw7=1jw3 1jw3 1jvz,1jw8=1jw3 1jw3 1jw0,1jwq=1t2 mp,1jz4=1tm,1jz7=1jz6 1jz6,1jza=li,1k59=lm,1k5a=1vn,1k5d=30,1k5e=30 30,1k8i=1k8a,1k8l=lm,1ket=lm,1kgp=1m,1kgq=30,1kgw=27,1kgx=30,1khc=lm,1khd=1ww,1kxk=1fa2,1lya=53,1omx=1ggu,1sbm=pg,1sch=2n,1xr5=1xr2 1xr2,1xr6=1xr2 1xrd,1xr7=1xr2 1xr3,1xr8=1xrd 1xr3,1xr9=1xr2 1xr4,1xra=1xr2 1xr2 1xr3,1xrb=1xr2 1xrd 1xr3,1xrc=1xr2 1xr2 1xr4,1z6x=17,1zff=27 mt,1zgh=1l,1zh2=66,1zi6=1k,1zix=36,1zjg=pg,1zo1=11k,1zo6=2b,1zok=30 mt,1zop=27,1zos=1o,206b=30,206g=206f 206f,206h=30 206f,206i=30 206f 206f,20e8=27 mt,20ea=1g,20ei=1j,20fa=ps,20fe=30,20fq=2q,20g1=qo,20gh=at,20hz=pf,20i0=2e,20i2=2c,20ie=24,20ii=pg,20ik=wuw,20iu=wl2,20iw=30,20j1=b4,20j9=2a,20je=2b,20jf=1f,20jh=g5,20jj=1q,20jk=1t,20jm=2d,20jn=2h,20k1=13,20k2=13,20k3=18,20oi=g1r,2dk7=i1c,2fts=,2ftt=,2ftu=,2ftv=,2j12=1t,2j13=1u,2j14=1v,2j15=1w,2j16=1x,2j17=1y,2j18=1z,2j19=20,2j1a=30,2j1b=22,2j1c=23,2j1d=24,2j1e=25,2j1f=26,2j1g=27,2j1h=28,2j1i=29,2j1j=2a,2j1k=2b,2j1l=2c,2j1m=2d,2j1n=2e,2j1o=2f,2j1p=2g,2j1q=2h,2j1r=2i,2j1s=27,2j1t=30,2j1u=1e,2j1v=1f,2j1w=1g,2j1x=1h,2j1y=1i,2j1z=1j,2j20=1k,2j21=1l,2j23=2rco,2jfz=8xu,2jg4=19e,2jgc=2e,2juo=30,2juw=1m,2jv8=3f,2jvr=18w,2jvs=1jz6,2jw4=2r,2jxa=2jx3 2jxh,2jxb=2jx4 2jxh,2jxc=2jx4 2jxh 2jxq,2jxd=2jx4 2jxh 2jxr,2jxe=2jx4 2jxh 2jxs,2jxf=2jx4 2jxh 2jxt,2jxg=2jx4 2jxh 2jxu,2jxp=1a,2jxv=,2jxw=,2jxx=,2jxy=,2jxz=,2jy0=,2jy1=,2jy2=,2jzv=2jzt 2jxh,2jzw=2jzu 2jxh,2jzx=2jzt 2jxh 2jxq,2jzy=2jzu 2jxh 2jxq,2jzz=2jzt 2jxh 2jxr,2k00=2jzu 2jxh 2jxr,2k1q=1j,2k1u=zi,2k1y=1f,2k1z=2q,2k23=t4,2k24=2f,2k25=2e,2k27=2k,2k2a=1j,2k2b=1y,2k2c=1f3w,2k2d=wl2,2k2e=2a,2k2f=8rz,2k2h=t2,2k2i=27 mt,2k2j=6kk,2k2k=wk5,2k2p=b4,2k2q=v4,2k2w=b2,2k2y=24,2k2z=wl2,2k34=x6j,2k3a=1o,2k3b=1q,2k3c=6tr,2k3d=6ts,2k3e=1b,2k3f=2k,2k3j=4i3,2k3p=11k,2k4g=7l9 7l9 7l9,2k4i=30 30,2kc3=2c,2kc7=30,2kg0=1t,2kg1=1u,2kg2=1v,2kg3=1w,2kg4=1x,2kg5=1y,2kg6=1z,2kg7=20,2kg8=30,2kg9=22,2kga=23,2kgb=24,2kgc=25,2kgd=26,2kge=27,2kgf=28,2kgg=29,2kgh=2a,2kgi=2b,2kgj=2c,2kgk=2d,2kgl=2e,2kgm=2f,2kgn=2g,2kgo=2h,2kgp=2i,2kgq=2p,2kgr=2q,2kgs=2r,2kgt=2s,2kgu=2t,2kgv=2u,2kgw=2v,2kgx=2w,2kgy=2x,2kgz=2y,2kh0=2z,2kh1=30,2kh2=36 32,2kh3=32,2kh4=33,2kh5=34,2kh6=35,2kh7=36,2kh8=37,2kh9=38,2kha=39,2khb=3a,2khc=3b,2khd=3c,2khe=3d,2khf=3e,2khg=1t,2khh=1u,2khi=1v,2khj=1w,2khk=1x,2khl=1y,2khm=1z,2khn=20,2kho=30,2khp=22,2khq=23,2khr=24,2khs=25,2kht=26,2khu=27,2khv=28,2khw=29,2khx=2a,2khy=2b,2khz=2c,2ki0=2d,2ki1=2e,2ki2=2f,2ki3=2g,2ki4=2h,2ki5=2i,2ki6=2p,2ki7=2q,2ki8=2r,2ki9=2s,2kia=2t,2kib=2u,2kic=2v,2kie=2x,2kif=2y,2kig=2z,2kih=30,2kii=36 32,2kij=32,2kik=33,2kil=34,2kim=35,2kin=36,2kio=37,2kip=38,2kiq=39,2kir=3a,2kis=3b,2kit=3c,2kiu=3d,2kiv=3e,2kiw=1t,2kix=1u,2kiy=1v,2kiz=1w,2kj0=1x,2kj1=1y,2kj2=1z,2kj3=20,2kj4=30,2kj5=22,2kj6=23,2kj7=24,2kj8=25,2kj9=26,2kja=27,2kjb=28,2kjc=29,2kjd=2a,2kje=2b,2kjf=2c,2kjg=2d,2kjh=2e,2kji=2f,2kjj=2g,2kjk=2h,2kjl=2i,2kjm=2p,2kjn=2q,2kjo=2r,2kjp=2s,2kjq=2t,2kjr=2u,2kjs=2v,2kjt=2w,2kju=2x,2kjv=2y,2kjw=2z,2kjx=30,2kjy=36 32,2kjz=32,2kk0=33,2kk1=34,2kk2=35,2kk3=36,2kk4=37,2kk5=38,2kk6=39,2kk7=3a,2kk8=3b,2kk9=3c,2kka=3d,2kkb=3e,2kkc=1t,2kke=1v,2kkf=1w,2kki=1z,2kkl=22,2kkm=23,2kkp=26,2kkq=27,2kkr=28,2kks=29,2kku=2b,2kkv=2c,2kkw=2d,2kkx=2e,2kky=2f,2kkz=2g,2kl0=2h,2kl1=2i,2kl2=2p,2kl3=2q,2kl4=2r,2kl5=2s,2kl7=2u,2kl9=2w,2kla=2x,2klb=2y,2klc=2z,2kld=30,2kle=36 32,2klf=32,2klh=34,2kli=35,2klj=36,2klk=37,2kll=38,2klm=39,2kln=3a,2klo=3b,2klp=3c,2klq=3d,2klr=3e,2kls=1t,2klt=1u,2klu=1v,2klv=1w,2klw=1x,2klx=1y,2kly=1z,2klz=20,2km0=30,2km1=22,2km2=23,2km3=24,2km4=25,2km5=26,2km6=27,2km7=28,2km8=29,2km9=2a,2kma=2b,2kmb=2c,2kmc=2d,2kmd=2e,2kme=2f,2kmf=2g,2kmg=2h,2kmh=2i,2kmi=2p,2kmj=2q,2kmk=2r,2kml=2s,2kmm=2t,2kmn=2u,2kmo=2v,2kmp=2w,2kmq=2x,2kmr=2y,2kms=2z,2kmt=30,2kmu=36 32,2kmv=32,2kmw=33,2kmx=34,2kmy=35,2kmz=36,2kn0=37,2kn1=38,2kn2=39,2kn3=3a,2kn4=3b,2kn5=3c,2kn6=3d,2kn7=3e,2kn8=1t,2kn9=1u,2knb=1w,2knc=1x,2knd=1y,2kne=1z,2knh=22,2kni=23,2knj=24,2knk=25,2knl=26,2knm=27,2knn=28,2kno=29,2knq=2b,2knr=2c,2kns=2d,2knt=2e,2knu=2f,2knv=2g,2knw=2h,2kny=2p,2knz=2q,2ko0=2r,2ko1=2s,2ko2=2t,2ko3=2u,2ko4=2v,2ko5=2w,2ko6=2x,2ko7=2y,2ko8=2z,2ko9=30,2koa=36 32,2kob=32,2koc=33,2kod=34,2koe=35,2kof=36,2kog=37,2koh=38,2koi=39,2koj=3a,2kok=3b,2kol=3c,2kom=3d,2kon=3e,2koo=1t,2kop=1u,2kor=1w,2kos=1x,2kot=1y,2kou=1z,2kow=30,2kox=22,2koy=23,2koz=24,2kp0=25,2kp2=27,2kp6=2b,2kp7=2c,2kp8=2d,2kp9=2e,2kpa=2f,2kpb=2g,2kpc=2h,2kpe=2p,2kpf=2q,2kpg=2r,2kph=2s,2kpi=2t,2kpj=2u,2kpk=2v,2kpl=2w,2kpm=2x,2kpn=2y,2kpo=2z,2kpp=30,2kpq=36 32,2kpr=32,2kps=33,2kpt=34,2kpu=35,2kpv=36,2kpw=37,2kpx=38,2kpy=39,2kpz=3a,2kq0=3b,2kq1=3c,2kq2=3d,2kq3=3e,2kq4=1t,2kq5=1u,2kq6=1v,2kq7=1w,2kq8=1x,2kq9=1y,2kqa=1z,2kqb=20,2kqc=30,2kqd=22,2kqe=23,2kqf=24,2kqg=25,2kqh=26,2kqi=27,2kqj=28,2kqk=29,2kql=2a,2kqm=2b,2kqn=2c,2kqo=2d,2kqp=2e,2kqq=2f,2kqr=2g,2kqs=2h,2kqt=2i,2kqu=2p,2kqv=2q,2kqw=2r,2kqx=2s,2kqy=2t,2kqz=2u,2kr0=2v,2kr1=2w,2kr2=2x,2kr3=2y,2kr4=2z,2kr5=30,2kr6=36 32,2kr7=32,2kr8=33,2kr9=34,2kra=35,2krb=36,2krc=37,2krd=38,2kre=39,2krf=3a,2krg=3b,2krh=3c,2kri=3d,2krj=3e,2krk=1t,2krl=1u,2krm=1v,2krn=1w,2kro=1x,2krp=1y,2krq=1z,2krr=20,2krs=30,2krt=22,2kru=23,2krv=24,2krw=25,2krx=26,2kry=27,2krz=28,2ks0=29,2ks1=2a,2ks2=2b,2ks3=2c,2ks4=2d,2ks5=2e,2ks6=2f,2ks7=2g,2ks8=2h,2ks9=2i,2ksa=2p,2ksb=2q,2ksc=2r,2ksd=2s,2kse=2t,2ksf=2u,2ksg=2v,2ksh=2w,2ksi=2x,2ksj=2y,2ksk=2z,2ksl=30,2ksm=36 32,2ksn=32,2kso=33,2ksp=34,2ksq=35,2ksr=36,2kss=37,2kst=38,2ksu=39,2ksv=3a,2ksw=3b,2ksx=3c,2ksy=3d,2ksz=3e,2kt0=1t,2kt1=1u,2kt2=1v,2kt3=1w,2kt4=1x,2kt5=1y,2kt6=1z,2kt7=20,2kt8=30,2kt9=22,2kta=23,2ktb=24,2ktc=25,2ktd=26,2kte=27,2ktf=28,2ktg=29,2kth=2a,2kti=2b,2ktj=2c,2ktk=2d,2ktl=2e,2ktm=2f,2ktn=2g,2kto=2h,2ktp=2i,2ktq=2p,2ktr=2q,2kts=2r,2ktt=2s,2ktu=2t,2ktv=2u,2ktw=2v,2ktx=2w,2kty=2x,2ktz=2y,2ku0=2z,2ku1=30,2ku2=36 32,2ku3=32,2ku4=33,2ku5=34,2ku6=35,2ku7=36,2ku8=37,2ku9=38,2kua=39,2kub=3a,2kuc=3b,2kud=3c,2kue=3d,2kuf=3e,2kug=1t,2kuh=1u,2kui=1v,2kuj=1w,2kuk=1x,2kul=1y,2kum=1z,2kun=20,2kuo=30,2kup=22,2kuq=23,2kur=24,2kus=25,2kut=26,2kuu=27,2kuv=28,2kuw=29,2kux=2a,2kuy=2b,2kuz=2c,2kv0=2d,2kv1=2e,2kv2=2f,2kv3=2g,2kv4=2h,2kv5=2i,2kv6=2p,2kv7=2q,2kv8=2r,2kv9=2s,2kva=2t,2kvb=2u,2kvc=2v,2kvd=2w,2kve=2x,2kvf=2y,2kvg=2z,2kvh=30,2kvi=36 32,2kvj=32,2kvk=33,2kvl=34,2kvm=35,2kvn=36,2kvo=37,2kvp=38,2kvq=39,2kvr=3a,2kvs=3b,2kvt=3c,2kvu=3d,2kvv=3e,2kvw=1t,2kvx=1u,2kvy=1v,2kvz=1w,2kw0=1x,2kw1=1y,2kw2=1z,2kw3=20,2kw4=30,2kw5=22,2kw6=23,2kw7=24,2kw8=25,2kw9=26,2kwa=27,2kwb=28,2kwc=29,2kwd=2a,2kwe=2b,2kwf=2c,2kwg=2d,2kwh=2e,2kwi=2f,2kwj=2g,2kwk=2h,2kwl=2i,2kwm=2p,2kwn=2q,2kwo=2r,2kwp=2s,2kwq=2t,2kwr=2u,2kws=2v,2kwt=2w,2kwu=2x,2kwv=2y,2kww=2z,2kwx=30,2kwy=36 32,2kwz=32,2kx0=33,2kx1=34,2kx2=35,2kx3=36,2kx4=37,2kx5=38,2kx6=39,2kx7=3a,2kx8=3b,2kx9=3c,2kxa=3d,2kxb=3e,2kxc=1t,2kxd=1u,2kxe=1v,2kxf=1w,2kxg=1x,2kxh=1y,2kxi=1z,2kxj=20,2kxk=30,2kxl=22,2kxm=23,2kxn=24,2kxo=25,2kxp=26,2kxq=27,2kxr=28,2kxs=29,2kxt=2a,2kxu=2b,2kxv=2c,2kxw=2d,2kxx=2e,2kxy=2f,2kxz=2g,2ky0=2h,2ky1=2i,2ky2=2p,2ky3=2q,2ky4=2r,2ky5=2s,2ky6=2t,2ky7=2u,2ky8=2v,2ky9=2w,2kya=2x,2kyb=2y,2kyc=2z,2kyd=30,2kye=36 32,2kyf=32,2kyg=33,2kyh=34,2kyi=35,2kyj=36,2kyk=37,2kyl=38,2kym=39,2kyn=3a,2kyo=3b,2kyp=3c,2kyq=3d,2kyr=3e,2kys=2x,2kyt=2y,2kyu=67,2kyw=1t,2kyx=1u,2kyy=pf,2kyz=pg,2kz0=1x,2kz1=2i,2kz2=20,2kz3=27 mt,2kz4=30,2kz5=23,2kz6=g5,2kz7=25,2kz8=26,2kz9=pq,2kza=27,2kzb=ps,2kzc=28,2kzd=27 mt,2kze=bt,2kzf=2c,2kzg=2h,2kzh=py,2kzi=2g,2kzj=q0,2kzk=q1,2kzl=6pz,2kzm=2p,2kzn=67,2kzo=3d,2kzp=61r,2kzq=x3n,2kzr=qe,2kzs=32 mh,2kzt=27 mt,2kzu=2x,2kzv=8o,2kzw=qj,2kzx=qk,2kzy=3a,2kzz=qm,2l00=33,2l01=qo,2l02=34,2l03=qq,2l04=33,2l05=5qz,2l06=39,2l07=hk,2l08=qv,2l09=qw,2l0a=qx,2l0b=6pu,2l0c=x3n,2l0d=27 mt,2l0e=8o,2l0f=hk,2l0g=34,2l0h=qo,2l0i=1t,2l0j=1u,2l0k=pf,2l0l=pg,2l0m=1x,2l0n=2i,2l0o=20,2l0p=27 mt,2l0q=30,2l0r=23,2l0s=g5,2l0t=25,2l0u=26,2l0v=pq,2l0w=27,2l0x=ps,2l0y=28,2l0z=27 mt,2l10=bt,2l11=2c,2l12=2h,2l13=py,2l14=2g,2l15=q0,2l16=q1,2l17=6pz,2l18=2p,2l19=67,2l1a=3d,2l1b=61r,2l1c=x3n,2l1d=qe,2l1e=32 mh,2l1f=27 mt,2l1g=2x,2l1h=8o,2l1i=qj,2l1j=qk,2l1k=3a,2l1l=qm,2l1m=33,2l1n=qo,2l1o=34,2l1p=qq,2l1q=33,2l1r=5qz,2l1s=39,2l1t=hk,2l1u=qv,2l1v=qw,2l1w=qx,2l1x=6pu,2l1y=x3n,2l1z=27 mt,2l20=8o,2l21=hk,2l22=34,2l23=qo,2l24=1t,2l25=1u,2l26=pf,2l27=pg,2l28=1x,2l29=2i,2l2a=20,2l2b=27 mt,2l2c=30,2l2d=23,2l2e=g5,2l2f=25,2l2g=26,2l2h=pq,2l2i=27,2l2j=ps,2l2k=28,2l2l=27 mt,2l2m=bt,2l2n=2c,2l2o=2h,2l2p=py,2l2q=2g,2l2r=q0,2l2s=q1,2l2t=6pz,2l2u=2p,2l2v=67,2l2w=3d,2l2x=61r,2l2y=x3n,2l2z=qe,2l30=32 mh,2l31=27 mt,2l32=2x,2l33=8o,2l34=qj,2l35=qk,2l36=3a,2l37=qm,2l38=33,2l39=qo,2l3a=34,2l3b=qq,2l3c=33,2l3d=5qz,2l3e=39,2l3f=hk,2l3g=qv,2l3h=qw,2l3i=qx,2l3j=6pu,2l3k=x3n,2l3l=27 mt,2l3m=8o,2l3n=hk,2l3o=34,2l3p=qo,2l3q=1t,2l3r=1u,2l3s=pf,2l3t=pg,2l3u=1x,2l3v=2i,2l3w=20,2l3x=27 mt,2l3y=30,2l3z=23,2l40=g5,2l41=25,2l42=26,2l43=pq,2l44=27,2l45=ps,2l46=28,2l47=27 mt,2l48=bt,2l49=2c,2l4a=2h,2l4b=py,2l4c=2g,2l4d=q0,2l4e=q1,2l4f=6pz,2l4g=2p,2l4h=67,2l4i=3d,2l4j=61r,2l4k=x3n,2l4l=qe,2l4m=32 mh,2l4n=27 mt,2l4o=2x,2l4p=8o,2l4q=qj,2l4r=qk,2l4s=3a,2l4t=qm,2l4u=33,2l4v=qo,2l4w=34,2l4x=qq,2l4y=33,2l4z=5qz,2l50=39,2l51=hk,2l52=qv,2l53=qw,2l54=qx,2l55=6pu,2l56=x3n,2l57=27 mt,2l58=8o,2l59=hk,2l5a=34,2l5b=qo,2l5c=1t,2l5d=1u,2l5e=pf,2l5f=pg,2l5g=1x,2l5h=2i,2l5i=20,2l5j=27 mt,2l5k=30,2l5l=23,2l5m=g5,2l5n=25,2l5o=26,2l5p=pq,2l5q=27,2l5r=ps,2l5s=28,2l5t=27 mt,2l5u=bt,2l5v=2c,2l5w=2h,2l5x=py,2l5y=2g,2l5z=q0,2l60=q1,2l61=6pz,2l62=2p,2l63=67,2l64=3d,2l65=61r,2l66=x3n,2l67=qe,2l68=32 mh,2l69=27 mt,2l6a=2x,2l6b=8o,2l6c=qj,2l6d=qk,2l6e=3a,2l6f=qm,2l6g=33,2l6h=qo,2l6i=34,2l6j=qq,2l6k=33,2l6l=5qz,2l6m=39,2l6n=hk,2l6o=qv,2l6p=qw,2l6q=qx,2l6r=6pu,2l6s=x3n,2l6t=27 mt,2l6u=8o,2l6v=hk,2l6w=34,2l6x=qo,2l6y=1y,2l6z=rh,2l72=27,2l73=30,2l74=1e,2l75=1f,2l76=1g,2l77=1h,2l78=1i,2l79=1j,2l7a=1k,2l7b=1l,2l7c=27,2l7d=30,2l7e=1e,2l7f=1f,2l7g=1g,2l7h=1h,2l7i=1i,2l7j=1j,2l7k=1k,2l7l=1l,2l7m=27,2l7n=30,2l7o=1e,2l7p=1f,2l7q=1g,2l7r=1h,2l7s=1i,2l7t=1j,2l7u=1k,2l7v=1l,2l7w=27,2l7x=30,2l7y=1e,2l7z=1f,2l80=1g,2l81=1h,2l82=1i,2l83=1j,2l84=1k,2l85=1l,2l86=27,2l87=30,2l88=1e,2l89=1f,2l8a=1g,2l8b=1h,2l8c=1i,2l8d=1j,2l8e=1k,2l8f=1l,2lts=6tv,2mn3=2s 6pu mt,2mn4=2s 30 f1,2mn6=38 h8,2mn7=38 x3i,2mn8=38 27 mt,2mnf=2s ib,2mng=38 hy,2mnh=2s me lw,2mni=2s 3e me,2mnj=6pu mt me,2mnk=gy me,2mnl=3d me,2mnm=2w mt me,2mnn=hk me,2mno=35 me,2mnp=hs me,2mnq=ht me,2mnr=36 mg me,2mns=38 5u2,2mnt=39 me,2mnu=x5a me,2mnv=67 me,2mnw=27 mt me,2mnx=qv me,2mny=h1 mt,2mnz=3b mt,2mo0=1t mt,2mo1=2p mt,2mo2=gk mt,2mo3=5qf mt,2mo4=x3n mt,2mo5=2v mt,2mo6=2w mt,2mo7=2w mt lw,2mo8=23 mt,2mo9=2z mt,2moa=25 mt,2mob=36 32 mt,2moc=36 32 mt me,2mod=26 mt,2moe=32 mt,2mof=32 mt mh,2mog=2mpc mt,2moh=2e mt,2moi=3a mt,2moj=hj mt,2mok=qv mt,2mol=3d mt,2moq=2p,2mor=if 2w,2mos=x3n x3n,2mot=2x 2t,2mou=33 2x,2mov=33 39,2moy=hv 2w,2moz=i0 2w,2mp0=38 2w,2mp1=3b 2w,2mp3=30 ib,2mp6=1t,2mp8=x3m,2mp9=x3n,2mpa=30 mt,2mpp=3b,2mpt=1x,2mqd=67,2muq=1g1w,2mv0=4w,2mvb=5s7 5uu,2mvj=1g36,2mwb=2mv3 me,2mwc=wws 5uu,2n1u=li,2n1v=lm,2n1w=lg,2n28=27,2n29=30,2n2d=2e,2ne4=lj,2ne5=lk,2ne8=27,2nea=1l,2nzz=4w,2o6h=17,2o6m=5ag,2ojr=30,2ojs=6qo,2ojt=19f,2ojv=1k,2ojw=6pu,2ojx=6pu mt,2ona=lg,2onc=li,2onf=13,2p9x=17x 33,2pab=18l 30,2pae=30 189 30,2paf=17x 18l 30,2pah=18k 18l 30,2pb2=18k 18j 33 33,2pb3=18k 18j 33 30 18m,2pb4=18k 18j,2pb5=18j 181 18o 181,2pb6=18j 181 18o 181 30 18p,2pb7=18k 33,2pbi=1a,2pbl=189 33,2pbm=189 30,2pdt=30,2pe1=18p 18o,2peb=18l 30,2pf2=18l 181,2pf3=17l,2pf5=18k 18p 189 30,2pf6=17x 30,2pfa=18p 189 30,2pfb=189 30,2pfg=19l,2pkw=30,2pkx=17s,2pky=17w,2pkz=17z,2pl1=18o,2pl2=182,2pl3=17x,2pl4=187,2pl5=18p,2pl6=18j,2pl7=18k,2pl8=18l,2pl9=18m,2pla=183,2plb=189,2plc=18h,2pld=185,2ple=18i,2plf=181,2plg=183 1cr,2plh=17u,2pli=18p 1cr,2plj=17y,2plk=180,2pll=186,2plm=188,2pln=18a,2plo=18p,2plp=18p,2plq=1b5,2plr=1b5,2plt=17s,2plu=17w,2plw=33,2plz=17x,2pm1=18p,2pm2=18j,2pm3=18k,2pm4=18l,2pm5=18m,2pm6=183,2pm7=189,2pm8=18h,2pm9=185,2pma=18i,2pmc=183 1cr,2pmd=17u,2pme=18p 1cr,2pmf=17y,2pmh=186,2pmj=18a,2pmq=17w,2pmv=17x,2pmx=18p,2pmz=18k,2pn1=18m,2pn2=183,2pn3=189,2pn5=185,2pn6=18i,2pn8=183 1cr,2pnb=17y,2pnd=186,2pnf=18a,2pnh=18p,2pnj=1b5,2pnl=17s 30,2pnm=17w 30,2pno=33 30,2pnr=17x 30,2pns=187 30,2pnt=18p 30,2pnu=18j 30,2pnw=18l 30,2pnx=18m 30,2pny=183 30,2pnz=189 30,2po0=18h 30,2po1=185 30,2po2=18i 30,2po4=183 1cr 30,2po5=17u 30,2po6=18p 1cr 30,2po7=17y 30,2po9=186 30,2poa=188 30,2pob=18a 30,2poc=18p 30,2poe=1b5 30,2pog=30,2poh=17s,2poi=17w,2poj=17z,2pok=33,2pol=1c5,2pom=182,2pon=17x,2poo=187,2pop=18p,2por=18k,2pos=18l,2pot=18m,2pou=183,2pov=189,2pow=18h,2pox=185,2poy=18i,2poz=181,2pp0=183 1cr,2pp1=17u,2pp2=18p 1cr,2pp3=17y,2pp4=180,2pp5=186,2pp6=188,2pp7=18a,2ppd=17s,2ppe=17w,2ppf=17z,2pph=18o,2ppi=182,2ppj=17x,2ppk=187,2ppl=18p,2ppn=18k,2ppo=18l,2ppp=18m,2ppq=183,2ppr=189,2pps=18h,2ppt=185,2ppu=18i,2ppv=181,2ppw=183 1cr,2ppx=17u,2ppy=18p 1cr,2ppz=17y,2pq0=180,2pq1=186,2pq2=188,2pq3=18a,2prl=17x 17z,2q68=27 1a,2q69=27 18,2q6a=30 18,2q6b=1e 18,2q6c=1f 18,2q6d=1g 18,2q6e=1h 18,2q6f=1i 18,2q6g=1j 18,2q6h=1k 18,2q6i=1l 18,2q6n=10 6hs,2q6o=14 1t 15,2q6p=14 1u 15,2q6q=14 1v 15,2q6r=14 1w 15,2q6s=14 1x 15,2q6t=14 1y 15,2q6u=14 1z 15,2q6v=14 20 15,2q6w=14 30 15,2q6x=14 22 15,2q6y=14 23 15,2q6z=14 24 15,2q70=14 25 15,2q71=14 26 15,2q72=14 27 15,2q73=14 28 15,2q74=14 29 15,2q75=14 2a 15,2q76=14 2b 15,2q77=14 2c 15,2q78=14 2d 15,2q79=14 2e 15,2q7a=14 2f 15,2q7b=14 2g 15,2q7c=14 2h 15,2q7d=14 2i 15,2q7e=14 2b 15,2q7f=4p,2q7g=4u,2q99=2r 2r 6hp,2q9a=1v 6hs,2qa8=1w 22,2qf4=14 kdo 15,2qf5=14 fex 15,2qf6=14 fik 15,2qf7=14 i2x 15,2qf8=14 m9l 15,2qf9=14 jf7 15,2qfa=14 nh3 15,2qfb=14 gd9 15,2qfc=14 k0n 15,2qky=7jx,2ql4=7jy,2ql5=7jx,2qlv=2jek,2qmm=2jel,2qmn=2jel,2qmq=2jem,2qmr=2jen,2qnr=2jei,2qqq=2jej,2qrx=2j22,2qtf=2j24,2qz8=2sca,2r8y=12,2r90=12,2r91=12,2rcw=29 1x,2rcx=wuw,2rcy=pg,2rd0=1f3w,2rd3=1t 2a,2rd4=2e 5wk,2rd6=7jd,2rdg=27 mt,2re0=1f3c,2rei=89r,2rf0=1v,2rf8=4ik,2rf9=6u9,2rfg=37 37 37,2rfi=6rz,2rfs=2c,2rfv=25 1u,2rfw=2e 1u,2rg1=6u8,2sc0=27,2sc1=30,2sc2=1e,2sc3=1f,2sc4=1g,2sc5=1h,2sc6=1i,2sc7=1j,2sc8=1k,2sc9=1l,2t51=9pa,2tcu=fik,2tcv=fik,2tcw=fik,2tip=fnp,2tix=43qz,2tqa=fx4,2tzr=aeg,2u4q=g39,2uat=ls6,2uav=lrg,2uaw=lrf,2ub3=lti,2ub7=lub,2ub9=lvm,2uba=lu7,2ubh=lyz,2ubi=lyy,2ubj=lwy,2ubm=lyp,2ubq=m0p,2ubs=m0q,2ubt=m17,2ubu=m2r,2ubv=m32,2uby=m26,2uc0=m2e,2uc9=m4c,2ucd=m5k,2ucf=m59,2ucg=m5g,2ucj=m6a,2ues=g6t,2ug3=9op,2ug4=9hh,2uk0=2ujr,2v9v=9oq,2vfj=gkx,2vg7=gll,2vik=goj,2vl8=2u6z,2w7q=h2g,2wqk=hkc,2wrj=hkf,2wu1=has,2x4v=hiu,2xbn=hkn,2xdz=hlm,2xlz=2xm0,2xvw=hwy,2yoz=9p1,2yve=2u6r,2zfs=7sc,2zih=ikd,302j=ira,3030=2u4g,30g5=ivu,30l9=ixj,30n3=j0d,31n2=31m6,32rb=k37,33av=pj0,346k=l50,358g=lmt,359p=3563,35bx=442s,35od=m0o,3749=pp9,37fz=msh,37jx=mud,37mw=mxu,37r5=mzs,385u=2yvg,388e=2ta9,38ch=n7t,38t8=nf0,395m=395l,39b8=39av,39dh=4407,39so=nq6,3a5r=nyx,3afe=o2r,3alt=3alg,3alw=o59,3ar2=o75,3b2s=rvf,3b7g=oer,3ber=ohy,3bgb=ohl,3bm1=ok1,3d4e=pbo,3d7h=3d7s,3dfd=3dfc,3dk0=33ba,3dol=33bz,3dvk=pnx,3dx2=po4,3dy5=pog,3ecr=3ecg,3ehx=4dwo,3eme=q36,3enj=q69,3eo6=3eie,3f55=3ezo,3fic=qif,3fpx=ql1,3gtx=3gtt,3hf8=ri1,3ho2=ity,3ies=s0a,3jdo=shk,3kqi=tax,3lar=tqe,3ly5=m3u,3mg0=u1l,3mgn=3mgl,3ml2=u3i,3nhw=3nh0,3nyw=f13,3oqa=3opv,3ra5=kxd,3rnp=37dg,3skd=443p,3svk=445g,3tbs=gkx,3tbt=its,3tbu=ibk,3tby=33a7,3tgz=4451,3u4i=n5c,3uok=u2a,3uzj=okc,3v6j=gg1,3vay=345f,3vj4=443d,3x71=sy2,3yht=ggh,43d3=u17,43vh=402c,43xd=43xc,43yf=43ye,441i=441f,4464=4463,464g=fgd,464h=fg8,464i=fgh,464j=2tcy,464k=fog,464l=fqm,464m=fqz,464n=fp1,464o=fwa,464p=fx5,464q=fzb,464r=fyn,464s=ae6,464t=2ud6,464u=g25,464v=g2c,464w=g2s,464x=g3b,464y=2u58,464z=aex,4650=g2v,4651=g3x,4652=2u6j,4653=g47,4654=g4k,4655=fkc,4656=g4s,4657=g51,4658=3ly7,4659=g6t,465a=g77,465b=afz,465c=g8r,465d=g92,465e=gaa,465f=gaf,465g=ahh,465h=gcn,465i=gcp,465j=gdg,465k=ge2,465l=ged,465m=gee,465n=gev,465o=gg9,465p=ggh,465q=ggq,465r=ghf,465s=ghp,465t=ghr,465u=ghr,465v=ghr,465w=2v58,465x=m7k,465y=gju,465z=gkf,4660=2vdv,4661=gkr,4662=gkx,4663=gli,4664=gpq,4665=gmw,4666=gnc,4667=go8,4668=gpu,4669=gs6,466a=gsw,466b=gur,466c=gv7,466d=gw4,466e=gw4,466f=gwp,466g=gx7,466h=gxf,466i=gxu,466j=h7a,466k=gzq,466l=h7b,466m=h1t,466n=h2s,466o=g7b,466p=hke,466q=hce,466r=hdg,466s=he5,466t=haj,466u=hf6,466v=hf5,466w=hik,466x=2x9g,466y=hki,466z=hkn,4670=hl2,4671=hlm,4672=hlu,4673=hnm,4674=2xm0,4675=2xnu,4676=hrg,4677=hsr,4678=ht3,4679=hqw,467a=huu,467b=aum,467c=av0,467d=hzc,467e=i0u,467f=i0u,467g=2y88,467h=i4j,467i=i54,467j=i5j,467k=i5v,467l=2yhk,467m=i67,467n=i6e,467o=itv,467p=i76,467q=ayp,467r=i8w,467s=i9a,467t=ibk,467u=ia5,467v=2z1g,467w=if7,467x=2z1i,467y=ige,467z=igb,4680=igs,4681=ijl,4682=ijm,4683=b3j,4684=ikd,4685=ilk,4686=im5,4687=ind,4688=b4y,4689=2zr7,468a=b5o,468b=ipc,468c=ipf,468d=ipi,468e=iq2,468f=3pg2,468g=iri,468h=3035,468i=3035,468j=poh,468k=isi,468l=isi,468m=b7r,468n=335k,468o=3cgq,468p=iua,468q=iuj,468r=b8j,468s=ivu,468t=ix9,468u=ixj,468v=iyh,468w=j29,468x=bay,468y=ba4,468z=j2s,4690=30t0,4691=j47,4692=j7s,4693=j7w,4694=j7y,4695=j7w,4696=j96,4697=j9q,4698=jaq,4699=jac,469a=jan,469b=jby,469c=jci,469d=jcm,469e=jdc,469f=jdn,469g=jfh,469h=jht,469i=jis,469j=jm8,469k=31n0,469l=jlp,469m=jjw,469n=jmw,469o=jnn,469p=jqc,469q=31td,469r=js2,469s=jph,469t=jop,469u=bhq,469v=ju1,469w=jum,469x=jvh,469y=juf,469z=bjg,46a0=k0f,46a1=k18,46a2=32mi,46a3=k4j,46a4=kc8,46a5=k7d,46a6=bo9,46a7=k9d,46a8=bns,46a9=bms,46aa=g42,46ab=g45,46ac=kcg,46ad=k9o,46ae=pf1,46af=deh,46ag=kd3,46ah=kd7,46ai=kdd,46aj=kf2,46ak=ker,46al=33cz,46am=bpl,46an=kje,46ao=kg5,46ap=klu,46aq=kn9,46ar=33hp,46as=kni,46at=kkf,46au=kr8,46av=brx,46aw=ksi,46ax=kv7,46ay=kx6,46az=l2g,46b0=33xf,46b1=l3v,46b2=bvc,46b3=l5t,46b4=34br,46b5=l78,46b6=bwu,46b7=l82,46b8=l9b,46b9=la2,46ba=la3,46bb=34p9,46bc=2yvf,46bd=34sa,46be=le6,46bf=354s,46bg=lhb,46bh=lhp,46bi=lev,46bj=ljq,46bk=lku,46bl=lmf,46bm=lkx,46bn=lm1,46bo=lmg,46bp=lmt,46bq=357i,46br=lkk,46bs=lrj,46bt=lta,46bu=c37,46bv=lvv,46bw=lvr,46bx=35jl,46by=lq1,46bz=m0e,46c0=35ni,46c1=35ou,46c2=m2u,46c3=m61,46c4=m5a,46c5=m57,46c6=c5y,46c7=m6i,46c8=m7x,46c9=m7r,46ca=m99,46cb=2u5h,46cc=mdh,46cd=368z,46ce=mfw,46cf=36i3,46cg=mjs,46ch=mk5,46ci=mkw,46cj=36yw,46ck=mm8,46cl=mmt,46cm=3779,46cn=37dg,46co=mt6,46cp=mtn,46cq=cdo,46cr=mud,46cs=ce0,46ct=ce0,46cu=myv,46cv=mzg,46cw=n01,46cx=n0l,46cy=n2i,46cz=cgr,46d0=n50,46d1=386u,46d2=n5q,46d3=389e,46d4=n74,46d5=2zrz,46d6=nbk,46d7=38v5,46d8=38vs,46d9=38zo,46da=cn0,46db=cnc,46dc=nhw,46dd=394j,46de=394i,46df=395l,46dg=396b,46dh=nj2,46di=nj3,46dj=nj3,46dk=nka,46dl=cop,46dm=nm3,46dn=cp2,46do=cra,46dp=39r1,46dq=nri,46dr=nt8,46ds=nv0,46dt=ctf,46du=3a5i,46dv=nyu,46dw=3a8q,46dx=3a9x,46dy=o0f,46dz=o2z,46e0=cvj,46e1=o5c,46e2=o5m,46e3=o5r,46e4=3at8,46e5=3b1j,46e6=3b1j,46e7=oa6,46e8=d1e,46e9=3b8r,46ea=og6,46eb=og9,46ec=d2f,46ed=3beo,46ee=onm,46ef=d5s,46eg=oo8,46eh=oo3,46ei=oow,46ej=3c06,46ek=orn,46el=d8h,46em=ouf,46en=ow2,46eo=oxx,46ep=d9w,46eq=3ciw,46er=3cjr,46es=dax,46et=3cnt,46eu=p6i,46ev=3cqm,46ew=p79,46ex=pa2,46ey=pad,46ez=3d22,46f0=3d43,46f1=pcw,46f2=3d7s,46f3=pdc,46f4=33a7,46f5=ded,46f6=pf6,46f7=phf,46f8=dfv,46f9=pj2,46fa=hx1,46fb=3dlz,46fc=3dmd,46fd=33bn,46fe=33bw,46ff=poh,46fg=pok,46fh=sda,46fi=dij,46fj=psh,46fk=psb,46fl=pst,46fm=gc3,46fn=ptd,46fo=ptf,46fp=ptp,46fq=puu,46fr=3ebg,46fs=put,46ft=pwd,46fu=pyb,46fv=q0d,46fw=pwj,46fx=q0t,46fy=q1z,46fz=q53,46g0=pxv,46g1=q16,46g2=q18,46g3=q1o,46g4=3eie,46g5=3eqz,46g6=3emt,46g7=dnv,46g8=q9d,46g9=q9f,46ga=qae,46gb=3g0a,46gc=qck,46gd=3f3g,46ge=dp9,46gf=dpd,46gg=3f75,46gh=3ff6,46gi=dpn,46gj=qj4,46gk=qjg,46gl=qjr,46gm=qjt,46gn=qll,46go=qko,46gp=qoe,46gq=qn6,46gr=qrd,46gs=qp4,46gt=qqz,46gu=qrq,46gv=dsn,46gw=qu9,46gx=qv5,46gy=dtl,46gz=qxs,46h0=qxv,46h1=3giv,46h2=r13,46h3=r1a,46h4=dv9,46h5=r22,46h6=aez,46h7=3gz2,46h8=3h46,46h9=dz2,46ha=dzb,46hb=rds,46hc=rfx,46hd=rka,46he=rpx,46hf=3hrc,46hg=rsb,46hh=rsx,46hi=rvf,46hj=rxz,46hk=3i9b,46hl=2upw,46hm=s0b,46hn=rzw,46ho=s1c,46hp=2uvy,46hq=s7o,46hr=sag,46hs=3jki,46ht=3jl9,46hu=sk4,46hv=smp,46hw=snl,46hx=3ju6,46hy=snv,46hz=svs,46i0=t07,46i1=t08,46i2=sxo,46i3=t89,46i4=t91,46i5=3ksa,46i6=tjf,46i7=ej9,46i8=tkn,46i9=3l2v,46ia=eli,46ib=ts3,46ic=iia,46id=tur,46ie=3ltx,46if=3lzu,46ig=epa,46ih=epi,46ii=u00,46ij=3mdm,46ik=er6,46il=3mhi,46im=u17,46in=u17,46io=u21,46ip=3mpi,46iq=u76,46ir=eur,46is=u95,46it=ucn,46iu=ude,46iv=uf2,46iw=ez2,46ix=3nsg,46iy=umq,46iz=uv4,46j0=v0d,46j1=f66,46j2=f71,46j3=v3b,46j4=3owe,46j5=f7c,46j6=3oxx,46j7=3p5a,46j8=3p8x,46j9=vcr,46ja=f9y,46jb=veh,46jc=vem,46jd=vet,46je=vf3,46jf=vfa,46jg=vgb,46jh=3pxc,4dq4=ouf,4g3z=4439,jny8=,jny9=,jnya=,jnyb=,jnyc=,jnyd=,jnye=,jnyf=,jnyg=,jnyh=,jnyi=,jnyj=,jnyk=,jnyl=,jnym=,jnyn=,jnyo=,jnyp=,jnyq=,jnyr=,jnys=,jnyt=,jnyu=,jnyv=,jnyw=,jnyx=,jnyy=,jnyz=,jnz0=,jnz1=,jnz2=,jnz3=,jnz4=,jnz5=,jnz6=,jnz7=,jnz8=,jnz9=,jnza=,jnzb=,jnzc=,jnzd=,jnze=,jnzf=,jnzg=,jnzh=,jnzi=,jnzj=,jnzk=,jnzl=,jnzm=,jnzn=,jnzo=,jnzp=,jnzq=,jnzr=,jnzs=,jnzt=,jnzu=,jnzv=,jnzw=,jnzx=,jnzy=,jnzz=,jo00=,jo01=,jo02=,jo03=,jo04=,jo05=,jo06=,jo07=,jo08=,jo09=,jo0a=,jo0b=,jo0c=,jo0d=,jo0e=,jo0f=,jo0g=,jo0h=,jo0i=,jo0j=,jo0k=,jo0l=,jo0m=,jo0n=,jo0o=,jo0p=,jo0q=,jo0r=,jo0s=,jo0t=,jo0u=,jo0v=,jo0w=,jo0x=,jo0y=,jo0z=,jo10=,jo11=,jo12=,jo13=,jo14=,jo15=,jo16=,jo17=,jo18=,jo19=,jo1a=,jo1b=,jo1c=,jo1d=,jo1e=,jo1f=,jo1g=,jo1h=,jo1i=,jo1j=,jo1k=,jo1l=,jo1m=,jo1n=,jo1o=,jo1p=,jo1q=,jo1r=,jo1s=,jo1t=,jo1u=,jo1v=,jo1w=,jo1x=,jo1y=,jo1z=,jo20=,jo21=,jo22=,jo23=,jo24=,jo25=,jo26=,jo27=,jo28=,jo29=,jo2a=,jo2b=,jo2c=,jo2d=,jo2e=,jo2f=,jo2g=,jo2h=,jo2i=,jo2j=,jo2k=,jo2l=,jo2m=,jo2n=,jo2o=,jo2p=,jo2q=,jo2r=,jo2s=,jo2t=,jo2u=,jo2v=,jo2w=,jo2x=,jo2y=,jo2z=,jo30=,jo31=,jo32=,jo33=,jo34=,jo35=,jo36=,jo37=,jo38=,jo39=,jo3a=,jo3b=,jo3c=,jo3d=,jo3e=,jo3f=,jo3g=,jo3h=,jo3i=,jo3j=,jo3k=,jo3l=,jo3m=,jo3n=,jo3o=,jo3p=,jo3q=,jo3r=,jo3s=,jo3t=,jo3u=,jo3v=,jo3w=,jo3x=,jo3y=,jo3z=,jo40=,jo41=,jo42=,jo43=,jo44=,jo45=,jo46=,jo47=,jo48=,jo49=,jo4a=,jo4b=,jo4c=,jo4d=,jo4e=,jo4f=,jo4g=,jo4h=,jo4i=,jo4j=,jo4k=,jo4l=,jo4m=,jo4n=,jo4o=,jo4p=,jo4q=,jo4r=,jo4s=,jo4t=,jo4u=,jo4v=,jo4w=,jo4x=,jo4y=,jo4z=,jo50=,jo51=,jo52=,jo53=,jo54=,jo55=,jo56=,jo57=,jo58=,jo59=,jo5a=,jo5b=,jo5c=,jo5d=,jo5e=,jo5f=,jo5g=,jo5h=,jo5i=,jo5j=,jo5k=,jo5l=,jo5m=,jo5n=,jo5o=,jo5p=,jo5q=,jo5r=,jo5s=,jo5t=,jo5u=,jo5v=,jo5w=,jo5x=,jo5y=,jo5z=,jo60=,jo61=,jo62=,jo63=,jo64=,jo65=,jo66=,jo67=,jo68=,jo69=,jo6a=,jo6b=,jo6c=,jo6d=,jo6e=,jo6f=,jo6g=,jo6h=,jo6i=,jo6j=,jo6k=,jo6l=,jo6m=,jo6n=,jo6o=,jo6p=,jo6q=,jo6r=,jo6s=,jo6t=,jo6u=,jo6v=,jo6w=,jo6x=,jo6y=,jo6z=,jo70=,jo71=,jo72=,jo73=,jo74=,jo75=,jo76=,jo77=,jo78=,jo79=,jo7a=,jo7b=,jo7c=,jo7d=,jo7e=,jo7f=,jo7g=,jo7h=,jo7i=,jo7j=,jo7k=,jo7l=,jo7m=,jo7n=,jo7o=,jo7p=,jo7q=,jo7r=,jo7s=,jo7t=,jo7u=,jo7v=,jo7w=,jo7x=,jo7y=,jo7z=,jo80=,jo81=,jo82=,jo83=,jo84=,jo85=,jo86=,jo87=,jo88=,jo89=,jo8a=,jo8b=,jo8c=,jo8d=,jo8e=,jo8f=,jo8g=,jo8h=,jo8i=,jo8j=,jo8k=,jo8l=,jo8m=,jo8n=,jo8o=,jo8p=,jo8q=,jo8r=,jo8s=,jo8t=,jo8u=,jo8v=,jo8w=,jo8x=,jo8y=,jo8z=,jo90=,jo91=,jo92=,jo93=,jo94=,jo95=,jo96=,jo97=,jo98=,jo99=,jo9a=,jo9b=,jo9c=,jo9d=,jo9e=,jo9f=,jo9g=,jo9h=,jo9i=,jo9j=,jo9k=,jo9l=,jo9m=,jo9n=,jo9o=,jo9p=,jo9q=,jo9r=,jo9s=,jo9t=,jo9u=,jo9v=,jo9w=,jo9x=,jo9y=,jo9z=,joa0=,joa1=,joa2=,joa3=,joa4=,joa5=,joa6=,joa7=,joa8=,joa9=,joaa=,joab=,joac=,joad=,joae=,joaf=,joag=,joah=,joai=,joaj=,joak=,joal=,joam=,joan=,joao=,joap=,joaq=,joar=,joas=,joat=,joau=,joav=,joaw=,joax=,joay=,joaz=,job0=,job1=,job2=,job3=,job4=,job5=,job6=,job7=,job8=,job9=,joba=,jobb=,jobc=,jobd=,jobe=,jobf=,jobg=,jobh=,jobi=,jobj=,jobk=,jobl=,jobm=,jobn=,jobo=,jobp=,jobq=,jobr=,jobs=,jobt=,jobu=,jobv=,jobw=,jobx=,joby=,jobz=,joc0=,joc1=,joc2=,joc3=,joc4=,joc5=,joc6=,joc7=,joc8=,joc9=,joca=,jocb=,jocc=,jocd=,joce=,jocf=,jocg=,joch=,joci=,jocj=,jock=,jocl=,jocm=,jocn=,joco=,jocp=,jocq=,jocr=,jocs=,joct=,jocu=,jocv=,jocw=,jocx=,jocy=,jocz=,jod0=,jod1=,jod2=,jod3=,jod4=,jod5=,jod6=,jod7=,jod8=,jod9=,joda=,jodb=,jodc=,jodd=,jode=,jodf=,jodg=,jodh=,jodi=,jodj=,jodk=,jodl=,jodm=,jodn=,jodo=,jodp=,jodq=,jodr=,jods=,jodt=,jodu=,jodv=,jodw=,jodx=,jody=,jodz=,joe0=,joe1=,joe2=,joe3=,joe4=,joe5=,joe6=,joe7=,joe8=,joe9=,joea=,joeb=,joec=,joed=,joee=,joef=,joeg=,joeh=,joei=,joej=,joek=,joel=,joem=,joen=,joeo=,joep=,joeq=,joer=,joes=,joet=,joeu=,joev=,joew=,joex=,joey=,joez=,jof0=,jof1=,jof2=,jof3=,jof4=,jof5=,jof6=,jof7=,jof8=,jof9=,jofa=,jofb=,jofc=,jofd=,jofe=,joff=,jofg=,jofh=,jofi=,jofj=,jofk=,jofl=,jofm=,jofn=,jofo=,jofp=,jofq=,jofr=,jofs=,joft=,jofu=,jofv=,jofw=,jofx=,jofy=,jofz=,jog0=,jog1=,jog2=,jog3=,jog4=,jog5=,jog6=,jog7=,jog8=,jog9=,joga=,jogb=,jogc=,jogd=,joge=,jogf=,jogg=,jogh=,jogi=,jogj=,jogk=,jogl=,jogm=,jogn=,jogo=,jogp=,jogq=,jogr=,jogs=,jogt=,jogu=,jogv=,jogw=,jogx=,jogy=,jogz=,joh0=,joh1=,joh2=,joh3=,joh4=,joh5=,joh6=,joh7=,joh8=,joh9=,joha=,johb=,johc=,johd=,johe=,johf=,johg=,johh=,johi=,johj=,johk=,johl=,johm=,john=,joho=,johp=,johq=,johr=,johs=,joht=,johu=,johv=,johw=,johx=,johy=,johz=,joi0=,joi1=,joi2=,joi3=,joi4=,joi5=,joi6=,joi7=,joi8=,joi9=,joia=,joib=,joic=,joid=,joie=,joif=,joig=,joih=,joii=,joij=,joik=,joil=,joim=,join=,joio=,joip=,joiq=,joir=,jois=,joit=,joiu=,joiv=,joiw=,joix=,joiy=,joiz=,joj0=,joj1=,joj2=,joj3=,joj4=,joj5=,joj6=,joj7=,joj8=,joj9=,joja=,jojb=,jojc=,jojd=,joje=,jojf=,jojg=,jojh=,joji=,jojj=,jojk=,jojl=,jojm=,jojn=,jojo=,jojp=,jojq=,jojr=,jojs=,jojt=,joju=,jojv=,jojw=,jojx=,jojy=,jojz=,jok0=,jok1=,jok2=,jok3=,jok4=,jok5=,jok6=,jok7=,jok8=,jok9=,joka=,jokb=,jokc=,jokd=,joke=,jokf=,jokg=,jokh=,joki=,jokj=,jokk=,jokl=,jokm=,jokn=,joko=,jokp=,jokq=,jokr=,joks=,jokt=,joku=,jokv=,jokw=,jokx=,joky=,jokz=,jol0=,jol1=,jol2=,jol3=,jol4=,jol5=,jol6=,jol7=,jol8=,jol9=,jola=,jolb=,jolc=,jold=,jole=,jolf=,jolg=,jolh=,joli=,jolj=,jolk=,joll=,jolm=,joln=,jolo=,jolp=,jolq=,jolr=,jols=,jolt=,jolu=,jolv=,jolw=,jolx=,joly=,jolz=,jom0=,jom1=,jom2=,jom3=,jom4=,jom5=,jom6=,jom7=,jom8=,jom9=,joma=,jomb=,jomc=,jomd=,jome=,jomf=,jomg=,jomh=,jomi=,jomj=,jomk=,joml=,jomm=,jomn=,jomo=,jomp=,jomq=,jomr=,joms=,jomt=,jomu=,jomv=,jomw=,jomx=,jomy=,jomz=,jon0=,jon1=,jon2=,jon3=,jon4=,jon5=,jon6=,jon7=,jon8=,jon9=,jona=,jonb=,jonc=,jond=,jone=,jonf=,jong=,jonh=,joni=,jonj=,jonk=,jonl=,jonm=,jonn=,jono=,jonp=,jonq=,jonr=,jons=,jont=,jonu=,jonv=,jonw=,jonx=,jony=,jonz=,joo0=,joo1=,joo2=,joo3=,joo4=,joo5=,joo6=,joo7=,joo8=,joo9=,jooa=,joob=,jooc=,jood=,jooe=,joof=,joog=,jooh=,jooi=,jooj=,jook=,jool=,joom=,joon=,jooo=,joop=,jooq=,joor=,joos=,joot=,joou=,joov=,joow=,joox=,jooy=,jooz=,jop0=,jop1=,jop2=,jop3=,jop4=,jop5=,jop6=,jop7=,jop8=,jop9=,jopa=,jopb=,jopc=,jopd=,jope=,jopf=,jopg=,joph=,jopi=,jopj=,jopk=,jopl=,jopm=,jopn=,jopo=,jopp=,jopq=,jopr=,jops=,jopt=,jopu=,jopv=,jopw=,jopx=,jopy=,jopz=,joq0=,joq1=,joq2=,joq3=,joq4=,joq5=,joq6=,joq7=,joq8=,joq9=,joqa=,joqb=,joqc=,joqd=,joqe=,joqf=,joqg=,joqh=,joqi=,joqj=,joqk=,joql=,joqm=,joqn=,joqo=,joqp=,joqq=,joqr=,joqs=,joqt=,joqu=,joqv=,joqw=,joqx=,joqy=,joqz=,jor0=,jor1=,jor2=,jor3=,jor4=,jor5=,jor6=,jor7=,jor8=,jor9=,jora=,jorb=,jorc=,jord=,jore=,jorf=,jorg=,jorh=,jori=,jorj=,jork=,jorl=,jorm=,jorn=,joro=,jorp=,jorq=,jorr=,jors=,jort=,joru=,jorv=,jorw=,jorx=,jory=,jorz=,jos0=,jos1=,jos2=,jos3=,jos4=,jos5=,jos6=,jos7=,jos8=,jos9=,josa=,josb=,josc=,josd=,jose=,josf=,josg=,josh=,josi=,josj=,josk=,josl=,josm=,josn=,joso=,josp=,josq=,josr=,joss=,jost=,josu=,josv=,josw=,josx=,josy=,josz=,jot0=,jot1=,jot2=,jot3=,jot4=,jot5=,jot6=,jot7=,jot8=,jot9=,jota=,jotb=,jotc=,jotd=,jote=,jotf=,jotg=,joth=,joti=,jotj=,jotk=,jotl=,jotm=,jotn=,joto=,jotp=,jotq=,jotr=,jots=,jott=,jotu=,jotv=,jotw=,jotx=,joty=,jotz=,jou0=,jou1=,jou2=,jou3=,jou4=,jou5=,jou6=,jou7=,jou8=,jou9=,joua=,joub=,jouc=,joud=,joue=,jouf=,joug=,jouh=,joui=,jouj=,jouk=,joul=,joum=,joun=,jouo=,joup=,jouq=,jour=,jous=,jout=,jouu=,jouv=,jouw=,joux=,jouy=,jouz=,jov0=,jov1=,jov2=,jov3=,jov4=,jov5=,jov6=,jov7=,jov8=,jov9=,jova=,jovb=,jovc=,jovd=,jove=,jovf=,jovg=,jovh=,jovi=,jovj=,jovk=,jovl=,jovm=,jovn=,jovo=,jovp=,jovq=,jovr=,jovs=,jovt=,jovu=,jovv=,jovw=,jovx=,jovy=,jovz=,jow0=,jow1=,jow2=,jow3=,jow4=,jow5=,jow6=,jow7=,jow8=,jow9=,jowa=,jowb=,jowc=,jowd=,jowe=,jowf=,jowg=,jowh=,jowi=,jowj=,jowk=,jowl=,jowm=,jown=,jowo=,jowp=,jowq=,jowr=,jows=,jowt=,jowu=,jowv=,joww=,jowx=,jowy=,jowz=,jox0=,jox1=,jox2=,jox3=,jox4=,jox5=,jox6=,jox7=,jox8=,jox9=,joxa=,joxb=,joxc=,joxd=,joxe=,joxf=,joxg=,joxh=,joxi=,joxj=,joxk=,joxl=,joxm=,joxn=,joxo=,joxp=,joxq=,joxr=,joxs=,joxt=,joxu=,joxv=,joxw=,joxx=,joxy=,joxz=,joy0=,joy1=,joy2=,joy3=,joy4=,joy5=,joy6=,joy7=,joy8=,joy9=,joya=,joyb=,joyc=,joyd=,joye=,joyf=,joyg=,joyh=,joyi=,joyj=,joyk=,joyl=,joym=,joyn=,joyo=,joyp=,joyq=,joyr=,joys=,joyt=,joyu=,joyv=,joyw=,joyx=,joyy=,joyz=,joz0=,joz1=,joz2=,joz3=,joz4=,joz5=,joz6=,joz7=,joz8=,joz9=,joza=,jozb=,jozc=,jozd=,joze=,jozf=,jozg=,jozh=,jozi=,jozj=,jozk=,jozl=,jozm=,jozn=,jozo=,jozp=,jozq=,jozr=,jozs=,jozt=,jozu=,jozv=,jozw=,jozx=,jozy=,jozz=,jp00=,jp01=,jp02=,jp03=,jp04=,jp05=,jp06=,jp07=,jp08=,jp09=,jp0a=,jp0b=,jp0c=,jp0d=,jp0e=,jp0f=,jp0g=,jp0h=,jp0i=,jp0j=,jp0k=,jp0l=,jp0m=,jp0n=,jp0o=,jp0p=,jp0q=,jp0r=,jp0s=,jp0t=,jp0u=,jp0v=,jp0w=,jp0x=,jp0y=,jp0z=,jp10=,jp11=,jp12=,jp13=,jp14=,jp15=,jp16=,jp17=,jp18=,jp19=,jp1a=,jp1b=,jp1c=,jp1d=,jp1e=,jp1f=,jp1g=,jp1h=,jp1i=,jp1j=,jp1k=,jp1l=,jp1m=,jp1n=,jp1o=,jp1p=,jp1q=,jp1r=,jp1s=,jp1t=,jp1u=,jp1v=,jp1w=,jp1x=,jp1y=,jp1z=,jp20=,jp21=,jp22=,jp23=,jp24=,jp25=,jp26=,jp27=,jp28=,jp29=,jp2a=,jp2b=,jp2c=,jp2d=,jp2e=,jp2f=,jp2g=,jp2h=,jp2i=,jp2j=,jp2k=,jp2l=,jp2m=,jp2n=,jp2o=,jp2p=,jp2q=,jp2r=,jp2s=,jp2t=,jp2u=,jp2v=,jp2w=,jp2x=,jp2y=,jp2z=,jp30=,jp31=,jp32=,jp33=,jp34=,jp35=,jp36=,jp37=,jp38=,jp39=,jp3a=,jp3b=,jp3c=,jp3d=,jp3e=,jp3f=,jp3g=,jp3h=,jp3i=,jp3j=,jp3k=,jp3l=,jp3m=,jp3n=,jp3o=,jp3p=,jp3q=,jp3r=,jp3s=,jp3t=,jp3u=,jp3v=,jp3w=,jp3x=,jp3y=,jp3z=,jp40=,jp41=,jp42=,jp43=,jp44=,jp45=,jp46=,jp47=,jp48=,jp49=,jp4a=,jp4b=,jp4c=,jp4d=,jp4e=,jp4f=,jp4g=,jp4h=,jp4i=,jp4j=,jp4k=,jp4l=,jp4m=,jp4n=,jp4o=,jp4p=,jp4q=,jp4r=,jp4s=,jp4t=,jp4u=,jp4v=,jp4w=,jp4x=,jp4y=,jp4z=,jp50=,jp51=,jp52=,jp53=,jp54=,jp55=,jp56=,jp57=,jp58=,jp59=,jp5a=,jp5b=,jp5c=,jp5d=,jp5e=,jp5f=,jp5g=,jp5h=,jp5i=,jp5j=,jp5k=,jp5l=,jp5m=,jp5n=,jp5o=,jp5p=,jp5q=,jp5r=,jp5s=,jp5t=,jp5u=,jp5v=,jp5w=,jp5x=,jp5y=,jp5z=,jp60=,jp61=,jp62=,jp63=,jp64=,jp65=,jp66=,jp67=,jp68=,jp69=,jp6a=,jp6b=,jp6c=,jp6d=,jp6e=,jp6f=,jp6g=,jp6h=,jp6i=,jp6j=,jp6k=,jp6l=,jp6m=,jp6n=,jp6o=,jp6p=,jp6q=,jp6r=,jp6s=,jp6t=,jp6u=,jp6v=,jp6w=,jp6x=,jp6y=,jp6z=,jp70=,jp71=,jp72=,jp73=,jp74=,jp75=,jp76=,jp77=,jp78=,jp79=,jp7a=,jp7b=,jp7c=,jp7d=,jp7e=,jp7f=,jp7g=,jp7h=,jp7i=,jp7j=,jp7k=,jp7l=,jp7m=,jp7n=,jp7o=,jp7p=,jp7q=,jp7r=,jp7s=,jp7t=,jp7u=,jp7v=,jp7w=,jp7x=,jp7y=,jp7z=,jp80=,jp81=,jp82=,jp83=,jp84=,jp85=,jp86=,jp87=,jp88=,jp89=,jp8a=,jp8b=,jp8c=,jp8d=,jp8e=,jp8f=,jp8g=,jp8h=,jp8i=,jp8j=,jp8k=,jp8l=,jp8m=,jp8n=,jp8o=,jp8p=,jp8q=,jp8r=,jp8s=,jp8t=,jp8u=,jp8v=,jp8w=,jp8x=,jp8y=,jp8z=,jp90=,jp91=,jp92=,jp93=,jp94=,jp95=,jp96=,jp97=,jp98=,jp99=,jp9a=,jp9b=,jp9c=,jp9d=,jp9e=,jp9f=,jp9g=,jp9h=,jp9i=,jp9j=,jp9k=,jp9l=,jp9m=,jp9n=,jp9o=,jp9p=,jp9q=,jp9r=,jp9s=,jp9t=,jp9u=,jp9v=,jp9w=,jp9x=,jp9y=,jp9z=,jpa0=,jpa1=,jpa2=,jpa3=,jpa4=,jpa5=,jpa6=,jpa7=,jpa8=,jpa9=,jpaa=,jpab=,jpac=,jpad=,jpae=,jpaf=,jpag=,jpah=,jpai=,jpaj=,jpak=,jpal=,jpam=,jpan=,jpao=,jpap=,jpaq=,jpar=,jpas=,jpat=,jpau=,jpav=,jpaw=,jpax=,jpay=,jpaz=,jpb0=,jpb1=,jpb2=,jpb3=,jpb4=,jpb5=,jpb6=,jpb7=,jpb8=,jpb9=,jpba=,jpbb=,jpbc=,jpbd=,jpbe=,jpbf=,jpbg=,jpbh=,jpbi=,jpbj=,jpbk=,jpbl=,jpbm=,jpbn=,jpbo=,jpbp=,jpbq=,jpbr=,jpbs=,jpbt=,jpbu=,jpbv=,jpbw=,jpbx=,jpby=,jpbz=,jpc0=,jpc1=,jpc2=,jpc3=,jpc4=,jpc5=,jpc6=,jpc7=,jpc8=,jpc9=,jpca=,jpcb=,jpcc=,jpcd=,jpce=,jpcf=,jpcg=,jpch=,jpci=,jpcj=,jpck=,jpcl=,jpcm=,jpcn=,jpco=,jpcp=,jpcq=,jpcr=,jpcs=,jpct=,jpcu=,jpcv=,jpcw=,jpcx=,jpcy=,jpcz=,jpd0=,jpd1=,jpd2=,jpd3=,jpd4=,jpd5=,jpd6=,jpd7=,jpd8=,jpd9=,jpda=,jpdb=,jpdc=,jpdd=,jpde=,jpdf=,jpdg=,jpdh=,jpdi=,jpdj=,jpdk=,jpdl=,jpdm=,jpdn=,jpdo=,jpdp=,jpdq=,jpdr=,jpds=,jpdt=,jpdu=,jpdv=,jpdw=,jpdx=,jpdy=,jpdz=,jpe0=,jpe1=,jpe2=,jpe3=,jpe4=,jpe5=,jpe6=,jpe7=,jpe8=,jpe9=,jpea=,jpeb=,jpec=,jped=,jpee=,jpef=,jpeg=,jpeh=,jpei=,jpej=,jpek=,jpel=,jpem=,jpen=,jpeo=,jpep=,jpeq=,jper=,jpes=,jpet=,jpeu=,jpev=,jpew=,jpex=,jpey=,jpez=,jpf0=,jpf1=,jpf2=,jpf3=,jpf4=,jpf5=,jpf6=,jpf7=,jpf8=,jpf9=,jpfa=,jpfb=,jpfc=,jpfd=,jpfe=,jpff=,jpfg=,jpfh=,jpfi=,jpfj=,jpfk=,jpfl=,jpfm=,jpfn=,jpfo=,jpfp=,jpfq=,jpfr=,jpfs=,jpft=,jpfu=,jpfv=,jpfw=,jpfx=,jpfy=,jpfz=,jpg0=,jpg1=,jpg2=,jpg3=,jpg4=,jpg5=,jpg6=,jpg7=,jpg8=,jpg9=,jpga=,jpgb=,jpgc=,jpgd=,jpge=,jpgf=,jpgg=,jpgh=,jpgi=,jpgj=,jpgk=,jpgl=,jpgm=,jpgn=,jpgo=,jpgp=,jpgq=,jpgr=,jpgs=,jpgt=,jpgu=,jpgv=,jpgw=,jpgx=,jpgy=,jpgz=,jph0=,jph1=,jph2=,jph3=,jph4=,jph5=,jph6=,jph7=,jph8=,jph9=,jpha=,jphb=,jphc=,jphd=,jphe=,jphf=,jphg=,jphh=,jphi=,jphj=,jphk=,jphl=,jphm=,jphn=,jpho=,jphp=,jphq=,jphr=,jphs=,jpht=,jphu=,jphv=,jphw=,jphx=,jphy=,jphz=,jpi0=,jpi1=,jpi2=,jpi3=,jpi4=,jpi5=,jpi6=,jpi7=,jpi8=,jpi9=,jpia=,jpib=,jpic=,jpid=,jpie=,jpif=,jpig=,jpih=,jpii=,jpij=,jpik=,jpil=,jpim=,jpin=,jpio=,jpip=,jpiq=,jpir=,jpis=,jpit=,jpiu=,jpiv=,jpiw=,jpix=,jpiy=,jpiz=,jpj0=,jpj1=,jpj2=,jpj3=,jpj4=,jpj5=,jpj6=,jpj7=,jpj8=,jpj9=,jpja=,jpjb=,jpjc=,jpjd=,jpje=,jpjf=,jpjg=,jpjh=,jpji=,jpjj=,jpjk=,jpjl=,jpjm=,jpjn=,jpjo=,jpjp=,jpjq=,jpjr=,jpjs=,jpjt=,jpju=,jpjv=,jpjw=,jpjx=,jpjy=,jpjz=,jpk0=,jpk1=,jpk2=,jpk3=,jpk4=,jpk5=,jpk6=,jpk7=,jpk8=,jpk9=,jpka=,jpkb=,jpkc=,jpkd=,jpke=,jpkf=,jpkg=,jpkh=,jpki=,jpkj=,jpkk=,jpkl=,jpkm=,jpkn=,jpko=,jpkp=,jpkq=,jpkr=,jpks=,jpkt=,jpku=,jpkv=,jpkw=,jpkx=,jpky=,jpkz=,jpl0=,jpl1=,jpl2=,jpl3=,jpl4=,jpl5=,jpl6=,jpl7=,jpl8=,jpl9=,jpla=,jplb=,jplc=,jpld=,jple=,jplf=,jplg=,jplh=,jpli=,jplj=,jplk=,jpll=,jplm=,jpln=,jplo=,jplp=,jplq=,jplr=,jpls=,jplt=,jplu=,jplv=,jplw=,jplx=,jply=,jplz=,jpm0=,jpm1=,jpm2=,jpm3=,jpm4=,jpm5=,jpm6=,jpm7=,jpm8=,jpm9=,jpma=,jpmb=,jpmc=,jpmd=,jpme=,jpmf=,jpmg=,jpmh=,jpmi=,jpmj=,jpmk=,jpml=,jpmm=,jpmn=,jpmo=,jpmp=,jpmq=,jpmr=,jpms=,jpmt=,jpmu=,jpmv=,jpmw=,jpmx=,jpmy=,jpmz=,jpn0=,jpn1=,jpn2=,jpn3=,jpn4=,jpn5=,jpn6=,jpn7=,jpn8=,jpn9=,jpna=,jpnb=,jpnc=,jpnd=,jpne=,jpnf=,jpng=,jpnh=,jpni=,jpnj=,jpnk=,jpnl=,jpnm=,jpnn=,jpno=,jpnp=,jpnq=,jpnr=,jpns=,jpnt=,jpnu=,jpnv=,jpnw=,jpnx=,jpny=,jpnz=,jpo0=,jpo1=,jpo2=,jpo3=,jpo4=,jpo5=,jpo6=,jpo7=,jpo8=,jpo9=,jpoa=,jpob=,jpoc=,jpod=,jpoe=,jpof=,jpog=,jpoh=,jpoi=,jpoj=,jpok=,jpol=,jpom=,jpon=,jpoo=,jpop=,jpoq=,jpor=,jpos=,jpot=,jpou=,jpov=,jpow=,jpox=,jpoy=,jpoz=,jpp0=,jpp1=,jpp2=,jpp3=,jpp4=,jpp5=,jpp6=,jpp7=,jpp8=,jpp9=,jppa=,jppb=,jppc=,jppd=,jppe=,jppf=,jppg=,jpph=,jppi=,jppj=,jppk=,jppl=,jppm=,jppn=,jppo=,jppp=,jppq=,jppr=,jpps=,jppt=,jppu=,jppv=,jppw=,jppx=,jppy=,jppz=,jpq0=,jpq1=,jpq2=,jpq3=,jpq4=,jpq5=,jpq6=,jpq7=,jpq8=,jpq9=,jpqa=,jpqb=,jpqc=,jpqd=,jpqe=,jpqf=,jpqg=,jpqh=,jpqi=,jpqj=,jpqk=,jpql=,jpqm=,jpqn=,jpqo=,jpqp=,jpqq=,jpqr=,jpqs=,jpqt=,jpqu=,jpqv=,jpqw=,jpqx=,jpqy=,jpqz=,jpr0=,jpr1=,jpr2=,jpr3=,jpr4=,jpr5=,jpr6=,jpr7=,jpr8=,jpr9=,jpra=,jprb=,jprc=,jprd=,jpre=,jprf=,jprg=,jprh=,jpri=,jprj=,jprk=,jprl=,jprm=,jprn=,jpro=,jprp=,jprq=,jprr=,jprs=,jprt=,jpru=,jprv=,jprw=,jprx=,jpry=,jprz=,jps0=,jps1=,jps2=,jps3=,jps4=,jps5=,jps6=,jps7=,jps8=,jps9=,jpsa=,jpsb=,jpsc=,jpsd=,jpse=,jpsf=,jpsg=,jpsh=,jpsi=,jpsj=,jpsk=,jpsl=,jpsm=,jpsn=,jpso=,jpsp=,jpsq=,jpsr=,jpss=,jpst=,jpsu=,jpsv=,jpsw=,jpsx=,jpsy=,jpsz=,jpt0=,jpt1=,jpt2=,jpt3=,jpt4=,jpt5=,jpt6=,jpt7=,jpt8=,jpt9=,jpta=,jptb=,jptc=,jptd=,jpte=,jptf=,jptg=,jpth=,jpti=,jptj=,jptk=,jptl=,jptm=,jptn=,jpto=,jptp=,jptq=,jptr=,jpts=,jptt=,jptu=,jptv=,jptw=,jptx=,jpty=,jptz=,jpu0=,jpu1=,jpu2=,jpu3=,jpu4=,jpu5=,jpu6=,jpu7=,jpu8=,jpu9=,jpua=,jpub=,jpuc=,jpud=,jpue=,jpuf=,jpug=,jpuh=,jpui=,jpuj=,jpuk=,jpul=,jpum=,jpun=,jpuo=,jpup=,jpuq=,jpur=,jpus=,jput=,jpuu=,jpuv=,jpuw=,jpux=,jpuy=,jpuz=,jpv0=,jpv1=,jpv2=,jpv3=,jpv4=,jpv5=,jpv6=,jpv7=,jpv8=,jpv9=,jpva=,jpvb=,jpvc=,jpvd=,jpve=,jpvf=,jpvg=,jpvh=,jpvi=,jpvj=,jpvk=,jpvl=,jpvm=,jpvn=,jpvo=,jpvp=,jpvq=,jpvr=,jpvs=,jpvt=,jpvu=,jpvv=,jpvw=,jpvx=,jpvy=,jpvz=,jpw0=,jpw1=,jpw2=,jpw3=,jpw4=,jpw5=,jpw6=,jpw7=,jpw8=,jpw9=,jpwa=,jpwb=,jpwc=,jpwd=,jpwe=,jpwf=,jpwg=,jpwh=,jpwi=,jpwj=,jpwk=,jpwl=,jpwm=,jpwn=,jpwo=,jpwp=,jpwq=,jpwr=,jpws=,jpwt=,jpwu=,jpwv=,jpww=,jpwx=,jpwy=,jpwz=,jpx0=,jpx1=,jpx2=,jpx3=,jpx4=,jpx5=,jpx6=,jpx7=,jpx8=,jpx9=,jpxa=,jpxb=,jpxc=,jpxd=,jpxe=,jpxf=,jpxg=,jpxh=,jpxi=,jpxj=,jpxk=,jpxl=,jpxm=,jpxn=,jpxo=,jpxp=,jpxq=,jpxr=,jpxs=,jpxt=,jpxu=,jpxv=,jpxw=,jpxx=,jpxy=,jpxz=,jpy0=,jpy1=,jpy2=,jpy3=,jpy4=,jpy5=,jpy6=,jpy7=,jpy8=,jpy9=,jpya=,jpyb=,jpyc=,jpyd=,jpye=,jpyf=,jpyg=,jpyh=,jpyi=,jpyj=,jpyk=,jpyl=,jpym=,jpyn=,jpyo=,jpyp=,jpyq=,jpyr=,jpys=,jpyt=,jpyu=,jpyv=,jpyw=,jpyx=,jpyy=,jpyz=,jpz0=,jpz1=,jpz2=,jpz3=,jpz4=,jpz5=,jpz6=,jpz7=,jpz8=,jpz9=,jpza=,jpzb=,jpzc=,jpzd=,jpze=,jpzf=,jpzg=,jpzh=,jpzi=,jpzj=,jpzk=,jpzl=,jpzm=,jpzn=,jpzo=,jpzp=,jpzq=,jpzr=,jpzs=,jpzt=,jpzu=,jpzv=,jpzw=,jpzx=,jpzy=,jpzz=,jq00=,jq01=,jq02=,jq03=,jq04=,jq05=,jq06=,jq07=,jq08=,jq09=,jq0a=,jq0b=,jq0c=,jq0d=,jq0e=,jq0f=,jq0g=,jq0h=,jq0i=,jq0j=,jq0k=,jq0l=,jq0m=,jq0n=,jq0o=,jq0p=,jq0q=,jq0r=,jq0s=,jq0t=,jq0u=,jq0v=,jq0w=,jq0x=,jq0y=,jq0z=,jq10=,jq11=,jq12=,jq13=,jq14=,jq15=,jq16=,jq17=,jq18=,jq19=,jq1a=,jq1b=,jq1c=,jq1d=,jq1e=,jq1f=,jq1g=,jq1h=,jq1i=,jq1j=,jq1k=,jq1l=,jq1m=,jq1n=,jq1o=,jq1p=,jq1q=,jq1r=,jq1s=,jq1t=,jq1u=,jq1v=,jq1w=,jq1x=,jq1y=,jq1z=,jq20=,jq21=,jq22=,jq23=,jq24=,jq25=,jq26=,jq27=,jq28=,jq29=,jq2a=,jq2b=,jq2c=,jq2d=,jq2e=,jq2f=,jq2g=,jq2h=,jq2i=,jq2j=,jq2k=,jq2l=,jq2m=,jq2n=,jq2o=,jq2p=,jq2q=,jq2r=,jq2s=,jq2t=,jq2u=,jq2v=,jq2w=,jq2x=,jq2y=,jq2z=,jq30=,jq31=,jq32=,jq33=,jq34=,jq35=,jq36=,jq37=,jq38=,jq39=,jq3a=,jq3b=,jq3c=,jq3d=,jq3e=,jq3f=,jq3g=,jq3h=,jq3i=,jq3j=,jq3k=,jq3l=,jq3m=,jq3n=,jq3o=,jq3p=,jq3q=,jq3r=,jq3s=,jq3t=,jq3u=,jq3v=,jq3w=,jq3x=,jq3y=,jq3z=,jq40=,jq41=,jq42=,jq43=,jq44=,jq45=,jq46=,jq47=,jq48=,jq49=,jq4a=,jq4b=,jq4c=,jq4d=,jq4e=,jq4f=,jq4g=,jq4h=,jq4i=,jq4j=,jq4k=,jq4l=,jq4m=,jq4n=,jq4o=,jq4p=,jq4q=,jq4r=,jq4s=,jq4t=,jq4u=,jq4v=,jq4w=,jq4x=,jq4y=,jq4z=,jq50=,jq51=,jq52=,jq53=,jq54=,jq55=,jq56=,jq57=,jq58=,jq59=,jq5a=,jq5b=,jq5c=,jq5d=,jq5e=,jq5f=,jq5g=,jq5h=,jq5i=,jq5j=,jq5k=,jq5l=,jq5m=,jq5n=,jq5o=,jq5p=,jq5q=,jq5r=,jq5s=,jq5t=,jq5u=,jq5v=,jq5w=,jq5x=,jq5y=,jq5z=,jq60=,jq61=,jq62=,jq63=,jq64=,jq65=,jq66=,jq67=,jq68=,jq69=,jq6a=,jq6b=,jq6c=,jq6d=,jq6e=,jq6f=,jq6g=,jq6h=,jq6i=,jq6j=,jq6k=,jq6l=,jq6m=,jq6n=,jq6o=,jq6p=,jq6q=,jq6r=,jq6s=,jq6t=,jq6u=,jq6v=,jq6w=,jq6x=,jq6y=,jq6z=,jq70=,jq71=,jq72=,jq73=,jq74=,jq75=,jq76=,jq77=,jq78=,jq79=,jq7a=,jq7b=,jq7c=,jq7d=,jq7e=,jq7f=,jq7g=,jq7h=,jq7i=,jq7j=,jq7k=,jq7l=,jq7m=,jq7n=,jq7o=,jq7p=,jq7q=,jq7r=,jq7s=,jq7t=,jq7u=,jq7v=,jq7w=,jq7x=,jq7y=,jq7z=,jq80=,jq81=,jq82=,jq83=,jq84=,jq85=,jq86=,jq87=,jq88=,jq89=,jq8a=,jq8b=,jq8c=,jq8d=,jq8e=,jq8f=,jq8g=,jq8h=,jq8i=,jq8j=,jq8k=,jq8l=,jq8m=,jq8n=,jq8o=,jq8p=,jq8q=,jq8r=,jq8s=,jq8t=,jq8u=,jq8v=,jq8w=,jq8x=,jq8y=,jq8z=,jq90=,jq91=,jq92=,jq93=,jq94=,jq95=,jq96=,jq97=,jq98=,jq99=,jq9a=,jq9b=,jq9c=,jq9d=,jq9e=,jq9f=,jq9g=,jq9h=,jq9i=,jq9j=,jq9k=,jq9l=,jq9m=,jq9n=,jq9o=,jq9p=,jq9q=,jq9r=,jq9s=,jq9t=,jq9u=,jq9v=,jq9w=,jq9x=,jq9y=,jq9z=,jqa0=,jqa1=,jqa2=,jqa3=,jqa4=,jqa5=,jqa6=,jqa7=,jqa8=,jqa9=,jqaa=,jqab=,jqac=,jqad=,jqae=,jqaf=,jqag=,jqah=,jqai=,jqaj=,jqak=,jqal=,jqam=,jqan=,jqao=,jqap=,jqaq=,jqar=,jqas=,jqat=,jqau=,jqav=,jqaw=,jqax=,jqay=,jqaz=,jqb0=,jqb1=,jqb2=,jqb3=,jqb4=,jqb5=,jqb6=,jqb7=,jqb8=,jqb9=,jqba=,jqbb=,jqbc=,jqbd=,jqbe=,jqbf=,jqbg=,jqbh=,jqbi=,jqbj=,jqbk=,jqbl=,jqbm=,jqbn=,jqbo=,jqbp=,jqbq=,jqbr=,jqbs=,jqbt=,jqbu=,jqbv=,jqbw=,jqbx=,jqby=,jqbz=,jqc0=,jqc1=,jqc2=,jqc3=,jqc4=,jqc5=,jqc6=,jqc7=,jqc8=,jqc9=,jqca=,jqcb=,jqcc=,jqcd=,jqce=,jqcf=,jqcg=,jqch=,jqci=,jqcj=,jqck=,jqcl=,jqcm=,jqcn=,jqco=,jqcp=,jqcq=,jqcr=,jqcs=,jqct=,jqcu=,jqcv=,jqcw=,jqcx=,jqcy=,jqcz=,jqd0=,jqd1=,jqd2=,jqd3=,jqd4=,jqd5=,jqd6=,jqd7=,jqd8=,jqd9=,jqda=,jqdb=,jqdc=,jqdd=,jqde=,jqdf=,jqdg=,jqdh=,jqdi=,jqdj=,jqdk=,jqdl=,jqdm=,jqdn=,jqdo=,jqdp=,jqdq=,jqdr=,jqds=,jqdt=,jqdu=,jqdv=,jqdw=,jqdx=,jqdy=,jqdz=,jqe0=,jqe1=,jqe2=,jqe3=,jqe4=,jqe5=,jqe6=,jqe7=,jqe8=,jqe9=,jqea=,jqeb=,jqec=,jqed=,jqee=,jqef=,jqeg=,jqeh=,jqei=,jqej=,jqek=,jqel=,jqem=,jqen=,jqeo=,jqep=,jqeq=,jqer=,jqes=,jqet=,jqeu=,jqev=,jqew=,jqex=,jqey=,jqez=,jqf0=,jqf1=,jqf2=,jqf3=,jqf4=,jqf5=,jqf6=,jqf7=,jqf8=,jqf9=,jqfa=,jqfb=,jqfc=,jqfd=,jqfe=,jqff=,jqfg=,jqfh=,jqfi=,jqfj=,jqfk=,jqfl=,jqfm=,jqfn=,jqfo=,jqfp=,jqfq=,jqfr=,jqfs=,jqft=,jqfu=,jqfv=,jqfw=,jqfx=,jqfy=,jqfz=,jqg0=,jqg1=,jqg2=,jqg3=,jqg4=,jqg5=,jqg6=,jqg7=,jqg8=,jqg9=,jqga=,jqgb=,jqgc=,jqgd=,jqge=,jqgf=,jqgg=,jqgh=,jqgi=,jqgj=,jqgk=,jqgl=,jqgm=,jqgn=,jqgo=,jqgp=,jqgq=,jqgr=,jqgs=,jqgt=,jqgu=,jqgv=,jqgw=,jqgx=,jqgy=,jqgz=,jqh0=,jqh1=,jqh2=,jqh3=,jqh4=,jqh5=,jqh6=,jqh7=,jqh8=,jqh9=,jqha=,jqhb=,jqhc=,jqhd=,jqhe=,jqhf=,jqhg=,jqhh=,jqhi=,jqhj=,jqhk=,jqhl=,jqhm=,jqhn=,jqho=,jqhp=,jqhq=,jqhr=,jqhs=,jqht=,jqhu=,jqhv=,jqhw=,jqhx=,jqhy=,jqhz=,jqi0=,jqi1=,jqi2=,jqi3=,jqi4=,jqi5=,jqi6=,jqi7=,jqi8=,jqi9=,jqia=,jqib=,jqic=,jqid=,jqie=,jqif=,jqig=,jqih=,jqii=,jqij=,jqik=,jqil=,jqim=,jqin=,jqio=,jqip=,jqiq=,jqir=,jqis=,jqit=,jqiu=,jqiv=,jqiw=,jqix=,jqiy=,jqiz=,jqj0=,jqj1=,jqj2=,jqj3=,jqj4=,jqj5=,jqj6=,jqj7=,jqj8=,jqj9=,jqja=,jqjb=,jqjc=,jqjd=,jqje=,jqjf=,jqjg=,jqjh=,jqji=,jqjj=,jqjk=,jqjl=,jqjm=,jqjn=,jqjo=,jqjp=,jqjq=,jqjr=,jqjs=,jqjt=,jqju=,jqjv=,jqjw=,jqjx=,jqjy=,jqjz=,jqk0=,jqk1=,jqk2=,jqk3=,jqk4=,jqk5=,jqk6=,jqk7=,jqk8=,jqk9=,jqka=,jqkb=,jqkc=,jqkd=,jqke=,jqkf=,jqkg=,jqkh=,jqki=,jqkj=,jqkk=,jqkl=,jqkm=,jqkn=,jqko=,jqkp=,jqkq=,jqkr=,jqks=,jqkt=,jqku=,jqkv=,jqkw=,jqkx=,jqky=,jqkz=,jql0=,jql1=,jql2=,jql3=,jql4=,jql5=,jql6=,jql7=,jql8=,jql9=,jqla=,jqlb=,jqlc=,jqld=,jqle=,jqlf=,jqlg=,jqlh=,jqli=,jqlj=,jqlk=,jqll=,jqlm=,jqln=,jqlo=,jqlp=,jqlq=,jqlr=,jqls=,jqlt=,jqlu=,jqlv=,jqlw=,jqlx=,jqly=,jqlz=,jqm0=,jqm1=,jqm2=,jqm3=,jqm4=,jqm5=,jqm6=,jqm7=,jqm8=,jqm9=,jqma=,jqmb=,jqmc=,jqmd=,jqme=,jqmf=,jqmg=,jqmh=,jqmi=,jqmj=,jqmk=,jqml=,jqmm=,jqmn=,jqmo=,jqmp=,jqmq=,jqmr=,jqms=,jqmt=,jqmu=,jqmv=,jqmw=,jqmx=,jqmy=,jqmz=,jqn0=,jqn1=,jqn2=,jqn3=,jqn4=,jqn5=,jqn6=,jqn7=,jqn8=,jqn9=,jqna=,jqnb=,jqnc=,jqnd=,jqne=,jqnf=,jqng=,jqnh=,jqni=,jqnj=,jqnk=,jqnl=,jqnm=,jqnn=,jqno=,jqnp=,jqnq=,jqnr=,jqns=,jqnt=,jqnu=,jqnv=,jqnw=,jqnx=,jqny=,jqnz=,jqo0=,jqo1=,jqo2=,jqo3=,jqo4=,jqo5=,jqo6=,jqo7=,jqo8=,jqo9=,jqoa=,jqob=,jqoc=,jqod=,jqoe=,jqof=,jqog=,jqoh=,jqoi=,jqoj=,jqok=,jqol=,jqom=,jqon=,jqoo=,jqop=,jqoq=,jqor=,jqos=,jqot=,jqou=,jqov=,jqow=,jqox=,jqoy=,jqoz=,jqp0=,jqp1=,jqp2=,jqp3=,jqp4=,jqp5=,jqp6=,jqp7=,jqp8=,jqp9=,jqpa=,jqpb=,jqpc=,jqpd=,jqpe=,jqpf=,jqpg=,jqph=,jqpi=,jqpj=,jqpk=,jqpl=,jqpm=,jqpn=,jqpo=,jqpp=,jqpq=,jqpr=,jqps=,jqpt=,jqpu=,jqpv=,jqpw=,jqpx=,jqpy=,jqpz=,jqq0=,jqq1=,jqq2=,jqq3=,jqq4=,jqq5=,jqq6=,jqq7=,jqq8=,jqq9=,jqqa=,jqqb=,jqqc=,jqqd=,jqqe=,jqqf=,jqqg=,jqqh=,jqqi=,jqqj=,jqqk=,jqql=,jqqm=,jqqn=,jqqo=,jqqp=,jqqq=,jqqr=,jqqs=,jqqt=,jqqu=,jqqv=,jqqw=,jqqx=,jqqy=,jqqz=,jqr0=,jqr1=,jqr2=,jqr3=,jqr4=,jqr5=,jqr6=,jqr7=,jqr8=,jqr9=,jqra=,jqrb=,jqrc=,jqrd=,jqre=,jqrf=,jqrg=,jqrh=,jqri=,jqrj=,jqrk=,jqrl=,jqrm=,jqrn=,jqro=,jqrp=,jqrq=,jqrr=,jqrs=,jqrt=,jqru=,jqrv=,jqrw=,jqrx=,jqry=,jqrz=,jqs0=,jqs1=,jqs2=,jqs3=,jqs4=,jqs5=,jqs6=,jqs7=,jqs8=,jqs9=,jqsa=,jqsb=,jqsc=,jqsd=,jqse=,jqsf=,jqsg=,jqsh=,jqsi=,jqsj=,jqsk=,jqsl=,jqsm=,jqsn=,jqso=,jqsp=,jqsq=,jqsr=,jqss=,jqst=,jqsu=,jqsv=,jqsw=,jqsx=,jqsy=,jqsz=,jqt0=,jqt1=,jqt2=,jqt3=,jqt4=,jqt5=,jqt6=,jqt7=,jqt8=,jqt9=,jqta=,jqtb=,jqtc=,jqtd=,jqte=,jqtf=,jqtg=,jqth=,jqti=,jqtj=,jqtk=,jqtl=,jqtm=,jqtn=,jqto=,jqtp=,jqtq=,jqtr=,jqts=,jqtt=,jqtu=,jqtv=,jqtw=,jqtx=,jqty=,jqtz=,jqu0=,jqu1=,jqu2=,jqu3=,jqu4=,jqu5=,jqu6=,jqu7=,jqu8=,jqu9=,jqua=,jqub=,jquc=,jqud=,jque=,jquf=,jqug=,jquh=,jqui=,jquj=,jquk=,jqul=,jqum=,jqun=,jquo=,jqup=,jquq=,jqur=,jqus=,jqut=,jquu=,jquv=,jquw=,jqux=,jquy=,jquz=,jqv0=,jqv1=,jqv2=,jqv3=,jqv4=,jqv5=,jqv6=,jqv7=,jqv8=,jqv9=,jqva=,jqvb=,jqvc=,jqvd=,jqve=,jqvf=,jqvg=,jqvh=,jqvi=,jqvj=,jqvk=,jqvl=,jqvm=,jqvn=,jqvo=,jqvp=,jqvq=,jqvr=,jqvs=,jqvt=,jqvu=,jqvv=,jqvw=,jqvx=,jqvy=,jqvz=,jqw0=,jqw1=,jqw2=,jqw3=,jqw4=,jqw5=,jqw6=,jqw7=,jqw8=,jqw9=,jqwa=,jqwb=,jqwc=,jqwd=,jqwe=,jqwf=,jqwg=,jqwh=,jqwi=,jqwj=,jqwk=,jqwl=,jqwm=,jqwn=,jqwo=,jqwp=,jqwq=,jqwr=,jqws=,jqwt=,jqwu=,jqwv=,jqww=,jqwx=,jqwy=,jqwz=,jqx0=,jqx1=,jqx2=,jqx3=,jqx4=,jqx5=,jqx6=,jqx7=,jqx8=,jqx9=,jqxa=,jqxb=,jqxc=,jqxd=,jqxe=,jqxf=,jqxg=,jqxh=,jqxi=,jqxj=,jqxk=,jqxl=,jqxm=,jqxn=,jqxo=,jqxp=,jqxq=,jqxr=,jqxs=,jqxt=,jqxu=,jqxv=,jqxw=,jqxx=,jqxy=,jqxz=,jqy0=,jqy1=,jqy2=,jqy3=,jqy4=,jqy5=,jqy6=,jqy7=,jqy8=,jqy9=,jqya=,jqyb=,jqyc=,jqyd=,jqye=,jqyf=,jqyg=,jqyh=,jqyi=,jqyj=,jqyk=,jqyl=,jqym=,jqyn=,jqyo=,jqyp=,jqyq=,jqyr=,jqys=,jqyt=,jqyu=,jqyv=,jqyw=,jqyx=,jqyy=,jqyz=,jqz0=,jqz1=,jqz2=,jqz3=,jqz4=,jqz5=,jqz6=,jqz7=,jqz8=,jqz9=,jqza=,jqzb=,jqzc=,jqzd=,jqze=,jqzf=,jqzg=,jqzh=,jqzi=,jqzj=,jqzk=,jqzl=,jqzm=,jqzn=,jqzo=,jqzp=,jqzq=,jqzr=,jqzs=,jqzt=,jqzu=,jqzv=,jqzw=,jqzx=,jqzy=,jqzz=,jr00=,jr01=,jr02=,jr03=,jr04=,jr05=,jr06=,jr07=,jr08=,jr09=,jr0a=,jr0b=,jr0c=,jr0d=,jr0e=,jr0f=,jr0g=,jr0h=,jr0i=,jr0j=,jr0k=,jr0l=,jr0m=,jr0n=,jr0o=,jr0p=,jr0q=,jr0r=,jr0s=,jr0t=,jr0u=,jr0v=,jr0w=,jr0x=,jr0y=,jr0z=,jr10=,jr11=,jr12=,jr13=,jr14=,jr15=,jr16=,jr17=,jr18=,jr19=,jr1a=,jr1b=,jr1c=,jr1d=,jr1e=,jr1f=,jr1g=,jr1h=,jr1i=,jr1j=,jr1k=,jr1l=,jr1m=,jr1n=,jr1o=,jr1p=,jr1q=,jr1r=,jr1s=,jr1t=,jr1u=,jr1v=,jr1w=,jr1x=,jr1y=,jr1z=,jr20=,jr21=,jr22=,jr23=,jr24=,jr25=,jr26=,jr27=,jr28=,jr29=,jr2a=,jr2b=,jr2c=,jr2d=,jr2e=,jr2f=,jr2g=,jr2h=,jr2i=,jr2j=,jr2k=,jr2l=,jr2m=,jr2n=,jr2o=,jr2p=,jr2q=,jr2r=,jr2s=,jr2t=,jr2u=,jr2v=,jr2w=,jr2x=,jr2y=,jr2z=,jr30=,jr31=,jr32=,jr33=,jr34=,jr35=,jr36=,jr37=,jr38=,jr39=,jr3a=,jr3b=,jr3c=,jr3d=,jr3e=,jr3f=,jr3g=,jr3h=,jr3i=,jr3j=,jr3k=,jr3l=,jr3m=,jr3n=,jr3o=,jr3p=,jr3q=,jr3r=,jr3s=,jr3t=,jr3u=,jr3v=,jr3w=,jr3x=,jr3y=,jr3z="

def number (s : String) : Nat :=
  s.foldl (init := 0) fun n c => n * 36 + (if c.isDigit then c.toNat - 48 else c.toNat - 87)

def load : Std.HashMap Char (List Char) := (table.splitOn ",").foldl (init := {}) fun m entry =>
  match entry.splitOn "=" with
  | [c, as] => m.insert (Char.ofNat (number c)) ((as.splitOn " ").filter (· != "") |>.map fun a => Char.ofNat (number a))
  | _ => m

def isLetter (c : Char) : Bool := c.isAlpha || (128 ≤ c.val && !isSubScriptAlnum c)

/-- Characters that a reader of Lean tells from each other and from all others: those of a keyboard, the letters for sets of
numbers, and a small Greek letter but omicron that is the one letter of its part. `α₁` beside `a₁`, or `h1` beside `hl`, is
ordinary Lean; `Vαlid` beside `Valid` is not. -/
def plain (oneLetter : Bool) (c : Char) : Bool :=
  c.val < 128 || (oneLetter && 0x3b1 ≤ c.val && c.val ≤ 0x3c9 && c.val != 0x3bf) || "ℂℍℕℙℚℝℤ".any (· == c)

def isAscii (text : String) : Bool := text.utf8ByteSize == text.length

structure Look where
  /-- What the text looks like. -/
  shape : String := ""
  /-- Its characters that are not plain, each with its place in the shape. -/
  odd : List (Nat × Char) := []

/-- Would a reader take one for the other? Two that differ in plain characters alone are told apart. -/
def Look.like (a b : Look) : Bool := a.shape == b.shape && a.odd != b.odd

/-- `text`: one part of a name. -/
def look (t : Std.HashMap Char (List Char)) (text : String) : Look :=
  let oneLetter := !isAscii text && (text.toList.filter isLetter).length ≤ 1
  text.foldl (init := {}) fun l c =>
    { shape := (t.getD c [c]).foldl String.push l.shape, odd := if plain oneLetter c then l.odd else (l.shape.length, c) :: l.odd }

/-- A name as a statement prints it, without the marks that Lean sets around an unusual part. -/
def printed (n : Name) : String := ((privateToUserName? n).getD n).toString (escape := false)

/-- The characters of a text that are not on a keyboard, for a message. -/
def spelled (text : String) : String :=
  let code (c : Char) :=
    let digits := (String.ofList (Nat.toDigits 16 c.toNat)).toUpper
    "U+" ++ "".pushn '0' (4 - digits.length) ++ digits
  match text.toList.filter (128 ≤ ·.val) with
  | [] => ""
  | odd => " (it has " ++ String.intercalate ", " (odd.eraseDups.map code) ++ ")"

/-- The part before the first point. -/
def root (text : String) : String := String.ofList (text.toList.takeWhile (· != '.'))

/-- A name of a constant or a namespace, or one that a declaration binds. `decl`: a declaration of the libraries that has it. -/
structure Entry where
  name : Name
  decl : Option Name
  text : String
  look : Look
  /-- It has a part of which nothing is seen. -/
  blank : Bool := false

def withPrefixes (n : Name) : List Name := match n with
  | .anonymous => []
  | .str p _ | .num p _ => withPrefixes p ++ [n]

/-- What the parts of names look like, each once: most parts come many times. -/
structure Looks where
  table : Std.HashMap Char (List Char)
  known : IO.Ref (Std.HashMap String Look)

def Looks.new : CoreM Looks := return { table := load, known := ← IO.mkRef {} }

def Looks.see (looks : Looks) (text : String) : CoreM Look := do
  if let some l := (← looks.known.get)[text]? then return l
  let l := look looks.table text
  looks.known.modify (·.insert text l)
  return l

def Looks.entry (looks : Looks) (n : Name) (decl : Option Name) : CoreM Entry := do
  let text := printed n
  let mut l : Look := {}
  let mut blank := false
  for part in text.splitOn "." do
    let p ← looks.see part
    if p.shape.isEmpty && !part.isEmpty then blank := true
    let from_ := if l.shape == "" then 0 else l.shape.length + 1
    l := { shape := if l.shape == "" then p.shape else l.shape ++ "." ++ p.shape, odd := p.odd.map (fun (i, c) => (i + from_, c)) ++ l.odd }
  return { name := n, decl, text, look := l, blank }

/-- What has the name of an entry of the libraries, for a message. -/
def Entry.subject (e : Entry) : String :=
  (if e.decl == some e.name then "its name" else s!"the namespace {e.text}") ++ spelled e.text

def why : String := "and a printed statement does not tell them apart"

/-- The words of Lean that are no constants: `Prop`, `Type`, `fun`. -/
def words (parser : Environment) : List String :=
  (Parser.getTokenTable parser).values.toList.filter fun w => isIdFirst (w.toList.headD ' ')

/-- The names of the libraries (`names`), and those that their declarations bind, that a reader would take for another name: of the
libraries or a word of Lean's (which `parser` has), and for a bound name of another one or a constant in the same declaration. `report` gets the declaration and why. -/
def lookalikes (parser env : Environment) (names : Array Name) (isOurs : Name → Bool) (binds : Name → CoreM NameSet) (uses : Name → Array Name)
    (report : Name → String → IO Unit) : CoreM Unit := do
  let looks ← Looks.new
  let see := looks.see
  let entry := looks.entry
  -- With the namespaces: `Νat.f` looks like a name of `Nat`, though `Nat` has no `f`.
  let mut ours := #[]
  let mut taken : NameSet := {}
  for n in names do
    for p in withPrefixes n do
      if taken.contains p then continue
      taken := taken.insert p
      ours := ours.push (← entry p (some n))
  let bound ← names.mapM fun n => return (n, ← ((← binds n).toList.map fun b => b.eraseMacroScopes.toString (escape := false)).eraseDups.mapM fun text => do
    return ({ name := .anonymous, decl := some n, text, look := ← see text } : Entry))
  let mut all : Std.HashMap String (Array Entry) := {}
  for e in ours do all := all.insert e.look.shape ((all.getD e.look.shape #[]).push e)
  -- Of Lean's names, those with such a character themselves, and those that begin like one of ours that has one.
  let mut lean : NameSet := {}
  let mut roots : Std.HashSet String := {}
  for e in ours.toList ++ bound.toList.flatMap (·.2) do
    if !e.look.odd.isEmpty then roots := roots.insert (root e.look.shape)
  for n in env.constants.map₁.toArray.map (·.1) do
    if isOurs n then continue
    let text := printed n
    if isAscii text then
      if roots.isEmpty then continue
      if !roots.contains (← see (root text)).shape then continue
    for p in withPrefixes n do
      if lean.contains p then continue
      lean := lean.insert p
      let e ← entry p none
      all := all.insert e.look.shape ((all.getD e.look.shape #[]).push e)
  for w in words parser do
    let l ← see w
    all := all.insert l.shape ((all.getD l.shape #[]).push { name := .anonymous, decl := none, text := w, look := l })
  let mut said : NameSet := {}
  -- Of two names that both have such a character, the second is not said again.
  let mut pairs : NameMap Name := {}
  for e in ours do
    if e.blank then
      report (e.decl.getD e.name) s!"its name has a part that is not seen{spelled e.text}"
    -- What is said of a type holds of its constructors.
    if said.contains e.name.getPrefix then
      said := said.insert e.name
      continue
    let near := (all.getD e.look.shape #[]).filter fun o => o.look.like e.look && (o.decl.isNone || !e.look.odd.isEmpty)
    -- The one that a reader takes it for: with characters of a keyboard, if there is one.
    if let some other := near.find? (isAscii ·.text) <|> near[0]? then
      said := said.insert e.name
      if pairs.find? other.name == some e.name then continue
      pairs := pairs.insert e.name other.name
      report (e.decl.getD e.name) s!"{e.subject} looks like the name {other.text}{spelled other.text}, {why}"
  for (n, bs) in bound do
    for b in bs do
      if b.look.shape.isEmpty then
        if b.text != "" then report n s!"it binds a name that is not seen{spelled b.text}"
        continue
      let near := bs.find? (fun o => o.look.like b.look && !b.look.odd.isEmpty)
      let far := (all.getD b.look.shape #[]).find? fun o => o.look.like b.look && (o.decl.isNone || (uses n).contains o.name)
      if let some other := near <|> far then
        report n s!"it binds the name {b.text}{spelled b.text}, which looks like the name {other.text}{spelled other.text}, {why}"

/-- The names of the libraries (`names`) that a reader would take for one of `refused`: a declaration of the program that is not in Lean,
so what is proven is not about it (T-P6-567). So too a constant of the very name, which the proofs can define; but not one that is `translated`:
a refused type and a value can share a name. A refused name is written as the Lean name it would have, without marks. -/
def lookalikesOfRefused (names : Array Name) (translated : Name → Bool) (refused : List String) (report : Name → String → IO Unit) : CoreM Unit := do
  if refused.isEmpty then return
  let looks ← Looks.new
  let whole := refused.map fun text => (text.splitOn ".").foldl Name.mkStr .anonymous
  let mut roots : Std.HashSet String := {}
  for n in whole do roots := roots.insert (← looks.see (root (printed n))).shape
  let wholes := NameSet.ofList whole
  let mut taken : NameSet := {}
  let mut ours := #[]
  for n in names do
    if !roots.contains (← looks.see (root (printed n))).shape then continue
    if wholes.contains n && !translated n then
      report n "it has the name of a declaration of the program that was refused, so what is proven is not about that one"
    for p in withPrefixes n do
      if taken.contains p then continue
      taken := taken.insert p
      ours := ours.push (← looks.entry p (some n))
  let mut gone : Std.HashMap String (Array Entry) := {}
  let mut met : NameSet := {}
  for n in whole do
    for p in withPrefixes n do
      -- A name that Lean has too was compared with the others (`lookalikes`).
      if taken.contains p || met.contains p then continue
      met := met.insert p
      let e ← looks.entry p (some n)
      gone := gone.insert e.look.shape ((gone.getD e.look.shape #[]).push e)
  let mut said : NameSet := {}
  for e in ours do
    if said.contains e.name.getPrefix then
      said := said.insert e.name
      continue
    let near := (gone.getD e.look.shape #[]).filter (·.look.like e.look)
    if let some other := near.find? (fun o => o.decl == some o.name) <|> near[0]? then
      said := said.insert e.name
      let full := (other.decl.map printed).getD other.text
      let missing := if full == other.text then s!"{other.text} was refused" else s!"the program has {other.text} in the name {full}, which was refused"
      report (e.decl.getD e.name) s!"{e.subject} looks like the name {other.text}{spelled other.text}, {why}: {missing}, so what is proven is not about it"

end TslLookalike

namespace TslKernelAudit
open Lean

def allowedAxioms : NameSet := [`propext, `Classical.choice, `Quot.sound].foldl (·.insert ·) {}
def forbiddenExtensions : Array (Name × String) := #[("Lean.Compiler.implementedByAttr".toName, "@[implemented_by]: compiled code differs from the kernel definition"), ("Lean.externAttr".toName, "@[extern]: compiled code differs from the kernel definition"), ("Lean.exportAttr".toName, "@[export]: a definition exposed to foreign code"), ("Lean.Compiler.CSimp.ext".toName, "@[csimp]: the compiler replaces a definition"), ("Lean.regularInitAttr".toName, "initialize / @[init]: code run when the module is imported"), ("Lean.builtinInitAttr".toName, "builtin_initialize: code run when the module is imported"), ("Lean.Elab.Command.commandElabAttribute".toName, "a command elaborator (elab / @[command_elab]): user code run by the elaborator"), ("Lean.Elab.Term.termElabAttribute".toName, "a term elaborator (elab / elab_rules / @[term_elab]): user code run by the elaborator"), ("Lean.Elab.Tactic.tacticElabAttribute".toName, "a tactic elaborator (elab / elab_rules / @[tactic]): user code run by the elaborator"), ("Lean.Meta.Simp.simprocExtension".toName, "a simproc: user code run by simp"), ("Lean.Meta.Simp.simprocDeclExt".toName, "a simproc: user code run by simp"), ("Lean.PrettyPrinter.Delaborator.delabAttribute".toName, "a delaborator: user code run by the pretty printer")]

def findingLine (kind : String) (decl : Option Name) (module : Option Name) (detail : String) (line : Option Nat) : String :=
  s!"TSL_AUDIT {(Json.mkObj <| (line.map fun l => ("line", toJson l)).toList ++ [("kind", Json.str kind),
    ("decl", match decl with | some d => Json.str d.toString | none => Json.null),
    ("module", match module with | some m => Json.str m.toString | none => Json.null),
    ("detail", Json.str detail)]).compress}"

/-- What `collectAxioms` follows: type and value, plus an inductive's constructors. -/
def edges (ci : ConstantInfo) : List Name :=
  let used := ci.getUsedConstantsAsSet.toList
  match ci with
  | .inductInfo i => i.ctors ++ used
  | _ => used

/-- The constants the library's modules declare under a name that `full`, the
environment of this program, imports: (constant, its module there, its line in
the library, that of its parent for a generated name). Without the library's
own import of that module Lean accepts the name; loading both is refused. A
name that both environments attribute to the toolchain is in `redeclared`. -/
def toolchainNames (full env : Environment) (out : Outside) (names : Array Name) : Array (Name × Name × Option Nat) := Id.run do
  let line (n : Name) : Option Nat :=
    (declRangeExt.find? (level := .exported) env n <|> declRangeExt.find? (level := .server) env n).map (·.range.pos.line)
  let mut found := #[]
  for n in names do
    let some ci := out.consts[n]? | continue
    let some there := (full.getModuleIdxFor? n).map (full.header.moduleNames[·.toNat]!) | continue
    unless TslInspect.ofLean full there do continue
    let some theirs := full.find? n | continue
    if sameTheorem ci theirs then continue
    found := found.push (n, there, line n <|> line n.getPrefix)
  return found

/-- The parts of `n` that Lean's parser does not read back as they are printed. Lean puts a part that is no identifier in `«»`; one
with a `»` in it cannot be marked so and is printed bare, like the name `False   »`. A number stands only in a name that Lean made, and
`_` in one that is not used. A part with a control character reads back, and with a line break it writes a line of its own into what
is printed; one with a direction mark is shown in another order: each counts as unread. `known` has what was asked before. -/
def unreadable (parser : Environment) (known : IO.Ref (Std.HashMap String Bool)) (n : Name) : BaseIO (Array String) := do
  let mut found := #[]
  for part in n.components do
    let .str _ text := part | continue
    if text == "_" then continue
    let ok ← match (← known.get)[text]? with
      | some ok => pure ok
      | none => do
        let tokens := Parser.getTokenTable parser
        let printed := (Name.mkSimple text).toStringWithToken (isToken := fun t => (tokens.find? t).isSome)
        let control := text.toList.any fun c => c.val < 32 || (127 ≤ c.val && c.val < 160) || c.val == 0x61c ||
          c.val == 0x200e || c.val == 0x200f || (0x2028 ≤ c.val && c.val ≤ 0x202e) || (0x2066 ≤ c.val && c.val ≤ 0x2069)
        let ok := match Parser.runParserCategory parser `term printed with
          | .ok (.ident _ _ read _) => read == .mkSimple text
          | _ => false
        known.modify (·.insert text (ok && !control))
        pure (ok && !control)
    if !ok then found := found.push text
  return found

/-- The names bound in the type of a constant, those of its universes, and the names bound in its definition. -/
def boundNames (ci : ConstantInfo) : CoreM NameSet := do
  let found ← IO.mkRef (ci.levelParams.foldl (·.insert ·) ({} : NameSet))
  let visit (e : Expr) : CoreM Unit := e.forEach fun
    | .lam n .. | .forallE n .. | .letE n .. => found.modify (·.insert n)
    | _ => pure ()
  visit ci.type
  if let .defnInfo d := ci then visit d.value
  found.get

/-- The modules outside the toolchain that `lib` imports, itself included. -/
def modulesOf (env : Environment) (trusted : NameSet) (lib : Name) : NameSet := Id.run do
  let mut seen : NameSet := {}
  let mut work := [lib]
  repeat
    match work with
    | [] => break
    | m :: rest =>
      work := rest
      if seen.contains m || trusted.contains m then continue
      seen := seen.insert m
      let some i := env.getModuleIdx? m | continue
      let some md := env.header.moduleData[i.toNat]? | continue
      work := md.imports.toList.map (·.module) ++ work
  return seen

/-- Every constant outside the toolchain as its own module declares it, with the copies. -/
def Outside.all (out : Outside) : Std.HashMap Name ConstantInfo :=
  out.copies.fold (init := out.consts) fun acc _ cs => cs.foldl (fun acc c => acc.insert c.name c) acc

/-- The names outside the toolchain that look like another one (T-P6-473). `parser` knows the words of Lean. -/
def lookalikes (parser env : Environment) (out : Outside) (report : String → IO Unit) : CoreM Unit := do
  let consts := out.all
  TslLookalike.lookalikes parser env (sortNames (consts.toList.map (·.1)).toArray) consts.contains (fun n => boundNames consts[n]!)
    (fun n => consts[n]!.getUsedConstantsAsSet.toArray) fun n why => report (findingLine "lookalike-name" n out.declModule[n]? why none)

/-- The names outside the toolchain that look like one of `refused`, the names of the program that Lean does not have, or are one (T-P6-567). `translated`: the declarations of the program that it has. -/
def lookalikesOfRefused (out : Outside) (translated : Name → Bool) (refused : List String) (report : String → IO Unit) : CoreM Unit := do
  TslLookalike.lookalikesOfRefused (sortNames (out.all.toList.map (·.1)).toArray) translated refused fun n why => report (findingLine "lookalike-refused" n out.declModule[n]? why none)

/-- Is a theorem that rests on `ax` unproved and nothing else? So it is for `sorry`, and for an axiom that a library declares. One of
the toolchain's own can say that compiled code was believed (`Lean.trustCompiler`), and that code runs when a statement is read. -/
def onlyUnproved (out : Outside) (ax : Name) : Bool := ax == ``sorryAx || out.contains ax

/-- The audit of `libs`, which `env` was loaded from: the trusted modules, and
the constants outside them, each of which the kernel has accepted; `none` after
a finding that says more than that something is not proved (`onlyUnproved`).
`oneRun`: the theorems are read next (`verdict.ts`), so nothing more is done after such a finding. -/
def audit (env : Environment) (libs : Array Name) (oneRun : Bool) (report : String → IO Unit) : CoreM (Option (NameSet × Outside)) := do
  let stops ← IO.mkRef false
  let finding (kind : String) (decl : Option Name) (module : Option Name) (detail : String) (line : Option Nat := none) (unproved := false) : IO Unit := do
    unless unproved do stops.set true
    report (findingLine kind decl module detail line)
  let trusted ← toolchainModules env
  for m in ← shadowedModules env trusted do
    finding "shadow" none (some m) "a module outside the toolchain carries a toolchain module's name"
  let untrustedMods := env.header.moduleNames.filter (!trusted.contains ·)
  -- Every constant as its own module declares it (see `Outside`).
  let out := outsideDecls env trusted
  for r in out.redeclared do
    finding "redeclare" r.1 r.2.1 s!"redeclares a constant of module {r.2.2} (the environment attributes it to that module, so it would be neither audited nor replayed as this module's)"
  for r in out.reserved do
    finding "reserved" r.1 r.2 reservedDetail
  let consts := out.all
  let declModule (n : Name) : Option Name := out.declModule[n]?
  let untrusted (n : Name) : Bool := consts.contains n
  let lookup (n : Name) : Option ConstantInfo := match consts[n]? with
    | some ci => some ci
    | none => env.find? n
  let names := sortNames (consts.toList.map (·.1)).toArray
  for (n, theirs, line) in toolchainNames (← getEnv) env out names do
    finding "toolchain-name" n (declModule n) s!"Lean's compiler declares this name too (module {theirs}), and Lean cannot import the two together; put the declaration in a namespace" line
  -- Axioms declared, and unsafe constants, outside the toolchain. A
  -- `partial def f` adds `f` as a safe `opaque` and its body as the
  -- `partial` (not `unsafe`) `f._unsafe_rec`, so no legitimate source of
  -- an `unsafe` constant is exempt.
  let mut skipped : NameSet := {}
  for n in names do
    let ci := consts[n]!
    if let .axiomInfo _ := ci then
      finding "axiom" n (declModule n) "an axiom declared outside the Lean toolchain" (unproved := true)
    if ci.isUnsafe || ci.isPartial then skipped := skipped.insert n
    if ci.isUnsafe then
      finding "unsafe" n (declModule n) "an unsafe constant outside the Lean toolchain"
  -- A name that a printed statement does not show as it is.
  let known ← IO.mkRef ({} : Std.HashMap String Bool)
  for n in names do
    let why := "which a printed statement does not show as it is"
    for part in ← unreadable (← getEnv) known n do
      finding "unreadable-name" n (declModule n) s!"its name has the part {part.quote}, {why}"
    for b in (← boundNames consts[n]!).toList do
      for part in ← unreadable (← getEnv) known b do
        finding "unreadable-name" n (declModule n) s!"it binds the name {part.quote}, {why}"
  lookalikes (← getEnv) env out fun line => do
    stops.set true
    report line
  -- Environment extensions that let code other than the kernel definitions run.
  for m in untrustedMods do
    let some i := env.getModuleIdx? m | continue
    let some md := env.header.moduleData[i.toNat]? | continue
    for (ext, entries) in md.entries do
      if entries.size == 0 then continue
      if let some (_, why) := forbiddenExtensions.find? (·.1 == ext) then
        finding "extension" none (some m) s!"{ext} ({entries.size} entr{if entries.size == 1 then "y" else "ies"}): {why}"
  -- Axioms reached from every declaration outside the toolchain (through
  -- the toolchain too, as `#print axioms` does).
  let mut seen : NameSet := {}
  let mut bad : NameSet := {}
  let mut work := names.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      let some ci := lookup n | continue
      if let .axiomInfo _ := ci then
        if !allowedAxioms.contains n then bad := bad.insert n
      work := edges ci ++ work
  if !bad.isEmpty then
    -- Attribution: walk the reversed edges back from each disallowed axiom.
    let mut rev : Std.HashMap Name (Array Name) := {}
    for n in seen do
      let some ci := lookup n | continue
      for d in edges ci do
        rev := rev.insert d ((rev.getD d #[]).push n)
    for ax in sortNames bad.toList.toArray do
      let mut reached : NameSet := {}
      let mut queue := [ax]
      repeat
        match queue with
        | [] => break
        | n :: rest =>
          queue := rest
          for p in rev.getD n #[] do
            if !reached.contains p then
              reached := reached.insert p
              queue := p :: queue
      for n in sortNames reached.toList.toArray do
        if untrusted n then finding "uses-axiom" n (declModule n) ax.toString (unproved := onlyUnproved out ax)
  if oneRun && (← stops.get) then return none
  -- The kernel replay of everything outside the toolchain.
  let t0 ← IO.monoMsNow
  let err? ← replay trusted consts
  let ms := (← IO.monoMsNow) - t0
  if let some err := err? then
    let culprit := rejectedName err
    let decl? := names.find? (·.toString == culprit)
    let detail := String.intercalate " | " ((err.splitOn "\n").filter (!·.trimAscii.isEmpty) |>.map (·.trimAscii.toString))
    finding "replay" (decl?.getD culprit.toName) (decl?.bind declModule) (String.ofList (detail.toList.take 2000))
  for lib in libs do
    let own := modulesOf env trusted lib
    let mods := untrustedMods.filter own.contains
    let declared := names.filter fun n => (declModule n).any own.contains
    let left := (declared.filter skipped.contains).size
    report s!"TSL_AUDIT_SUMMARY {(Json.mkObj [("modules", toJson mods.size), ("declarations", toJson declared.size),
      ("replayed", toJson (declared.size - left)), ("skipped", toJson left), ("replayMs", toJson ms),
      ("moduleNames", toJson (sortNames mods |>.map (·.toString)))]).compress}"
  return if ← stops.get then none else some (trusted, out)

end TslKernelAudit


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
  /-- Does `TsLean` or the generated library declare it? -/
  ours : Name → Bool
  /-- An instance that `TsLean` or the generated library declares as one. -/
  own : Name → Bool

/-- `receiver.field`, which stands for the constant. -/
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

/-- Is the place `inner` the place `pos`, or one in it? -/
partial def within (pos : SubExpr.Pos) (inner : Nat) : Bool :=
  inner == pos || (Nat.blt pos inner && within pos (inner / SubExpr.Pos.maxChildren))

/-- A notation of Lean can take the text of a part into its own: `∃ a b, p`, `[a, b]`. What is in the part is still shown. -/
def absorbed (pos : SubExpr.Pos) : M Bool := return (← read).around.contains pos

partial def headOf (stx : Syntax) : Syntax :=
  if stx.isOfKind ``Parser.Term.app then headOf stx[0]
  else if stx.isOfKind ``Parser.Term.explicit then headOf stx[1]
  else if stx.isOfKind ``Parser.Term.explicitUniv then headOf stx[0]
  else if stx.isOfKind ``Parser.Term.paren then headOf stx[1]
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

/-- `a` and `b` have to be equal: now if Lean finds it, else later. -/
def equal (a b : Expr) : M Unit := do
  unless ← same a b do wait a b

def isDecidable (type : Expr) : MetaM Bool := forallTelescopeReducing type fun _ t => return t.getAppFn.isConstOf ``Decidable

/-- Is the variable `i` of `e` applied, or a field of it read? -/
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

/-- The type `t` is needed now. When it is an unknown, nothing gave it: it is reported, and what the term has is taken. -/
def needed (t : Expr) : M Unit := do
  let t ← instantiateMVars t
  unless t.getAppFn.isMVar do return
  for p in (← get).parts do
    if (← instantiateMVars p.unknown) == t then
      let text ← describe p
      if ← same t p.real then
        modify fun s => { s with names := s.names.push text }
        return

/-- The term at `pos` with an unknown for each part that has no text, and its type. -/
partial def go (e : Expr) (pos : SubExpr.Pos) (nil := false) (expected : Option Expr := none) : M (Expr × Expr) := do
  if (← stxAt pos).any fun stx => stx.isOfKind ``Parser.Term.omission then return ← unseen e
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
  /-- Nothing in the text stands for `e`. -/
  unseen (e : Expr) : M (Expr × Expr) := do
    let type ← inferType e
    return (← unknown (some type) .leftOut e, type)
  /-- `(a b : T)`: the type stands behind the last name. -/
  grouped (d b : Expr) (pos : SubExpr.Pos) : M Bool := do
    let .forallE _ d' b' _ := b | return false
    if d' != d then return false
    return (← stxAt pos.pushBindingDomain).isSome || (← grouped d b' pos.pushBindingBody)
  /-- The type of the values that a function of ours throws is a parameter `ε` of it. The translator leaves it open where the
  function throws none of the program's. -/
  thrown (n : Name) (d f : Expr) : M Bool := do
    let .const c _ := f | return false
    return n == `ε && d.isSort && (← read).ours c
  /-- The text at `pos` has to have the name `n`. -/
  name (n : Name) (e : Expr) (pos : SubExpr.Pos) : M Unit := do
    if (← read).leans n then return
    let some stx ← stxAt pos | note n
    let user := (privateToUserName? n).getD n
    if user != n && (← getEnv).contains user then return ← note n
    match headOf stx with
    | .ident _ _ x _ => if x.eraseMacroScopes != user && x != `_root_ ++ user then note n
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
      if let (``OfNat.ofNat, #[t, .lit n, i]) := (c, args) then
        let n := Expr.lit n
        let t' ← unknown (some (mkSort us[0]!.succ)) (.numeral e) t
        let i' ← unknown (some (mkApp2 (.const ``OfNat us) t' n)) .inst i
        return (mkApp3 f t' n i', t')
      if let some (.ctorInfo ctor) := env.find? c then
        if args.size == ctor.numParams + ctor.numFields && (kind == ``Parser.Term.structInst || kind == ``Parser.Term.anonymousCtor) then
          -- `{ a := x }`, `(a, b)`: neither the structure nor its constructor has a name in the text.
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
    let isMatch := isMatcherCore env (f.constName?.getD .anonymous) && kind == ``Parser.Term.match
    -- `1.5` is `OfScientific.ofScientific 15 true 1` and `'a'` is `Char.ofNat 97`: the text has all of it. A raw number elsewhere is
    -- a part like any other.
    let isLiteral := (f.isConstOf ``OfScientific.ofScientific && kind == scientificLitKind) || (f.isConstOf ``Char.ofNat && kind == charLitKind)
    let isRead := kind == ``Parser.Term.proj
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
      -- `[a, b]` ends without a piece for its end.
      let nil := a.isAppOfArity ``List.nil 1 && (f.isConstOf ``List.cons || f.isConstOf ``List.toArray)
      let shown := nil || (← stxAt (argPos i)).isSome || (bi.isExplicit && (← absorbed (argPos i)))
      let a' ← if ← isProof a then pure a
        else if ← isDecidable (← inferType a) then pure a
        else if info?.any (·.getMotivePos == i) then
          -- The type of what a `match` gives.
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

/-- `u.x` is the constant: no type on the way from that of `u` to the one that the constant belongs to has an `x` of its own. -/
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
  -- The `sizeOf` that Lean makes for a type is one, though its module does not say so.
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

/-- An instance for the class `type`: the one that Lean finds, if any. It looks through reducible names alone, and only its own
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

/-- `e` with everything written out: each argument, the type of each variable and number, no notation. -/
def full (e : Expr) (unprinted : String) : MetaM String :=
  withOptions (fun o => (((((o.setBool `pp.explicit true).setBool `pp.funBinderTypes true).setBool `pp.numericTypes true).setBool
    `pp.structureInstances false).setBool `pp.letVarTypes true).setBool `pp.deepTerms true) do
    TslInspect.shown e unprinted

/-- What the text of `e` does not show. `type`: that of the whole, when the reader has it. -/
def hidden (own leans ours : Name → Bool) (e : Expr) (type : Option Expr := none) : MetaM (Array String) := do
  let e := TslInspect.plain e
  let (text, made) ← withOptions (·.setBool `pp.structureInstances.defaults true) <| PrettyPrinter.delabCore e (delab := PrettyPrinter.Delaborator.delab)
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

/-- What the text of the definition `value` does not show. Its signature `type` has the types of its parameters and its result. -/
partial def hiddenInValue (own leans ours : Name → Bool) (type value : Expr) : MetaM (Array String) := do
  match type, value with
  | .forallE _ d t _, .lam n _ b bi => withLocalDecl n bi d fun x => hiddenInValue own leans ours (t.instantiate1 x) (b.instantiate1 x)
  | _, _ => hidden own leans ours value type

end TslShown


namespace TslAnswers
open Lean Meta

structure World where
  /-- The constants that can give a stop, or hide one. -/
  stopping : NameSet
  /-- Can a value of this type hold a stop? -/
  holds : Expr → Bool
  /-- And can it hold one that is no function's? A record of the program can not: no value of TypeScript is an outcome. -/
  isOutcome : Expr → Bool
  /-- Declared by `TsLean` or the generated library. -/
  ours : Name → Bool
  /-- Declared outside the toolchain. -/
  untrusted : Name → Bool
  /-- `TsLean.JsFault` -/
  fault : Name

/-- With the number of unfoldings that are left. -/
abbrev Walk := StateRefT Nat MetaM

def World.names (w : World) (e : Expr) : Bool := e.getUsedConstants.any w.stopping.contains

/-- Nothing in `e` can stop: no constant, no variable, nothing that a function in it takes. -/
def quiet (w : World) (e : Expr) : MetaM Bool := do
  if w.names e then return false
  for x in (collectFVars {} e).fvarIds do
    if w.holds (← instantiateMVars (← x.getType)) then return false
  return (e.find? fun
    | .lam _ d _ _ | .forallE _ d _ _ => w.holds d
    | _ => false).isNone

/-- The definition at the head of `e`, unfolded; `none` when it is of the toolchain, no definition, or no unfolding is left. -/
def unfolded? (w : World) (e : Expr) : Walk (Option Expr) := do
  let .const c us := e.getAppFn | return none
  let some (.defnInfo d) := (← getEnv).find? c | return none
  if !w.untrusted c || (← get) == 0 then return none
  modify (· - 1)
  return some ((d.value.instantiateLevelParams d.levelParams us).beta e.getAppArgs)

/-- Has a computation of `m` nothing but its value and an error, as in `JsResult` and `EffM`? A state may hold a stop and be written over. -/
partial def onlyAnswers (m : Expr) : MetaM Bool := do
  let .forallE n d _ bi ← whnf (← inferType m) | return false
  withLocalDecl n bi d fun a => answers a (mkApp m a)
where
  answers (a type : Expr) : MetaM Bool := do
    match ← whnf type with
    | .forallE n d b bi => withLocalDecl n bi d fun x => answers a (b.instantiate1 x)
    | .app (.const ``Option _) r =>
      let r ← whnf r
      return r.isAppOfArity ``Except 2 && r.appArg! == a
    | _ => return false

/-- What the toolchain has that hands a stop on: a `do` block of such a monad. -/
def handsOn (c : Name) (args : Array Expr) : MetaM Bool := do
  if ![``Bind.bind, ``Functor.map, ``Seq.seq, ``SeqLeft.seqLeft, ``SeqRight.seqRight].contains c then return false
  let some m := args[0]? | return false
  onlyAnswers m

/-- Which arguments of a function of the type `type` are instances. -/
def instances : Expr → List Bool
  | .forallE _ _ b bi => bi.isInstImplicit :: instances b
  | _ => []

/-- `e` runs functions of the program and never looks at whether one stopped: a stop in it is a stop of `e`. -/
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
    if !given || ci matches .ctorInfo _ || c == ``ExceptT.run || c == ``ExceptT.mk then return true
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

/-- `e` is what a call gives that did not stop: a value, or an error that JavaScript throws. -/
def answered (w : World) (e : Expr) : MetaM Bool := do
  if !(← quiet w e) then return false
  let e ← whnf e
  unless e.isAppOfArity ``Option.some 2 do return false
  let e ← whnf e.appArg!
  if e.isAppOfArity ``Except.ok 3 then return true
  unless e.isAppOfArity ``Except.error 3 do return false
  return (← whnf e.appArg!).isAppOf (w.fault ++ `thrown)

/-- With `claim`: when the model has the proposition `e`, Node has it. Without: when Node has it, the model has it. -/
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
    | ``Not, #[a] => carries w a !claim
    | ``And, #[a, b] | ``Or, #[a, b] => return (← carries w a claim) && (← carries w b claim)
    | ``Iff, #[a, b] => [(a, true), (a, false), (b, true), (b, false)].allM fun (p, side) => carries w p side
    | ``Exists, #[t, .lam n d b bi] =>
      if w.names t || (claim && w.holds t) then return false
      withLocalDecl n bi d fun x => carries w (b.instantiate1 x) claim
    | ``Ne, #[_, a, b] => if claim then return false else equal a b
    | ``Eq, #[_, a, b] => if claim then equal a b else return false
    | _, _ =>
      let some e ← unfolded? w e | return false
      carries w e claim
where
  equal (a b : Expr) : Walk Bool := do
    return ((← answered w b) && (← runs w a)) || ((← answered w a) && (← runs w b))

/-- Does the statement hold in Node wherever the model has it? `false`: it may not, or Lean could not follow it to its end. -/
def holdsInNode (w : World) (statement : Expr) : MetaM Bool :=
  tryCatchRuntimeEx (do return (← (carries w statement true).run 10000).1) fun _ => return false

end TslAnswers

open Lean Meta

namespace TslVerifyIntrospect
open TslKernelAudit (sortNames moduleOf)

/-- What one run is asked (`askedLean`). -/
class Asked where
  proofLib? : Option Name
  corpusPrefix : Name
  corpusNames : Array String
  refused : List String
export Asked (proofLib? corpusPrefix)
variable [Asked]

def libPrefix : Name := `TsLean
def modelError : Name := `TsLean.ModelError
def jsFault : Name := `TsLean.JsFault

/-- Declared in a module of the proof library (private declarations and
declarations outside the library's namespace included); nothing without one. -/
def inProofLib (env : Environment) (n : Name) : Bool :=
  match proofLib?, moduleOf env n with
  | some lib, some m => lib.isPrefixOf m
  | _, _ => false

/-- The theorems for which `inProofLib` holds, but for those that Lean made. An environment has more than 140,000 constants: what costs little is
asked first, and the name of each module is looked at once. -/
def theoremsOfProofLib (env : Environment) : Array Name := Id.run do
  let ours := env.header.moduleNames.map fun m => proofLib?.any (·.isPrefixOf m)
  let mut found := #[]
  for (n, ci) in env.constants.toList do
    let .thmInfo _ := ci | continue
    let some i := env.getModuleIdxFor? n | continue
    if ours[i.toNat]! && !n.isInternalDetail then found := found.push n
  return found

/-- What stands under the binders of a function or of its type. -/
def bodyOf : Expr → Expr
  | .lam _ _ b _ | .forallE _ _ b _ => bodyOf b
  | e => e

/-- Corpus constants reached from `roots` through the proof library's own
declarations: what a statement is about. -/
partial def reach (env : Environment) (roots : Array Name) : Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut corpus : NameSet := {}
  let mut work := roots.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      -- A corpus constant is one the generated library declares: a proof
      -- library's own constant named under the root (`<Root>.M.f.fake`) is
      -- followed like any of its definitions, never taken for `f`.
      if corpusPrefix.isPrefixOf n && !inProofLib env n then
        corpus := corpus.insert n
        continue
      if !inProofLib env n then continue
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
      | some (.inductInfo i) => work := i.ctors ++ i.type.getUsedConstants.toList ++ work
      | some (.ctorInfo c) => work := c.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo o) => work := o.type.getUsedConstants.toList ++ work
      | _ => pure ()
  return sortNames corpus.toList.toArray

/-- The constants that a constant outside the toolchain leads to (a theorem: none, a proof has no part in a meaning). -/
def leadsTo (ci : ConstantInfo) : Array Name :=
  match ci with
  | .defnInfo d => d.value.getUsedConstants ++ d.type.getUsedConstants
  | .inductInfo i => i.ctors.toArray ++ i.type.getUsedConstants
  | .thmInfo _ => #[]
  | _ => ci.type.getUsedConstants

def isOpaque (ci : ConstantInfo) : Bool :=
  match ci with
  | .opaqueInfo _ | .axiomInfo _ => true
  | _ => false

/-- What the walk over a statement needs of the environment. -/
structure Opaques where
  /-- Declared outside the toolchain. -/
  untrusted : Name → Bool
  /-- The constants outside the toolchain that reach an opaque constant there, or are one. -/
  reaching : NameSet
  /-- The variables that an `∃` binds over a claim that reaches an opaque constant, with the constants of that claim:
  such a variable can be a name for what the opaque constant answers (`∃ r, safe n = r ∧ (r = pure true → …)`). -/
  named : Std.HashMap FVarId (Array Name) := {}
  /-- The theorem whose statement is read. -/
  theorem_ : Name := .anonymous

def opaquesIn (env : Environment) (untrusted : Name → Bool) : Opaques := Id.run do
  let mut usedBy : Std.HashMap Name (List Name) := {}
  let mut work : List Name := []
  for (n, ci) in env.constants.toList do
    if !untrusted n then continue
    if isOpaque ci then work := n :: work
    for m in leadsTo ci do
      if untrusted m then usedBy := usedBy.insert m (n :: usedBy.getD m [])
  let mut reaching : NameSet := {}
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if reaching.contains n then continue
      reaching := reaching.insert n
      work := usedBy.getD n [] ++ work
  return { untrusted, reaching }

/-- What `e` leads to: its constants, and those that its variables can stand for. -/
def Opaques.roots (o : Opaques) (e : Expr) : Array Name :=
  (collectFVars {} e).fvarIds.foldl (fun acc x => acc ++ o.named.getD x #[]) e.getUsedConstants

def Opaques.hits (o : Opaques) (e : Expr) : Bool := (o.roots e).any o.reaching.contains

/-- Every opaque constant that `roots` reach, through any constant outside the toolchain. -/
partial def opaquesOf (env : Environment) (o : Opaques) (roots : Array Name) : Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut found : NameSet := {}
  let mut work := roots.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n || !o.reaching.contains n then continue
      seen := seen.insert n
      let some ci := env.find? n | continue
      if isOpaque ci then found := found.insert n
      work := (leadsTo ci).toList ++ work
  return sortNames found.toList.toArray

/-- `text` on one line, as the id of an entry has it (`oneLine`, `theorem-words.ts`). -/
def onOneLine (text : String) : String :=
  String.intercalate " " ((text.splitOn "\n").map fun line => String.ofList (line.toList.dropWhile (· == ' ')))

/-- A hypothesis of a statement, or an assumption that it holds elsewhere. `inside`: the constant that is not
followed, so the assumption MAY be in it. -/
structure Assumed where
  binder : String
  constant : Option Name
  externals : Array Name
  type : String
  inside : Option Name := none
  proposition : Array Expr
  deriving BEq

/-- The proposition `t` whatever its variables are called and wherever they are bound: `t` itself, then the type of each variable,
all with the variables as numbers, in the order in which they come up. Two hypotheses are the same exactly when these are. The
printed text cannot tell: Lean leaves out implicit arguments and what is too deep. -/
def proposition (t : Expr) : MetaM (Array Expr) := do
  let mut state := collectFVars {} t
  let mut types := #[t]
  let mut i := 0
  while i < state.fvarIds.size do
    let type ← instantiateMVars (← state.fvarIds[i]!.getType)
    types := types.push type
    state := collectFVars state type
    i := i + 1
  return types.map (·.abstract (state.fvarIds.map .fvar))

def assumed (o : Opaques) (binder : Name) (t : Expr) (inside : Option Name := none) : MetaM Assumed := do
  let env ← getEnv
  let constant := t.getAppFn.constName?.filter (inProofLib env)
  let type ← TslInspect.shown t s!"a part of the statement of {o.theorem_} that Lean cannot print"
  return { binder := binder.eraseMacroScopes.toString, constant, externals := opaquesOf env o (o.roots t), type, inside, proposition := ← proposition t }

/-! What a statement assumes of an opaque constant below its own binders (T-P6-454). `claimed` walks what the
statement proves, `value` a value in it. An opaque constant is only mentioned there as long as every step is one of
those below. At any other step it counts as assumed: an entry too many is allowed, a missing one is not. -/

/-- The assumptions found, and the number of unfoldings left. -/
abbrev Walk := StateRefT (Array Assumed × Nat) MetaM

def assume (o : Opaques) (binder : Name) (t : Expr) (inside : Option Name := none) : Walk Unit := do
  let a ← assumed o binder t inside
  modify fun (found, left) => (if found.contains a then found else found.push a, left)

/-- The definition `c` outside the toolchain, unfolded in `e`; `none` when it is no definition, or no unfolding is left. -/
def unfolded? (o : Opaques) (c : Name) (e : Expr) : Walk (Option Expr) := do
  let some (.defnInfo d) := (← getEnv).find? c | return none
  if !o.untrusted c || (← get).2 == 0 then return none
  modify fun (found, left) => (found, left - 1)
  return some ((d.value.instantiateLevelParams d.levelParams e.getAppFn.constLevels!).beta e.getAppArgs)

/-- An input, a hypothesis or a bound variable: whatever its type reaches is assumed. -/
def bound (o : Opaques) (n : Name) (t : Expr) : Walk Unit := do
  if o.hits t then assume o n t

partial def value (o : Opaques) (e : Expr) : Walk Unit := do
  let e := e.consumeMData.headBeta
  if !o.hits e then return
  -- A proposition or a predicate inside a value: `if Total then …`.
  if ← isPropFormerType (← inferType e) then return ← assume o `_ e
  match e with
  | .lam n d b bi =>
    bound o n d
    withLocalDecl n bi d fun x => value o (b.instantiate1 x)
  | .letE _ _ v b _ => value o (b.instantiate1 v)
  | .proj _ _ s => value o s
  | _ =>
    let f := e.getAppFn
    if let some c := f.constName? then
      if o.untrusted c then
        match (← getEnv).find? c with
        | some (.defnInfo _) =>
          -- A definition of the generated library or of `TsLean` is a program; one of the proof library may hold a proposition.
          if inProofLib (← getEnv) c then
            match ← unfolded? o c e with
            | some v => return ← value o v
            | none => return ← assume o `_ e c
        | some (.opaqueInfo _) => pure ()
        | _ => if o.reaching.contains c then return ← assume o `_ e c
      -- What the type of a structure holds is assumed where its value comes from, not at each field read of it.
      if let some (_, params, _) := TslInspect.projection? (← getEnv) c then return ← (e.getAppArgs.drop params).forM (value o)
    else if !f.isFVar then
      if e.isApp then value o f else return ← assume o `_ e
    for a in e.getAppArgs do
      -- What decides a proposition says nothing that the proposition, an argument too, does not.
      if o.hits a && !(← inferType a).getAppFn.isConstOf ``Decidable then value o a

/-- The relations between two values, with the number of their arguments: to claim one of a value assumes nothing of it. -/
def relations : List (Name × Nat) :=
  [(``Eq, 3), (``Ne, 3), (``LE.le, 4), (``LT.lt, 4), (``GE.ge, 4), (``GT.gt, 4)]

/-- `from?`: the definition whose unfolding `e` is, which is what a reader finds in the source. -/
partial def claimed (o : Opaques) (e : Expr) (from? : Option (Name × Expr) := none) : Walk Unit := do
  let e := e.consumeMData.headBeta
  if !o.hits e then return
  let other (c : Option Name) : Walk Unit := match from? with
    | some (d, whole) => assume o `_ whole d
    | none => assume o `_ e c
  match e with
  | .forallE n d b bi =>
    bound o n d
    withLocalDecl n bi d fun x => claimed o (b.instantiate1 x)
  | .letE _ _ v b _ => claimed o (b.instantiate1 v) from?
  | _ =>
    let some c := e.getAppFn.constName? | other none
    match c, e.getAppArgs with
    | ``And, #[a, b] => claimed o a; claimed o b
    -- One side of `∨` is claimed only where the other fails: `¬ Total ∨ claim`.
    | ``Or, #[a, b] => bound o `_ a; bound o `_ b
    | ``Exists, #[t, .lam n d b bi] =>
      bound o n t
      withLocalDecl n bi d fun x => do
        let body := b.instantiate1 x
        let o := if o.hits body then { o with named := o.named.insert x.fvarId! (o.roots body) } else o
        claimed o body
    | _, args =>
      if !o.untrusted c then
        let env ← getEnv
        -- An order of the proof library is a definition of its own.
        let own := args[1:args.size - 2].any fun a => a.getUsedConstants.any (inProofLib env)
        if relations.contains (c, args.size) && !own then
          value o args[args.size - 2]!
          value o args[args.size - 1]!
        else other c
      else if let some (.opaqueInfo _) := (← getEnv).find? c then args.forM (value o)
      else match ← unfolded? o c e with
        -- An auxiliary definition (`f.match_1`) is not in the source.
        | some v => claimed o v (if from?.isSome && c.isInternalDetail then from? else some (c, e))
        -- An inductive predicate or a structure: a constructor may hold the assumption.
        | none => other c

/-- The assumptions on opaque constants that `body`, the statement below its binders, holds. A walk that fails has not
seen everything, so the whole of `body` counts. -/
def assumptions (o : Opaques) (body : Expr) : MetaM (Array Assumed) := do
  if !o.hits body then return #[]
  tryCatchRuntimeEx (do return (← (claimed o body).run (#[], 10000)).2.1)
    fun _ => return #[← assumed o `_ body (some (body.getAppFn.constName?.getD `statement))]

/-- A match auxiliary Lean shares between declarations: a matcher
(`<decl>.match_N`) or the sparse `casesOn` a matcher's body uses
(`<decl>._sparseCasesOn_N`). Lean caches both by shape and reuses them, so
the declaration whose name they carry (the first that needed one) is not a
dependency of another that reuses it (T-P2-157). `closure` follows them and
does not record them: a matcher's motive and alternatives are arguments at the
use site, so the caller's own value still names every corpus constant they
use, and what the auxiliary's body reaches (the matched type's `casesOn`)
is still recorded. -/
def sharedAux (env : Environment) (n : Name) : Bool :=
  isMatcherCore env n || isSparseCasesOn env n

/-- The dependency closure of a corpus declaration through the corpus and the
library: corpus declarations reached (a `sharedAux` is followed, not
listed), and the opaque constants reached. -/
partial def closure (env : Environment) (root : Name) : Array Name × Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut deps : NameSet := {}
  let mut opaques : NameSet := {}
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      -- By module: a private definition is named `_private.…`.
      let some m := moduleOf env n | continue
      if !(corpusPrefix.isPrefixOf m || libPrefix.isPrefixOf m) then continue
      if corpusPrefix.isPrefixOf m && n != root && !sharedAux env n then deps := deps.insert n
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo _) => opaques := opaques.insert n
      | some (.axiomInfo _) => opaques := opaques.insert n
      | some (.inductInfo i) => work := i.ctors ++ work
      | some (.ctorInfo c) => work := c.type.getUsedConstants.toList ++ work
      | _ => pure ()
  return (sortNames deps.toList.toArray, sortNames opaques.toList.toArray)

/-- Declared in a module of the generated library or of `TsLean`: found by
MODULE, not by name, because a private definition is named `_private.…`
(`Math.floor` stops in one). -/
def inGenerated (env : Environment) (n : Name) : Bool :=
  (moduleOf env n).any corpusPrefix.isPrefixOf

def inLibraries (env : Environment) (n : Name) : Bool :=
  (moduleOf env n).any fun m => corpusPrefix.isPrefixOf m || libPrefix.isPrefixOf m

/-- Can a value of the type `e` stop the model when it is used: is there a
fault in it? There is one in `JsResult`, the type of what a function of the program gives.
The definitions and the fields of the types it names are followed. A function
with any other result is total in Lean (the offsets of a time zone). `none`: a
type on the way has no definition. `follow`: the libraries whose definitions are followed. `sought`: what is looked for in it. -/
partial def canHoldStop (env : Environment) (e : Expr) (follow : Name → Bool := inLibraries env) (sought : Name := jsFault) : Option Bool := Id.run do
  let mut seen : NameSet := {}
  let mut followed := true
  let mut work := e.getUsedConstants.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if n == sought then return some true
      if !follow n then continue
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ work
      | some (.inductInfo i) =>
        for c in i.ctors do
          if let some ci := env.find? c then work := ci.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo o) => if givesType o.type then followed := false
      | some (.axiomInfo a) => if givesType a.type then followed := false
      | _ => pure ()
  return if followed then some false else none
where
  givesType : Expr → Bool
    | .forallE _ _ b _ => givesType b
    | t => t.isSort

/-- The types of which the model has a value of its own for every one that Node tells apart (`MERGED_VALUES` names none of them), where
their arguments are such types. -/
def toldApart : NameSet := .ofList [``Bool, ``Nat, ``Int, ``String, ``Char, ``UInt8, ``UInt16, ``UInt32, ``UInt64, ``USize, ``Unit, ``PUnit, ``Empty, ``Option, ``Except, jsFault, modelError,
  libPrefix ++ `JsNum, libPrefix ++ `JsString, libPrefix ++ `JsVoid, libPrefix ++ `JsKey, libPrefix ++ `JsStrNum, libPrefix ++ `JsTypeof, libPrefix ++ `Nilable]

/-- Can the type `t` hold two values that Node tells apart and the model does not: an object, a list, a function, an `unknown`? A type
that is not known here counts. A function that throws nothing is written for every type of error: that one holds nothing. -/
partial def canHoldMerged (env : Environment) (t : Expr) : Bool := Id.run do
  let mut seen : NameSet := {}
  -- With each expression, whether it stands in the statement: a variable in a definition is one of its parameters, which is looked at where it is given.
  let mut work := [(t, true)]
  repeat
    match work with
    | [] => break
    | (e, stated) :: rest =>
      work := rest
      match e with
      | .bvar _ => if stated then return true
      | .fvar _ | .mvar _ | .forallE .. | .proj .. => return true
      | .sort _ | .lit _ => pure ()
      | .mdata _ b => work := (b, stated) :: work
      | .lam _ _ b _ | .letE _ _ _ b _ => work := (b, stated) :: work
      | .app f a =>
        let noError := (f.isConstOf jsFault || f.isConstOf (libPrefix ++ `JsResult)) && a.isBVar
        work := if noError then (f, stated) :: work else (f, stated) :: (a, stated) :: work
      | .const c _ =>
        if seen.contains c || toldApart.contains c then continue
        seen := seen.insert c
        match env.find? c with
        | some (.defnInfo d) => work := (d.value, false) :: work
        -- Without a field it is a choice between texts.
        | some (.inductInfo i) => if i.ctors.any fun k => match env.find? k with | some (.ctorInfo k) => k.numFields > 0 | _ => true then return true
        | _ => return true
  return false

/-- The type of what an equality says of `side`: of `pure v` that of `v`, since a result that equals it is no error. -/
partial def saidOf (type side : Expr) : Expr :=
  match side.consumeMData.getAppFn.constName?, side.consumeMData.getAppArgs with
  | some ``Pure.pure, #[_, _, t, v] | some ``Except.ok, #[_, t, v] | some ``Except.error, #[t, _, v] | some ``Option.some, #[t, v] => saidOf t v
  | some ``Option.none, _ => .const ``Unit []
  | _, _ => type

/-- The two sides of an equality, each with its type. Of one that is not given both, only the type (`Eq xs`, handed on); `none` where that is missing too. -/
def equalitySides (fn : Name) (args : Array Expr) : Option (List (Expr × Expr)) :=
  let sides (first : Nat) (second : Nat) (t u : Expr) := match args[first]?, args[second]? with
    | some a, some b => [(t, a), (u, b)]
    | _, _ => [(t, t)]
  match fn, args[0]? with
  | ``Eq, some t | ``Ne, some t => some (sides 1 2 t t)
  | ``BEq.beq, some t | ``bne, some t => some (sides 2 3 t t)
  | ``HEq, some t => some (sides 1 3 t (args[2]?.getD t))
  | _, _ => none

/-- Relations and questions of Lean with a type among their arguments that compare no two values of it. -/
def comparesNothing : NameSet := .ofList [``Exists, ``Nonempty, ``Inhabited, ``Acc, ``WellFounded, ``List.Pairwise, ``List.all, ``List.any, ``List.isEmpty,
  ``Array.all, ``Array.any, ``Array.isEmpty, ``Option.all, ``Option.any, ``Option.isSome, ``Option.isNone, ``Except.isOk, ``Except.toBool]

/-- The types whose values `fn args`, which is no equality itself, may compare: those that a relation or a question of Lean or of another library is about
(`xs ∈ [ys]`, `l.Nodup`), and those of which it is given a way to compare (`[BEq α]`). Which values it compares nobody reads, so a type that is there
counts; of a membership only that of the element, since the list is no side of it. -/
def typesCompared (env : Environment) (fn : Name) (args : Array Expr) : List Expr := Id.run do
  let some ci := env.find? fn | return []
  if comparesNothing.contains fn || inProofLib env fn || inLibraries env fn then return []
  let asks := (bodyOf ci.type).isProp || (bodyOf ci.type).isConstOf ``Bool
  let mut out := []
  let mut type := ci.type
  for (a, i) in args.zipIdx do
    let .forallE _ t b _ := type.consumeMData | break
    let t := (if t.isOutParam then t.appArg! else t).instantiateRev (args.extract 0 i)
    if asks && t.isSort && !t.isProp && (fn != ``Membership.mem || i == 0) then out := a :: out
    if let .app (.const c _) of := t then
      if c == ``BEq || c == ``DecidableEq || c == ``Ord then out := of :: out
    type := b
  return out

/-- Does the statement hold an equality of two values that Node may tell apart although the model does not: `=`, `≠`, `==`, `!=` or `HEq`, or a
relation or a function of Lean that compares such values (`typesCompared`)?
The definitions of the proof library that it uses are read too, and those of Lean are not. -/
partial def equatesMerged (env : Environment) (statement : Expr) : Bool := Id.run do
  let mut seen : NameSet := {}
  let mut met : Std.HashSet Expr := {}
  let mut work := [statement]
  repeat
    match work with
    | [] => break
    | e :: rest =>
      work := rest
      if met.contains e then continue
      met := met.insert e
      match e with
      | .app .. =>
        -- As a whole: a part of it would be an equality that is not given both sides.
        if let some fn := e.getAppFn.constName? then
          if let some sides := equalitySides fn e.getAppArgs then
            if sides.all fun (t, a) => canHoldMerged env (saidOf t a) then return true
          else if (typesCompared env fn e.getAppArgs).any (canHoldMerged env) then return true
        work := e.getAppFn :: e.getAppArgs.toList ++ work
      | .lam _ t b _ | .forallE _ t b _ => work := t :: b :: work
      | .letE _ t v b _ => work := t :: v :: b :: work
      | .mdata _ b | .proj _ _ b => work := b :: work
      | .const c _ =>
        if seen.contains c || !inProofLib env c then continue
        seen := seen.insert c
        match env.find? c with
        | some (.defnInfo d) => work := d.value :: work
        | some (.inductInfo i) => work := i.ctors.filterMap (fun k => (env.find? k).map (·.type)) ++ work
        | _ => pure ()
      | _ => pure ()
  return false

/-- Does whoever has a value of the type `type` supply something later that can
stop: an argument of a function in it, the services of an `EffM` (a function of
them)? Every type in it is unfolded with its arguments, down to the fields.
`none`: it could not be followed to its end. -/
partial def takesLater (env : Environment) (type : Expr) : Option Bool := Id.run do
  let mut seen : Std.HashSet Expr := {}
  let mut followed := true
  let mut left := 5000
  let mut work := [type]
  repeat
    match work with
    | [] => break
    | t :: rest =>
      work := rest
      let e := t.consumeMData.headBeta
      if seen.contains e then continue
      seen := seen.insert e
      if left == 0 then return none
      left := left - 1
      match e with
      | .sort _ | .lit _ | .bvar _ | .fvar _ => pure ()
      | .lam _ _ b _ => work := b :: work
      | .letE _ _ v b _ => work := b.instantiate1 v :: work
      | .forallE _ d b _ =>
        match canHoldStop env d with
        | some true => return some true
        | some false => work := b :: work
        | none =>
          followed := false
          work := b :: work
      | _ =>
        let args := e.getAppArgs
        let some c := e.getAppFn.constName? | followed := false
        match env.find? c with
        | some (.defnInfo d) => work := (d.value.instantiateLevelParams d.levelParams e.getAppFn.constLevels!).beta args :: work
        | some (.inductInfo i) =>
          work := args.toList ++ work
          if inLibraries env c then
            for k in i.ctors do
              let some ci := env.find? k | continue
              let mut t := ci.type.instantiateLevelParams ci.levelParams e.getAppFn.constLevels!
              for a in args[:i.numParams] do t := t.bindingBody!.instantiate1 a
              while t.isForall do
                work := t.bindingDomain! :: work
                t := t.bindingBody!
        | some (.ctorInfo _) => work := args.toList ++ work
        | _ => followed := false
  return if followed then some false else none

/-- The reasons `root` can give: the constructors of `ModelError` in the
values it reaches (what takes a value apart, a matcher or a `casesOn`, has
none: its alternatives are in the value that uses it), and `outside` for an opaque constant that can hide one
(any of the generated library; one of `TsLean` whose type can hold a stop). -/
partial def reasons (env : Environment) (root : Name) : NameSet := Id.run do
  let mut seen : NameSet := {}
  let mut found : NameSet := {}
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if !inLibraries env n then continue
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ work
      | some (.ctorInfo c) => if c.induct == modelError then found := found.insert (.mkSimple c.name.getString!)
      | some (.opaqueInfo o) => if inGenerated env n || canHoldStop env (resultOf o.type) != some false then found := found.insert `outside
      | some (.axiomInfo a) => if inGenerated env n || canHoldStop env (resultOf a.type) != some false then found := found.insert `outside
      | _ => pure ()
  return found
where
  resultOf : Expr → Expr
    | .forallE _ _ b _ => resultOf b
    | t => t

/-- The constants outside the toolchain that can give a stop or hide one: what `reasons` looks for, through the definitions of a proof
library too. An inductive type of such a library may hold a claim; one of ours is only the type of a value. A function of ours
that names `JsFault.model` hands a stop on (`tryCatch`); in a proof library, or in a statement, it is a stop. -/
def stopping (env : Environment) (untrusted : Name → Bool) : NameSet := Id.run do
  let stop := jsFault ++ `model
  let mut usedBy : Std.HashMap Name (List Name) := {}
  let mut work : List Name := [stop]
  for (n, ci) in env.constants.toList do
    if !untrusted n then continue
    let ours := inLibraries env n
    let uses := match ci with
      | .defnInfo d => d.value.getUsedConstants
      | .inductInfo i => if ours then #[] else i.ctors.toArray.flatMap fun c => match env.find? c with
        | some k => k.type.getUsedConstants
        | none => #[]
      | _ => #[]
    for m in uses do
      if !(ours && m == stop) then usedBy := usedBy.insert m (n :: usedBy.getD m [])
    let seed := match ci with
      | .ctorInfo c => c.induct == modelError
      | .opaqueInfo o => inGenerated env n || canHoldStop env o.type untrusted != some false
      | .axiomInfo a => inGenerated env n || canHoldStop env a.type untrusted != some false
      | _ => false
    if seed then work := n :: work
  let mut found : NameSet := {}
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if found.contains n then continue
      found := found.insert n
      work := usedBy.getD n [] ++ work
  return found

/-- The constants the definition of `root` uses, of the two libraries. A definition that Lean made for a declaration (`<decl>.mutual`) is
followed; another declaration is an operation, a call of it. -/
partial def operations (env : Environment) (isDecl : Name → Bool) (root : Name) : Array Name := Id.run do
  let rec helper (n : Name) : Bool := match n with
    | .str p _ | .num p _ => isDecl p || helper p
    | .anonymous => false
  let mut seen : NameSet := {}
  let mut out : Array Name := #[]
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      let some (.defnInfo d) := env.find? n | continue
      for u in d.value.getUsedConstants do
        if seen.contains u || u == root then continue
        seen := seen.insert u
        if !inLibraries env u then continue
        if inGenerated env u && !isDecl u && helper u then
          work := u :: work
          continue
        out := out.push u
  return sortNames out

/-- What a declaration of the type `type` is given that can stop: its parameters,
by name and by their place among those of the source (a time zone or another
instance is none of them), and whether its result takes more later. `none` for
the second: a type could not be followed to its end. -/
def givenTo (env : Environment) (type : Expr) : Array (Name × Nat) × Option Bool := Id.run do
  let mut t := type
  let mut at_ := 0
  let mut out := #[]
  let mut followed := true
  while t.isForall do
    if t.bindingInfo!.isExplicit then at_ := at_ + 1
    match canHoldStop env t.bindingDomain! with
    | some true => out := out.push (t.bindingName!, at_)
    | some false => pure ()
    | none => followed := false
    t := t.bindingBody!
  return (out, if followed then takesLater env t else none)

/-- What a statement, or a definition that it leads to (`within`), uses and its text does not show. -/
structure Hidden where
  what : String
  within : Option Name

/-- The constants in `e` that `foreign` asks for. A proof in it has no part in what it means. -/
partial def constantsIn (foreign : Name → Bool) (e : Expr) : StateRefT NameSet MetaM Unit := do
  match e with
  | .const n _ => if foreign n then modify (·.insert n)
  | .mdata _ e | .proj _ _ e => constantsIn foreign e
  | .forallE n d b bi | .lam n d b bi =>
    constantsIn foreign d
    withLocalDecl n bi d fun x => constantsIn foreign (b.instantiate1 x)
  | .letE n t v b _ =>
    constantsIn foreign t
    constantsIn foreign v
    withLetDecl n t v fun x => constantsIn foreign (b.instantiate1 x)
  | .app .. =>
    if ← isProof e then return
    constantsIn foreign e.getAppFn
    for a in e.getAppArgs do
      if !(← isProof a) && !(← TslShown.isDecidable (← inferType a)) then constantsIn foreign a
  | _ => pure ()

/-- `act` with as much work as Lean gives to one command. -/
def limited (act : CoreM α) : CoreM α :=
  withCurrHeartbeats <| withReader (fun ctx => { ctx with maxHeartbeats := Core.getMaxHeartbeats ctx.options }) act

/-- The definition `d` that Lean made `n`, `d._f`, for: `d` gives it to `I.brecOn`, the recursion of a type `I`. -/
def halfOf (env : Environment) (n : Name) : Option Name := do
  let .str d "_f" := n | none
  let some (.defnInfo whole) := env.find? d | none
  let used := whole.value.find? fun e => match e.getAppFn with
    | .const (.str i "brecOn") _ => (env.find? i matches some (.inductInfo _)) && e.getAppArgs.any (·.getAppFn.isConstOf n)
    | _ => false
  guard used.isSome
  return d

/-- What `e` uses and its text does not show, there and in each definition of a library that it leads to (`seen` keeps those).
`ours`: the instances that `TsLean` and the generated library declare. -/
def hiddenOf (untrusted : Name → Bool) (ours : NameSet) (seen : IO.Ref (NameMap (Array Name × Array String))) (e : Expr) : CoreM (Array Hidden) := do
  let env ← getEnv
  let foreign (n : Name) : Bool := untrusted n && !inLibraries env n
  -- One too deep for Lean says so, and its constants are followed all the same.
  let read (e : Expr) (value : Option Expr := none) : CoreM (Array Name × Array String) := limited <| tryCatchRuntimeEx
    (MetaM.run' do
      let (_, constants) ← (constantsIn foreign (value.getD e)).run {}
      return (sortNames constants.toList.toArray, ← match value with
        | none => TslShown.hidden ours.contains (!untrusted ·) (inLibraries env) e
        | some value => TslShown.hiddenInValue ours.contains (!untrusted ·) (inLibraries env) e value))
    fun _ => return (sortNames ((value.getD e).getUsedConstants.filter foreign), #["something in a term that is too deep for Lean to follow"])
  let (parts, own) ← read e
  let mut found := own.map (Hidden.mk · none)
  let mut done : NameSet := {}
  let mut work := parts.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if done.contains n then continue
      done := done.insert n
      let (more, terms) ← match (← seen.get).find? n with
        | some r => pure r
        | none => do
          let some ci := env.find? n | continue
          let types := match ci with
            | .inductInfo i => #[i.type] ++ i.ctors.toArray.filterMap fun c => (env.find? c).map ConstantInfo.type
            | .thmInfo _ => #[]
            | _ => #[ci.type]
          -- Lean splits a definition `d` by recursion in two; what `d` does with the half `d._f` fixes the type of that.
          let whole := halfOf env n
          let mut texts := if whole.isSome then #[] else types.map (·, none)
          if let .defnInfo d := ci then
            -- What Lean makes of a `match` and does as its own one does (`readable`) is shown where it stands.
            if (TslInspect.projection? env n).isNone && !isMatcherCore env n then texts := texts.push (d.type, some d.value)
          let mut r : Array Name × Array String := (#[], #[])
          for (type, value) in texts do
            let (ps, ts) ← read type value
            r := (r.1 ++ ps ++ whole.toArray, r.2 ++ ts.filter (!r.2.contains ·))
          seen.modify (·.insert n r)
          pure r
      work := more.toList ++ work
      found := found ++ terms.map (Hidden.mk · (some ((halfOf env n).getD n)))
  return found

def strs (xs : Array Name) : Json := Json.arr (xs.map (Json.str ·.toString))

/-- The axioms that the constant `n` reaches. A compiled module carries a list of them for each of its constants, which
`collectAxioms` takes over: only the toolchain's constants are asked that way, any other is followed. -/
def axiomsOf (out : TslKernelAudit.Outside) (n : Name) : CoreM (Array Name) := do
  let mut seen : NameSet := {}
  let mut found : NameSet := {}
  let mut work := [n]
  repeat
    match work with
    | [] => break
    | c :: rest =>
      work := rest
      if seen.contains c then continue
      seen := seen.insert c
      match out.consts[c]? with
      | none => for a in ← collectAxioms c do found := found.insert a
      | some ci =>
        if let .axiomInfo _ := ci then found := found.insert c
        for copy in out.copies.getD c #[] do work := copy.getUsedConstantsAsSet.toList ++ work
        work := ci.getUsedConstantsAsSet.toList ++ work
        if let .inductInfo i := ci then work := i.ctors ++ work
  return found.toList.toArray

/-- `accepted`: the result of a clean audit of this `env`, in which the kernel
accepted every constant outside the toolchain (`TslKernelAudit.audit`). What the
theorems depend on is taken from the same constants, so it is not replayed again. -/
def run (env : Environment) (accepted : Option (NameSet × TslKernelAudit.Outside)) (report : String → IO Unit) : CoreM Unit := do
  let here ← getEnv
  -- What the modules of ours say of an instance is taken; `readable` leaves out what any library says.
  let mut ours : NameSet := {}
  for (m, i) in env.header.moduleNames.zipIdx do
    if corpusPrefix.isPrefixOf m || libPrefix.isPrefixOf m then
      for entry in instanceExtension.ext.getModuleEntries env i do
        let e := match entry with | .global e | .scoped _ e => e
        if let some n := e.globalName? then ours := ours.insert n
      -- The `sizeOf` that Lean makes for each type.
      for n in env.header.moduleData[i]!.constNames do
        if n matches .str _ "_sizeOf_inst" then ours := ours.insert n
  let env ← TslInspect.readable here env
  setEnv env
  -- Names are printed in full: nothing is open where a statement is read. Lean's limit on the work of one command would be one
  -- for all statements together: each has its own (`limited`).
  withReader (fun ctx => { ctx with openDecls := [], currNamespace := .anonymous, maxHeartbeats := 0 }) do
  -- Constants outside the toolchain as their own modules declare them (a
  -- re-declaration of a toolchain constant, and a constant under the replay's
  -- reserved copy prefix, are refused below: kernel-audit.ts).
  let (trusted, out) ← match accepted with
    | some whole => pure whole
    | none =>
      let trusted ← TslKernelAudit.toolchainModules env
      let out := TslKernelAudit.outsideDecls env trusted
      -- No audit has compared the names of these libraries with each other.
      TslKernelAudit.lookalikes here env out report
      pure (trusted, out)
  let corpusNames := Asked.corpusNames
  let declared : NameSet := corpusNames.foldl (fun s n => s.insert n.toName) {}
  -- The audit does not know what was refused.
  TslKernelAudit.lookalikesOfRefused out declared.contains Asked.refused report
  let untrusted (n : Name) : Bool := out.contains n
  let o := opaquesIn env untrusted
  let mut names : Array Name := #[]
  for n in theoremsOfProofLib env do
    if (← findDeclarationRanges? n).isSome then names := names.push n
  names := sortNames names
  -- Kernel replay of the theorems and of everything they depend on outside
  -- the toolchain, into an environment holding only the toolchain (the one
  -- implementation shared with check-lean-axioms: kernel-audit.ts).
  let consts := TslKernelAudit.closureOutside out names.toList
  let shadowed ← if accepted.isSome then pure #[] else TslKernelAudit.shadowedModules env trusted
  let err? ← if accepted.isSome then pure none
    else if !shadowed.isEmpty then
      pure (some s!"modules outside the toolchain carry toolchain module names: {shadowed}")
    else if !out.redeclared.isEmpty || !out.reserved.isEmpty then
      pure (some (String.intercalate "; " (out.redeclared.toList.map TslKernelAudit.redeclaredMessage ++
        out.reserved.toList.map TslKernelAudit.reservedMessage)))
    else TslKernelAudit.replay trusted consts
  let kernel := match err? with
    | none => Json.mkObj [("ok", Json.bool true), ("checked", toJson consts.size), ("error", Json.null)]
    | some err => Json.mkObj [("ok", Json.bool false), ("checked", toJson consts.size), ("error", Json.str (String.ofList (err.toList.take 2000)))]
  report s!"TSL_KERNEL {kernel.compress}"
  let beside : Name → Bool := fun n => untrusted n && !(inLibraries env n && match env.find? n with | some (.inductInfo _) => true | _ => false)
  let world : TslAnswers.World := { stopping := stopping env untrusted, holds := (canHoldStop env · untrusted != some false), isOutcome := (canHoldStop env · beside != some false), ours := inLibraries env, untrusted, fault := jsFault }
  let shownIn ← IO.mkRef ({} : NameMap (Array Name × Array String))
  let mut hypDefs : NameSet := {}
  -- By the name an assumption has in the register (its definition, else its text): the propositions that have it, each with the
  -- first theorem that assumes it.
  let mut named : Std.HashMap (String × Bool) (Array (Array Expr × Name)) := {}
  for n in names do
    let some ci := env.find? n | continue
    let some ranges ← findDeclarationRanges? n | continue
    let axioms ← axiomsOf out n
    let mod := (moduleOf env n).map (·.toString) |>.getD ""
    let o := { o with theorem_ := n }
    let (hyps, given) ← MetaM.run' <| forallTelescope ci.type fun xs body => do
      let mut acc : Array Assumed := #[]
      for x in xs do
        let t ← inferType x
        if (← isProp t) || o.hits t then acc := acc.push (← assumed o (← x.fvarId!.getUserName) t)
      let given ← xs.mapM fun x => do
        let t ← inferType x
        return Json.mkObj [("binder", Json.str (← x.fvarId!.getUserName).eraseMacroScopes.toString),
          ("type", Json.str (← TslInspect.shown t s!"a part of the statement of {n} that Lean cannot print")), ("premise", Json.bool (← isProp t))]
      return (acc ++ (← assumptions o body), given)
    for h in hyps do
      if let (false, some c) := (h.externals.isEmpty, h.constant) then hypDefs := hypDefs.insert c
    let mut alike : Array (List (String × Json)) := #[]
    for h in hyps do
      if h.externals.isEmpty then
        alike := alike.push []
        continue
      let key := ((h.constant.map toString).getD (onOneLine h.type), h.inside.isSome)
      let there := named.getD key #[]
      let at_ := (there.findIdx? (·.1 == h.proposition)).getD there.size
      if at_ == there.size then named := named.insert key (there.push (h.proposition, n))
      let first := (there[at_]?.map (·.2)).getD n
      alike := alike.push (if at_ == 0 then [] else [("alike", Json.mkObj [("number", toJson (at_ + 1)), ("theorem", Json.str first.toString)])])
    let stmt := ← MetaM.run' <| TslInspect.shown ci.type s!"the statement of {n}, which Lean cannot print"
    let inNode ← limited (MetaM.run' (TslAnswers.holdsInNode world ci.type))
    let hides ← hiddenOf untrusted ours shownIn ci.type
    let whole ← if hides.isEmpty then pure Json.null
      else Json.str <$> limited (MetaM.run' <| TslShown.full ci.type s!"the statement of {n}, which Lean cannot print in full")
    let j := Json.mkObj <| [
      ("name", Json.str n.toString), ("module", Json.str mod), ("line", toJson ranges.range.pos.line),
      ("axioms", Json.arr (((axioms.map toString).qsort (· < ·)).map Json.str)),
      ("hypotheses", Json.arr ((hyps.zip alike).map fun (h, other) => Json.mkObj ([
        ("binder", Json.str h.binder),
        ("kind", Json.str (if h.externals.isEmpty then "premise" else "external")),
        ("constant", match h.constant with | some c => Json.str c.toString | none => Json.null),
        ("externals", strs h.externals),
        ("type", Json.str h.type)] ++ (match h.inside with | some c => [("inside", Json.str c.toString)] | none => []) ++ other))),
      ("inputs", Json.arr given),
      ("about", strs (reach env ci.type.getUsedConstants)),
      ("inNode", Json.bool inNode),
      ("equates", Json.bool (equatesMerged env ci.type)),
      ("hides", Json.arr (hides.map fun h => Json.mkObj [("what", Json.str h.what), ("in", match h.within with | some c => Json.str c.toString | none => Json.null)])),
      ("full", whole),
      ("reaches", strs (opaquesOf env o ci.type.getUsedConstants)),
      ("statement", Json.str stmt)]
    report s!"TSL_THEOREM {j.compress}"
  for h in sortNames hypDefs.toList.toArray do
    let line ← match ← findDeclarationRanges? h with
      | some r => pure r.range.pos.line
      | none => pure 0
    let mod := (moduleOf env h).map (·.toString) |>.getD ""
    let externals := opaquesOf env o #[h]
    report s!"TSL_HYP {(Json.mkObj [("constant", Json.str h.toString), ("module", Json.str mod), ("line", toJson line), ("externals", strs externals)]).compress}"
  -- The declarations use the same few operations: each is judged once.
  let judged ← IO.mkRef ({} : NameMap (Array Name))
  let reasonsOf (n : Name) : CoreM (Array Name) := do
    if let some r := (← judged.get).find? n then return r
    let r := sortNames (reasons env n).toList.toArray
    judged.modify (·.insert n r)
    return r
  let sharedAs (ci : ConstantInfo) : Option Name := do
    let .defnInfo d := ci | none
    let (.sort _, .const c _) := (bodyOf d.type, (bodyOf d.value).getAppFn) | none
    if (corpusPrefix ++ `Shapes).isPrefixOf c then some c else none
  for s in corpusNames do
    let n := s.toName
    if !env.contains n then
      report s!"TSL_DECL {(Json.mkObj [("lean", Json.str s), ("present", Json.bool false)]).compress}"
      continue
    let (deps, opaques) := closure env n
    let some ci := env.find? n | continue
    let mut used : Array Json := #[]
    for u in operations env declared.contains n do
      let r ← reasonsOf u
      if !r.isEmpty then used := used.push (Json.mkObj [("lean", Json.str u.toString), ("reasons", strs r)])
    let (given, later) := givenTo env ci.type
    let stops := Json.mkObj [
      ("reasons", strs (← reasonsOf n)),
      ("operations", Json.arr used),
      ("given", Json.arr (given.map fun (g, i) => Json.mkObj [
        ("name", if g.hasMacroScopes then Json.null else Json.str (g.toString (escape := false))), ("at", toJson i)])),
      ("later", match later with | some b => Json.bool b | none => Json.null)]
    report s!"TSL_DECL {(Json.mkObj ([("lean", Json.str s), ("present", Json.bool true), ("deps", strs deps), ("opaques", strs opaques), ("stops", stops)] ++ (match sharedAs ci with | some c => [("shape", Json.str c.toString)] | none => []))).compress}"

end TslVerifyIntrospect


namespace TslNever
open Lean Meta

/-- How many values one search takes apart; what one theorem may cost (a tenth of what Lean gives a declaration), and all of them together. -/
def parts : Nat := 12
def work : Nat := 20000 * 1000
def workOfAll : Nat := 20 * work

/-- `act`, or `false` with nothing changed when it throws or says so. -/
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
          let (_, next) ← (← goal.assert `between (← mkEq b d) between).intro1
          atOnce next) then return true
  return false

/-- Closes `goal` by what its context says. A variable of `from_` is taken apart when nothing is found, and then what it held. -/
partial def close (goal : MVarId) (from_ : List FVarId) : StateRefT Nat MetaM Bool := do
  if (← attempt (atOnce goal)) || (← attempt (byTwoEqualities goal)) then return true
  apart from_
where
  /-- The first of these that can be taken apart is, and what it held waits behind the others: `0 < n` can be taken apart without end. What the others say is looked for in each of its forms, so nothing is lost by it. -/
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

/-- Is `proof` a proof of `claim` that counts? The kernel says so, in `env` as the libraries gave it, and it rests on no axiom that a theorem may
not rest on. This alone decides, whatever the search says of itself. `axiomsOf`: the axioms that a constant reaches. -/
def accepted (env : Environment) (axiomsOf : Name → CoreM (Array Name)) (levels : List Name) (claim proof : Expr) : CoreM Bool := do
  if claim.hasFVar || claim.hasMVar || proof.hasFVar || proof.hasMVar then return false
  let decl := Declaration.thmDecl { name := `_tslNever, levelParams := levels, type := claim, value := proof }
  if (env.addDeclCore work.toUSize 0 decl none) matches .error _ then return false
  for c in claim.getUsedConstants ++ proof.getUsedConstants do
    unless (← axiomsOf c).all TslKernelAudit.allowedAxioms.contains do return false
  return true

/-- What the search gives as a proof of `claim`. Nobody has checked it. -/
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

/-- `x`, after those of `xs` that its type speaks of. -/
def withWhatItNeeds (xs : Array Expr) (x : Expr) : MetaM (Array Expr) := do
  let mut state := collectFVars {} (← instantiateMVars (← inferType x))
  let mut i := 0
  while i < state.fvarIds.size do
    state := collectFVars state (← instantiateMVars (← state.fvarIds[i]!.getType))
    i := i + 1
  return (xs.filter fun y => state.fvarSet.contains y.fvarId!).push x

/-- Reports each of the theorems `names` of which nobody can give all inputs and premises: with the place of the one that never is there, or with
nothing where it takes more than one. `search` is another one in the tests only. -/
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
        let claim ← instantiateMVars (← mkForallFVars ys (mkConst ``False))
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
