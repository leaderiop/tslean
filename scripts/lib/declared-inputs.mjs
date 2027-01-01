/**
 * The test files of our own tools (T-P6-409). They start whole checks, queues and tracers, so `test-record.mjs` finds a reason
 * why they can have no key, and they ran in every check: 400 s of processor time for a change none of them can see. What
 * such a file depends on is declared here, in one of two ways. Everything a list of the tracer can hold still comes from the tracer.
 *
 * - `waives`: the file is traced as any other and its list is what it read. Only the reasons named here are no
 *   reason for it: the tool under test reads the load, a full disk or the processes, and the rows give it their own answers or accept each.
 *   Any other reason, also a new one, leaves the file without a key.
 * - `reads`: the file starts the tracer itself, so it cannot be traced, or it looks at the whole worktree without an answer that depends on it.
 *   Its list is written by hand: files, each with what it imports, and folders that end in `/` with all that is in them.
 *   `there` names files without their imports: those that it does not load.
 *
 * A LIST WRITTEN BY HAND CAN BE WRONG, so no run gives a key that does not prove it: the file runs in a view of the worktree in which
 * every tracked file outside its list is spoiled, every folder outside it has one name more, git is another, empty repository, and `.lake`
 * is empty (`startViews`). Is a path missing on the list, the run is red there, the file goes to vitest, and it has no key. A spoiled file is
 * still there, and a file that git ignores is not spoiled, so it runs a second time, in a view that has nothing but the list and the
 * installed packages: before the result is reused, and not when it is made (T-P6-849, `unproved.mjs`). NOT SEEN is an answer that is the same without the file, with a spoiled one and with the right one, and other for a further
 * text; and a file outside the repository that `outside` does not name.
 *
 * A tool that compares the times of files with the clock is red under another date (`test-record-clock.mjs`). With `clock: true` that is no reason
 * against a key: then only the age of a record (`MAX_AGE_MS`) bounds what a date can change. For such a file nothing else says so.
 *
 * This file is part of the keys of the declared files only: a change here ends no other record.
 */
import { spawnSync } from "node:child_process"
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { harmSince } from "./memory-scope.mjs"
import { git, sha256 } from "./record-key.mjs"
import { ABSENT, changedDuring, changedSince, commitOf, endingOf, FIRST_RED, firstRedOf, keyMaker, measure, runAlone, runEnvironment, settingsText, staticImports, worktree } from "./test-record.mjs"

const VERSION = sha256(readFileSync(fileURLToPath(import.meta.url)))

const LOAD = "reads how busy the machine is (/proc/stat)"
const PROCESSES = "lists the processes of the machine"
const DISK = "asks how full a disk is"
/** The rows of a queue give it the load it reads, or accept each. */
const QUEUE = [DISK, LOAD, "reads how busy the machine is (/proc/loadavg)", "reads how busy the machine is (/proc/pressure/memory)"]
/** Where the checks and these tests make their folders. Git ignores it. */
const SCRATCH = ".reports/tmp"
/** Waived, it hides no other path that changed. */
const SCRATCH_CHANGED = `${SCRATCH} changed while it ran`

/** What says how the packages, Lean and the worktree are set up. */
const SETUP = ["tests/known-failures.json", ".gitignore", "package.json", "pnpm-workspace.yaml", "tsconfig.base.json", "packages/tsconfig.json", "packages/*/package.json", "lean-toolchain", "lakefile.toml", "lake-manifest.json"]
/** The commands that these tests start, and what they or their libraries load by its path (T-P6-622). What each imports is on the list with it: `declaredList` follows that. */
const TOOLS = [
  "scripts/run-check.mjs", "scripts/heavy.mjs", "scripts/test-record.mjs",
  "scripts/same-installation.mjs", // lib/required-tools.mjs starts it for each command that uses the records (T-P6-729)
  ...["live-reporter.mjs", "vitest-error-reporter.mjs", "load-flakes.mjs", "test-record-run.mjs", "test-record-clock.mjs", "test-record-trace.c", "shared-modules-run.mjs", "shared-modules-plugin.mjs"].map((name) => `scripts/lib/${name}`),
  ...SETUP,
]

