import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"

/**
 * What a hand or a helper made of a rebase or a join (T-P6-599): each place where a commit of the branch is not what git's own merge gives.
 *
 * On 2026-12-29 a helper that resolved conflicts cut three test files by 817 lines, and in another stack one line of T-P6-455 fell out of
 * `module-init.ts`: a program that main refuses was accepted. Types and all lists stayed green both times.
 *
 *   node scripts/check-lost-lines.mjs [--main <commit>] [--head <commit>]
 *
 * Whoever rebases or joins runs it right after that and reads the list (PROTOCOL §9.2). It stops nothing: it ends with 0 whatever it finds, with 2 for a word that it does
 * not know, and with an error where git cannot answer.
 *
 * A join can lose something only where its result is another one than that of git. So no line is guessed at here:
 *
 * LAID ON ANOTHER BASE. An earlier version of a commit, with its parent, and the parent that the commit has now give a tree
 * (`git merge-tree --merge-base=<old parent> <new parent> <old version>`). Where the commit has that tree, nothing is lost, whatever it deletes: its
 * author did that. Every hunk that differs was made by hand, and is printed with both sides where git found a conflict.
 * A file in which git found a conflict and left no mark (one side took it out, the other changed it) is printed by its name.
 * CHANGED IN PLACE (`--amend`) after that. Printed are a line that the parent has, that the version before still had, and that is gone, and one that the new base had
 * taken out and that is back; both only in a file that the new base changed.
 * A MERGE COMMIT is compared with git's merge of its two parents.
 * WITHOUT AN EARLIER VERSION nobody can compare a commit. It is NOT JUDGED and printed whole where its dates say that it had one, which git no longer knows. One that
 * was first made on its present base is its author's business, unless that base is a new one: a commit below it was laid on another base, main was merged below it, or
 * git knows commits of the same task on an older base (a squash, `--reset-author`). Then each hunk is printed that takes out a line that came with the new base, or
 * brings one that went with it, and each that takes a line out of a file where a hand worked.
 * THE LIST. Whatever else a commit without an earlier version or such an amend takes out, on any base, is not printed. The commit is listed with the number of lines, so that nothing
 * goes without a name: git cannot know an old copy of a file that was never committed, and knows no task of a commit that names none. Whoever rebased reads these names too.
 *
 * The versions are found in all branches, in refs/tsl and in the logs of every worktree: a rebase, a cherry-pick and an amend keep the author and his date. A commit
 * that was made anew keeps at least its title. Of several ways from the first version to the present one, the one with the least to read counts, since
 * each step of it is held against git.
 *
 * What was read and is right a commit of the branch says in its message, with the line that this script prints: `Read-by-hand: <hash>...`, one hash for
 * each hunk. A word counts once, so the same text lost a second time is printed again; and a joined tree needs no word of its own.
 *
 * Not looked at: files that are made again and compared (recordings, goldens, reports, the Lean of the corpus), those of the plan but for its law (`.plan/PROTOCOL.md`), and files
 * that are no text. They are counted. Not seen: a commit that a rebase dropped whole (scripts/lib/gate-rebase.mjs looks for that), and the mode of a file.
 */

const MADE = /^(?:\.plan(?!\/PROTOCOL\.md$)|\.tasks|\.reports|fixtures\/golden|lean\/TsLeanCorpus|packages\/translate\/test\/recorded|packages\/cli\/test\/golden)\/|^lean\/TsLean\/Examples\/EmittedLoops\.lean$|^pnpm-lock\.yaml$|^spec\/CHANGES\.md$/
export const isJudged = (file) => !MADE.test(file)
/** The same for git, so that it does not print them: a landing can change ten thousand lines of recordings. */
const WITHOUT_MADE = ["--", ".", ...[".tasks", ".reports", "fixtures/golden", "lean/TsLeanCorpus", "packages/translate/test/recorded", "packages/cli/test/golden", "lean/TsLean/Examples/EmittedLoops.lean", "pnpm-lock.yaml", "spec/CHANGES.md"].map((place) => `:(top,exclude)${place}`), ...[".plan/[!P]*", ".plan/[!P]*/**"].map((place) => `:(top,exclude,glob)${place}`)]

