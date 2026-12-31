import type { InspectProgram, LeanDiagnostic } from "./adapter.ts"

/** How a program of ours reads libraries that are not ours (T-P6-465).
 *
 * What `verify` states about a library comes from two Lean programs, the audit
 * (`kernel-audit.ts`) and the introspection (`introspect.ts`). A library must
 * not take part in them:
 *
 * - The program is read with the syntax of the Lean toolchain alone. It names
 *   no module of a library in an `import` (only the compiled form of our own
 *   text, a copy of this run: `judge-build.ts`), and `LeanToolchain.inspect` starts
 *   the toolchain's own `lean` by its full path, with a search path that holds
 *   that copy and the toolchain only: `lake env` puts the project's folders first, so a
 *   library with a module `Lean`, or an executable `lean`, would else take
 *   the place of the program or of what it imports.
 * - The libraries are loaded as data (`libraries`: `importModules` with
 *   `loadExts := false`). No initializer runs, and no macro, elaborator,
 *   unexpander or option of theirs is active. What the printing of a term
 *   needs is taken from the toolchain (`withToolchainExtensions`), so a
 *   library's own notation is not shown in a statement: it could show another
 *   statement than the one that is proved. For the same reason an expression is
 *   printed without its metadata (`shown`), and a `match` of the library as one
 *   only when Lean makes the same of its patterns (`readable`).
 *   Of what else a library says of its constants, only what the kernel's
 *   constants bear out is read (`onlyBorneOut`).
 * - The report goes to a file of its own, never through Lean's messages: an
 *   opening line and a closing line with a value that only this run knows, and
 *   the number of lines between them (`readReport`).
 *
 * To build a library runs its code on the machine, before any of this. That
 * code can change every file its user can, the toolchain and this program
 * included, and it can stay behind, read the value of the run and replace the
 * report; nothing here holds against it. */

/** The program with its library before it. */
export const wholeText = ({ library, text }: InspectProgram): string => `${library?.text ?? ""}${text}`

/** The file that Lean reads for `program`, and what Lean says of that file (`name`) told of the program itself (T-P6-783). Its library is
 * loaded or stands before it as text, and a reader must not see another line for the one than for the other. A line of the part before the
 * program is given by the name of that part: the library, whose text it is, or the imports. */
export function programFile(program: InspectProgram, loaded: boolean): { readonly text: string; readonly told: (said: readonly LeanDiagnostic[], name: string) => readonly LeanDiagnostic[] } {
  const { library } = program
  const before = library === undefined ? "" : loaded ? `import Lean\nimport ${library.module}\n` : library.text
  const lines = before.split("\n").length - 1
  const part = (name: string): string => (loaded ? `${name} (imports)` : name.replace(/[^/]*$/, () => `${library!.module}.lean`))
  return {
    text: `${before}${program.text}`,
    told: (said, name) => said.map((d) => (d.file !== name || lines === 0 ? d : d.line > lines ? { ...d, line: d.line - lines } : { ...d, file: part(name) })),
  }
}

/** The environment variables that `LeanToolchain.inspect` sets for the program. */
export const INSPECT_ENV = { searchPath: "TSL_INSPECT_PATH", report: "TSL_INSPECT_REPORT", key: "TSL_INSPECT_KEY" } as const

/** The module that has our programs compiled (`judge-library.ts`). */
export const JUDGE_MODULE = "TsLeanJudge"

