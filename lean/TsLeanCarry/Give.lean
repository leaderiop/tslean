import Lean.Meta.Match.MatcherInfo
import Lean.Structure
import Lean.DeclarationRange
import TsLeanCarry.Form

/-! The giver: opens the compiled files of a proof library and writes their declarations as plain data to its standard output (the form is
in `TsLeanCarry.lean`). It follows the pointers of those files, so it runs behind the wall, and nothing that it says is believed. -/

open Lean
namespace TsLeanCarry.Give

/-- A term by the numbers of its parts: two are the same term exactly when these are, binder names included. -/
structure Key where
  kind : UInt8
  a : Nat := 0
  b : Nat := 0
  c : Nat := 0
  d : Nat := 0
deriving BEq, Hashable

structure S where
  out : ByteArray := .emptyWithCapacity (1 <<< 21)
  names : Std.HashMap Name Nat := (Std.HashMap.emptyWithCapacity 100000).insert .anonymous 0
  levels : Std.HashMap Level Nat := (Std.HashMap.emptyWithCapacity 1000).insert .zero 0
  /-- Terms seen, by their place in the compiled files, which are mapped and never move. -/
  seen : Std.HashMap USize Nat := .emptyWithCapacity 1000000
  exprs : Std.HashMap Key Nat := .emptyWithCapacity 1000000
  /-- Constants and literals, by what they are: two of them that are equal have the same names. -/
  rare : Std.HashMap ExprStructEq Nat := {}
  /-- The number of the terms so far. -/
  count : Nat := 0
abbrev M := ReaderT IO.FS.Stream <| StateRefT S IO

def byte (b : UInt8) : M Unit := modify fun s => { s with out := s.out.push b }
partial def putNat (out : ByteArray) (n : Nat) : ByteArray :=
  if n < 128 then out.push n.toUInt8 else putNat (out.push (n % 128 + 128).toUInt8) (n / 128)
def nat (n : Nat) : M Unit := modify fun s => { s with out := putNat s.out n }
def text (t : String) : M Unit := do
  let b := t.toUTF8
  nat b.size
  modify fun s => { s with out := s.out ++ b }
def flush (least : Nat) : M Unit := do
  if (← get).out.size ≥ least then
    let out ← modifyGet fun s => (s.out, { s with out := .emptyWithCapacity (1 <<< 21) })
    (← read).write out

partial def name (n : Name) : M Nat := do
  if let some i := (← get).names[n]? then return i
  match n with
  | .anonymous => return 0
  | .str p t => let p ← name p; byte 1; nat p; text t
  | .num p i => let p ← name p; byte 2; nat p; nat i
  modifyGet fun s => let i := s.names.size; (i, { s with names := s.names.insert n i })

partial def level (l : Level) : M Nat := do
  if let some i := (← get).levels[l]? then return i
  match l with
  | .zero => return 0
  | .succ a => let a ← level a; byte 3; nat a
  | .max a b => let a ← level a; let b ← level b; byte 4; nat a; nat b
  | .imax a b => let a ← level a; let b ← level b; byte 5; nat a; nat b
  | .param n => let n ← name n; byte 6; nat n
  | .mvar _ => throw (IO.userError "a level with a hole")
  modifyGet fun s => let i := s.levels.size; (i, { s with levels := s.levels.insert l i })

def binder : BinderInfo → UInt8
  | .default => 0 | .implicit => 1 | .strictImplicit => 2 | .instImplicit => 3

def fresh : M Nat := modifyGet fun s => (s.count, { s with count := s.count + 1 })
@[inline] def keyed (k : Key) (say : M Unit) : M Nat := do
  if let some i := (← get).exprs[k]? then return i
  say
  let i ← fresh
  modify fun s => { s with exprs := s.exprs.insert k i }
  return i