/** The settings of the user that change what git merges or prints. A resolution that git remembered (`rerere`) is one made by hand. */
const SETTINGS = ["rerere.enabled=false", "core.quotepath=off", "merge.conflictStyle=merge", "merge.renames=true", "merge.directoryRenames=conflict", "diff.renames=true", "diff.algorithm=histogram", "diff.noprefix=false", "diff.mnemonicPrefix=false", "log.showSignature=false"].flatMap((each) => ["-c", each])
const DIFF = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/", "-U0"]

/** Every answer of git, or an error: what git cannot say is no reason to be green. `statuses` are those that are an answer. */
const gitIn = (root) => (args, statuses = [0], input = undefined, encoding = "utf8") => {
  const { status, stdout, stderr, error } = spawnSync("git", [...SETTINGS, ...args], { cwd: root, encoding, input, maxBuffer: 2 ** 30, timeout: 100_000 })
  if (error !== undefined || !statuses.includes(status)) throw new Error(`git ${args.join(" ").slice(0, 200)}: ${error?.message ?? stderr}`)
  return stdout
}

/** The hunks of `git diff -U0`: `[{ file, minus, plus }]`; `file` is its new name, or the old one of a file that is gone. A change of bytes that are no text is one with `binary`. */
export function hunksOf(diff) {
  const hunks = []
  let [from, to, hunk, left] = [null, null, null, 0]
  for (const line of diff.split("\n")) {
    if (left === 0 && line.startsWith("diff --git ")) [from, to, hunk] = [null, / b\/(.*)$/.exec(line)?.[1] ?? null, null]
    else if (left === 0 && line.startsWith("--- ")) from = line === "--- /dev/null" ? null : line.slice(6)
    else if (left === 0 && line.startsWith("+++ ")) to = line === "+++ /dev/null" ? null : line.slice(6)
    else if (left === 0 && line.startsWith("Binary files ")) hunks.push({ file: to, minus: [], plus: [], binary: true })
    else if (left === 0 && line.startsWith("@@ ")) {
      const [, , was = "1", , is = "1"] = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)
      left = Number(was) + Number(is)
      hunks.push((hunk = { file: to ?? from, minus: [], plus: [] }))
    } else if (left > 0 && line.startsWith("-")) left-- && hunk.minus.push(line.slice(1))
    else if (left > 0 && line.startsWith("+")) left-- && hunk.plus.push(line.slice(1))
  }
  return hunks
}

/** The marks of a conflict name commits, which another rebase changes. */
const unnamed = (line) => line.replace(/^(<{7}|>{7}|\|{7}) .*$/, "$1")

/** By which name a commit says that a hunk was read. */
export const hashOf = ({ file, minus, plus }) => createHash("sha256").update(JSON.stringify([file, minus.map(unnamed), plus.map(unnamed)])).digest("hex").slice(0, 10)

/** How often the messages of commits name each hash. */
export function namedIn(messages) {
  const named = new Map()
  for (const [, words] of messages.matchAll(/^Read-by-hand:((?: +[\da-f]{10})+)[ \t]*$/gm)) for (const word of words.trim().split(/ +/)) named.set(word, (named.get(word) ?? 0) + 1)
  return named
}

/** So many earlier versions are tried, and the first one. A commit of a stack that was made again ten times has forty. */
const NEAREST = 4

const speaks = (line) => /[\p{L}\p{N}]/u.test(line)
const countOf = (lines) => {
  const counts = new Map()
  for (const line of lines) counts.set(line, (counts.get(line) ?? 0) + 1)
  return counts
}
/** The lines that `parent` and `before` have, and `after` lacks, each as often as it is gone. */
export function goneFrom(parent, before, after) {
  const [had, still, now] = [parent, before, after].map((text) => countOf(text.split("\n").filter((line) => line.trim() !== "")))
  return [...had].flatMap(([line, count]) => Array.from({ length: Math.max(0, Math.min(count, still.get(line) ?? 0) - (now.get(line) ?? 0)) }, () => line))
}

const FIELDS = "%H%x09%P%x09%T%x09%ae%x09%at%x09%ct%x09%s"
const parse = (text) => text.split("\n").filter((line) => line !== "").map((line) => {
  const [id, parents, tree, author, authored, made, ...title] = line.split("\t")
  return { id, parents: parents.split(" ").filter((each) => each !== ""), tree, who: `${author} ${authored}`, author, authored: Number(authored), made: Number(made), title: title.join("\t") }
})
const tasksIn = (title) => title.match(/\bT-[A-Z0-9]+-\d+[a-z]?\b/g) ?? []
/** Both titles name tasks, and none is the same. */
const otherTask = (a, b) => {
  const [x, y] = [a, b].map(tasksIn)
  return x.length > 0 && y.length > 0 && !x.some((task) => y.includes(task))
}
const short = (commit) => commit.id.slice(0, 9)
const cost = (items) => items.reduce((sum, { hunks }) => sum + hunks.length, 0)

