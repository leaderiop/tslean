import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

const REPO = resolve(import.meta.dirname, "../../../..")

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

/** A new folder in `dir` that shows this repository, by links, for a command that builds with such a stand-in where it runs. A build locks its folder
 * whatever `lake` is, so in the repository itself the stand-in waited for the real build of another test or of a gate, past the limit of its row
 * (T-P6-836). Names with a dot, `.lake` among them, are left out: nothing is compiled here. */
export function repositoryOfLinks(dir: string): string {
  const root = realpathSync(mkdtempSync(join(dir, "repository-")))
  linkAll(REPO, root)
  return root
}
/** Such a folder with the `ts-lean` of its own in it, for a run without `--root`: the repository is then the one that the program belongs to, and Node
 * takes the real path of each file that it loads. So the source of the command is a copy. */
export function repositoryWithProgram(dir: string): { readonly root: string; readonly cli: string } {
  const root = repositoryOfLinks(dir)
  const own = (folder: string): void => {
    rmSync(join(root, folder))
    mkdirSync(join(root, folder))
    linkAll(join(REPO, folder), join(root, folder))
  }
  own("packages")
  own("packages/cli")
  rmSync(join(root, "packages/cli/src"))
  cpSync(join(REPO, "packages/cli/src"), join(root, "packages/cli/src"), { recursive: true })
  return { root, cli: join(root, "packages/cli/src/main.ts") }
}
const linkAll = (from: string, to: string): void => {
  for (const name of readdirSync(from)) if (!name.startsWith(".")) symlinkSync(join(from, name), join(to, name))
}
