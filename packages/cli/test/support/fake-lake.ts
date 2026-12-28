import { chmodSync, mkdirSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

/** Gives the script `lake`, a stand-in that a test wrote, what an elan installation has around the real one (T-P6-465): a
 * `lean` beside it that names a toolchain, that toolchain's own `lean`, and a `lake env` that says where compiled modules
 * are. Both `lean`s ask the script, as `lake env lean …`, so the script still says what `lean` answers. */
export function withLean(lake: string): string {
  const dir = dirname(lake)
  const script = join(dir, "lake-script")
  const program = (path: string, body: string): void => {
    writeFileSync(path, `#!/bin/sh\n${body}\n`)
    chmodSync(path, 0o755)
  }
  renameSync(lake, script)
  chmodSync(script, 0o755)
  mkdirSync(join(dir, "toolchain", "bin"), { recursive: true })
  program(lake, `[ "$*" = "env" ] && { echo "LEAN_PATH=$(pwd)"; exit 0; }\nexec '${script}' "$@"`)
  program(join(dir, "lean"), `[ "$*" = "--print-prefix" ] && { echo '${join(dir, "toolchain")}'; exit 0; }\nexec '${script}' env lean "$@"`)
  program(join(dir, "toolchain", "bin", "lean"), `exec '${script}' env lean "$@"`)
  return lake
}
