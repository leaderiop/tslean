/**
 * The rebase of scripts/gate.mjs, and the proof that it lost nothing (T-P6-437). What was reviewed is the change of each commit, and a rebase can drop
 * one without a word: `git rebase` skips a commit whose patch is on main, also when main took it back since, and it flattens a merge commit.
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { isPlan } from "./gate-rules.mjs"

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

/** What says nothing about a landing that was taken back: the plan and the reports change with every landing. */
const isKept = (file) => file !== "" && !isPlan(file) && !file.startsWith(".reports/")

/**
 * The earlier landings of `tasks` on `main` that are not, or not surely, whole in the files that would land: `{ last, files, unsure, lines }`. A landing that main
 * took back lies before the merge base, so no rebase and no merge brings it again, and what was built on it would land without it. How it was taken back
 * does not matter: each landing is put onto the files again, and what is still there changes nothing. Where both touched the same lines nobody can tell
 * (`unsure`). A landing is what main has between two commits of the trackers under the name of the task; a commit without that name is not seen.
 */
export function goneLandings(root, { main, tasks }) {
  const files = joinedTree(root, main)
  if (files === null) return [] // a conflict: the rebase says so
  const named = new RegExp(`^(?:${tasks.join("|")})(?!\\d)`)
  const landings = [[]]
  for (const line of git(root, "log", "--first-parent", "--reverse", "--no-show-signature", "--format=%H %s", main).split("\n")) {
    const [commit, subject] = [line.slice(0, 40), line.slice(41)]
    if (subject.includes(": regenerate both trackers")) landings.push([])
    else if (named.test(subject) && git(root, "diff-tree", "-r", "--name-only", "--no-commit-id", "--root", commit).split("\n").some(isKept)) landings.at(-1).push(commit)
  }
  return landings.filter((commits) => commits.length > 0).flatMap((commits) => {
    const last = commits.at(-1)
    const again = (...options) => {
      const result = run(root, "merge-tree", "--write-tree", "--name-only", "--no-messages", ...options, `--merge-base=${commits[0]}^`, files, last)
      if (result.status !== 0 && result.status !== 1) throw new Error(`git merge-tree failed: ${result.stderr.trim()}`)
      const [tree, ...conflicts] = result.stdout.split("\n")
      return { conflicts: conflicts.filter(isKept), tree }
    }
    // With `ours` every conflict is settled for the files as they are, so what differs then was put back to what it was before the landing.
    const gone = git(root, "diff", "--name-only", files, again("-X", "ours").tree).split("\n").filter(isKept)
    const { conflicts } = again()
    const unsure = gone.length === 0 && conflicts.length > 0
    if (gone.length === 0 && !unsure) return []
    return [{ last: describe(root, last), files: gone, unsure, lines: () => changedSince(root, { commits, main, files }, [...new Set([...gone, ...conflicts])].sort()) }]
  })
}

/** At most this many lines of a file are written out for each commit that changed them, each cut at `SHOWN_CHARACTERS`. */
const SHOWN_LINES = 5
const SHOWN_CHARACTERS = 140

/** `git blame` of `file`, a commit for each line: `{ commit, line, text }`, `line` its number in that commit. Null when git finds no text to look at. */
function blame(root, file, ...args) {
  const { status, stdout } = run(root, "blame", "--line-porcelain", ...args, "--", file)
  if (status !== 0) return null
  return stdout.split(/^(?=[0-9a-f]{40} \d+ \d+)/m).filter(Boolean).map((entry) => {
    const [commit, line] = entry.split(" ", 2)
    return { commit, line: Number(line), text: entry.slice(entry.indexOf("\n\t") + 2).replace(/\n$/, "") }
  })
}

/** The lines that `git diff` of two trees or commits takes out of `file`: number and text. */
function takenOut(root, file, from, to) {
  const lines = []
  let at = 0
  for (const line of git(root, "diff", ...DIFF, from, to, "--", file).split("\n")) {
    const hunk = /^@@ -(\d+)/.exec(line)
    if (hunk !== null) at = Number(hunk[1])
    else if (at > 0 && line.startsWith("-")) lines.push({ line: at++, text: line.slice(1) })
  }
  return lines
}

/**
 * What a person has to look at before `--without`: for each of `paths`, the lines of the landing that would not land, and the lines it removed that
 * would be there again, each under the commit that changed it later. It judges nothing: a wrong resolution of a conflict is a commit like any other.
 */
