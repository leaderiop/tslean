/** What scripts/gate.mjs and scripts/gate-together.mjs both ask of git and of the records of a gate (T-P6-443). */
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { processStart } from "./check-slots.mjs"
import { CONFIG_ROWS, isPlan } from "./gate-words.mjs"
import { changesOf, waitsForStress } from "./stress-lane.mjs"

export class Refused extends Error {}
export const refuse = (message) => {
  throw new Refused(message)
}

export function git(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 })
  if (result.status !== 0) refuse(`git ${args.join(" ")} failed: ${(result.stderr || result.error?.message || "").trim()}`)
  return result.stdout.trimEnd()
}

/** The paths that differ between two trees. A change of `vitest.config.ts` that only edits rows of its lists has a name of its own. */
export function changedPaths(root, from, to) {
  if (from === to) return []
  return git(root, "diff", "--name-only", "--no-renames", "-z", from, to).split("\0").filter(Boolean).map((file) => {
    if (file !== "vitest.config.ts") return file
    const diff = git(root, "diff", "--unified=0", "--no-renames", "--no-ext-diff", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", from, to, "--", file)
    return waitsForStress(changesOf(diff), { tests: new Set(), text: "" }).length === 0 ? CONFIG_ROWS : file
  })
}

/** What `main` has that this branch has not, outside the plan. */
export function codeOnMain(root, main) {
  return git(root, "diff", "--name-only", "--no-renames", "-z", git(root, "merge-base", main, "HEAD"), main).split("\0").filter((file) => file !== "" && !isPlan(file))
}

export function requireCommitted(root) {
  const dirty = git(root, "status", "--porcelain")
  if (dirty !== "") refuse(`commit first, the gate judges a tree of git:\n${dirty}`)
}

/** What `pnpm install` reads: after a change of it the worktree has the wrong packages. */
export const asksForInstall = (file) => /(?:^|\/)(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.pnpmfile\.cjs)$/.test(file)

/** Where the gate of a worktree keeps its results, and each check's file there. */
export const recordsOf = (root) => path.resolve(root, git(root, "rev-parse", "--git-path", "tsl-gate"))
export function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return null // none, or half of one: the check runs
  }
}
/** The process that `{ pid, started }` names still runs. */
export const runs = (record) => record !== null && record.started !== null && processStart(record.pid) === record.started
