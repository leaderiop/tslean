import Lean
open Lean Meta

/-- What a generated type is, whatever it is called: its fields or its constructors, sorted. -/
def shapeName (env : Environment) (n : Name) : Option String := Id.run do
  if let some si := getStructureInfo? env n then
    return some s!"Rec\{{", ".intercalate (si.fieldNames.toList.map (·.toString) |>.mergeSort (· ≤ ·))}}"
  if let some (.inductInfo i) := env.find? n then
    return some s!"Sum\{{", ".intercalate (i.ctors.map (·.getString!) |>.mergeSort (· ≤ ·))}}"
  return none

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
  for l in out.qsort (· < ·) do IO.println l
