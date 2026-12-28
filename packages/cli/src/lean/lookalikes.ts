/** A name that a reader would take for another one (EL-COMP-013 §1.3; T-P6-473): `Νat` with a Greek capital Nu, or `«а»` with a
 * Cyrillic letter. Two names are compared by what they look like (Unicode's table, `lookalikes-table.ts`), and only a pair that
 * looks the same is a finding: a library with names in another script than Latin is as good as any. */
import { LOOKALIKES } from "./lookalikes-table.ts"

/** Lean of the audit. Needs `import Lean`. */
export const LOOKALIKES_LEAN = `
namespace TslLookalike
open Lean

/-- What each character looks like (\`lookalikes-table.ts\`). -/
def table : String := "${LOOKALIKES}"

def number (s : String) : Nat :=
  s.foldl (init := 0) fun n c => n * 36 + (if c.isDigit then c.toNat - 48 else c.toNat - 87)

def load : Std.HashMap Char (List Char) := (table.splitOn ",").foldl (init := {}) fun m entry =>
  match entry.splitOn "=" with
  | [c, as] => m.insert (Char.ofNat (number c)) ((as.splitOn " ").filter (· != "") |>.map fun a => Char.ofNat (number a))
  | _ => m

def isLetter (c : Char) : Bool := c.isAlpha || (128 ≤ c.val && !isSubScriptAlnum c)

/-- Characters that a reader of Lean tells from each other and from all others: those of a keyboard, the letters for sets of
numbers, and a small Greek letter but omicron that is the one letter of its part. \`α₁\` beside \`a₁\`, or \`h1\` beside \`hl\`, is
ordinary Lean; \`Vαlid\` beside \`Valid\` is not. -/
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

/-- \`text\`: one part of a name. -/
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

/-- A name of a constant or a namespace, or one that a declaration binds. \`decl\`: a declaration of the libraries that has it. -/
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

/-- The words of Lean that are no constants: \`Prop\`, \`Type\`, \`fun\`. -/
def words (parser : Environment) : List String :=
  (Parser.getTokenTable parser).values.toList.filter fun w => isIdFirst (w.toList.headD ' ')

/-- The names of the libraries (\`names\`), and those that their declarations bind, that a reader would take for another name: of the
libraries or a word of Lean's (which \`parser\` has), and for a bound name of another one or a constant in the same declaration. \`report\` gets the declaration and why. -/
def lookalikes (parser env : Environment) (names : Array Name) (isOurs : Name → Bool) (binds : Name → CoreM NameSet) (uses : Name → Array Name)
    (report : Name → String → IO Unit) : CoreM Unit := do
  let looks ← Looks.new
  let see := looks.see
  let entry := looks.entry
  -- With the namespaces: \`Νat.f\` looks like a name of \`Nat\`, though \`Nat\` has no \`f\`.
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

/-- The names of the libraries (\`names\`) that a reader would take for one of \`refused\`: a declaration of the program that is not in Lean,
so what is proven is not about it (T-P6-567). So too a constant of the very name, which the proofs can define; but not one that is \`translated\`:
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
      -- A name that Lean has too was compared with the others (\`lookalikes\`).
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
`
