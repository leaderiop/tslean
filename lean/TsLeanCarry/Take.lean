import Lean.Meta.Match.MatcherInfo
import Lean.Structure
import Lean.DeclarationRange
import TsLeanCarry.Form

/-! The taker: reads what the giver wrote, and never a compiled file of a library. It writes compiled files of its own, which Lean makes
from the declarations as it makes those of its own work. Whatever is not of the form, in any place, ends it with a reason: it guesses
nothing and leaves nothing out without a word. That a declaration is true it does not say; that is for the kernel (`kernel-audit.ts`). -/

open Lean
namespace TsLeanCarry.Take

/-- The deepest term that is taken. Programs that go through a term use the stack, and a deeper one could end them without a reason. The
deepest one of all that Lean itself ships has 266. -/
def maxDepth : UInt32 := 20000
/-- The parts of a name, and the depth of a level. -/
def maxParts : UInt32 := 1000
/-- The bits of a number that is written in a term. -/
def maxBits : Nat := 1 <<< 20
/-- What counts something (arguments, fields, entries) is below this. Lean has the same limit for a bound variable. -/
def maxCount : Nat := (1 <<< 20) - 1

/-- A module as it is taken. -/
structure Mod where
  name : Name
  imports : Array Name
  constants : Array ConstantInfo := #[]
  own : NameSet := {}
  matchers : Array Meta.Match.Extension.Entry := #[]
  structures : Array StructureInfo := #[]
  ranges : Array (Name × DeclarationRanges) := #[]
  counted : Array (Name × Nat) := #[]

/-- What is asked of the taker. -/
structure Asked where
  /-- The folder that it writes to. -/
  out : System.FilePath
  /-- The modules, in the order in which the giver got them. -/
  modules : List Name := []
  /-- The modules of ours that these can import. -/
  known : NameSet := {}
  /-- The extensions of which the audit says that a library fills them, and how many entries it has there. -/
  counted : NameSet := {}

structure State where
  place : Nat := 0
  names : Array Name := #[.anonymous]
  nameDepths : Array UInt32 := #[0]
  levels : Array Level := #[.zero]
  terms : Array Expr := #[]
  depths : Array UInt32 := #[]
  /-- The modules that did not come yet. -/
  wanted : List Name
  modules : Nat := 0
  declarations : Nat := 0
  /-- The module that is being read. -/
  mod : Option Mod := none
  /-- The extensions that say more than what is taken of them. -/
  left : NameSet := {}
  /-- What the modules import, but for each other and what is known. -/
  others : NameSet := {}

abbrev M := ReaderT ByteArray <| StateRefT State IO

def refuse (why : String) : M α := do throw (IO.userError s!"at byte {(← get).place}: {why}")

/-! ### The parts of an entry -/

def byte : M UInt8 := do
  let data ← read
  let at_ := (← get).place
  if h : at_ < data.size then
    modify fun s => { s with place := at_ + 1 }
    return data[at_]
  else refuse "it ends too early"

/-- A number of at most `bits` bits, in its shortest form. -/
partial def natUpTo (bits : Nat) : M Nat := go 0 0
where go (shift acc : Nat) : M Nat := do
  let b ← byte
  if shift > bits then refuse "a number is too large"
  let v := acc + ((b.toNat % 128) <<< shift)
  if b ≥ 128 then go (shift + 7) v
  else if b == 0 && shift > 0 then refuse "a number is not in its shortest form"
  else if v ≥ 1 <<< bits then refuse "a number is too large"
  else return v

def nat : M Nat := natUpTo 32

/-- A number that counts something. -/
def count : M Nat := do
  let n ← nat
  if n ≥ maxCount then refuse "a number is too large"
  return n

def text : M String := do
  let size ← nat
  let data ← read
  let at_ := (← get).place
  if at_ + size > data.size then refuse "a text is longer than the data"
  let some t := String.fromUTF8? (data.extract at_ (at_ + size)) | refuse "a text is not UTF-8"
  modify fun s => { s with place := at_ + size }
  return t

def flag : M Bool := do
  match ← byte with
  | 0 => return false
  | 1 => return true
  | _ => refuse "neither yes nor no"

def list (part : M α) : M (List α) := do
  let n ← nat
  if n > (← read).size - (← get).place then refuse "a list is longer than the data"
  (List.replicate n ()).mapM fun _ => part

