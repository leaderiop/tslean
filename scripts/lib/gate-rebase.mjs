/**
 * The rebase of scripts/gate.mjs, and the proof that it lost nothing (T-P6-437). What was reviewed is the change of each commit, and a rebase can drop
 * one without a word: `git rebase` skips a commit whose patch is on main, also when main took it back since, and it flattens a merge commit.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { isPlan } from "./gate-rules.mjs"

function run(root, ...args) {
  return spawnSync("git", ["-c", "core.quotePath=false", ...args], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })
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

/** What `check-plan.mjs --write` makes of the task files, after each merge too (T-P6-703). */
const TRACKERS = [".plan/TRACKER.md", ".tasks/TRACKER.md"]

/**
 * Calls `work` with the settings by which git takes the text of the side it merges into, main, for the trackers alone: its merge driver for them is a command that does nothing.
 * A tracker that one side has deleted is no matter of a driver and stays a conflict.
 */
function withTrackersOfMain(work) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-gate-trackers-"))
  try {
    const attributes = path.join(dir, "attributes")
    writeFileSync(attributes, TRACKERS.map((file) => `/${file} merge=tsl-main\n`).join(""))
    return work(["-c", `core.attributesFile=${attributes}`, "-c", "merge.tsl-main.driver=true"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Merges `head` into `main` without touching anything: `{ tree }`, or `{ conflicts }`, the files in conflict. When these are trackers only, main's text of them is taken, and
 * `trackers` says so.
 */
function mergedTree(root, main, head, lower) {
  const merge = (settings) => {
    const { status, stdout, stderr } = run(root, ...settings, "merge-tree", "--write-tree", "--name-only", "--no-messages", ...(lower === undefined ? [] : [`--merge-base=${lower}`]), main, head)
    if (status !== 0 && status !== 1) throw new Error(`git merge-tree failed: ${stderr.trim()}`)
    const [tree, ...files] = stdout.split("\n").filter(Boolean)
    return status === 0 ? { tree } : { conflicts: [...new Set(files)] }
  }
  const plain = merge([])
  if (plain.tree !== undefined || !plain.conflicts.every((file) => TRACKERS.includes(file))) return plain
  const solved = withTrackersOfMain(merge)
  return solved.tree === undefined ? solved : { ...solved, trackers: true }
}

const describe = (root, commit) => git(root, "log", "-1", "--no-show-signature", "--format=%h %s", commit)

/** The commits after `base` up to `head`, the oldest first, and what each says: author, date and message. */
function commitsOf(root, base, head) {
  const log = git(root, "log", "--reverse", "--topo-order", "--no-show-signature", "--format=%x01%H%x00%an%x00%ae%x00%aI%x00%B", `${base}..${head}`)
  return log.split("\u0001").slice(1).map((entry) => ({ commit: entry.slice(0, entry.indexOf("\0")), says: entry.slice(entry.indexOf("\0")).trimEnd() }))
}

/** What one commit changes, without the places in the files, which a rebase moves, and without the names of the blobs. `without`: files that do not count. */
function changeOf(root, commit, without = []) {
  const lines = git(root, "diff-tree", "-r", "-p", "--root", "--no-commit-id", ...DIFF, commit, "--", ".", ...without.map((file) => `:(exclude)${file}`)).split("\n")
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
 * The earlier landings of `tasks` on `main` that are not, or not surely, whole in the files that would land: `{ commit, last, files, unsure, losses }`. A landing that main
 * took back lies before the merge base, so no rebase and no merge brings it again, and what was built on it would land without it. How it was taken back
 * does not matter: each landing is put onto the files again, and what is still there changes nothing. Where both touched the same lines nobody can tell
 * (`unsure`). A landing is what main has between two commits of the trackers under the name of the task; a commit without that name is not seen.
 */
export function goneLandings(root, { main, tasks }) {
  const { tree: files } = mergedTree(root, main, "HEAD")
  if (files === undefined) return [] // a conflict: the rebase says so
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
    const losses = changedSince(root, { commits, main, files }, [...new Set([...gone, ...conflicts])].sort(), gone)
    return losses.length === 0 ? [] : [{ commit: last, last: describe(root, last), files: gone, unsure, losses }]
  })
}

/** At most this many lines of a file are written out for each commit that changed them, each cut at `SHOWN_CHARACTERS`. */
const SHOWN_LINES = 5
const SHOWN_CHARACTERS = 140

/** The numbers of the lines that `git diff` of two trees or commits takes out of `file`, those of its version in `from`. */
function takenOut(root, file, from, to) {
  const lines = new Set()
  for (const [, at, count = "1"] of git(root, "diff", ...DIFF, from, to, "--", `:(literal)${file}`).matchAll(/^@@ -(\d+)(?:,(\d+))? /gm)) {
    for (let line = Number(at); line < Number(at) + Number(count); line++) lines.add(line)
  }
  return lines
}

/** The lines of `file` in a tree or a commit, none when it is not there, and how often each text stands in it. The end of a line does not count. */
function linesOf(root, tree, file) {
  const { status, stdout } = run(root, "show", `${tree}:${file}`)
  const lines = status !== 0 || stdout === "" ? [] : stdout.replace(/\n$/, "").split("\n").map((line) => line.trimEnd())
  const counts = new Map()
  for (const line of lines) counts.set(line, (counts.get(line) ?? 0) + 1)
  return { lines, of: (text) => counts.get(text) ?? 0 }
}

/** What git says of `file` in a tree or a commit, its mode and its blob; empty when it is not there. */
const entryOf = (root, tree, file) => git(root, "ls-tree", tree, "--", `:(literal)${file}`).split("\t")[0]
const modeOf = (entry) => entry.split(" ")[0]

/**
 * What a person has to look at before an answer, for each of `paths`: the texts of which the landing made more and what would land has fewer, and
 * those of which it made fewer and what would land has more. Each stands under every commit that brought its number to a level from which it did not come
 * back: a line that was moved first and lost later is the matter of the later commit, and two copies that two commits lost are the matter of both. Numbers say nothing about blank lines and about places, so a line of the landing
 * that a diff still takes out is said to be there, under the commit since which it is. It judges nothing: a wrong resolution of a conflict is a commit like any other.
 *
 * `[{ file, change, lines, all }]`: `change` is the commit of main, or null for what would land now; `lines` is what is shown of it and `all` the whole of it. What nobody can put under a
 * commit stands under every one that changed the file since, so that no loss is without a name.
 *
 * A file that is only in conflict, not in `gone`, has nothing here when git shows that all of the landing is in it: a conflict comes of a change beside its lines too. Shown is that by the
 * lines: it changed some, none of those it brought is taken out since, none that it took out is there again, and the mode is what it was. A file without lines shows nothing.
 */
function changedSince(root, { commits, main, files }, paths, gone) {
  const last = commits.at(-1)
  const start = `${commits[0]}^`
  const names = new Map([[null, "this branch"]])
  const name = (commit) => {
    if (!names.has(commit)) names.set(commit, describe(root, commit))
    return names.get(commit)
  }
  return paths.flatMap((file) => {
    const [before, after, now] = [start, last, files].map((tree) => linesOf(root, tree, file))
    const later = git(root, "log", "--first-parent", "--reverse", "--no-show-signature", "--format=%H", `${last}..${main}`, "--", `:(literal)${file}`).split("\n").filter(Boolean)
    const states = [after, ...later.map((commit) => linesOf(root, commit, file)), now]
    const trees = [last, ...later, files]
    const makers = [undefined, ...later, null]
    const found = new Map()
    const listed = new Set()
    /** `sign` 1: the landing made more of the text, and there are fewer now; -1: the other way round. */
    const look = (what, sign, texts) => {
      for (const text of new Set(texts)) {
        const fewer = (one, other) => sign * (one.of(text) - other.of(text)) < 0
        if (text === "" || !fewer(before, after) || !fewer(now, after)) continue
        listed.add(text)
        const numbers = states.map((state) => sign * state.of(text))
        const levels = Array.from({ length: numbers[0] - numbers.at(-1) }, (_, index) => numbers[0] - 1 - index)
        const at = levels.map((level) => numbers.findLastIndex((number, index) => index > 0 && number <= level && numbers[index - 1] > level))
        const count = sign === 1 && now.of(text) > 0 ? ` [${now.of(text)} of ${after.of(text)} are there]` : sign === -1 && after.of(text) > 0 ? ` [${now.of(text)} times, ${after.of(text)} after the landing]` : ""
        for (const index of new Set(at)) {
          const key = `${what} ${makers[index]}`
          if (!found.has(key)) found.set(key, { file, change: makers[index], what, texts: [] })
          found.get(key).texts.push({ text, count })
        }
      }
    }
    look("missing", 1, after.lines)
    look("there again", -1, before.lines)
    // Lines the landing brought that a diff takes out, and lines it took out that a diff brings, but for those in the list. The first by their number after the landing, the others by their text and how many they are.
    const brought = takenOut(root, file, last, start)
    const takenAway = new Set([...takenOut(root, file, start, last)].map((line) => before.lines[line - 1]))
    const unnamed = (index) => {
      const texts = [...takenOut(root, file, trees[index], last)].map((line) => states[index].lines[line - 1]).filter((text) => takenAway.has(text) && !listed.has(text))
      const counts = new Map()
      const again = texts.map((text) => {
        counts.set(text, (counts.get(text) ?? 0) + 1)
        return `+${counts.get(text)} ${text}`
      })
      return [...[...takenOut(root, file, last, trees[index])].filter((line) => brought.has(line) && !listed.has(after.lines[line - 1])).map((line) => `-${line}`), ...again]
    }
    const rest = new Map()
    const put = (index, what) => rest.set(makers[index], [...(rest.get(makers[index]) ?? []), what])
    const open = unnamed(trees.length - 1)
    if (open.length > 0) {
      const sets = trees.map((_, index) => new Set(index === 0 ? [] : index === trees.length - 1 ? open : unnamed(index)))
      for (const each of open) put(sets.findLastIndex((set, index) => index > 0 && set.has(each) && !sets[index - 1].has(each)), each)
    }
    const modes = trees.map((tree) => modeOf(entryOf(root, tree, file)))
    if (modeOf(entryOf(root, start, file)) !== modes[0] && modes.at(-1) !== modes[0]) {
      const at = modes.findLastIndex((mode, index) => index > 0 && mode !== modes[index - 1])
      // A file that is gone has lost its lines too, and those say it.
      if (modes.at(-1) !== "" || ![...found.values()].some(({ change }) => change === makers[at])) put(at, `mode ${modes.at(-1)}`)
    }
    const others = found.size === 0 ? "this list cannot name what differs (a rename, the mode, blank lines or the place of a line); changed since by" : "and changes this list cannot name: blank lines, the mode, or lines at another place, since"
    if (found.size === 0 && rest.size === 0) {
      if (!gone.includes(file) && brought.size + takenAway.size > 0) return []
      const [theirs, ours] = [main, files].map((tree) => entryOf(root, tree, file))
      for (const commit of later) rest.set(commit, [])
      if (theirs !== ours || later.length === 0) rest.set(null, [ours])
    }
    return [
      ...[...found.values()].map(({ what, change, texts }) => ({
        file,
        change,
        lines: [`${file}: ${what} since ${name(change)}`, ...texts.slice(0, SHOWN_LINES).map(({ text, count }) => `  | ${text.slice(0, SHOWN_CHARACTERS)}${count}`), ...(texts.length > SHOWN_LINES ? [`  and ${texts.length - SHOWN_LINES} more`] : [])],
        all: [what, ...texts.map(({ text, count }) => text + count)],
      })),
      ...[...rest].map(([change, all]) => ({ file, change, lines: [`${file}: ${others} ${name(change)}`], all })),
    ]
  })
}

/** Where the answers about what main has lost stand, a line each: `- <landing> <later commit>: <why it is as it should be>` (T-P6-727). */
export const ANSWERS = ".plan/LANDED-BEFORE.md"
const ANSWER = /^- ([0-9a-f]{7,40}) ([0-9a-f]{7,40}): (?!<)\S+ .*\S$/
/** `--without`: a landing, and the sum of what the round takes away of it. */
const WITHOUT = /^([0-9a-f]{7,40}):([0-9a-f]{12})$/

/** Why a value of `--without` is none, or null. */
export const notAnAnswer = (values) => {
  const wrong = values.find((value) => !WITHOUT.test(value))
  return wrong === undefined ? null : `--without ${wrong}: it takes <landing>:<sum> as the refusal prints them, for what this round takes away; what main has lost is answered in ${ANSWERS}`
}

/**
 * The question that has to be answered before `tasks` land again, or null: what is not whole of their earlier landings, first what would be taken away now, then what main has lost already
 * (T-P6-727). An answer is about one landing and what took of it, so none covers what comes later: for this round it is `--without` with the sum of all that it takes away, for
 * main a line of `ANSWERS`, as main has it: one for each later commit, with its reason. A commit is always the same, so nobody is asked twice; another commit is another question. The
 * gate writes no answer, and a line that is not one, or has no reason, is none.
 */
export function landingQuestion(root, { main, tasks, without = [] }) {
  const landings = goneLandings(root, { main, tasks })
  if (landings.length === 0) return null
  const written = run(root, "show", `${main}:${ANSWERS}`)
  const lines = written.status === 0 ? written.stdout.split("\n").filter((line) => line.startsWith("- ")) : []
  const answers = lines.map((line) => ANSWER.exec(line)).filter((answer) => answer !== null)
  const given = without.map((value) => WITHOUT.exec(value)).filter((answer) => answer !== null)
  const short = (commit) => git(root, "rev-parse", "--short", commit)

  const [now, before] = [[], []]
  for (const landing of landings) {
    const own = landing.losses.filter(({ change }) => change === null)
    const sum = createHash("sha256").update(JSON.stringify(own.map(({ file, all }) => [file, all]))).digest("hex").slice(0, 12)
    if (own.length > 0 && !given.some(([, commit, seen]) => landing.commit.startsWith(commit) && seen === sum)) now.push({ landing, losses: own, answers: [`--without ${short(landing.commit)}:${sum}`] })
    const theirs = landing.losses.filter(({ change }) => change !== null && !answers.some(([, commit, later]) => landing.commit.startsWith(commit) && change.startsWith(later)))
    if (theirs.length > 0) before.push({ landing, losses: theirs, answers: [...new Set(theirs.map(({ change }) => change))].map((change) => `- ${short(landing.commit)} ${short(change)}: <why>`) })
  }
  if (now.length === 0 && before.length === 0) return null

  const part = (title, entries) => {
    if (entries.length === 0) return ""
    const each = entries.map(({ landing: { last, files, unsure }, losses }) => {
      const at = [...new Set(losses.map(({ file }) => file))]
      const gone = at.filter((file) => files.includes(file))
      return `  ${last}: ${unsure ? "other commits changed the same lines since, so nobody can tell" : `taken back or changed since in ${(gone.length > 0 ? gone : at).join(", ")}`}\n${losses.flatMap((loss) => loss.lines).map((line) => `    ${line}\n`).join("")}`
    })
    return `${title}\n${each.join("")}`
  }
  const unread = lines.filter((line) => !ANSWER.test(line))
  return [
    `${tasks.join(", ")} landed before, and what would land now does not have all of it.\n`,
    part("TAKEN AWAY BY WHAT WOULD LAND NOW:", now),
    part("LOST ON MAIN ALREADY:", before),
    "Was it taken back? Then make a new branch from main, apply its commits again with git cherry-pick, and the new ones after them. Is it as it should be?",
    now.length === 0 ? "" : ` What would be taken away now is answered with ${now.flatMap((entry) => entry.answers).join(" ")}; say why in the handoff.`,
    before.length === 0 ? "" : ` What main has lost is answered once, for every gate, with a line for each in ${ANSWERS} on main, and the reason in it:\n${before.flatMap((entry) => entry.answers).join("\n")}`,
    unread.length === 0 ? "" : `\nThese lines there are no answer, a landing, a later commit and a reason are needed:\n${unread.slice(0, SHOWN_LINES).join("\n")}`,
  ].join("")
}

/** Why the commits after `main` up to `after` are not those after `base` up to `before` but for `left`, one for one and in their order; null when they are. What they do to the files `without` does not count. */
export function lostBetween(root, { base, before, main, after, left = [], without = [] }) {
  const [old, made] = [commitsOf(root, base, before).filter(({ commit }) => !left.includes(commit)), commitsOf(root, main, after)]
  const at = old.findIndex(({ commit, says }, index) => says !== made[index]?.says || changeOf(root, commit, without) !== changeOf(root, made[index].commit, without))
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
 * One conflict is solved: when nothing but the trackers is in it, main's text of them stands, and `trackers` says so (T-P6-703). A command makes them of the task files, and does
 * so again right after the merge. A commit that changed nothing else is empty then, and stays.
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
  const { tree, conflicts, trackers = false } = mergedTree(root, main, before, lower)
  if (tree === undefined) return { refused: `the rebase over main has a conflict in ${conflicts.join(", ")}` }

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
    const start = (settings) => spawnSync("git", [...SETTINGS, ...settings, "rebase", "--interactive", "--reapply-cherry-picks", `--empty=${trackers ? "keep" : "stop"}`, main], { cwd: root, encoding: "utf8", env })
    rebase = trackers ? withTrackersOfMain(start) : start([])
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
  const lost = lostBetween(root, { base, before, main, after: "HEAD", left: landed, without: trackers ? TRACKERS : [] }) ?? (git(root, "rev-parse", "HEAD^{tree}") === tree ? null : `the files are not those of a merge: ${git(root, "diff", "--name-only", "HEAD", tree).split("\n").slice(0, 5).join(", ")}`)
  if (lost === null) return { left, trackers }
  git(root, "reset", "-q", "--keep", before) // keeps an edit that came meanwhile, or fails
  return { refused: `the rebase over main lost or changed something of the branch: ${lost}${without}` }
}
