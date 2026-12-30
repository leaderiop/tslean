import { LOOKALIKES_LEAN } from "./lookalikes.ts"
import { visibleOnOneLine } from "./visible.ts"

/** The environment side of the Lean merge gate (T-P2-45): what is proved is
 * decided by what the KERNEL accepts, not by what the source text says.
 *
 * `KERNEL_AUDIT_LEAN` is the one implementation of the kernel replay, shared
 * by the Lean audit (`audit.ts`; `scripts/check-lean-axioms.mjs` prints its
 * findings: every declaration of an audited library) and `ts-lean verify`
 * (`introspect.ts`: the theorems' dependency closure). Its trusted base is the Lean toolchain: a module is trusted iff
 * its `.olean` is under the running `lean`'s `lib/lean` and no module outside
 * it carries a toolchain module's name. Everything else is replayed with
 * `Lean.Kernel.Environment.replay` into an environment importing only the
 * trusted modules, so a declaration that reached an `.olean` without the
 * kernel checking it (`set_option debug.skipKernelTC true`, a raw `addDecl`
 * under `withOptions` in a `run_cmd`, an edited `.olean`) is rejected there
 * and named. `replay` leaves out `partial` and `unsafe` constants; the kernel
 * forbids a safe constant (every theorem) to mention either, so a proof that
 * reaches one fails the replay with an unknown constant.
 *
 * `kernelAuditProgram` is the audit of one library: it imports the library
 * PROGRAMMATICALLY with `loadExts := false`, so no code of the audited
 * library (an `initialize`, an attribute handler, an environment extension)
 * runs inside the auditor, and reports, one `TSL_AUDIT` JSON line each:
 *
 * - `shadow`: a module outside the toolchain that carries a toolchain module's
 *   name (it would be loaded in place of the trusted one);
 * - `redeclare`: a constant a module outside the toolchain declares in its own
 *   `.olean` although the environment attributes the name to another module
 *   (a re-declaration `importModules` accepted; see `Outside`). The
 *   constants audited and replayed are read from each module's own data;
 * - `reserved`: a constant outside the toolchain whose name lies under
 *   `_tslAuditCopy`, the prefix the replay reserves for the fresh names of
 *   theorem copies (it could collide with one and replace it);
 * - `toolchain-name`: a constant outside the toolchain whose name Lean's
 *   compiler also declares, in a module the library does not import. Lean
 *   refuses to import the two together, and the introspection prints with the
 *   toolchain's notation, which goes by names (`inspect.ts`). A theorem
 *   with the same statement is accepted, as in `Outside`. The names are those
 *   of the environment this program is elaborated in (`import Lean`);
 * - `replay`: the declaration the kernel rejected on replay, with its module;
 * - `axiom`: an axiom declared outside the toolchain (any name);
 * - `uses-axiom`: a declaration outside the toolchain that depends,
 *   transitively and through the toolchain, on an axiom other than `propext`,
 *   `Classical.choice`, `Quot.sound` (`sorryAx`, `Lean.ofReduceBool` from
 *   `native_decide` / `decide +native`, `Lean.trustCompiler`, …);
 * - `unsafe`: an `unsafe` constant outside the toolchain (none is exempt: a
 *   `partial def`'s `_unsafe_rec` auxiliary is `partial`, not `unsafe`);
 * - `extension`: a module outside the toolchain that populates an environment
 *   extension on the denylist below (code the compiler runs instead of the
 *   kernel definition, or user code the elaborator runs);
 * - `unreadable-name`: a constant whose name, or a name bound in its type or
 *   definition, Lean's parser does not read back from the text it is printed as
 *   (T-P6-469), or one with a control character or a mark that changes the
 *   direction of the text;
 * - `lookalike-name`: a constant whose name, or a name bound in its type or
 *   definition, a reader would take for another one, since they differ only in
 *   characters that look alike (T-P6-473, `lookalikes.ts`);
 * - `lookalike-refused`: the same, where the other name is a declaration of the
 *   program that was refused, so Lean does not have it (T-P6-567), or where the
 *   constant has the very name of one. Only the introspection knows those, and
 *   reports it;
 *
 * and one `TSL_AUDIT_SUMMARY` line (module and declaration counts, replay
 * time, the names of the modules outside the toolchain). An empty finding list with exactly one summary is a clean audit.
 *
 * `AUDIT_LEAN` can audit several libraries in one environment with one replay
 * (T-P6-424, `verdict.ts`): then there is one summary for each library, over the
 * modules that the library itself imports. A finding does not say which library
 * it belongs to, so only a run without any is used, and the program ends at
 * the first group of them. */