def name : M Name := do
  let some n := (← get).names[← nat]? | refuse "a name that was not given"
  return n

def level : M Level := do
  let some l := (← get).levels[← nat]? | refuse "a level that was not given"
  return l

def term : M (Expr × UInt32) := do
  let i ← nat
  let s ← get
  let some e := s.terms[i]? | refuse "a term that was not given"
  return (e, s.depths[i]!)

/-- A whole term: no variable of it is free. -/
def closed : M Expr := do
  let (e, _) ← term
  if e.hasLooseBVars then refuse "a term with a free variable"
  return e

/-! ### Names, levels and terms -/

/-- A name that was given, a part longer. -/
def addName (longer : Name → M Name) : M Unit := do
  let i ← nat
  let some n := (← get).names[i]? | refuse "a name that was not given"
  let depth := (← get).nameDepths[i]! + 1
  if depth > maxParts then refuse "a name has too many parts"
  let n ← longer n
  modify fun s => { s with names := s.names.push n, nameDepths := s.nameDepths.push depth }

def addLevel (l : Level) : M Unit := do
  if l.depth > maxParts.toNat then refuse "a level is too deep"
  modify fun s => { s with levels := s.levels.push l }

/-- `below`: the depth of the deepest part. -/
def addTerm (e : Expr) (below : UInt32 := 0) : M Unit := do
  if below ≥ maxDepth then refuse "a term is too deep"
  modify fun s => { s with terms := s.terms.push e, depths := s.depths.push (below + 1) }

def argument : UInt8 → BinderInfo
  | 0 => .default | 1 => .implicit | 2 => .strictImplicit | _ => .instImplicit

def metadata : M (Name × DataValue) := do
  let key ← name
  let value : DataValue ← match ← byte with
    | 0 => return (key, .ofString (← text))
    | 1 => return (key, .ofBool (← flag))
    | 2 => return (key, .ofName (← name))
    | 3 => return (key, .ofNat (← nat))
    | 4 => do
      let negative ← flag
      let n ← nat
      pure (.ofInt (if negative then -(n : Int) else n))
    | 5 => pure (.ofSyntax .missing)
    | _ => refuse "an unknown kind of metadata"
  return (key, value)

