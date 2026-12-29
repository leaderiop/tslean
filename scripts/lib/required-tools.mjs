/**
 * Which tools that the records of test files count are missing here (T-P6-520).
 *
 * Their versions are part of every key (`toolVersions` in scripts/lib/record-key.mjs), where a missing one is a state like any other. So a command that was
 * started without elan's folder in its PATH found every record changed, said so, and ended with 0: a wrong answer that looked like a right one. A command that
 * asks the records asks this first. GitHub CI keeps no records and installs no z3; it is not asked there.
 */
import { accessSync, constants, statSync } from "node:fs"
import path from "node:path"

const isProgram = (place) => {
  try {
    accessSync(place, constants.X_OK)
    return statSync(place).isFile()
  } catch {
    return false
  }
}

/** The names of the tools that nobody finds: `lake`, which TSL_LAKE can name instead, and `z3`. Starts nothing. */
export function missingTools(env = process.env) {
  if ((env.GITHUB_ACTIONS ?? "") !== "") return []
  const folders = (env.PATH ?? "").split(path.delimiter).filter((folder) => folder !== "")
  const found = (name) => folders.some((folder) => isProgram(path.join(folder, name)))
  return [...(env.TSL_LAKE || found("lake") ? [] : ["lake"]), ...(found("z3") ? [] : ["z3"])]
}

/** What a command says that cannot go on without them, or null. */
export function withoutTools(env = process.env) {
  const missing = missingTools(env)
  if (missing.length === 0) return null
  const hint = missing.includes("lake") ? "; elan keeps lake in the folder bin of its home, which has to be in the PATH" : ""
  return `${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} not in the PATH, so every record would count as changed and the tests that need ${missing.length === 1 ? "it" : "them"} would fail${hint}`
}