/** Shared Lean of the two programs. Needs `import Lean`. */
export const INSPECT_LEAN = `
namespace TslInspect
open Lean

def setting (name : String) : IO String := do
  let some value ← IO.getEnv name | throw (IO.userError s!"{name} is not set")
  return value

/-- Runs \`act\` with the function that writes a line of the report. A run that
throws leaves the report without its closing line. No definition is unfolded by
the constant \`_sunfold\` beside it, which any library can declare. -/
def reporting (act : (String → IO Unit) → CoreM Unit) : CoreM Unit := do
  let key ← setting "${INSPECT_ENV.key}"
  let out ← IO.FS.Handle.mk (← setting "${INSPECT_ENV.report}") .write
  let count ← IO.mkRef 0
  out.putStrLn s!"BEGIN {key}"
  withOptions (·.setBool \`smartUnfolding false) <| act fun line => do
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

/-- What the kernel's constants say of the structure \`name\`: its fields are the
arguments of its one constructor, by their names and in their order, and
\`name.field\` is a function that gives back that argument. \`none\` when one of
these functions does something else, or is not there (a private field).

No field is said to be a parent. Lean leaves a parent out where it can
(\`s.toA.x\` is shown as \`s.x\`), and \`s.x\` may be another function. -/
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

/-- The structures that the modules of \`env\` name, as the kernel's constants
have them. The toolchain's are no exception: a library can add a function
\`S.x\` to a structure \`S\` of the toolchain. -/
unsafe def structuresUnsafe (env : Environment) (entries : Array (Array EnvExtensionEntry)) : Array (Array EnvExtensionEntry) :=
  let said : Array (Array StructureInfo) := unsafeCast entries
  unsafeCast (said.map (·.filterMap (structureOf? env ·.structName)))

@[implemented_by structuresUnsafe]
opaque structures (env : Environment) (entries : Array (Array EnvExtensionEntry)) : Array (Array EnvExtensionEntry)

/-- Is \`m\` a module of Lean's? \`here\` is the environment of this program, which has our own module too when that is loaded and not
read as text, and a library can have a module of that name. -/
def ofLean (here : Environment) (m : Name) : Bool := m != \`${JUDGE_MODULE} && (here.getModuleIdx? m).isSome

/-- \`f\` for every extension: its entries, by module, and its state. -/
def withEntries (env : Environment) (f : Name → Array (Array EnvExtensionEntry) → Array (Array EnvExtensionEntry)) : IO Environment := do
  let mut env := env
  for ext in ← persistentEnvExtensionsRef.get do
    env := ext.toEnvExtension.modifyState (asyncMode := .sync) env fun own => { own with importedEntries := f (privateToUserName ext.name) own.importedEntries }
  return env

/-- The state of every environment extension as the toolchain alone has it
(\`here\`, which imports nothing else): a notation, an unexpander or an option
of a library is not there. What its modules say of their own constants is in
their entries, as data (\`onlyBorneOut\`). -/
def withToolchainExtensions (here env : Environment) : IO Environment := do
  let mut env := env
  for ext in ← persistentEnvExtensionsRef.get do
    let state := (ext.toEnvExtension.getState (asyncMode := .sync) here).state
    env := ext.toEnvExtension.modifyState (asyncMode := .sync) env fun own => { own with state }
  return env

/-- \`env\` with two things only of what the modules of a library say of their
constants:

- which type is a structure: what else there is to know of it comes from the
  kernel's constants (\`structureOf?\`);
- which constant Lean made as a \`casesOn\` with fewer cases: the introspection
  asks it of the generated library alone, whose modules are ours, to leave these
  out of what a function reaches (\`sharedAux\`).

Whatever else they say, for the printer, for the unfolding of a type or for a
tactic, is as if it had not been said. Lean keeps a second copy of the entries,
for the level \`server\`, which this leaves alone. It is asked for three things
that say nothing of what a declaration is: its place in the source (reported as
a line), its documentation, and the notes of linters. -/
def onlyBorneOut (here env : Environment) : IO Environment :=
  let toolchain := env.header.moduleNames.map (ofLean here)
  let ofToolchain (i : Nat) : Bool := toolchain[i]?.getD false
  withEntries env fun name entries =>
    if name == \`Lean.structureExt then structures env entries
    else if name == \`Lean.sparseCasesOnExt then entries
    else entries.mapIdx fun i own => if ofToolchain i then own else #[]

/-- What Lean itself makes of the patterns of the matcher \`name\`, when the
kernel finds both equal; \`none\` when they differ or Lean makes nothing. -/
def checkedMatcher (name : Name) (info : Meta.Match.MatcherInfo) : MetaM (Option Meta.Match.MatcherInfo) := do
  let own := \`_tslMatch.match_1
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

/-- The environment that the theorems are read from: \`env\`, with no more of what
a library says than \`onlyBorneOut\` leaves, and with the matchers of the modules
outside the toolchain, without which a \`match\` is printed as a call. A module
says which constant is one, and Lean prints its arguments as the arms of a
\`match\`, whatever the constant does with them: so only one that does what
Lean's own does for the same patterns is taken (\`checkedMatcher\`), and any other
is printed as the call it is. For this Lean may use all that the module says:
the kernel compares what it makes. -/
def readable (here env : Environment) : CoreM Environment := do
  let options := fun (o : Options) => o.set \`bootstrap.genMatcherCode false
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

/-- \`e\` without metadata at any depth. -/
partial def plain (e : Expr) : Expr :=
  e.replace fun
    | .mdata _ e => some (plain e)
    | _ => none

/-- An expression as text, or \`unprinted\` when Lean cannot print it, which it
says of a deep one. Its metadata goes first: options for the printer
are kept there, and one of them can leave out what the statement is about.
A field that has its default value is shown: Lean finds that value by the name
of a constant, which any library can declare. -/
def shown (e : Expr) (unprinted : String) : MetaM String := do
  withOptions (·.setBool \`pp.structureInstances.defaults true) do
    tryCatchRuntimeEx (toString <$> PrettyPrinter.ppExpr (plain e)) fun _ => return unprinted

/-- The libraries that declare \`modules\`, as data. -/
def libraries (modules : Array Name) : CoreM Environment := do
  searchPathRef.set (System.SearchPath.parse (← setting "${INSPECT_ENV.searchPath}"))
  let here ← getEnv
  let env ← importModules (modules.map ({ module := · })) {} (loadExts := false)
  withToolchainExtensions here env

end TslInspect
`

/** The lines of a report, or `null` when it is not whole: no opening line, no closing line, another run's value or another number of lines. */
export function readReport(text: string, key: string): readonly string[] | null {
  const lines = text.split("\n")
  if (lines.pop() !== "") return null
  const end = lines.pop()
  if (lines.shift() !== `BEGIN ${key}` || end !== `END ${key} ${lines.length}`) return null
  return lines
}