/**
 * What the system says about walls, beside the kernel and `bwrap`, which are in every key: the limits for each namespace that a wall unshares, the switches of Debian and
 * Ubuntu, AppArmor's text about `bwrap`, SELinux, seccomp, and the limits that a test inherits. With one of the namespaces at 0 there is no wall (T-P6-823).
 */
const WALL = [
  ...["user", "mnt", "pid", "net", "ipc", "uts", "cgroup"].map((name) => `/proc/sys/user/max_${name}_namespaces`),
  "/proc/sys/kernel/unprivileged_userns_clone", "/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "/etc/apparmor.d/bwrap-userns-restrict", "/sys/fs/selinux/enforce",
  "/proc/sys/kernel/seccomp/actions_avail", "/proc/self/limits",
]
/** A record that `read` a path with each of these ends has what it `holds` in its key, declared or not: a list of such tests by hand would miss the next one. */
const HELD_BY = [{ read: ["packages/cli/src/lean/wall.ts", "/bwrap"], holds: WALL }]
/** In a table of declarations: another such list, for a test. */
export const HELD = Symbol("held")

/** @type {Record<string, { waives: string[], clock?: true } | { reads: string[], there?: string[], clock?: true }>} */
export const DECLARED = {
  "tests/hand-mutants.test.ts": { waives: ["lists the processes of the machine", LOAD] },
  "tests/hand-mutants-answers.test.ts": { waives: ["lists the processes of the machine", LOAD] },
  "tests/hand-mutants-file.test.ts": { waives: ["lists the processes of the machine", LOAD] },
  "tests/pipe-12-lean-scripts.test.ts": { waives: [DISK, LOAD] },
  "tests/run-check-known-failures.test.ts": { waives: [DISK, LOAD, SCRATCH_CHANGED] },
  // They ask `ps` when a process has started, and that reads /proc/stat for the time of the last boot. No row reads how busy the machine is.
  // The gate refuses a full disk before it starts: such a run is red, and leaves no record.
  ...Object.fromEntries(["gate", "gate-landed-before", "gate-main-moved", "gate-merge", "gate-together", "gate-together-made", "check-slots", "with-main-lock"].map((name) => [`tests/${name}.test.ts`, { waives: [DISK, LOAD] }])),
  "tests/heavy-guards.test.ts": { waives: QUEUE },
  "tests/suite-record.test.ts": { waives: QUEUE, clock: true },
  // `scripts/record-tsir.mjs` runs vitest, whose global setup (`scripts/lib/leftovers.mjs`) looks for processes with the mark of that run, and reads the time for the age of
  // those that it names. tests/leftovers.test.ts: no process without the mark counts.
  "tests/recorded-tsir-faults.test.ts": { waives: [PROCESSES, "reads how busy the machine is (/proc/uptime)"] },
  // The test itself asks `ps` for the members of a group that it made. A row gives `membersOf` two lists.
  "packages/cli/test/helper-ends.test.ts": { waives: [PROCESSES] },
  // One row ends a command, and `runCommand` looks for what that had started, by a word of its own. tests/run-command.test.ts: nothing of another command.
  "packages/cli/test/ended-checker.test.ts": { waives: [PROCESSES] },
  // A library looks, while it is built, for the reader of this very test, by a folder that the test made. Behind the wall it must not find it, whoever else runs.
  "packages/cli/test/lean-wall-reach.test.ts": { waives: [PROCESSES] },
  "tests/load-flakes.test.ts": { reads: TOOLS },
  // The tracer stops each of its processes at each start and each file, so that `killTree`, which reads /proc and has 5 s, is not fast enough to be judged (T-P6-622).
  "tests/memory-scope.test.ts": { reads: [...TOOLS, "scripts/low.mjs"] },
  "tests/heavy-queue.test.ts": { waives: ["asks git about this repository", ...QUEUE] },
  "tests/test-record.test.ts": { reads: TOOLS, clock: true },
  "tests/test-reuse.test.ts": { reads: TOOLS, clock: true },
  "tests/test-reuse-answers.test.ts": { reads: [...TOOLS, "lean/TsLeanCorpus/External.lean"], clock: true },
  "tests/test-reuse-changes.test.ts": { reads: TOOLS, clock: true },
  // Its row about the check `script-tests` starts that script (T-P6-689), and three rows start the net, which draws with the random numbers of the tests (T-P6-749).
  "tests/test-reuse-commands.test.ts": { reads: [...TOOLS, "scripts/tests-of-packages.mjs", "scripts/net.mjs", "scripts/lib/leftovers-setup.mjs", "tests/support/random.ts"], clock: true },
  "tests/kept-results.test.ts": { reads: TOOLS, clock: true },
  // It runs generators under the tracer, in repositories that hold copies of the scripts of the gate (T-P6-718).
  "tests/made-record.test.ts": {
    reads: [...TOOLS, "scripts/make-recorded.mjs", "scripts/lib/step-record.mjs"],
    // It copies these, and a copy loads what is beside it: the lists of the gate there are its own, so the real ones are not read (T-P6-815).
    there: ["gate", "gate-together", "run-generators", "spec-changes", ...["file-time", "gate-paths", "gate-places", "gate-rebase", "handed-over", "left-files", "main-lock", "package-store", "required-tools", "spec-changes", "stress-lane"].map((name) => `lib/${name}`)].map((name) => `scripts/${name}.mjs`),
    clock: true,
  },
  "tests/declared-inputs.test.ts": { reads: TOOLS, clock: true },
  "tests/test-reuse-during.test.ts": { reads: TOOLS, clock: true },
  "tests/test-reuse-modules.test.ts": { reads: TOOLS, clock: true },
}
// It makes the list of each file that has one, so each path of these lists has to be there for it too, and asks of the others whether they are there.
const LISTED = Object.keys(DECLARED).filter((file) => DECLARED[file].reads !== undefined)
DECLARED["tests/declarations.test.ts"] = { reads: [...new Set(LISTED.flatMap((file) => [file, ...DECLARED[file].reads]))], there: Object.keys(DECLARED).filter((file) => !LISTED.includes(file)), clock: true }

