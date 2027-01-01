import type { LeanToolchain } from "./adapter.ts"
import type { TheoremInput } from "./introspect.ts"
import { JUDGE } from "./judge-library.ts"

/** The types that surely have a value, as Lean prints them. What is not here is searched, so a type that is missing costs time and no remark. */
const HAS_A_VALUE = /^(?:Nat|Int|Bool|String|Char|Unit|Prop|Type(?: \S+)?|TsLean\.JsNum)$/
/** A list, an optional value and an array of anything, which can be empty. Only an application is one: `List Nat × Fin 0` is a pair. */
const CAN_BE_EMPTY = /^(?:List|Option|Array) (.+)$/

/** Is `text` one argument: a name, or something in one pair of brackets? */
function isOneArgument(text: string): boolean {
  if (/^[\w.«»✝']+$/.test(text)) return true
  let depth = 0
  return text.startsWith("(") && [...text].every((c, i) => {
    if (c === "(") depth++
    else if (c === ")") depth--
    return depth > 0 || i === text.length - 1
  })
}
const hasAValue = (type: string): boolean => HAS_A_VALUE.test(type) || isOneArgument(CAN_BE_EMPTY.exec(type)?.[1] ?? "")

/** Can it be that nobody can give all of `inputs`? Not where each is a value of a type that surely has one: of the list, or of a type that is an input itself
 * (`(α : Type) (x : α)`), for whoever gives that can take one with a value. */
export function mayBeMissing(inputs: readonly TheoremInput[]): boolean {
  const types = new Set(inputs.filter(({ type }) => /^Type(?: \S+)?$/.test(type)).map(({ binder }) => binder))
  return inputs.some(({ type, premise }) => premise || !(hasAValue(type) || types.has(type)))
}

/** The theorems among `names` of which nobody can give all inputs and premises (`never.ts`): each with the place of the one that never is there, or
 * `null` where it takes more than one. Empty too where the report is not whole: this only adds a remark, and no verdict waits for it.
 * Throws `LeanToolchainError` when Lean did not run to its end. */
export function saidOfNothing(tc: LeanToolchain, workspace: string, request: { readonly root: string; readonly proofs: string; readonly names: readonly string[] }): ReadonlyMap<string, number | null> {
  // One text for all of them: Lean takes longer to read a list of a thousand names than to search.
  const names = (all: readonly string[]): string => `((${JSON.stringify(all.join("\n"))}.splitOn "\\n").map String.toName).toArray`
  const text = `#eval TslInspect.reporting fun report => do\n  TslNever.run (← TslInspect.libraries ${names([request.root, request.proofs])}) ${names(request.names)} report\n`
  const run = tc.inspect(workspace, { name: "never", file: "Never.lean", text, library: JUDGE })
  const said = new Map<string, number | null>()
  if (run.exit === 0 && run.report !== null) {
    for (const line of run.report) {
      const { theorem, one } = JSON.parse(line.slice("TSL_NEVER ".length)) as { readonly theorem: string; readonly one: number | null }
      said.set(theorem, one)
    }
  }
  return said
}
