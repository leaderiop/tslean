/** A program of a test that is not in the repository, from a request that holds its files (`packages/translate/test/support/recorded-program.ts`), written again. */
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { REPO, programInputs } from "../../packages/translate/test/support/recorded-program.ts"

/** Writes a program that is not in the repository to `root`, with its links to the installed packages. */
export function writeProgram({ tsconfig, files, installed }, root) {
  mkdirSync(root)
  const place = (file) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    return path.join(root, file)
  }
  for (const [file, text] of Object.entries(files)) writeFileSync(place(file), text)
  if (installed === undefined) return
  for (const [link, target] of Object.entries(installed.links)) symlinkSync(path.join(REPO, target), place(link))
  const now = programInputs(tsconfig, root).packages
  const changed = [...now.filter((name) => !installed.packages.includes(name)), ...installed.packages.filter((name) => !now.includes(name))]
  if (changed.length > 0) throw new Error(`${tsconfig} was recorded with other installed packages: ${changed.join(", ")}`)
}
