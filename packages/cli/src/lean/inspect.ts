/** How a program of ours reads libraries that are not ours (T-P6-465).
 *
 * What `verify` states about a library comes from two Lean programs, the audit
 * (`kernel-audit.ts`) and the introspection (`introspect.ts`). A library must
 * not take part in them:
 *
 * - The program is read with the syntax of the Lean toolchain alone. It names
 *   no module of a library in an `import`, and `LeanToolchain.inspect` starts
 *   the toolchain's own `lean` by its full path, with a search path that holds
 *   the toolchain only: `lake env` puts the project's folders first, so a
 *   library with a module `Lean`, or an executable `lean`, would else take
 *   the place of the program or of what it imports.
 * - The libraries are loaded as data (`libraries`: `importModules` with
 *   `loadExts := false`). No initializer runs, and no macro, elaborator,
 *   unexpander or option of theirs is active. What the printing of a term
 *   needs is taken from the toolchain (`withToolchainExtensions`), so a
 *   library's own notation is not shown in a statement: it could show another
 *   statement than the one that is proved.
 * - The report goes to a file of its own, never through Lean's messages: an
 *   opening line and a closing line with a value that only this run knows, and
 *   the number of lines between them (`readReport`).
 *
 * To build a library runs its code on the machine, before any of this. That
 * code can change every file its user can, the toolchain and this program
 * included; nothing here holds against it. */

/** The environment variables that `LeanToolchain.inspect` sets for the program. */
export const INSPECT_ENV = { searchPath: "TSL_INSPECT_PATH", report: "TSL_INSPECT_REPORT", key: "TSL_INSPECT_KEY" } as const

/** Shared Lean of the two programs. Needs `import Lean`. */
export const INSPECT_LEAN = `
namespace TslInspect
open Lean

def setting (name : String) : IO String := do
  let some value ← IO.getEnv name | throw (IO.userError s!"{name} is not set")
  return value

/-- Runs \`act\` with the function that writes a line of the report. A run that
throws leaves the report without its closing line. -/
def reporting (act : (String → IO Unit) → CoreM Unit) : CoreM Unit := do
  let key ← setting "${INSPECT_ENV.key}"
  let out ← IO.FS.Handle.mk (← setting "${INSPECT_ENV.report}") .write
  let count ← IO.mkRef 0
  out.putStrLn s!"BEGIN {key}"
  act fun line => do
    count.modify (· + 1)
    out.putStrLn line
  out.putStrLn s!"END {key} {← count.get}"
  out.flush

/-- The state of every environment extension as the toolchain alone has it
(\`here\`, which imports nothing else), and the entries of \`env\`'s modules as
data. A tag or a range that a module declares for its own constant is read
from its entries and is still found; whatever has to be evaluated or
merged from them, a notation, an unexpander, an option, is not there. -/
def withToolchainExtensions (here env : Environment) : IO Environment := do
  let mut env := env
  for ext in ← persistentEnvExtensionsRef.get do
    let state := (ext.toEnvExtension.getState (asyncMode := .sync) here).state
    env := ext.toEnvExtension.modifyState (asyncMode := .sync) env fun own => { own with state }
  return env

/-- The matchers of the modules outside the toolchain, without which a
\`match\` is printed as a call. One is taken only from the module that declares
its constant, under the name Lean gives one, and with the arguments the constant has. -/
def withMatchers (here env : Environment) : Environment := Id.run do
  let mut env := env
  for (i, m) in env.header.moduleNames.mapIdx (·, ·) do
    if here.getModuleIdx? m |>.isSome then continue
    for e in Meta.Match.Extension.extension.getModuleEntries env i do
      if env.getModuleIdxFor? e.name != some i || !e.name.isInternalDetail then continue
      let some ci := env.find? e.name | continue
      if ci.type.getNumHeadForalls < e.info.arity then continue
      env := Meta.Match.Extension.addMatcherInfo env e.name e.info
  return env

/-- The libraries that declare \`modules\`, as data. -/
def libraries (modules : Array Name) : CoreM Environment := do
  searchPathRef.set (System.SearchPath.parse (← setting "${INSPECT_ENV.searchPath}"))
  let here ← getEnv
  let env ← importModules (modules.map ({ module := · })) {} (loadExts := false)
  return withMatchers here (← withToolchainExtensions here env)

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