/-- A function or its type, from the name of its argument on. -/
def binding (make : Name → Expr → Expr → Expr) : M Unit := do
  let n ← name
  let (t, d) ← term
  let (b, d') ← term
  addTerm (make n t b) (max d d')

/-- The entries 10 to 27. -/
def termEntry (kind : UInt8) : M Unit := do
  match kind with
  | 10 => addTerm (.bvar (← count))
  | 11 => addTerm (.sort (← level))
  | 12 => do
    let n ← name
    addTerm (.const n (← list level))
  | 13 => do
    let (f, d) ← term
    let (a, d') ← term
    addTerm (.app f a) (max d d')
  | 14 | 15 | 16 | 17 => binding fun n t b => .lam n t b (argument (kind - 14))
  | 18 | 19 | 20 | 21 => binding fun n t b => .forallE n t b (argument (kind - 18))
  | 22 | 23 => do
    let n ← name
    let (t, d) ← term
    let (v, d') ← term
    let (b, d'') ← term
    addTerm (.letE n t v b (kind == 23)) (max d (max d' d''))
  | 24 => do
    let n ← name
    let i ← count
    let (b, d) ← term
    addTerm (.proj n i b) d
  | 25 => addTerm (.lit (.natVal (← natUpTo maxBits)))
  | 26 => addTerm (.lit (.strVal (← text)))
  | 27 => do
    let (b, d) ← term
    addTerm (.mdata ⟨← list metadata⟩ b) d
  | _ => refuse s!"an unknown kind {kind}"

/-! ### Declarations -/

def definition (c : ConstantVal) : M ConstantInfo := do
  let safety : DefinitionSafety ← match ← byte with
    | 0 => pure .safe
    | 1 => pure .partial
    | 2 => pure .unsafe
    | _ => refuse "an unknown kind of definition"
  let hints : ReducibilityHints ← match ← byte with
    | 0 => pure .opaque
    | 1 => pure .abbrev
    | 2 => pure (.regular (← nat).toUInt32)
    | _ => refuse "an unknown hint"
  let all ← list name
  return .defnInfo { c with safety, hints, all, value := ← closed }

def inductiveType (c : ConstantVal) : M ConstantInfo := do
  let numParams ← count
  let numIndices ← count
  let all ← list name
  let ctors ← list name
  let numNested ← count
  let isRec ← flag
  let isUnsafe ← flag
  return .inductInfo { c with numParams, numIndices, all, ctors, numNested, isRec, isUnsafe, isReflexive := ← flag }

def constructor (c : ConstantVal) : M ConstantInfo := do
  let induct ← name
  let cidx ← count
  let numParams ← count
  let numFields ← count
  return .ctorInfo { c with induct, cidx, numParams, numFields, isUnsafe := ← flag }

def rule : M RecursorRule := do
  let ctor ← name
  let nfields ← count
  return { ctor, nfields, rhs := ← closed }

def recursor (c : ConstantVal) : M ConstantInfo := do
  let all ← list name
  let numParams ← count
  let numIndices ← count
  let numMotives ← count
  let numMinors ← count
  let rules ← list rule
  let k ← flag
  return .recInfo { c with all, numParams, numIndices, numMotives, numMinors, rules, k, isUnsafe := ← flag }

/-- The module that is being read, as `change` makes it. -/
def inModule (change : Mod → M Mod) : M Unit := do
  let some m := (← get).mod | refuse "it stands before the first module"
  -- So that the module is not held twice while it grows.
  modify fun s => { s with mod := none }
  let m ← change m
  modify fun s => { s with mod := some m }

/-- The entries 30 to 37. -/
def declarationEntry (kind : UInt8) : M Unit := do
  let n ← name
  if n.isAnonymous then refuse "a declaration without a name"
  let levelParams ← list name
  let c : ConstantVal := { name := n, levelParams, type := ← closed }
  let made ← match kind with
    | 30 => pure (.axiomInfo { c with isUnsafe := ← flag })
    | 31 => definition c
    | 32 => do
      let all ← list name
      pure (.thmInfo { c with all, value := ← closed })
    | 33 => do
      let isUnsafe ← flag
      let all ← list name
      pure (.opaqueInfo { c with isUnsafe, all, value := ← closed })
    | 35 => inductiveType c
    | 36 => constructor c
    | 37 => recursor c
    | _ => refuse s!"an unknown kind {kind}"
  inModule fun m => do
    if m.own.contains n then refuse s!"{n} is declared twice"
    return { m with constants := m.constants.push made, own := m.own.insert n }
  modify fun s => { s with declarations := s.declarations + 1 }

/-! ### What a module says of its declarations -/

def alternative : M Meta.Match.AltParamInfo := do
  let numFields ← count
  let numOverlaps ← count
  return { numFields, numOverlaps, hasUnitThunk := ← flag }

/-- `0` for none, else the number after that of the name. -/
def discriminant : M Meta.Match.DiscrInfo := do
  match ← nat with
  | 0 => return {}
  | i + 1 =>
    let some h := (← get).names[i]? | refuse "a name that was not given"
    return { hName? := some h }

def matcher : M Unit := do
  let n ← name
  let numParams ← count
  let numDiscrs ← count
  let altInfos := (← list alternative).toArray
  let elim ← count
  let discrInfos := (← list discriminant).toArray
  let info := { numParams, numDiscrs, altInfos, uElimPos? := if elim == 0 then none else some (elim - 1), discrInfos, overlaps := {} }
  inModule fun m => return { m with matchers := m.matchers.push { name := n, info } }

def position : M Position := do
  let line ← nat
  return { line, column := ← nat }

def place : M Unit := do
  let n ← name
  let pos ← position
  let endPos ← position
  let own ← position
  let ownEnd ← position
  let charUtf16 ← nat
  let endCharUtf16 ← nat
  let ownChar ← nat
  let ownEndChar ← nat
  let ranges : DeclarationRanges := {
    range := { pos, charUtf16, endPos, endCharUtf16 }
    selectionRange := { pos := own, charUtf16 := ownChar, endPos := ownEnd, endCharUtf16 := ownEndChar } }
  inModule fun m => return { m with ranges := m.ranges.push (n, ranges) }

def filled (asked : Asked) : M Unit := do
  let n ← name
  let k ← count
  inModule fun m => do
    if !asked.counted.contains n then
      modify fun s => { s with left := s.left.insert n }
      return m
    if m.counted.any (·.1 == n) then refuse s!"the entries of {n} are counted twice"
    return { m with counted := m.counted.push (n, k) }

/-! ### The modules, and the end -/

/-- The name of the extension of the structures, which Lean keeps to itself. -/
def structures : IO Name := do
  let some e := (← persistentEnvExtensionsRef.get).find? (privateToUserName ·.name == `Lean.structureExt) | throw (IO.userError "this Lean has no extension of the structures")
  return e.name

/-- Writes the module that was read. An extension that is counted has as many entries as the giver said, and none of them says anything. -/
def close (asked : Asked) : M Unit := do
  let some m := (← get).mod | return
  let entry {α : Type} (x : α) : EnvExtensionEntry := unsafe unsafeCast x
  let file := modToFilePath asked.out m.name "olean"
  IO.FS.createDirAll (file.parent.getD asked.out)
  saveModuleData file m.name {
    isModule := false
    imports := m.imports.map ({ module := · })
    constNames := m.constants.map (·.name)
    constants := m.constants
    extraConstNames := #[]
    entries := #[
      (Meta.Match.Extension.extension.name, m.matchers.map entry),
      -- Lean looks a name up by halves.
      (declRangeExt.toPersistentEnvExtension.name, (m.ranges.qsort fun a b => Name.quickLt a.1 b.1).map entry),
      (← structures, m.structures.map entry)] ++ m.counted.map fun (n, k) => (n, Array.replicate k (entry ())) }

def openModule (asked : Asked) : M Unit := do
  close asked
  let n ← name
  let imports := (← list name).toArray
  let w :: wanted := (← get).wanted | refuse s!"the module {n}, which was not asked for"
  unless n == w do refuse s!"the module {n} in the place of {w}"
  let others := (← get).others.append (.ofArray (imports.filter fun i => !asked.known.contains i && !asked.modules.contains i))
  modify fun s => { s with wanted, modules := s.modules + 1, mod := some { name := n, imports }, others }

def finish (asked : Asked) : M Unit := do
  close asked
  let said := [← nat, ← nat, ← nat, ← nat]
  let s ← get
  unless said == [s.modules, s.names.size, s.levels.size, s.terms.size] do refuse "the counts at the end are others than what was given"
  unless s.place == (← read).size do refuse "something stands behind the end"
  if let w :: _ := s.wanted then refuse s!"the module {w} is missing"

partial def entries (asked : Asked) : M Unit := do
  let kind ← byte
  match kind with
  | 1 => addName fun n => return .str n (← text)
  | 2 => addName fun n => return .num n (← nat)
  | 3 => addLevel (.succ (← level))
  | 4 => do
    let a ← level
    addLevel (.max a (← level))
  | 5 => do
    let a ← level
    addLevel (.imax a (← level))
  | 6 => addLevel (.param (← name))
  | 40 => openModule asked
  | 45 => matcher
  | 46 => do
    let structName ← name
    inModule fun m => return { m with structures := m.structures.push { structName } }
  | 47 => place
  | 48 => filled asked
  | 50 => return ← finish asked
  | 30 | 31 | 32 | 33 | 35 | 36 | 37 => declarationEntry kind
  | _ => termEntry kind
  entries asked

/-- `request`: lines of a word, a tab and a name, `module` for what was asked of the giver, `known` for another module that
these can import, and `count` for an extension that is counted. What they import beside that is said, and `carry.ts` judges it. -/
def run (data request out : System.FilePath) : IO UInt32 := do
  let mut asked : Asked := { out }
  for line in (← IO.FS.lines request).reverse do
    match line.splitOn "\t" with
    | ["module", m] => asked := { asked with modules := moduleName m :: asked.modules }
    | ["known", m] => asked := { asked with known := asked.known.insert (moduleName m) }
    | ["count", e] => asked := { asked with counted := asked.counted.insert (moduleName e) }
    | _ => throw (IO.userError "a line of the request is not of its form")
  let data ← IO.FS.readBinFile data
  let start := form.toUTF8
  unless data.extract 0 start.size == start do throw (IO.userError "at byte 0: it does not begin as this form does")
  let ((), s) ← ((entries asked).run data).run { place := start.size, wanted := asked.modules }
  IO.println (Json.mkObj [("declarations", toJson s.declarations), ("terms", toJson s.terms.size), ("left", toJson (s.left.toArray.map (·.toString))), ("others", toJson (s.others.toArray.map (·.toString)))]).compress
  return 0

end TsLeanCarry.Take
