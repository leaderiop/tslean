import { chmodSync, mkdirSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { vi } from "vitest"
import { ENV, tempDir, tsProject } from "./verify-run.ts"

/* Libraries of proofs whose code does something while they are built, for the tests of the wall (T-P6-472). */

export const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}
export const folder = (): string => realpathSync(tempDir("tsl-walled-"))
/** A `bwrap` that does `script` where it is asked for the wall, found before the one of the system. The namespace around the wall is made as ever. */
export const instead = (script: string): void => {
  const dir = folder()
  put(dir, { bwrap: `#!/bin/sh\ncase "$*" in *" --info-fd 3 "*) exec /usr/bin/bwrap "$@";; esac\n${script}\n` })
  chmodSync(join(dir, "bwrap"), 0o755)
  vi.stubEnv("PATH", `${dir}:${ENV.PATH}`)
}

/** Code that runs while the library is built, in words that the scan of the sources does not know. */
export const GO = "open Lean in\nmacro \"go \" x:doSeq : command => return ⟨.node .none `Lean.runCmd #[.atom .none \"\", x]⟩\n"
export const shell = (script: string): string => `${GO}go do\n  let _ ← IO.Process.output { cmd := "/bin/sh", args := #["-c", ${JSON.stringify(script)}] }\n  pure ()\n`

/** A project with the proof library `P`, and the arguments of a `verify` of it. */
export const project = (proofs: string): { readonly dir: string; readonly args: readonly string[] } => {
  const dir = tsProject({ "index.ts": "export function same(n: number): number {\n  return n\n}\n", "P.lean": `import Lean.Elab.Command\nimport TsLeanProject.Index\n${proofs}theorem P.t : True := trivial\n` })
  return { dir, args: ["verify", "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")].slice(1) }
}