/**
 * What was made by hand in the commits between `main` and `head`: `items`, `[{ commit, title, kind, how, hunks }]` with `kind` HAND or NOT JUDGED and with what no
 * commit of the branch names; `named`, how many hunks one names; `unused`, the names that fit nothing; `left`, the files that are not looked at; `commits`;
 * `later`, `[{ commit, title, out }]`, those without an earlier version that take out no line of a new base, with how many they take out.
 *
 * @param {string} root @param {{ main?: string, head?: string, part?: number }} [range] `part`: so many bytes of the files are read at once, or one file
 * @returns {{
 *   items: { commit: string, title: string, kind: "HAND" | "NOT JUDGED", how: string, hunks: { file: string, minus: string[], plus: string[], binary?: boolean, conflict?: boolean }[] }[],
 *   named: number, unused: string[], left: string[], commits: number, held: number, later: { commit: string, title: string, out: number }[],
 * }}
 */
export function madeByHand(root, { main = "main", head = "HEAD", part = 2 ** 26 } = {}) {
  const git = gitIn(root)
  const at = git(["merge-base", main, head]).trim()
  const mine = parse(git(["log", "--reverse", "--topo-order", `--format=${FIELDS}`, `${at}..${head}`]))
  const inBranch = new Set(mine.map(({ id }) => id))
  const onMain = new Set(git(["rev-list", main]).split("\n"))
  const byTask = new Map()
  const [byWho, byTitle, trees, above, known] = [new Map(), new Map(), new Map(), new Map(), new Map()]
  for (const commit of parse(git(["log", "--all", "--reflog", `--format=${FIELDS}`, head]))) {
    trees.set(commit.id, commit.tree)
    above.set(commit.id, commit.parents[0])
    known.set(commit.id, commit)
    if (inBranch.has(commit.id) || commit.parents.length > 1) continue
    if (!onMain.has(commit.id)) for (const task of new Set(tasksIn(commit.title))) byTask.set(task, [...(byTask.get(task) ?? []), commit])
    for (const [map, key] of [[byWho, commit.who], [byTitle, `${commit.author} ${commit.title}`]]) map.set(key, [...(map.get(key) ?? []), commit])
  }
  const keys = new Set(mine.map(({ who }) => who))
  const depths = new Map()
  /** How many commits lie below it, by first parents. */
  const depth = (id) => {
    const way = []
    let each = id
    for (; each !== undefined && !depths.has(each); each = above.get(each)) way.push(each)
    let count = depths.get(each) ?? 0
    for (const one of way.reverse()) depths.set(one, ++count)
    return count
  }
  /** Two commits of one second: the one that stands on less is the earlier one. */
  const before = (a, b) => a.made - b.made || depth(a.id) - depth(b.id)

  const treeOf = (id) => trees.get(id) ?? trees.set(id, git(["rev-parse", `${id}^{tree}`]).trim()).get(id)
  const left = new Set()
  const judged = (file) => isJudged(file) || (left.add(file), false)
  const compare = (from, to) => (from === to ? [] : hunksOf(git([...DIFF, "-M", from, to, ...WITHOUT_MADE])).filter(({ file, binary }) => judged(file) && (!binary || (left.add(file), false))))
  const between = new Map()
  const names = (from, to) => between.get(`${from} ${to}`) ?? between.set(`${from} ${to}`, from === to ? [] : git(["diff", "--name-only", "--no-renames", "-z", from, to, ...WITHOUT_MADE]).split("\0").filter((file) => file !== "")).get(`${from} ${to}`)
  /** The content of `<tree>:<file>` by its id, and the text of each content: a branch that was laid anew ten times has the same file in a hundred trees (T-P6-759). */
  const [ids, blobs] = [new Map(), new Map()]
  const NOTHING = "nothing"
  const batch = (args, names, encoding) => git(["cat-file", ...args, "-z"], [0], Buffer.from(`${names.join("\0")}\0`), encoding)
  /** Reads the files of the trees, `[tree, file]` each. What is not there, or is a folder there, has no lines. */
  const load = (pairs) => {
    const asked = [...new Set(pairs.map(([tree, file]) => `${tree}:${file}`))].filter((name) => !ids.has(name))
    if (asked.length === 0) return
    const answers = batch(["--batch-check"], asked, "utf8").split("\n")
    if (answers.length !== asked.length + 1) throw new Error(`git cat-file: ${answers.length - 1} answers for ${asked.length} files`)
    const sizes = new Map()
    for (const [i, name] of asked.entries()) {
      const [, id, type, size] = /^([\da-f]+) (blob|tree|commit) (\d+)$/.exec(answers[i]) ?? []
      if (type === undefined && !answers[i].endsWith(" missing")) throw new Error(`git cat-file: ${answers[i]}`)
      ids.set(name, type === "blob" ? id : NOTHING)
      if (type === "blob" && !blobs.has(id)) sizes.set(id, Number(size))
    }
    blobs.set(NOTHING, "")
    const parts = []
    let filled = Infinity
    for (const [id, size] of sizes) {
      if (filled + size > part) {
        parts.push([])
        filled = 0
      }
      parts.at(-1).push(id)
      filled += size
    }
    for (const some of parts) {
      const out = batch(["--batch"], some, "buffer")
      let at = 0
      for (const id of some) {
        const end = out.indexOf(10, at)
        const head = out.toString("utf8", at, end)
        if (head !== `${id} blob ${sizes.get(id)}`) throw new Error(`git cat-file: ${head}`)
        blobs.set(id, out.toString("utf8", end + 1, end + 1 + sizes.get(id)))
        at = end + 1 + sizes.get(id) + 1
      }
    }
  }
  const idOf = (tree, file) => (load([[tree, file]]), ids.get(`${tree}:${file}`))
  const text = (tree, file) => blobs.get(idOf(tree, file))
  /**
   * The hunks in which `tree` is not git's own merge. With a conflict git ends with 1, and its tree holds both sides, but for a file that one side took out: that stays
   * as the other side has it. So a file with a conflict and no hunk is one of its own.
   */
  const besideMerge = (base, onto, commit, tree) => {
    const [made, ...conflicts] = git(["merge-tree", "--write-tree", "--no-messages", "--name-only", "-z", ...(base === null ? [] : [`--merge-base=${base}`]), onto, commit], [0, 1]).split("\0").filter((each) => each !== "")
    const hunks = compare(made, tree)
    return [...hunks, ...conflicts.filter((file) => judged(file) && !hunks.some((hunk) => hunk.file === file)).map((file) => ({ file, minus: [], plus: [], conflict: true }))]
  }

  /**
   * The step from `a` to `b`, two versions of one commit whose first one stood on the tree `start`: `{ items, moved, out }`, `moved` the files that differ between the two
   * parents, `out` how many lines of the parent an amend takes out where no new base has been.
   */
  const step = (a, b, movedBefore, start) => {
    const [from, to] = [a.parents[0], b.parents[0]]
    const [old, now] = [treeOf(from), treeOf(to)]
    if (old !== now) {
      const hunks = besideMerge(from, to, a.id, b.tree)
      return { items: hunks.length === 0 ? [] : [{ kind: "HAND", how: `${short(a)} laid on ${to.slice(0, 9)}: git's own merge, and what the commit has`, hunks }], moved: names(old, now), out: 0 }
    }
    if (movedBefore.size === 0 || a.tree === b.tree) return { items: [], moved: [], out: 0 }
    let out = 0
    const files = names(a.tree, b.tree)
    load(files.flatMap((file) => [now, a.tree, b.tree].map((tree) => [tree, file])))
    const hunks = files.flatMap((file) => {
      const minus = goneFrom(text(now, file), text(a.tree, file), text(b.tree, file))
      if (!movedBefore.has(file)) return (out += minus.filter(speaks).length, [])
      const { went } = changedIn(start, now, file)
      const [had, has] = [linesIn(a.tree, file), linesIn(b.tree, file)]
      const plus = went.filter((line) => (has.get(line) ?? 0) > (had.get(line) ?? 0))
      return minus.length + plus.length === 0 ? [] : [{ file, minus, plus }]
    })
    return { items: hunks.length === 0 ? [] : [{ kind: "HAND", how: `${short(a)} changed in place after it was laid on another base: lines of the parent that are gone, and lines that the new base had taken out`, hunks }], moved: [], out }
  }

  const filesOf = (each) => names(treeOf(each.parents[0]), each.tree)
  /** The versions of `commit`, the oldest first, itself the last. */
  const versionsOf = (commit) => {
    const earlier = (each) => each.parents.length === 1 && before(each, commit) <= 0
    const akin = (each) => filesOf(each).some((file) => filesOf(commit).includes(file))
    // One author and one second say little here, where many agents commit under one name: the same title, or another one that names no other task and is that of no
    // other commit of the branch, and a file in common.
    const same = (byWho.get(commit.who) ?? []).filter((each) => earlier(each) && (each.title === commit.title || (!otherTask(each.title, commit.title) && !mine.some((other) => other !== commit && other.who === commit.who && other.title === each.title) && akin(each))))
    // Made anew: another date, the same title, and a file in common. Not the version of another commit of this branch.
    const anew = (byTitle.get(`${commit.author} ${commit.title}`) ?? []).filter((each) => !keys.has(each.who) && earlier(each) && akin(each))
    const seen = new Set([`${commit.tree} ${treeOf(commit.parents[0])}`])
    const all = [...same, ...anew].sort(before).filter((each) => {
      const key = `${each.tree} ${treeOf(each.parents[0])}`
      return !seen.has(key) && seen.add(key)
    })
    return [...all, commit]
  }

  /**
   * What new bases had done to `files` under the branch on which `commit` was made, when it was made: `{ moved, of }`, `of` a `Map(file, { came, went, hand })`. Of each
   * commit that stood below it then: the lines that the file got between the parent of its first version and the one it has there, those that it has no more, and whether a
   * hand worked in it on the way.
   */
  const movedBelow = (commit, files) => {
    const of = new Map([...files].map((file) => [file, { came: new Set(), went: new Set(), hand: false }]))
    const moves = new Map()
    const add = (old, now) => void moves.set(`${old} ${now}`, [old, now])
    // The same task stood on an older base: its commits were made into this one by hand (a squash, `--reset-author`), or it was begun anew.
    const base = baseOf(commit)
    const older = base === undefined ? undefined : elsewhere(commit).find(({ parents: [parent] }) => parent !== undefined && treeOf(parent) !== treeOf(base))
    if (older !== undefined) add(treeOf(older.parents[0]), treeOf(base))
    for (let each = known.get(commit.parents[0]); each !== undefined && !onMain.has(each.id); each = known.get(each.parents[0])) {
      if (each.parents.length === 0) break
      if (!under.has(each.id)) {
        if (each.parents.length > 1) under.set(each.id, { old: treeOf(each.parents[0]), now: each.tree, hands: new Set(each.parents.length > 2 ? names(treeOf(each.parents[0]), each.tree) : besideMerge(null, ...each.parents, each.tree).map(({ file }) => file)) })
        else {
          const first = versionsOf(each)[0]
          const [old, now] = [treeOf(first.parents[0]), treeOf(each.parents[0])]
          under.set(each.id, old === now ? null : { old, now, hands: new Set(step(first, each, new Map(), old).items.flatMap(({ hunks }) => hunks.map(({ file }) => file))) })
        }
      }
      const below = under.get(each.id)
      if (below === null) continue
      add(below.old, below.now)
      for (const [file, said] of of) said.hand ||= below.hands.has(file)
    }
    load([...moves.values()].flat().flatMap((tree) => [...files].map((file) => [tree, file])))
    for (const [old, now] of moves.values()) {
      for (const [file, said] of of) {
        const { came, went } = changedIn(old, now, file)
        for (const line of came) said.came.add(line)
        for (const line of went) said.went.add(line)
      }
    }
    return { moved: moves.size > 0, of }
  }
  const under = new Map()
  /** The commit of main on which the branch of `commit` stands, by first parents. */
  const baseOf = (commit) => {
    let each = commit
    while (each !== undefined && !onMain.has(each.id)) each = known.get(each.parents[0])
    return each?.id
  }
  /**
   * The commits of the same task that are neither on main nor in this branch, were made before `commit` and share a file with it: of each base the first one found, with
   * its base as its parent, the oldest base first.
   */
  const elsewhere = (commit) => {
    const byBase = new Map()
    for (const each of tasksIn(commit.title).flatMap((task) => byTask.get(task) ?? [])) {
      if (each.id === commit.id || each.parents.length !== 1 || before(each, commit) > 0) continue
      const base = baseOf(each)
      if (base !== undefined) byBase.set(base, [...(byBase.get(base) ?? []), each])
    }
    const own = filesOf(commit)
    return [...byBase].sort(([a], [b]) => depth(a) - depth(b)).filter(([, all]) => all.some((each) => filesOf(each).some((file) => own.includes(file)))).map(([base, [each]]) => ({ ...each, parents: [base] }))
  }
  const changedIn = (old, now, file) => {
    const key = `${idOf(old, file)} ${idOf(now, file)}`
    if (!lines.has(key)) {
      const [had, has] = [old, now].map((tree) => linesIn(tree, file))
      lines.set(key, { came: [...has.keys()].filter((line) => has.get(line) > (had.get(line) ?? 0)), went: [...had.keys()].filter((line) => !has.has(line)) })
    }
    return lines.get(key)
  }
  const lines = new Map()
  /** How often each line stands in the file; brackets and empty lines say nothing. */
  const linesIn = (tree, file) => {
    const id = idOf(tree, file)
    return texts.get(id) ?? texts.set(id, countOf(blobs.get(id).split("\n").map((line) => line.trim()).filter(speaks))).get(id)
  }
  const texts = new Map()
  const later = []
  const takenOut = (hunks) => hunks.reduce((sum, { minus }) => sum + minus.filter(speaks).length, 0)
  /** How many commits were held against a merge of git. */
  let held = 0
  const judge = (commit) => {
    if (commit.parents.length === 0) return [{ kind: "NOT JUDGED", how: "it has no parent", hunks: compare(git(["hash-object", "-t", "tree", "/dev/null"]).trim(), commit.tree) }]
    if (commit.parents.length === 2) {
      held++
      const hunks = besideMerge(null, ...commit.parents, commit.tree)
      return hunks.length === 0 ? [] : [{ kind: "HAND", how: "a merge: git's own merge of its parents, and what the commit has", hunks }]
    }
    if (commit.parents.length > 2) return [{ kind: "NOT JUDGED", how: `a merge of ${commit.parents.length} parents`, hunks: compare(treeOf(commit.parents[0]), commit.tree) }]
    const versions = versionsOf(commit)
    if (versions.some((each) => treeOf(each.parents[0]) !== treeOf(commit.parents[0]))) held++
    const ways = []
    const start = treeOf(versions[0].parents[0])
    const first = (version) => {
      const all = compare(start, version.tree)
      if (version.authored !== version.made) return { items: [{ kind: "NOT JUDGED", how: `git knows no earlier version than ${short(version)}, and that is not the first`, hunks: all }], out: 0 }
      const { moved, of } = movedBelow(version, new Set(all.map(({ file }) => file)))
      const isRed = ({ file, minus, plus }) => {
        const { came, went, hand } = of.get(file)
        return minus.some((line) => came.has(line.trim()) || (hand && speaks(line))) || plus.some((line) => went.has(line.trim()))
      }
      return {
        items: [{ kind: "NOT JUDGED", how: `${version === commit ? "it" : short(version)} was made after its branch or its task stood on another base, has no earlier version, and takes out what the new base brought, or brings what it took out`, hunks: moved ? all.filter(isRed) : [] }],
        out: takenOut(moved ? all.filter((hunk) => !isRed(hunk)) : all),
      }
    }
    /** The way with the least to read from the first version to the one at `i`. */
    const wayTo = (i) => {
      if (ways[i] !== undefined) return ways[i]
      if (i === 0) {
        const { items, out } = first(versions[0])
        return (ways[0] = { items: items.filter(({ hunks }) => hunks.length > 0), moved: new Set(), out })
      }
      let best = null
      // The nearest version first: from there it was made most of the time, and nothing is less to read than nothing.
      for (const j of [...new Set([...Array.from({ length: NEAREST }, (_, k) => i - 1 - k), 0])].filter((k) => k >= 0)) {
        // Each way begins with the first version.
        if (best !== null && cost(best.items) === cost(wayTo(0).items)) break
        const way = wayTo(j)
        if (best !== null && cost(way.items) >= cost(best.items)) continue
        const { items, moved, out } = step(versions[j], versions[i], way.moved, start)
        if (best === null || cost(way.items) + cost(items) < cost(best.items)) best = { items: [...way.items, ...items], moved: new Set([...way.moved, ...moved]), out: way.out + out }
      }
      return (ways[i] = best)
    }
    const { items, out: onTheWay, moved } = wayTo(versions.length - 1)
    // Never laid on another base: what it takes out now, with all amends.
    const out = moved.size === 0 && items.length === 0 ? takenOut(compare(treeOf(commit.parents[0]), commit.tree)) : onTheWay
    if (out > 0) later.push({ commit: short(commit), title: commit.title, out })
    return items
  }

  const words = namedIn(git(["log", "--format=%B", `${at}..${head}`]))
  let named = 0
  const items = mine.flatMap((commit) => judge(commit).map((item) => ({ commit: short(commit), title: commit.title, ...item }))).flatMap((item) => {
    const hunks = item.hunks.filter((hunk) => {
      const word = hashOf(hunk)
      if (!(words.get(word) > 0)) return true
      words.set(word, words.get(word) - 1)
      named++
      return false
    })
    return hunks.length === 0 ? [] : [{ ...item, hunks }]
  })
  for (const file of git(["diff", "--name-only", "-z", at, head]).split("\0")) if (file !== "") judged(file)
  return { items, named, unused: [...words].filter(([, count]) => count > 0).map(([word]) => word), left: [...left].sort(), commits: mine.length, held, later }
}