def rarely (e : Expr) (say : M Unit) : M Nat := do
  if let some i := (← get).rare[ExprStructEq.mk e]? then return i
  say
  let i ← fresh
  modify fun s => { s with rare := s.rare.insert ⟨e⟩ i }
  return i
def four (kind : UInt8) (a b c d : Nat) (n : Nat) : M Unit := do
  byte kind; nat a
  if n > 1 then nat b
  if n > 2 then nat c
  if n > 3 then nat d

unsafe def expr (e : Expr) : M Nat := do
  let at_ := ptrAddrUnsafe e
  if let some i := (← get).seen[at_]? then return i
  let i ← match e with
    | .mdata d b => do
      let b ← expr b
      let mut es : List (Nat × M Unit) := []
      for (k, v) in d.entries do
        let k ← name k
        match v with
        | .ofString t => es := (k, do byte 0; text t) :: es
        | .ofBool f => es := (k, do byte 1; byte (if f then 1 else 0)) :: es
        | .ofName n => let n ← name n; es := (k, do byte 2; nat n) :: es
        | .ofNat n => es := (k, do byte 3; nat n) :: es
        | .ofInt n => es := (k, do byte 4; byte (if n < 0 then 1 else 0); nat n.natAbs) :: es
        | .ofSyntax _ => es := (k, do byte 5) :: es
      byte 27; nat b; nat es.length
      for (k, say) in es.reverse do nat k; say
      fresh
    | .bvar i => keyed { kind := 10, a := i } (four 10 i 0 0 0 1)
    | .sort l => let l ← level l; keyed { kind := 11, a := l } (four 11 l 0 0 0 1)
    | .const n us => let n ← name n; let us ← us.mapM level; rarely e do byte 12; nat n; nat us.length; us.forM nat
    | .app f a => let f ← expr f; let a ← expr a; keyed { kind := 13, a := f, b := a } (four 13 f a 0 0 2)
    | .lam n t b i => let n ← name n; let t ← expr t; let b ← expr b; keyed { kind := 14 + binder i, a := n, b := t, c := b } (four (14 + binder i) n t b 0 3)
    | .forallE n t b i => let n ← name n; let t ← expr t; let b ← expr b; keyed { kind := 18 + binder i, a := n, b := t, c := b } (four (18 + binder i) n t b 0 3)
    | .letE n t v b d => let n ← name n; let t ← expr t; let v ← expr v; let b ← expr b; let k := if d then 23 else 22; keyed { kind := k, a := n, b := t, c := v, d := b } (four k n t v b 4)
    | .proj n i b => let n ← name n; let b ← expr b; keyed { kind := 24, a := n, b := i, c := b } (four 24 n i b 0 3)
    | .lit (.natVal v) => rarely e do byte 25; nat v
    | .lit (.strVal v) => rarely e do byte 26; text v
    | .fvar _ | .mvar _ => throw (IO.userError "a term with a hole")
  flush (1 <<< 20)
  modify fun s => { s with seen := s.seen.insert at_ i }
  return i

def flag (b : Bool) : M Unit := byte (if b then 1 else 0)
def nameList (ns : List Name) : M (List Nat) := ns.mapM name
def nats (ns : List Nat) : M Unit := do nat ns.length; ns.forM nat

