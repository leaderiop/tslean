import { chmodSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { runCommand } from "../../../../tests/support/run-command.mjs"
import { processToolchain, resolveLake } from "../../src/lean/index.ts"
import { ENV, REPO } from "./verify-run.ts"
import { folder } from "./walled-library.ts"

/* The program that carries the declarations of a proof library over (T-P6-474), and what stands in its place in a test. */

export const PROGRAM = join(REPO, ".lake/build/bin/tsl-carry")
/** The folder of the toolchain's compiled modules and libraries. */
export const toolchainFolder = (): string => (found ??= askedFolder())
let found: string | undefined
function askedFolder(): string {
  const said = processToolchain(resolveLake()).inspect(REPO, { name: "where Lean is", file: "Where.lean", text: '#eval show IO Unit from do IO.println s!"in {← IO.appDir}"\n' }).lines.map((line) => /^in (.+)\/bin$/.exec(line)?.[1])
  if (said.length !== 1 || said[0] === undefined) throw new Error("Lean does not say where it is")
  return join(said[0], "lib/lean")
}

export function carrier(args: readonly string[]): { readonly code: number; readonly stdout: string; readonly stderr: string } {
  const libraries = toolchainFolder()
  return runCommand(PROGRAM, args, { env: { ...ENV, LD_LIBRARY_PATH: libraries, DYLD_LIBRARY_PATH: libraries, LEAN_ABORT_ON_PANIC: "1" } })
}

/** A program that does `give` in the place of ours when it is asked for the data, and `before` before ours takes it. */
export function instead({ give = `exec '${PROGRAM}' "$@"`, take = "" }: { readonly give?: string; readonly take?: string }): string {
  const file = join(folder(), "carrier")
  writeFileSync(file, `#!/bin/sh\nif [ "$1" = give ]; then\n${give}\nfi\n${take}\nexec '${PROGRAM}' "$@"\n`)
  chmodSync(file, 0o755)
  return file
}