/** Read outside the repository by git, pnpm and the shell. Of a traced file the tracer knows these. */
const outside = (home = os.homedir()) => ["/etc/gitconfig", "/etc/gitattributes", "/etc/npmrc", "/etc/passwd", ...[".gitconfig", ".npmrc", ".config/git/config", ".config/git/ignore", ".config/git/attributes", ".config/pnpm/rc", ".config/pnpm/config.yaml"].map((name) => path.join(home, name))]
/** Started by name. The shared part of a key says which Node, Lean and z3 there are, of these it says nothing: the text of the program does. */
const PROGRAMS = ["bash", "busctl", "bwrap", "cc", "git", "npx", "pnpm", "ps", "sh", "systemctl", "systemd-run", "tar"]
/** Every place where one is, or would be found before that. */
const programs = (root, env) => (runEnvironment(env).PATH ?? "").split(":").filter((dir) => path.isAbsolute(dir) && dir !== root && !dir.startsWith(`${root}/`)).flatMap((dir) => PROGRAMS.map((name) => path.join(dir, name)))

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const inScratch = (name) => name === SCRATCH || name.startsWith(`${SCRATCH}/`)

/** The text of a file of the system; null where there is none, or none for us. */
function textOf(name) {
  try {
    return readFileSync(name, "utf8")
  } catch {
    return null
  }
}