function changedSince(root, { commits, main, files }, paths) {
  const last = commits.at(-1)
  const tip = git(root, "rev-parse", main)
  const later = git(root, "rev-list", "--first-parent", "--reverse", `${last}..${tip}`).split("\n").filter(Boolean)
  const names = new Map([[undefined, "this branch"], ...later.map((commit) => [commit, null])])
  const name = (commit) => {
    if (names.get(commit) === null) names.set(commit, describe(root, commit))
    return names.get(commit)
  }
  return paths.flatMap((file) => {
    const found = new Map()
    const note = (what, commit, text) => {
      if (text.trim() === "") return
      const key = `${what} ${name(commit)}`
      found.set(key, [...(found.get(key) ?? []), text.trim().slice(0, SHOWN_CHARACTERS)])
    }
    const landed = blame(root, file, last) ?? []
    // In reverse, a line has the last commit in which it is still there.
    const until = later.length === 0 ? null : blame(root, file, "--reverse", "--first-parent", `${last}..${main}`)
    const byBranch = new Set(takenOut(root, file, main, files).map(({ line }) => line))
    landed.forEach(({ commit, text }, index) => {
      if (!commits.includes(commit)) return
      const end = until?.[index] ?? { commit: tip, line: index + 1 }
      if (end.commit !== tip) note("missing since", later[later.indexOf(end.commit) + 1], text)
      else if (byBranch.has(end.line)) note("missing since", undefined, text)
    })
    const there = new Set(landed.map(({ text }) => text))
    const gone = new Set(commits.flatMap((commit) => takenOut(root, file, `${commit}^`, commit)).map(({ text }) => text).filter((text) => !there.has(text)))
    const back = takenOut(root, file, files, last).map(({ text }) => text).filter((text) => gone.has(text))
    const now = back.length === 0 ? [] : (blame(root, file, "--first-parent", tip) ?? [])
    for (const text of back) note("there again since", now.find((line) => line.text === text)?.commit, text)
    if (found.size === 0) return [`${file}: changed since by ${later.filter((commit) => git(root, "diff-tree", "-r", "--name-only", "--no-commit-id", commit, "--", file) !== "").map(name).join("; ") || "this branch"}`]
    return [...found].flatMap(([key, texts]) => [`${file}: ${key}`, ...texts.slice(0, SHOWN_LINES).map((text) => `  | ${text}`), ...(texts.length > SHOWN_LINES ? [`  and ${texts.length - SHOWN_LINES} more`] : [])])
  })
}

/** The files that `main` and the branch give together, as a tree, or null when they are in conflict. */
function joinedTree(root, main) {
  const { status, stdout, stderr } = run(root, "merge-tree", "--write-tree", "--name-only", "--no-messages", main, "HEAD")
  if (status !== 0 && status !== 1) throw new Error(`git merge-tree failed: ${stderr.trim()}`)
  return status === 0 ? stdout.split("\n")[0] : null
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
 * a commit that main took back is still in the merge, so it cannot be left out unseen. A landing before the merge base is the matter of `goneLandings`.
 *
 * `lower` is the tip of the branch that this one was built on, when `main` is that branch after a rebase of its own (T-P6-471). Then only the commits
 * after `lower` move, and the merge begins there: from the merge base, the two copies of the lower branch would be a conflict wherever this one goes on
 * from it. Only who has put that branch into `main` may give it: what `lower` holds is not looked at again.
 */
export function rebaseOnto(root, main, lower) {
  const unready = notReady(root)
  if (unready !== null) return { refused: unready }
  const before = git(root, "rev-parse", "HEAD")
  const merges = git(root, "rev-list", "--merges", `${main}..${before}`).split("\n").filter(Boolean)
  if (merges.length > 0) return { refused: `the branch has a merge commit, and a rebase would drop what it holds of its own: ${describe(root, merges[0])}` }
  const merged = run(root, "merge-tree", "--write-tree", "--name-only", ...(lower === undefined ? [] : [`--merge-base=${lower}`]), main, before)
  const [tree, ...rest] = merged.stdout.split("\n")
  if (merged.status === 1) return { refused: `the rebase over main has a conflict in ${rest.slice(0, rest.indexOf("")).join(", ")}` }
  if (merged.status !== 0) return { refused: `git merge-tree failed: ${merged.stderr.trim()}` }

  const base = lower ?? git(root, "merge-base", main, before)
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
