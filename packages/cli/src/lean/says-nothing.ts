import type { LeanToolchain } from "./adapter.ts"
import { JUDGE } from "./judge-library.ts"

const lit = (s: string): string => JSON.stringify(s)

/** The theorems among `names` of which nobody can give all inputs and premises (`never.ts`): each with the place of the one that never is there, or
 * `null` where it takes more than one. Empty too where the report is not whole: this only adds a remark, and no verdict waits for it.
 * Throws `LeanToolchainError` when Lean did not run to its end. */
export function saidOfNothing(tc: LeanToolchain, workspace: string, request: { readonly root: string; readonly proofs: string; readonly names: readonly string[] }): ReadonlyMap<string, number | null> {
  const names = (all: readonly string[]): string => `#[${all.map((n) => `${lit(n)}.toName`).join(", ")}]`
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
