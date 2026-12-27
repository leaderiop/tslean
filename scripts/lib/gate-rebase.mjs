/**
 * The rebase of scripts/gate.mjs, and the proof that it lost nothing (T-P6-437). What was reviewed is the change of each commit, and a rebase can drop
 * one without a word: `git rebase` skips a commit whose patch is on main, also when main took it back since, and it flattens a merge commit.
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

function run(root, ...args) {
  return spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })
}
function git(root, ...args) {
  const result = run(root, ...args)
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${(result.stderr || result.error?.message || "").trim()}`)
  return result.stdout.trimEnd()
}

/**
 * The one setting of a user that reaches this rebase: with `error` git refuses a list that leaves a commit out. The others work on the list that git
 * proposes (`autoSquash`, `updateRefs`, `rebaseMerges`, `forkPoint`), which is replaced here, or need an edit or a conflict (`autoStash`, `rerere`).
 */
const SETTINGS = ["-c", "rebase.missingCommitsCheck=ignore"]
const DIFF = ["--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--diff-algorithm=myers", "--binary", "--full-index", "--unified=0", "--src-prefix=a/", "--dst-prefix=b/", "--ignore-submodules=none"]

const describe = (root, commit) => git(root, "log", "-1", "--no-show-signature", "--format=%h %s", commit)

/** The commits after `base` up to `head`, the oldest first, and what each says: author, date and message. */
function commitsOf(root, base, head) {
  const log = git(root, "log", "--reverse", "--topo-order", "--no-show-signature", "--format=%x01%H%x00%an%x00%ae%x00%aI%x00%B", `${base}..${head}`)
  return log.split("\u0001").slice(1).map((entry) => ({ commit: entry.slice(0, entry.indexOf("\0")), says: entry.slice(entry.indexOf("\0")).trimEnd() }))
}

/** What one commit changes, without the places in the files, which a rebase moves, and without the names of the blobs. */
function changeOf(root, commit) {
  const lines = git(root, "diff-tree", "-r", "-p", "--root", "--no-commit-id", ...DIFF, commit).split("\n")
  return lines.filter((line) => !line.startsWith("index ")).map((line) => (line.startsWith("@@ ") ? "@@" : line)).join("\n")
}

/** The commits after `base` up to `before` that `main` holds too: the same author, date, message and change. */
export function onMain(root, { base, before, main }) {
  const theirs = commitsOf(root, base, main)
  return commitsOf(root, base, before)
    .filter(({ commit, says }) => theirs.some((other) => other.says === says && changeOf(root, other.commit) === changeOf(root, commit)))
    .map(({ commit }) => commit)
}

/** Why the commits after `main` up to `after` are not those after `base` up to `before` but for `left`, one for one and in their order; null when they are. */
export function lostBetween(root, { base, before, main, after, left = [] }) {
  const [old, made] = [commitsOf(root, base, before).filter(({ commit }) => !left.includes(commit)), commitsOf(root, main, after)]
  const at = old.findIndex(({ commit, says }, index) => says !== made[index]?.says || changeOf(root, commit) !== changeOf(root, made[index].commit))
  if (at >= 0) return `${describe(root, old[at].commit)} has no counterpart with the same change`
  if (made.length > old.length) return `${describe(root, made[old.length].commit)} came with the rebase`
  return null
}

/** A rebase or merge that somebody began in the worktree is theirs to end, and a branch has to be there to be moved. The reason to refuse, or null. */
export function notReady(root) {
  const begun = ["rebase-merge", "rebase-apply", "MERGE_HEAD", "CHERRY_PICK_HEAD"].find((name) => existsSync(path.resolve(root, git(root, "rev-parse", "--git-path", name))))
  if (begun !== undefined) return `a rebase or merge is not finished in this worktree (${begun}): end it, or \`git rebase --abort\` when a killed gate left it`
  return git(root, "branch", "--show-current") === "" ? "no branch is checked out here: switch to the branch to merge" : null
}