/** The axioms a proof may depend on (CONVENTIONS §3): the one list (D-10 §8). */
export const ALLOWED_AXIOMS: readonly string[] = ["propext", "Classical.choice", "Quot.sound"]

/** Environment extensions a module of an audited library must not populate,
 * with why. Syntax-level extensions (`syntax`, `macro`, `macro_rules`,
 * `notation`: `Lean.Parser.parserExtension`, `Lean.Elab.macroAttribute`) stay
 * allowed: a macro only rewrites syntax, and whatever it expands to is
 * elaborated, kernel-checked and replayed like any other declaration. */
export const FORBIDDEN_EXTENSIONS: ReadonlyArray<readonly [string, string]> = [
  ["Lean.Compiler.implementedByAttr", "@[implemented_by]: compiled code differs from the kernel definition"],
  ["Lean.externAttr", "@[extern]: compiled code differs from the kernel definition"],
  ["Lean.exportAttr", "@[export]: a definition exposed to foreign code"],
  ["Lean.Compiler.CSimp.ext", "@[csimp]: the compiler replaces a definition"],
  ["Lean.regularInitAttr", "initialize / @[init]: code run when the module is imported"],
  ["Lean.builtinInitAttr", "builtin_initialize: code run when the module is imported"],
  ["Lean.Elab.Command.commandElabAttribute", "a command elaborator (elab / @[command_elab]): user code run by the elaborator"],
  ["Lean.Elab.Term.termElabAttribute", "a term elaborator (elab / elab_rules / @[term_elab]): user code run by the elaborator"],
  ["Lean.Elab.Tactic.tacticElabAttribute", "a tactic elaborator (elab / elab_rules / @[tactic]): user code run by the elaborator"],
  ["Lean.Meta.Simp.simprocExtension", "a simproc: user code run by simp"],
  ["Lean.Meta.Simp.simprocDeclExt", "a simproc: user code run by simp"],
  ["Lean.PrettyPrinter.Delaborator.delabAttribute", "a delaborator: user code run by the pretty printer"],
]

const lit = (s: string): string => JSON.stringify(s)