/** `keyMaker` for all test files: the keys of the declared ones hold this file too, and those of a reader what `HELD_BY` names. */
export function keysOf(tree, shared, texts, declared = DECLARED) {
  const held = declared[HELD] ?? HELD_BY
  const makers = new Map()
  const of = ({ file, looks }) => {
    const names = held.filter(({ read }) => read.every((end) => looks.some((name) => name.endsWith(end)))).flatMap(({ holds }) => holds)
    const isDeclared = Object.hasOwn(declared, file)
    const which = JSON.stringify([isDeclared, names])
    if (!makers.has(which)) makers.set(which, keyMaker(tree, [
      shared,
      ...(isDeclared ? [`declarations ${VERSION}`] : []),
      ...(names.length > 0 ? [`held ${JSON.stringify(names.map((name) => [name, textOf(name)]))}`] : []),
    ].join("\n"), texts))
    return makers.get(which)
  }
  return Object.assign((record) => of(record)(record), { marks: (record) => of(record).marks(record) })
}

/** The record of `measure`, whose key says nothing of what `HELD_BY` names: with it. A file that was changed since then has no key. */
function holding(root, record, { shared, texts }, declared) {
  if (record.key === null) return record
  const tree = worktree(root)
  if (keyMaker(tree, shared, texts)(record) !== record.key) return { ...record, key: null, none: "an input changed after it ran" }
  const keyOf = keysOf(tree, shared, texts, declared)
  return { ...record, key: keyOf(record), marks: keyOf.marks(record) }
}

/** `measure` for all test files. `views()` gives the views, made when the first file needs them; null where there can be none. */
export async function measureFile({ views, declared = DECLARED, ...options }) {
  const how = Object.hasOwn(declared, options.file) ? declared[options.file] : null
  if (how === null) {
    const record = await measure(options)
    return record.red === undefined ? holding(options.root, record, options, declared) : whatEnds({ ...options, declared }, record)
  }
  const record = how.reads === undefined ? await measure({ ...options, clock: how.clock !== true, ignores: how.waives.includes(SCRATCH_CHANGED) ? inScratch : undefined }) : await measureInView({ ...options, declared: how, table: declared, views: views() })
  if (record.red !== undefined) return whatEnds({ ...options, declared }, record, how.waives === undefined ? undefined : inScratch)
  return { ...(how.reads === undefined ? waive(options.root, record, how, options, declared) : record), declared: VERSION }
}

/** The mark of a record that this file made, for one that is written without a measurement. */
export const declaredMark = (file, declared = DECLARED) => (Object.hasOwn(declared, file) ? { declared: VERSION } : {})

/** The files of the repository that vitest loads before each test file of a project (`setupFiles`), from its settings. A package among them is in every key. */
const setupOf = (root, { setupFiles = [] } = {}) => [setupFiles].flat().map((name) => path.relative(root, path.resolve(root, name))).filter((name) => !name.startsWith("..") && existsSync(path.join(root, name)))

/**
 * The list of a file that is declared with `reads`: every path that is there now, with what it imports, and every folder; and what vitest loads for it by its `settings`, which
 * no declaration has to name (T-P6-519). Throws when a declared path is not there.
 *
 * @param {string} root @param {any} tree @param {string} file @param {{ reads: string[], there?: string[] }} how
 * @param {NodeJS.ProcessEnv} [env] @param {{ setupFiles?: string | string[] }} [settings]
 */
export function declaredList(root, tree, file, { reads, there = [] }, env = process.env, settings = {}) {
  const imports = new Map()
  const looks = new Set()
  const load = (name) => staticImports(tree, name, imports).forEach((each) => looks.add(each))
  for (const name of [file, ...setupOf(root, settings)]) load(name)
  for (const name of [...outside(), ...programs(root, env)]) looks.add(name)
  const lists = new Set([""])
  const whole = (dir) => {
    lists.add(dir)
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.name === "node_modules") continue
      if (entry.isDirectory()) whole(`${dir}/${entry.name}`)
      else looks.add(`${dir}/${entry.name}`)
    }
  }
  for (const name of there) looks.add(name)
  for (const name of reads) {
    if (name.endsWith("/")) whole(name.slice(0, -1))
    else if (name.includes("*")) {
      const [dir, rest] = name.split("/*/")
      for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) if (entry.isDirectory()) looks.add(`${dir}/${entry.name}/${rest}`)
    } else if (existsSync(path.join(root, name))) load(name)
    else throw new Error(`${name} is declared for ${file} and is not there`)
  }
  return { looks: [...looks].sort(compare), lists: [...lists].sort(compare) }
}