/**
 * Rebases the branch of the worktree `root`, which has no edit, onto `main`. Resolves nothing and drops nothing but what `main` holds already, as a
 * branch that stood on another one does when that one has landed. Returns `left`, the commits left out for that, or `refused`, why it did not: then the
 * branch is where it was. The proof has two parts. Each other commit has its counterpart. And the tree is the one that a merge of the two sides gives:
 * a commit that main took back is still in the merge, so it cannot be left out unseen.
 */
export function rebaseOnto(root, main) {
  const unready = notReady(root)
  if (unready !== null) return { refused: unready }
  const before = git(root, "rev-parse", "HEAD")
  const merges = git(root, "rev-list", "--merges", `${main}..${before}`).split("\n").filter(Boolean)
  if (merges.length > 0) return { refused: `the branch has a merge commit, and a rebase would drop what it holds of its own: ${describe(root, merges[0])}` }
  const merged = run(root, "merge-tree", "--write-tree", "--name-only", main, before)
  const [tree, ...rest] = merged.stdout.split("\n")
  if (merged.status === 1) return { refused: `the rebase over main has a conflict in ${rest.slice(0, rest.indexOf("")).join(", ")}` }
  if (merged.status !== 0) return { refused: `git merge-tree failed: ${merged.stderr.trim()}` }

  const base = git(root, "merge-base", main, before)
  const landed = onMain(root, { base, before, main })
  const left = landed.map((commit) => describe(root, commit))
  const without = left.length === 0 ? "" : ` (without what main has had already: ${left.join("; ")})`
  const picks = commitsOf(root, base, before).filter(({ commit }) => !landed.includes(commit))
  const taken = tree === git(root, "rev-parse", `${main}^{tree}`) ? "" : ", and took something of it back"
  if (picks.length === 0) return { refused: `main has had every commit of this branch${taken}${without}` }
  const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-gate-rebase-"))
  let rebase
  try {
    // The list of what to do is written here, not by git, which would leave out by rules of its own.
    const list = path.join(dir, "todo")
    writeFileSync(list, picks.map(({ commit }) => `pick ${commit}\n`).join(""))
    const env = { ...process.env, GIT_SEQUENCE_EDITOR: `cp '${list.replaceAll("'", `'\\''`)}'` }
    rebase = spawnSync("git", [...SETTINGS, "rebase", "--interactive", "--reapply-cherry-picks", "--empty=stop", main], { cwd: root, encoding: "utf8", env })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  if (rebase.status !== 0) {
    const stopped = run(root, "rev-parse", "-q", "--verify", "REBASE_HEAD").stdout.trim()
    const conflicts = rebase.stdout.split("\n").filter((line) => line.startsWith("CONFLICT"))
    const why = conflicts.length > 0 ? `has a conflict: ${conflicts.join("; ")}` : stopped !== "" ? "finds nothing left of its change" : `failed: ${rebase.stderr.trim()}`
    // Its own rebase: none was there before, and `before` was the head.
    run(root, "rebase", "--abort")
    if (git(root, "rev-parse", "HEAD") !== before) return { refused: `git rebase stopped and could not be taken back: the branch was ${before}, look at the worktree` }
    return { refused: `the rebase over main ${stopped === "" ? "" : `stops at ${describe(root, stopped)} and `}${why}${without}` }
  }
  const lost = lostBetween(root, { base, before, main, after: "HEAD", left: landed }) ?? (git(root, "rev-parse", "HEAD^{tree}") === tree ? null : `the files are not those of a merge: ${git(root, "diff", "--name-only", "HEAD", tree).split("\n").slice(0, 5).join(", ")}`)
  if (lost === null) return { left }
  git(root, "reset", "-q", "--keep", before) // keeps an edit that came meanwhile, or fails
  return { refused: `the rebase over main lost or changed something of the branch: ${lost}${without}` }
}
