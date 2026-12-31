/**
 * Is the tree of this worktree a round that is prepared for its landing (T-P6-794)? Then each task whose file it changes is `done`: a reviewer has said so, and only such tasks land. The tree of an
 * author has a task that is claimed or in review. Nobody can say it with a flag, which every author could give too. In a file of its own: scripts/heavy.mjs imports it, and must not import the table of the gate.
 */
import { spawnSync } from "node:child_process"

const git = (root, ...args) => {
  const { status, stdout } = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 })
  return status === 0 ? stdout : null
}

export function isReviewed(root) {
  const base = git(root, "merge-base", "main", "HEAD")?.trim()
  const changed = base === undefined ? null : git(root, "diff", "--name-only", "--no-renames", "--diff-filter=d", "-z", base, "HEAD", "--", ".plan/phases", ".tasks")
  const tasks = (changed ?? "").split("\0").filter((file) => /\/T-[^/]*\.md$/.test(file))
  return tasks.length > 0 && tasks.every((file) => /^status: *done *$/m.test(git(root, "show", `HEAD:${file}`)?.split(/^---$/m)[1] ?? ""))
}