/** A record of a traced run with the declared reasons waived: with a key when none is left. */
function waive(root, record, { waives }, { shared, texts }, declared) {
  if (record.none !== null && record.none.split("; ").some((reason) => !waives.includes(reason))) return record
  const [looks, lists] = [record.looks, record.lists].map((names) => names.filter((name) => !inScratch(name)))
  return withKey(root, { ...record, looks, lists }, { shared, texts }, declared)
}

/**
 * What a red run read, in `read`, with the `inputs` that a verdict about it holds for: those that a key of a green run would be made of (T-P6-638).
 * They are taken now and not when vitest has answered, so a repair in between ends the verdict. Null when somebody changed a file of the
 * repository while the run went on, or when nobody knows what was read: then there is nothing that a verdict could hold for. What git does
 * not know (a temporary file, a counter outside the worktree) is most often the run's own: the verdict holds it as it is after the run,
 * which may not be what the run saw, and only its next change ends the verdict.
 */
function whatEnds({ root, shared, texts, declared }, { read, ...red }, ignores = () => false) {
  if (read === undefined) return { ...red, read: null }
  const tree = worktree(root)
  const [looks, lists] = [read.looks, read.lists].map((names) => names.filter((name) => !ignores(name)))
  const keyOf = keysOf(tree, shared, texts, declared)
  const what = { file: red.file, looks, lists }
  // First the texts, then whether one of them changed.
  const ends = { looks, lists, inputs: keyOf(what), marks: keyOf.marks(what) }
  const own = new Set(git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0").filter((name) => name !== ""))
  const changed = changedDuring(root, tree, read, read.startedAt, (name) => !own.has(name) || ignores(name)) !== undefined || cameOrWent(root, tree, own, new Set(lists), read.startedAt)
  return { ...red, read: changed ? null : ends }
}

/** Did one of the files `own` come into a folder of `lists` since `startedAt`, alone or with a folder of its own, or leave one? The time of the folder alone says it for every temporary file too. */
function cameOrWent(root, tree, own, lists, startedAt) {
  const since = (name, listed) => changedSince(path.resolve(root, name), startedAt, listed)
  for (const file of own) {
    for (let name = file; name !== "."; name = path.dirname(name)) {
      const dir = path.dirname(name) === "." ? "" : path.dirname(name)
      if (!lists.has(dir)) continue
      if (tree.state(name) === ABSENT) {
        if (since(dir, true)) return true
      } else if (name === file ? since(file, false) : statSync(path.resolve(root, name), { throwIfNoEntry: false })?.birthtimeMs >= startedAt - 20) return true
    }
  }
  return false
}

/** First the texts, then whether one of them changed after the start of the run, as `measure` does. */
function withKey(root, record, { shared, texts }, declared) {
  const { file, looks, lists } = record
  const keyOf = keysOf(worktree(root), shared, texts, declared)
  const key = keyOf({ file, looks, lists })
  const marks = keyOf.marks({ file, looks, lists })
  const listed = new Set(lists)
  // Every run makes and removes folders in the root. Its names were compared (`measureInView`), or the tracer saw the change.
  const changed = [...looks, ...lists].find((name) => name !== "" && changedSince(path.resolve(root, name), record.startedAt, listed.has(name)))
  return changed === undefined ? { ...record, none: null, key, marks } : { ...record, none: `${changed} changed while it ran`, key: null, marks }
}

export const SPOILED = "SPOILED: no test that is skipped may read this file )]}\u0000\n"

/** Can this machine lay one folder over another? */
export const canSpoil = () => process.platform === "linux" && spawnSync("bwrap", ["--dev-bind", "/", "/", "true"]).status === 0

/**
 * Does a living process use a view in this folder, though its maker has ended? A killed run can leave its test file alive for a moment. The kernel does not show whose folders
 * an overlay is made of, so each view lays its folder `used` over itself, which stands among the mounts of all that run in it; before that the path stands in the command of `bwrap`.
 */
function inUse(folder) {
  const own = readlinkSync("/proc/self/ns/mnt")
  return readdirSync("/proc").some((pid) => {
    if (!/^\d+$/.test(pid)) return false
    try {
      if (readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(`${folder}/`)) return true
      return readlinkSync(`/proc/${pid}/ns/mnt`) !== own && readFileSync(`/proc/${pid}/mountinfo`, "utf8").includes(`${folder}/`)
    } catch {
      return false // It has ended, or is of another user.
    }
  })
}

/**
 * What lies below the folders `layers`: each path with its inode and the time of its last change. A run changes nothing there, since the view takes its
 * writes. When it is another text after the run, somebody took files of the view away or put others in their place.
 */
const layersNow = (layers) =>
  layers.flatMap((layer) => [layer, ...readdirSync(layer, { recursive: true }).map((name) => path.join(layer, name))].map((each) => {
    const { ino, ctimeNs } = lstatSync(each, { bigint: true })
    return `${each} ${ino} ${ctimeNs}`
  })).sort().join("\n")

/**
 * Views of the worktree for one test file each: `view(file, list, { alone })` gives the command to put before the run, `spoiled`, the
 * number of files that are not to be read, `whole()`, whether the view is still the one that was made, and `remove`. `textOf(file)` is what a file outside the list says. With `alone` git and `.lake` are empty too; with `gone` nothing is there that is not on the list, but for the installed packages.
 */
export function startViews(root, directory, textOf = () => SPOILED) {
  // The layers of an overlay may not lie in one another.
  if (!path.relative(root, directory).startsWith("..")) throw new Error("the folder of records is inside the worktree")
  const tracked = git(root, ["ls-files", "-z"]).split("\0").filter((file) => file !== "")
  const folders = new Set()
  for (const file of tracked) for (let dir = path.dirname(file); dir !== "." && !folders.has(dir); dir = path.dirname(dir)) folders.add(dir)
  // What cannot be removed stays for the next run, which finds it as one that a killed run left: it makes no run red (T-P6-756).
  const remove = (folder) => {
    // The kernel leaves a folder without rights in the work folder of an overlay.
    spawnSync("chmod", ["-R", "u+rwX", folder])
    try {
      rmSync(folder, { recursive: true, force: true })
    } catch {
      // A view that starts just now has got such a folder again, or somebody else is removing it.
    }
  }
  const write = (base, file, content, mode) => {
    mkdirSync(path.dirname(path.join(base, file)), { recursive: true })
    writeFileSync(path.join(base, file), content, { mode })
  }
  // What a killed run left.
  for (const name of readdirSync(directory)) {
    const [, pid] = /^prove-(\d+)(?:-|$)/.exec(name) ?? []
    if (pid !== undefined && !existsSync(`/proc/${pid}`) && !inUse(path.join(directory, name))) remove(path.join(directory, name))
  }
  // The letters after the number: a left folder of an earlier process with this very number may still be there.
  const place = mkdtempSync(path.join(directory, `prove-${process.pid}-`))
  const spoiled = path.join(place, "spoiled")
  const other = path.join(place, "git")
  try {
    for (const file of tracked) write(spoiled, file, textOf(file))
    mkdirSync(other)
    git(other, ["init", "-q"])
    git(other, ["-c", "user.name=spoiled", "-c", "user.email=spoiled@localhost", "commit", "-q", "--allow-empty", "--no-verify", "-m", "spoiled"])
  } catch (error) {
    remove(place)
    throw error
  }
  const shared = layersNow([spoiled])
  let number = 0
  return {
    view(file, { looks, lists }, { alone = false, gone = false } = {}) {
      const known = new Set(looks)
      const listed = new Set(lists)
      const view = path.join(place, String(++number))
      const [real, upper, work, used] = ["real", "upper", "work", "used"].map((name) => path.join(view, name))
      for (const dir of [real, upper, work, used]) mkdirSync(dir, { recursive: true })
      // These scripts make the run.
      const mine = tracked.filter((name) => known.has(name) || name.startsWith("scripts/lib/test-record") || name === "scripts/lib/record-key.mjs")
      // A file git does not know yet may be on the list too.
      for (const name of looks) if (!path.isAbsolute(name) && !name.startsWith("..") && !mine.includes(name) && statSync(path.join(root, name), { throwIfNoEntry: false })?.isFile()) mine.push(name)
      for (const name of mine) {
        const stat = statSync(path.join(root, name))
        write(real, name, readFileSync(path.join(root, name)), stat.mode)
        utimesSync(path.join(real, name), stat.atime, stat.mtime)
      }
      // The key of every file holds the settings as far as they concern it, so the run gets no more of them.
      if (!known.has("vitest.config.ts") && tracked.includes("vitest.config.ts")) {
        write(real, "vitest.config.ts", settingsText(readFileSync(path.join(root, "vitest.config.ts"), "utf8"), file).split("\n").map((line) => (/^\w+ \S+\.test\.ts$/.test(line) ? `  "${file}",` : line)).join("\n"))
      }
      if (!gone) for (const dir of folders) if (!listed.has(dir)) write(real, `${dir}/zz-spoiled.test.ts`, SPOILED)
      if (alone) write(real, ".git", `gitdir: ${other}/.git\n`)
      const empty = alone && !gone && existsSync(path.join(root, ".lake")) ? ["--tmpfs", path.join(root, ".lake")] : []
      // The temporary folder of the run may be in the worktree. It is no input, and a test that makes a view of its own needs it as it is: no overlay goes on an overlay.
      const temporary = realpathSync(os.tmpdir())
      const own = temporary.startsWith(`${root}/`) ? ["--bind", temporary, temporary] : []
      const layers = gone ? [real] : [root, spoiled, real]
      const packages = gone ? ["", ...readdirSync(path.join(root, "packages")).map((name) => `packages/${name}/`)].map((dir) => path.join(root, `${dir}node_modules`)).filter((dir) => existsSync(dir)).flatMap((dir) => ["--bind", dir, dir]) : []
      const made = layersNow([real])
      return {
        wrap: ["bwrap", "--dev-bind", "/", "/", ...layers.flatMap((layer) => ["--overlay-src", layer]), "--overlay", upper, work, root, "--ro-bind", used, used, ...empty, ...packages, ...own, "--chdir", root],
        spoiled: tracked.filter((name) => !mine.includes(name)).length,
        known,
        whole: () => {
          try {
            return layersNow([spoiled]) === shared && layersNow([real]) === made
          } catch {
            return false // Something of it is gone.
          }
        },
        remove: () => remove(view),
      }
    },
    remove: () => remove(place),
  }
}

/**
 * The files of the worktree that `output` names and `list` does not have, as `a and b`, or null when it names none: then the test kept to itself what it missed. Five are enough to find the
 * line of the declaration.
 */
function unlistedIn(root, output, { looks, lists }) {
  const has = new Set([...looks, ...lists])
  const tracked = new Set(git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0"))
  const names = (output.match(/[\w@.+/[\]-]+/g) ?? []).map((name) => path.relative(root, path.resolve(root, name.replace(/\.$/, ""))))
  const missing = [...new Set(names)].filter((name) => name !== "" && tracked.has(name) && !has.has(name)).slice(0, 5)
  return missing.length === 0 ? null : missing.join(" and ")
}

/** The record that a proof gives: the result of the first run, with its times, so that a mark or an age that ends that run ends the record too. */
const ofFirst = (made, { key, startedAt, endedAt, root, commit }) => (made.key === key ? { ...made, startedAt, endedAt, root, commit } : { ...made, none: "an input changed after its first run", key: null })

/**
 * Runs a file that is declared with `reads` in its view, and returns its record as `measure` does. A skipped test may be one that cannot
 * run in a view: then there is no key.
 *
 * `prove: false`: only the first run, and the record says that it is `unproved` (./unproved.mjs). `half`: such a result with these inputs, so only the second run is left. `twice`: a second run that is red
 * is made once more, for who turns red by it. Of a red second run, `refutes` says whose first run it was, and which files its output names that the list does not have.
 */
async function measureInView({ root, file, settings, shared, texts, env = process.env, signal, views, declared, table, kills, limitMs, firstRed, prove = true, half = null, twice = false }) {
  const harm = harmSince(kills)
  // Before the view is made: it holds the texts of now, and a change after this moment ends the key.
  const startedAt = Date.now()
  const before = worktree(root)
  const names = before.names("")
  const list = declaredList(root, before, file, declared, env, settings)
  let whole = true
  const inView = async (how, clock) => {
    const view = views.view(file, list, { alone: true, ...how })
    try {
      const run = await runAlone({ root, file, settings, env, signal, wrap: view.wrap, clock, limitMs })
      whole &&= view.whole()
      return run
    } finally {
      view.remove()
    }
  }
  const none = []
  // The first run has proved its own list, and no other.
  const first = half !== null && JSON.stringify([half.looks, half.lists]) === JSON.stringify([list.looks, list.lists]) ? half : null
  let run = first === null ? await inView({}, declared.clock !== true) : { green: true, retried: 0, ms: first.ms, counts: first.counts, memory: first.memory }
  if (!run.green && declared.clock !== true && run.spent === null) {
    none.push(FIRST_RED)
    firstRed?.(firstRedOf(file, run))
    run = await inView({}, false)
  }
  const read = { ...list, installed: [], seen: new Map(), startedAt }
  if (!run.green) return { file, red: run.output.slice(-4000), output: run.output, ending: endingOf(run), spent: run.spent, ms: run.ms, read }
  const { ms, counts } = run
  const proves = prove || first !== null
  const isProof = (one) => one.green && JSON.stringify(one.counts) === JSON.stringify(counts)
  let gone = proves ? await inView({ gone: true }, false) : { green: true, spent: null, counts, retried: 0 }
  if (twice && gone.spent === null && !isProof(gone)) gone = await inView({ gone: true }, false)
  // That it did not end, or left a process alive, says nothing about its list.
  if (gone.spent !== null) return { file, red: gone.output.slice(-4000), output: gone.output, ending: endingOf(gone), spent: gone.spent, ms: ms + gone.ms, read }
  // A view that did not stay as it was made says nothing about the list.
  const refutes = isProof(gone) || !whole || worktree(root).names("") !== names ? undefined : { ...(first ?? { root, commit: commitOf(root) }), missing: unlistedIn(root, gone.output, list) }
  if (!isProof(gone)) return { file, refutes, red: `red without the files outside its declared list\n${gone.output.slice(-4000)}`, output: gone.output, ending: endingOf(gone), ms: ms + gone.ms, read }
  if (run.retried + gone.retried > 0) none.push("a test was green only at a later try")
  // The files beneath showed through, or files of the list were missing: neither run says what the list is worth.
  if (!whole) none.push("its view was changed while it ran")
  if (counts.skipped > 0) none.push("a test is skipped where the other files are spoiled")
  if (worktree(root).names("") !== names) none.push("the names in the root changed while it ran")
  const memory = Math.max(run.memory ?? 0, gone.memory ?? 0) || undefined
  // `provedMs`: the second run holds a place as the first one does, so the output names it (T-P6-719).
  const record = { file, counts, ms, provedMs: gone.ms, memory, startedAt, endedAt: Date.now(), root, commit: commitOf(root), self: worktree(root).state(file), none: none.join("; ") || null, key: null, ...list }
  const made = record.none === null ? withKey(root, record, { shared, texts }, table) : record
  const keyed = made.key === null || (proves && first === null) ? made : first === null ? { ...made, unproved: true } : ofFirst(made, first)
  const harmed = harm() // the last question: every run is over
  return harmed === null ? keyed : { ...keyed, harmed }
}
