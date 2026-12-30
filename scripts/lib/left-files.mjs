/**
 * What a check-step made while it compared: when a committed file is old, the step leaves the new one here, so that nobody has to run it again to have it
 * (T-P6-684). scripts/take-made.mjs says what moved and takes the files over.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

/** In the worktree, where git does not look. */
export const leftFolder = (root, step) => path.join(root, ".tmp/made", step)
/** Beside the folder: the step is red for more than old files. */
const more = (root, step) => `${leftFolder(root, step)}.red`

/** Leaves `text` as the new content of the file `name` of the repository. */
export function leave(root, step, name, text) {
  const file = path.join(leftFolder(root, step), name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}

/** Says that `step` is red with the new files too: then none of them is offered. */
export function leaveNothing(root, step) {
  mkdirSync(path.dirname(more(root, step)), { recursive: true })
  writeFileSync(more(root, step), "")
}

export function clearLeft(root, step) {
  for (const place of [leftFolder(root, step), more(root, step)]) rmSync(place, { recursive: true, force: true })
}

/** The names of the files that `step` has left and that make it green. */
export function leftFiles(root, step) {
  const folder = leftFolder(root, step)
  if (!existsSync(folder) || existsSync(more(root, step))) return []
  return readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name))).sort()
}