/** Shared Lean: the trusted base and the replay. Needs `import Lean`. */
export const KERNEL_AUDIT_LEAN = `
namespace TslKernelAudit
open Lean

def sortNames (xs : Array Name) : Array Name := xs.qsort (·.toString < ·.toString)

def moduleOf (env : Environment) (n : Name) : Option Name :=
  (env.getModuleIdxFor? n).map fun i => env.header.moduleNames[i.toNat]!

/-- The running toolchain's library directory (\`<sysroot>/lib/lean\`). -/
def toolchainLibDir : IO System.FilePath := do
  let sysroot := (← IO.appDir).parent.getD "."
  IO.FS.realPath (sysroot / "lib" / "lean")

/-- The modules of the Lean toolchain: their \`.olean\` is under the running
\`lean\`'s \`lib/lean\`. Trusted, never replayed. -/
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
(\`Outside.reserved\`). -/
def auditCopyPrefix : Name := \`_tslAuditCopy

/-- The fresh name under which a copy of theorem \`n\` is replayed. -/
def auditCopyName (n : Name) : Name := auditCopyPrefix ++ n

/-- A theorem renamed for the replay (its proof checked against its type). -/
def renamedTheorem (fresh : Name) : ConstantInfo → Option ConstantInfo
  | .thmInfo t => some (.thmInfo { t with name := fresh, all := [fresh] })
  | _ => none

/-- The constants the modules outside the toolchain declare, read from each
module's OWN \`.olean\` data (\`ModuleData.constNames\` / \`constants\`), not
from the merged environment. \`importModules\` (\`finalizeImport\`, v4.34.0)
accepts a second declaration of a name when one "subsumes" the other (a
theorem over an axiom of the same name, type and universe levels; a theorem
over a theorem with the same \`all\`), keeps the FIRST module as the owner
(\`const2ModIdx.insertIfNew\`) and may keep the LATER constant: a module that
re-declares a toolchain axiom as a theorem would otherwise be shown by
\`env.find?\` / \`getModuleIdxFor?\` as the toolchain's constant, trusted and
never replayed.

- A second copy of a theorem with the same type, universe levels and \`all\`
  as the owner module's copy (Lean realizes an equation lemma such as
  \`f.eq_1\` in every module that needs it) is accepted: every such copy is
  in \`copies\` and is replayed under a fresh name, so its proof is checked
  whichever copy the environment kept.
- Every other re-declaration is in \`redeclared\`, and refused.
- A constant under the reserved \`auditCopyPrefix\` is in \`reserved\`, and
  refused: its name could equal a copy's fresh name. -/
structure Outside where
  consts : Std.HashMap Name ConstantInfo := {}
  /-- The module whose \`.olean\` declares the constant (the first one). -/
  declModule : Std.HashMap Name Name := {}
  /-- The accepted theorem copies of a name, renamed (see \`auditCopyName\`). -/
  copies : Std.HashMap Name (Array ConstantInfo) := {}
  /-- (constant, re-declaring module, module the environment attributes it to) -/
  redeclared : Array (Name × Name × Name) := #[]
  /-- (constant, declaring module) for each constant under \`auditCopyPrefix\` -/
  reserved : Array (Name × Name) := #[]

def Outside.contains (o : Outside) (n : Name) : Bool := o.consts.contains n

/-- The constant as the module outside the toolchain declares it, else as the
environment has it. -/
def Outside.find? (o : Outside) (env : Environment) (n : Name) : Option ConstantInfo :=
  match o.consts[n]? with
  | some ci => some ci
  | none => env.find? n

/-- The constant \`n\` as module \`j\`'s own \`.olean\` declares it. -/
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
        | out := { out with redeclared := out.redeclared.push (n, m, \`«<none>») }
      if j.toNat == i.toNat then
        out := { out with consts := out.consts.insert n ci, declModule := out.declModule.insert n m }
        continue
      let owner := env.header.moduleNames[j.toNat]!
      match ownCopy env j n with
      | some orig =>
        if sameTheorem ci orig then
          copyIdx := copyIdx + 1
          let fresh := auditCopyName (Name.mkNum (\`copy ++ m) copyIdx ++ n)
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

/-- Every constant outside the toolchain reached from \`roots\` (roots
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

/-- The declaration named in the innermost \`while replaying declaration '…'\`
of a replay error: the one the kernel rejected (its dependencies are replayed
first, so the innermost name is the culprit, not a dependent). -/
def rejectedName (err : String) : String :=
  match (err.splitOn "while replaying declaration '").getLast? with
  | some tail => if err.startsWith tail then "" else String.ofList (tail.toList.takeWhile (· != '\\''))
  | none => ""

/-- Replay \`consts\` through the kernel into a fresh environment importing only
the \`trusted\` modules. \`none\`: every constant was accepted. -/
def replay (trusted : NameSet) (consts : Std.HashMap Name ConstantInfo) : IO (Option String) := do
  let base ← importModules (sortNames trusted.toList.toArray |>.map ({ module := · })) {} (loadExts := false)
  for m in base.header.moduleNames do
    if !trusted.contains m then
      return some s!"the replay base imports {m}, which is not a toolchain module"
  -- A theorem whose name the toolchain also declares (an equation lemma both
  -- realized) is replayed under a fresh name: \`replay\` skips a theorem that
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
`

