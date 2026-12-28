import Lean
import Std.Data.HashMap
open Lean Meta

/-! Prints every theorem and definition of the proof library, with a generated record as its fields by name and a generated type as what it
is made of, six declarations deep, and the generated functions they are about. Two trees whose output is one text prove the same
statements about the same functions and types, whatever the generated names and the order of the fields. After a build:
`lake env lean --run .plan/reports/T-P6-458/statements.lean`. -/

partial def resolve0 (env : Environment) (n : Name) (fuel : Nat := 8) : Name :=
  match fuel, env.find? n with
  | f+1, some (.defnInfo d) => match d.value with | .const m _ => if d.type.isSort then resolve0 env m f else n | _ => n
  | _, _ => n

mutual
partial def tyText (env : Environment) (d : Nat) (e : Expr) : StateM (Std.HashMap (Name × Nat) String) String := do
  match e with
  | .const n _ => if (resolve0 env n).getRoot == `TsLeanCorpus then deep env d (resolve0 env n) else return (resolve0 env n).toString
  | .app f a => return s!"({← tyText env d f} {← tyText env d a})"
  | .forallE _ t b _ => return s!"({← tyText env d t} -> {← tyText env d b})"
  | .lam _ t b _ => return s!"(fun {← tyText env d t} => {← tyText env d b})"
  | .mdata _ b => tyText env d b
  | .bvar i => return s!"#{i}"
  | .lit (.natVal v) => return toString v
  | .lit (.strVal v) => return v.quote
  | .sort _ => return "Sort"
  | _ => return "?"
partial def deep (env : Environment) (d : Nat) (n : Name) : StateM (Std.HashMap (Name × Nat) String) String := do
  if let some s := (← get)[(n, d)]? then return s
  let mut out := ""
  match env.find? n with
  | some (.inductInfo i) =>
    if d == 0 then out := "." else
    let isS := (getStructureInfo? env n).isSome
    let mut cs : List String := []
    for c in i.ctors do
      let mut t := (env.find? c).get!.type
      let mut fs : List String := []
      while t.isForall do
        let nm := if isS then t.bindingName!.toString else ""
        fs := fs ++ [s!"{nm}:{← tyText env (d-1) t.bindingDomain!}"]
        t := t.bindingBody!
      let fs' := if isS then fs.mergeSort (· ≤ ·) else fs
      cs := cs ++ [s!"{if isS then "" else c.getString!}({", ".intercalate fs'})"]
    let text := s!"{if isS then "R" else "S"}[{"|".intercalate (cs.mergeSort (· ≤ ·))}]"
    out := s!"#{(hash text).toNat}"
  | some (.defnInfo v) => if v.type.isSort then out ← tyText env d v.value else out := n.toString
  | _ => out := n.toString
  modify (·.insert (n, d) out)
  return out
end

def shapeName (env : Environment) (n : Name) : Option String := Id.run do
  match env.find? n with
  | some (.inductInfo i) =>
    let names : List String := match getStructureInfo? env n with
      | some si => si.fieldNames.toList.map (fun (x : Name) => x.toString)
      | none => i.ctors.map (fun (x : Name) => x.getString!)
    return some s!"T\{{", ".intercalate (names.mergeSort (· ≤ ·))}}{((deep env 6 n).run {}).1}"
  | _ => return none

partial def resolve (env : Environment) (n : Name) (fuel : Nat := 8) : Name :=
  match fuel, env.find? n with
  | f+1, some (.defnInfo d) => match d.value with | .const m _ => if d.type.isSort then resolve env m f else n | _ => n
  | _, _ => n

/-- An expression as text: a generated record by its field names, a generated type by its shape. -/
partial def say (env : Environment) (e : Expr) : String := Id.run do
  let args := e.getAppArgs
  let plain (h : String) (as : Array Expr) := if as.isEmpty then h else s!"({h} {" ".intercalate (as.toList.map (say env))})"
  match e.getAppFn with
  | .const n _ =>
    let gen := n.getRoot == `TsLeanCorpus
    if gen then
      if let some (.ctorInfo c) := env.find? n then
        if let some si := getStructureInfo? env c.induct then
          let fs := args.extract c.numParams args.size
          if fs.size == si.fieldNames.size then
            let ps := (si.fieldNames.zip fs).toList.map (fun (f, a) => (f.toString, say env a))
            return "{" ++ ", ".intercalate ((ps.mergeSort (·.1 ≤ ·.1)).map fun (f, a) => s!"{f} := {a}") ++ "}"
        return plain s!".{n.getString!}" args
      let r := resolve env n
      if r.getRoot != `TsLeanCorpus then return plain r.toString args
      if let some s := shapeName env r then return plain s args
      if let some si := getStructureInfo? env n.getPrefix then
        if si.fieldNames.contains (.mkSimple n.getString!) then return plain s!"proj.{n.getString!}" args
      if (shapeName env (resolve env n.getPrefix)).isSome then return plain s!"{(shapeName env (resolve env n.getPrefix)).get!}.{n.getString!}" args
    return plain n.toString args
  | .bvar i => return plain s!"#{i}" args
  | .sort _ => return "Sort"
  | .lit (.natVal v) => return toString v
  | .lit (.strVal v) => return v.quote
  | .lam _ t b _ => return plain s!"(fun {say env t} => {say env b})" args
  | .forallE _ t b _ => return s!"({say env t} -> {say env b})"
  | .letE _ t v b _ => return plain s!"(let {say env t} := {say env v}; {say env b})" args
  | .mdata _ b => return plain (say env b) args
  | .proj s i b =>
    let f := (getStructureInfo? env s).bind (·.fieldNames[i]?)
    return plain s!"(proj.{f.getD `x} {say env b})" args
  | .fvar _ | .mvar _ => return "?"
  | .app .. => return "!"

/-- Whether a name lies under a generated type. -/
partial def ofType (env : Environment) (n : Name) : Bool :=
  !n.isAnonymous && ((shapeName env (resolve env n)).isSome || ofType env n.getPrefix)

unsafe def main : IO Unit := do
  initSearchPath (← findSysroot)
  let env ← importModules #[{ module := `TsLeanProofs }] {}
  let mut out : Array String := #[]
  for (n, i) in env.constants.map₁.toList do
    unless n.getRoot == `TsLeanProofs && !n.isInternalDetail do continue
    let kind := match i with | .thmInfo _ => "theorem" | .defnInfo _ => "def" | .inductInfo _ => "inductive" | .ctorInfo _ => "ctor" | _ => ""
    if kind == "" then continue
    let v := match i with | .defnInfo d => s!" := {say env d.value}" | _ => ""
    out := out.push s!"{kind} {n} : {say env i.type}{v}"
  for (n, i) in env.constants.map₁.toList do
    unless n.getRoot == `TsLeanCorpus && !(`TsLeanCorpus.Shapes).isPrefixOf n && !n.isInternalDetail do continue
    if let .defnInfo d := i then
      -- A generated type is printed where it is mentioned; what Lean derives of one is under its name.
      if d.type.isSort || ofType env n.getPrefix then continue
      out := out.push s!"generated {n} : {say env d.type} := {say env d.value}"
  for l in out.qsort (· < ·) do IO.println l