unsafe def const (ci : ConstantInfo) : M Unit := do
  let n ← name ci.name
  let ps ← nameList ci.levelParams
  let t ← expr ci.type
  let head (tag : UInt8) : M Unit := do byte tag; nat n; nats ps; nat t
  match ci with
  | .axiomInfo i => head 30; flag i.isUnsafe
  | .defnInfo i =>
    let v ← expr i.value; let all ← nameList i.all
    head 31
    byte (match i.safety with | .safe => 0 | .partial => 1 | .unsafe => 2)
    match i.hints with
    | .opaque => byte 0
    | .abbrev => byte 1
    | .regular h => byte 2; nat h.toNat
    nats all; nat v
  | .thmInfo i => let v ← expr i.value; let all ← nameList i.all; head 32; nats all; nat v
  | .opaqueInfo i => let v ← expr i.value; let all ← nameList i.all; head 33; flag i.isUnsafe; nats all; nat v
  | .quotInfo _ => throw (IO.userError "a library declares quotients")
  | .inductInfo i =>
    let all ← nameList i.all; let cs ← nameList i.ctors
    head 35; nat i.numParams; nat i.numIndices; nats all; nats cs; nat i.numNested; flag i.isRec; flag i.isUnsafe; flag i.isReflexive
  | .ctorInfo i => let ind ← name i.induct; head 36; nat ind; nat i.cidx; nat i.numParams; nat i.numFields; flag i.isUnsafe
  | .recInfo i =>
    let all ← nameList i.all
    let rules ← i.rules.mapM fun r => return (← name r.ctor, r.nfields, ← expr r.rhs)
    head 37; nats all; nat i.numParams; nat i.numIndices; nat i.numMotives; nat i.numMinors
    nat rules.length
    for (c, f, r) in rules do nat c; nat f; nat r
    flag i.k; flag i.isUnsafe

/-- What a module says beside its constants: a hint that is checked, or a remark. -/
unsafe def hints (data : ModuleData) : M Unit := do
  for (ext, entries) in data.entries do
    if entries.size == 0 then continue
    let x ← name (privateToUserName ext)
    if privateToUserName ext == privateToUserName Meta.Match.Extension.extension.name then
      for e in (unsafeCast entries : Array Meta.Match.Extension.Entry) do
        let n ← name e.name
        let ds ← e.info.discrInfos.toList.mapM fun d => d.hName?.mapM name
        byte 45; nat n; nat e.info.numParams; nat e.info.numDiscrs
        nat e.info.altInfos.size
        for a in e.info.altInfos do nat a.numFields; nat a.numOverlaps; flag a.hasUnitThunk
        match e.info.uElimPos? with | none => nat 0 | some p => nat (p + 1)
        nat ds.length
        for d in ds do match d with | none => nat 0 | some d => nat (d + 1)
    else if privateToUserName ext == `Lean.structureExt then
      for e in (unsafeCast entries : Array StructureInfo) do let n ← name e.structName; byte 46; nat n
    else if ext == declRangeExt.toPersistentEnvExtension.name then
      for (n, r) in (unsafeCast entries : Array (Name × DeclarationRanges)) do
        let n ← name n; byte 47; nat n
        for p in [r.range.pos, r.range.endPos, r.selectionRange.pos, r.selectionRange.endPos] do nat p.line; nat p.column
        for v in [r.range.charUtf16, r.range.endCharUtf16, r.selectionRange.charUtf16, r.selectionRange.endCharUtf16] do nat v
    else byte 48; nat x; nat entries.size

/-- `modules`: a line for each module, with its name and its compiled file, a tab between them. -/
unsafe def run (modules : System.FilePath) : IO Unit := do
  let out ← IO.getStdout
  let act : M Unit := do
    (← read).write form.toUTF8
    let mut count := 0
    for line in (← IO.FS.lines modules) do
      let [module, file] := line.splitOn "\t" | throw (IO.userError "a line of the list is no module with its file")
      let file : System.FilePath := file
      -- A file that is a `module` has two more; the last one has all that the others have.
      let parts ← [file, file.addExtension "server", file.addExtension "private"].filterM (·.pathExists)
      let some (data, _) := (← readModuleDataParts parts.toArray).back? | throw (IO.userError s!"{file} is not there")
      let n ← name (moduleName module)
      let is ← data.imports.toList.mapM (name ·.module)
      byte 40; nat n; nats is
      for ci in data.constants do const ci
      hints data
      count := count + 1
    byte 50; nat count; nat (← get).names.size; nat (← get).levels.size; nat (← get).count
    flush 0
  discard <| (act.run out).run {}
  out.flush

end TsLeanCarry.Give