/** `TslKernelAudit.audit`: needs `INSPECT_LEAN` and `KERNEL_AUDIT_LEAN` before it. */
export const AUDIT_LEAN = `
${LOOKALIKES_LEAN}
namespace TslKernelAudit
open Lean

def allowedAxioms : NameSet := [${ALLOWED_AXIOMS.map((a) => `\`${a}`).join(", ")}].foldl (·.insert ·) {}
def forbiddenExtensions : Array (Name × String) := #[${FORBIDDEN_EXTENSIONS.map(([e, why]) => `(${lit(e)}.toName, ${lit(why)})`).join(", ")}]

def findingLine (kind : String) (decl : Option Name) (module : Option Name) (detail : String) (line : Option Nat) : String :=
  s!"TSL_AUDIT {(Json.mkObj <| (line.map fun l => ("line", toJson l)).toList ++ [("kind", Json.str kind),
    ("decl", match decl with | some d => Json.str d.toString | none => Json.null),
    ("module", match module with | some m => Json.str m.toString | none => Json.null),
    ("detail", Json.str detail)]).compress}"

/-- What \`collectAxioms\` follows: type and value, plus an inductive's constructors. -/
def edges (ci : ConstantInfo) : List Name :=
  let used := ci.getUsedConstantsAsSet.toList
  match ci with
  | .inductInfo i => i.ctors ++ used
  | _ => used

/-- The constants the library's modules declare under a name that \`full\`, the
environment of this program, imports: (constant, its module there, its line in
the library, that of its parent for a generated name). Without the library's
own import of that module Lean accepts the name; loading both is refused. A
name that both environments attribute to the toolchain is in \`redeclared\`. -/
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

/-- The parts of \`n\` that Lean's parser does not read back as they are printed. Lean puts a part that is no identifier in \`«»\`; one
with a \`»\` in it cannot be marked so and is printed bare, like the name \`False   »\`. A number stands only in a name that Lean made, and
\`_\` in one that is not used. A part with a control character reads back, and with a line break it writes a line of its own into what
is printed; one with a direction mark is shown in another order: each counts as unread. \`known\` has what was asked before. -/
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
        let ok := match Parser.runParserCategory parser \`term printed with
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

/-- The modules outside the toolchain that \`lib\` imports, itself included. -/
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

/-- The names outside the toolchain that look like another one (T-P6-473). \`parser\` knows the words of Lean. -/
def lookalikes (parser env : Environment) (out : Outside) (report : String → IO Unit) : CoreM Unit := do
  let consts := out.all
  TslLookalike.lookalikes parser env (sortNames (consts.toList.map (·.1)).toArray) consts.contains (fun n => boundNames consts[n]!)
    (fun n => consts[n]!.getUsedConstantsAsSet.toArray) fun n why => report (findingLine "lookalike-name" n out.declModule[n]? why none)

/-- The names outside the toolchain that look like one of \`refused\`, the names of the program that Lean does not have, or are one (T-P6-567). \`translated\`: the declarations of the program that it has. -/
def lookalikesOfRefused (out : Outside) (translated : Name → Bool) (refused : List String) (report : String → IO Unit) : CoreM Unit := do
  TslLookalike.lookalikesOfRefused (sortNames (out.all.toList.map (·.1)).toArray) translated refused fun n why => report (findingLine "lookalike-refused" n out.declModule[n]? why none)

/-- Is a theorem that rests on \`ax\` unproved and nothing else? So it is for \`sorry\`, and for an axiom that a library declares. One of
the toolchain's own can say that compiled code was believed (\`Lean.trustCompiler\`), and that code runs when a statement is read. -/
def onlyUnproved (out : Outside) (ax : Name) : Bool := ax == \`\`sorryAx || out.contains ax

/-- The audit of \`libs\`, which \`env\` was loaded from: the trusted modules, and
the constants outside them, each of which the kernel has accepted; \`none\` after
a finding that says more than that something is not proved (\`onlyUnproved\`).
\`oneRun\`: the theorems are read next (\`verdict.ts\`), so nothing more is done after such a finding. -/
def audit (env : Environment) (libs : Array Name) (oneRun : Bool) (report : String → IO Unit) : CoreM (Option (NameSet × Outside)) := do
  let stops ← IO.mkRef false
  let finding (kind : String) (decl : Option Name) (module : Option Name) (detail : String) (line : Option Nat := none) (unproved := false) : IO Unit := do
    unless unproved do stops.set true
    report (findingLine kind decl module detail line)
  let trusted ← toolchainModules env
  for m in ← shadowedModules env trusted do
    finding "shadow" none (some m) "a module outside the toolchain carries a toolchain module's name"
  let untrustedMods := env.header.moduleNames.filter (!trusted.contains ·)
  -- Every constant as its own module declares it (see \`Outside\`).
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
  -- \`partial def f\` adds \`f\` as a safe \`opaque\` and its body as the
  -- \`partial\` (not \`unsafe\`) \`f._unsafe_rec\`, so no legitimate source of
  -- an \`unsafe\` constant is exempt.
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
  -- the toolchain too, as \`#print axioms\` does).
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
    let detail := String.intercalate " | " ((err.splitOn "\\n").filter (!·.trimAscii.isEmpty) |>.map (·.trimAscii.toString))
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
`