const LINES = 30
const cut = (line) => (line.length > 220 ? `${line.slice(0, 220)}…` : line)
const shown = (sign, lines) => [...lines.slice(0, LINES).map((line) => `      ${sign}${cut(line)}`), ...(lines.length > LINES ? [`      ${sign} … ${lines.length - LINES} more lines`] : [])]

/** The kinds of the files that nobody looked at: their first folder, or their name. */
const kindsOf = (files) => [...countOf(files.map((file) => MADE.exec(file)?.[0] ?? "files that are no text"))].map(([kind, count]) => `${count} of ${kind}`).join(", ")

export function main(argv, root = process.cwd()) {
  const options = {}
  for (let i = 0; i < argv.length; i += 2) {
    if ((argv[i] !== "--main" && argv[i] !== "--head") || argv[i + 1] === undefined) return void console.error(`check-lost-lines: ${argv[i]}: node scripts/check-lost-lines.mjs [--main <commit>] [--head <commit>]`) ?? 2
    options[argv[i].slice(2)] = argv[i + 1]
  }
  const { items, named, unused, left, commits, held, later } = madeByHand(root, options)
  if (later.length > 0) console.log("What these commits take out was never held against git's own merge:")
  for (const { commit, title, out } of later) console.log(`  ${commit} takes out ${out} line(s)  ${cut(title)}`)
  for (const { commit, title, kind, how, hunks } of items) {
    console.log(`\n${kind}  ${commit} ${cut(title)}\n  ${how}`)
    for (const hunk of hunks) console.log([`    ${hunk.file}  ${hashOf(hunk)}`, ...(hunk.conflict ? ["      git found a conflict in this file and left no mark in it (one side took it out), and the commit has what git left"] : []), ...shown("-", hunk.minus), ...shown("+", hunk.plus)].join("\n"))
    console.log(`  once each was read and is right: Read-by-hand: ${hunks.map(hashOf).join(" ")}`)
  }
  const said = `${commits} commits: ${held} held against git's own merge, ${commits - held} first made on their present base and compared with nothing${named === 0 ? "" : `; ${named} hunks that a commit says were read`}${left.length === 0 ? "" : `; not looked at: ${kindsOf(left)}`}`
  if (unused.length > 0) console.log(`check-lost-lines: Read-by-hand names what is not there: ${unused.join(" ")}`)
  if (items.length === 0) return void console.log(`check-lost-lines: nothing to read (${said})`) ?? 0
  console.log(`\ncheck-lost-lines: ${cost(items)} hunk(s) to read in ${new Set(items.map(({ commit }) => commit)).size} commit(s) (${said}).
HAND: git's own merge gives the lines with -, the commit has those with +. NOT JUDGED: nothing to compare the commit with, so this is what it changes. A rebase or a
join can have dropped a line of main or of another branch here. Read each; where it is right, a commit of the branch can say so with the line printed above, and it is not shown again (PROTOCOL §9.2).`)
  return 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