/** The audit metaprogram for one library (run with `LeanToolchain.inspect`; see
 * the module comment for what it reports). */
export function kernelAuditProgram(library: string): string {
  return `#eval TslInspect.reporting fun report => do
  let libs := #[${lit(library)}.toName]
  discard <| TslKernelAudit.audit (← TslInspect.libraries libs) libs false report
`
}

export interface AuditFinding {
  readonly kind: "shadow" | "redeclare" | "reserved" | "toolchain-name" | "replay" | "axiom" | "uses-axiom" | "unsafe" | "extension" | "unreadable-name"
    | "lookalike-name"
    | "lookalike-refused"
  readonly decl: string | null
  readonly module: string | null
  readonly detail: string
  /** Of a `toolchain-name`: the line of the declaration, when Lean recorded one. */
  readonly line?: number
}

export interface AuditSummary {
  readonly modules: number
  readonly declarations: number
  readonly replayed: number
  readonly skipped: number
  readonly replayMs: number
  /** The modules outside the toolchain the library imports (itself
   * included): the source scan reads every one of them. */
  readonly moduleNames: readonly string[]
}

export interface KernelAudit {
  readonly findings: readonly AuditFinding[]
  /** `null` when the program did not report exactly one summary: then the
   * audit did not complete and is a failure. */
  readonly summary: AuditSummary | null
}

/** A finding as a reader can see it: nothing in it is unseen, or on a line of its own. */
const readable = (f: AuditFinding): AuditFinding => ({ ...f, decl: f.decl === null ? null : visibleOnOneLine(f.decl), detail: visibleOnOneLine(f.detail) })

/** Parse the report of the audit program: `TSL_AUDIT` and `TSL_AUDIT_SUMMARY` lines. */
export function parseKernelAudit(report: readonly string[]): KernelAudit {
  const { findings, summaries } = parseAudits(report)
  return { findings, summary: summaries.length === 1 ? summaries[0]! : null }
}

/** The same, with the summary of each library. */
export function parseAudits(report: readonly string[]): { readonly findings: readonly AuditFinding[]; readonly summaries: readonly AuditSummary[] } {
  const findings: AuditFinding[] = []
  const summaries: AuditSummary[] = []
  for (const line of report) {
    if (line.startsWith("TSL_AUDIT_SUMMARY ")) summaries.push(JSON.parse(line.slice("TSL_AUDIT_SUMMARY ".length)) as AuditSummary)
    else if (line.startsWith("TSL_AUDIT ")) findings.push(readable(JSON.parse(line.slice("TSL_AUDIT ".length)) as AuditFinding))
    else throw new Error(`the report of the kernel audit has a line that is none of its own: ${line.slice(0, 200)}`)
  }
  return { findings, summaries }
}
