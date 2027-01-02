/**
 * What each test file reads, and so which test files a change can affect (T-P6-374, D-33). `test-reuse.mjs` decides with it
 * what a check runs (T-P6-375); `scripts/test-record.mjs` measures, and checks whether what was skipped was right.
 *
 * `measure` runs one test file in a process of its own under a tracer (`test-record-trace.c`), which sees every file the
 * run looks at, in whatever process: the TypeScript compiler, Lean and git too. The list is the test file's record. The
 * key of a test file is a hash of the state of everything on its list, and of what every test shares: the tools, the
 * installed packages, the environment, the settings of vitest. As long as the key is the same, a run that depends on
 * nothing else does the same again, step by step. The list holds
 *
 * - the content of each file that was opened or asked about, of the test, of what it imports, of a fixture;
 * - each path that was looked for and not found, because a file there would be found the next time;
 * - the names in each folder that was listed;
 * - the static imports of the test file, followed through the repository: a second net under the first one. An `import("x")` is followed
 *   only when the run opened its target (`staticImports`).
 *
 * There is no key, with the reason, and the test file always runs, when the run
 *
 * - was not green, or was green only when a test was tried again, or was never measured, or is older than `MAX_AGE_MS`;
 * - asked git about this repository, or made a socket of a network;
 * - read how busy the machine is, or which processes it has, or does not pass when the date is another one (`test-record-clock.mjs`);
 * - saw a file change while it ran.
 *
 * What a build of Lean leaves in `.lake/build` counts as the sources it is made from, and what was looked for there and is not built, as missing. What the run itself wrote is no input.
 *
 * The environment in the key is the one the run gets (`runEnvironment`), a fixed list: what only says who started it, and how, is not
 * handed on, so no test can see it and the gate and the check of main have the same key for the same tree.
 *
 * Not in the key, because no list can hold it: what another test file leaves behind in the memory of a shared vitest worker
 * (`isolate: false`). A test file that depends on it is wrong in itself; the run without reuse, once a day, finds it (D-33).
 */
import { execFile, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, existsSync, globSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { timeOfFiles } from "./file-time.mjs"
import { counts as isCurrent, mark, newRun } from "./marks.mjs"
import { describeLeft, endMarked, LEFT_GRACE_MS, MARK as RUN_MARK, newMark, readLeft } from "./leftovers.mjs"
import { endOf, harmSince, killTree, LIVE_DIR, noteLive, watchTree } from "./memory-scope.mjs"
import { environment, git, installedPackages, isGiven, isInstalled, keyScript, machine, MAX_AGE_MS, pathOfTests, recordDirectoryOf, sha256, toolVersions } from "./record-key.mjs"

export { git, MAX_AGE_MS }

const HERE = import.meta.dirname
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Where records are kept, or null when none may be read or written. */
export const recordDirectory = (env = process.env) => recordDirectoryOf("test-record", env)

// --- the test files and their settings --------------------------------------

const isGlob = (pattern) => /[*?[\]{}()!]/.test(pattern)

/** Every test file with the settings of its vitest project, whose name is `project`, from `vitest.config.ts` of `root`: `Map<file, settings>`. */
export async function testFiles(root) {
  const { default: config } = await import(pathToFileURL(path.join(root, "vitest.config.ts")).href)
  const files = new Map()
  for (const { test } of config.test.projects) {
    const { name, include, exclude, sequence, maxWorkers, fileParallelism, tags, ...rest } = test
    // The tags of a gherkin project come from its feature files: the run reads them itself, so that they are on the list.
    const settings = { project: name, isolate: config.test.isolate, pool: config.test.pool, ...rest, ...(tags === undefined ? {} : { tags: "features/**/*.feature" }) }
    // Most patterns are the names of single files, and a search for each of them takes seconds in all.
    const found = include.flatMap((pattern) => (isGlob(pattern) ? globSync(pattern, { cwd: root }) : existsSync(path.join(root, pattern)) ? [pattern] : []))
    const excluded = new Set(exclude)
    const patterns = exclude.filter(isGlob)
    for (const file of found) {
      if (excluded.has(file) || patterns.some((pattern) => path.matchesGlob(file, pattern)) || file.includes("node_modules")) continue
      if (files.has(file)) throw new Error(`${file} is in two vitest projects`)
      files.set(file, settings)
    }
  }
  return new Map([...files].sort(([a], [b]) => compare(a, b)))
}

/** A line of a list of test files, as `SPAWNING_TESTS` has one per file. */
const LISTED_TEST = /^\s*"([^"]+\.test\.ts)",?\s*(?:\/\/.*)?$/

/** A comment that a tool may read: `@ts-expect-error`, `@__PURE__`, `# sourceMappingURL`. */
const FOR_A_TOOL = /^[\s*!]*[@#]/

/** The parser that vitest brings with it (vite, rolldown), null where it cannot be loaded. That is said once: every comment counts then, which ends more results and never fewer. */
let parser
function loadParser() {
  if (parser !== undefined) return parser
  try {
    parser = ["vitest", "vite", "rolldown/utils"].reduce((require, name) => createRequire(require.resolve(name)), createRequire(import.meta.url))("rolldown/utils")
  } catch (error) {
    parser = null
    console.error(`test-record: comments in the settings of vitest count as code, since the parser cannot be loaded: ${String(error.message).split("\n")[0]}`)
  }
  return parser
}

/**
 * `text` without the lines that hold nothing but comments (T-P6-699). The parser says what is a comment, so a line of a template or of a string that looks like
 * one stays. So does a comment behind code, one for a tool, and the whole of a text that does not parse, or that nothing here can parse.
 */
function withoutCommentLines(text) {
  const parsed = loadParser()?.parseSync("settings.ts", text)
  if (parsed === undefined || parsed.errors.length > 0) return text
  const ranges = parsed.comments.filter(({ value }) => !FOR_A_TOOL.test(value))
  let start = 0
  return text.split("\n").filter((line) => {
    const from = start
    start += line.length + 1
    const within = ranges.filter((range) => range.start <= from + line.length && range.end > from)
    return within.length === 0 || line.split("").some((char, at) => char.trim() !== "" && !within.some((range) => range.start <= from + at && from + at < range.end))
  }).join("\n")
}

/** The last answers of `withoutCommentLines`: each key asks for the same few texts. */
const uncommented = new Map()

/**
 * The text of a settings file as far as it concerns `file`: without the lines that name another test file in a list, and with
 * the name of the list before a line that names this one. A new test file is a line in such a list, and changes no other test.
 * Nor does a comment line that says why it stands there; a comment behind code counts.
 */
export function settingsText(text, file) {
  if (!uncommented.has(text)) uncommented.set(text, withoutCommentLines(text))
  let list = ""
  return uncommented.get(text)
    .split("\n")
    .flatMap((line) => {
      list = /^export const (\w+)/.exec(line)?.[1] ?? list
      const listed = LISTED_TEST.exec(line)?.[1]
      return listed === undefined ? [line] : listed === file ? [`${list} ${file}`] : []
    })
    .join("\n")
}

// --- the state of a tree ----------------------------------------------------

/** What is at a path: `-` nothing, `d` a folder, else the content (and whether it can be started); of a link, its text and what is there. */
export const ABSENT = "-"
/** No declaration may waive it. */
export const SKIPPED = "a test was skipped"
const FOLDER = "d"
const blob = (content) => createHash("sha1").update(`blob ${content.length}\0`).update(content).digest("hex")

/** The files as they are now. Each path is looked at once. Paths are relative to `root`, or absolute outside it. */
export function worktree(root) {
  const states = new Map()
  const lists = new Map()
  const guarded = (read) => {
    try {
      return read()
    } catch (error) {
      return ["ENOENT", "ENOTDIR", "ELOOP"].includes(error.code) ? ABSENT : `unreadable ${error.code}`
    }
  }
  const behind = (place) => {
    const stat = statSync(place)
    if (stat.isDirectory()) return FOLDER
    if (!stat.isFile()) return "other"
    return `${blob(readFileSync(place))}${stat.mode & 0o100 ? "x" : ""}`
  }
  const look = (file) => {
    const place = path.resolve(root, file)
    return guarded(() => (lstatSync(place).isSymbolicLink() ? `link ${blob(readlinkSync(place, "buffer"))} ${guarded(() => behind(place))}` : behind(place)))
  }
  const list = (dir) => {
    try {
      return sha256(readdirSync(path.resolve(root, dir), { withFileTypes: true }).filter(({ name }) => !(dir === "" && name === ".tmp")).map((entry) => `${entry.name}${entry.isDirectory() ? "/" : entry.isSymbolicLink() ? "@" : ""}`).sort(compare).join("\0"))
    } catch (error) {
      return `unreadable ${error.code}`
    }
  }
  const once = (known, make) => (key) => {
    if (!known.has(key)) known.set(key, make(key))
    return known.get(key)
  }
  return {
    state: once(states, look),
    names: once(lists, list),
    text: (file) => {
      try {
        return readFileSync(path.resolve(root, file), "utf8")
      } catch {
        return null
      }
    },
  }
}

/** The files of a commit, with the same answers as `worktree`. A path git does not have (ignored, or outside) is the same in every commit. */
export function committed(root, commit) {
  const files = new Map()
  const links = new Map()
  const folders = new Map([["", new Set()]])
  for (const entry of git(root, ["ls-tree", "-r", "-z", commit]).split("\0")) {
    const [, mode, id, file] = /^(\d+) \w+ (\w+)\t(.*)$/s.exec(entry) ?? []
    if (file === undefined) continue
    if (mode === "120000") links.set(file, id)
    else files.set(file, `${id}${mode === "100755" ? "x" : ""}`)
    for (let name = file, leaf = mode === "120000" ? "@" : ""; name !== ""; leaf = "/") {
      const parent = path.dirname(name) === "." ? "" : path.dirname(name)
      const known = folders.has(parent)
      if (!known) folders.set(parent, new Set())
      folders.get(parent).add(`${path.basename(name)}${leaf}`)
      if (known) break
      name = parent
    }
  }
  const texts = new Map()
  const state = (file, seen = 0) => {
    const link = links.get(file)
    if (link === undefined) return files.get(file) ?? (folders.has(file) ? FOLDER : ABSENT)
    return `link ${link} ${seen > 40 ? ABSENT : state(path.join(path.dirname(file), git(root, ["cat-file", "blob", link])), seen + 1)}`
  }
  return {
    state: (file) => state(file),
    names: (dir) => (folders.has(dir) ? sha256([...folders.get(dir)].sort(compare).join("\0")) : ABSENT),
    text: (file) => {
      if (!files.has(file)) return null
      if (!texts.has(file)) texts.set(file, git(root, ["cat-file", "blob", files.get(file).replace(/x$/, "")]))
      return texts.get(file)
    },
  }
}

// --- static imports ---------------------------------------------------------

/** White space as TypeScript reads it, or a comment, each of them whole: so there is one way to read a gap, also a line of a hundred slashes. */
const COMMENT = String.raw`\/\*(?:[^*]|\*(?!\/))*\*\/|\/\/[^\n\r\u2028\u2029]*(?:[\n\r\u2028\u2029]|$)`
const SPACE = String.raw`[\s\u0085\u200b]|${COMMENT}`
/**
 * The name of a module in quotes, and the word before it. In TypeScript no import has another word there: `from`, `import`, `import(`, `import.defer(`, `import.source(` or `require(`,
 * with more brackets or `?.` if somebody likes. The reader looks for no more, and not for where a statement begins or ends: so it takes what a comment or a text says too, which costs a
 * run at the most. It passes over nothing but the word itself, so no quote in a comment hides the import after it (T-P6-590).
 */
const NAMED = new RegExp(String.raw`(?<![\w$])(from|import(?:(?:${SPACE})*\.(?:${SPACE})*(?:defer|source)(?![\w$]))?|require)(?=((?:${SPACE}|[().?])*(["'${"`"}]))((?:\\(?:\r\n|[^])|(?!\3)[^\\\n\r])*)\3)`, "g")
/**
 * What stands before that name, where it is plain: it begins its line, and has no other word outside its braces, and in them no quote, no comment and no brace. So it lies in one text or
 * comment, or in none, and is what it looks like. An import that is written in another way is one of values, and nobody says which.
 */
const PLAIN = [
  /^[ \t]*(?:import|export)\s+(type)\s+(?:\{[^{}"'`/\\]*\}|\*(?:\s*as\s+[\w$]+)?|[\w$]+)\s*from\s*(?=["'])/gm,
  /^[ \t]*(?:import|export)()\s*\{([^{}"'`/\\]*)\}\s*from\s*(?=["'])/gm,
  /^[ \t]*(?:export\s+)?(?:const|let|var)()\s*\{([^{}"'`/\\=]*)\}\s*=\s*await\s+import\s*\(\s*(?=(["'])[^"'\\\n]*\3\s*\)[ \t]*(?:;|\r?\n\s*[\w$}]|\s*$(?![^])))/gm,
]
const ESCAPE = /\\(?:u\{0*(10[\da-fA-F]{4}|[\da-fA-F]{1,5})\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|(\r\n|[^]))/g
const ESCAPED = { n: "\n", t: "\t", r: "\r", b: "\b", v: "\v", f: "\f", 0: "\0", "\n": "", "\r": "", "\r\n": "", "\u2028": "", "\u2029": "" }

/** The names that braces take from a module, as they are called there, without those marked `type`; null when one is no plain word. */
function bracesOf(braces) {
  const parts = braces.split(",").map((part) => part.trim()).filter((part) => part !== "" && !/^type\s+(?!as\s+[\w$]+$)/.test(part))
  const names = parts.map((part) => /^([\w$]+)(?:\s+as\s+[\w$]+|\s*:\s*[\w$]+)?$/.exec(part)?.[1])
  return names.includes(undefined) ? null : names
}

/**
 * Each import that `text` can have, in its order: `{ specifier, types, lazy, names, start, end }`. `types`: of types only, which no run loads; `lazy`: an `import("x")`; `names`: what it takes
 * of the module, null for the whole of it, its default, or where that is not plain (so null is always right to give); `start` and `end`: where it stands, at least from the word before the name of the module to that name.
 * An `import(x)` whose name the program makes is not here, nor a module that something else loads by its name (`vi.importActual("x")`). The tracer sees what such a run opens, and of a
 * file without a trace the run in a spoiled worktree proves the list.
 */
export function importsOf(text) {
  const plain = new Map(PLAIN.flatMap((form) => [...text.matchAll(form)]).map((match) => [match.index + match[0].length, { start: match.index, types: match[1] === "type", names: match[2] === undefined ? null : bracesOf(match[2]) }]))
  return [...text.matchAll(NAMED)].map((match) => {
    const [, word, between, , name] = match
    const at = match.index + word.length + between.length
    const specifier = name.replace(ESCAPE, (_, long, four, two, one) => (one === undefined ? String.fromCodePoint(Number.parseInt(long ?? four ?? two, 16)) : ESCAPED[one] ?? one))
    const lazy = word.startsWith("import") && between.replace(new RegExp(COMMENT, "g"), "").includes("(")
    return { specifier, lazy, end: at + name.length + 1, ...(plain.get(at - 1) ?? { start: match.index, types: false, names: null }) }
  })
}

/**
 * The files of the repository that `file` can reach by imports, itself included. With `opened`, the files that a run opened, an `import("x")`
 * is followed only to a target that is among them (T-P6-519).
 *
 * That is enough for the list of that run: whether an `import("x")` happens is decided by code and data that the run read before it, and these are on the
 * list. While they are the same, a run does not load the module either, and what is behind it can change nothing. When one of them changes, the test
 * file runs, and gets a new list. One that happens only sometimes, by time or load, would be missed: the only one in the sources of the packages
 * (`packages/cli/src/pipeline/extract.ts`) follows the path of the code. That a file is asked about is no sign: Vite looks up the target of each `import("x")` it translates, loaded or
 * not. An `import … from "x"` needs no such question, since it is always loaded. Who has no run to ask gives no `opened` and gets every import.
 *
 * @param {ReturnType<typeof worktree>} tree @param {string} file @param {Map<string, Map<string, boolean>>} [known] @param {ReadonlySet<string> | null} [opened]
 */
export function staticImports(tree, file, known = new Map(), opened = null) {
  const direct = (from) => {
    if (known.has(from)) return known.get(from)
    /** Each target, and whether only an `import("x")` names it. */
    const next = new Map()
    known.set(from, next)
    for (const { specifier, types, lazy } of importsOf(tree.text(from) ?? "")) {
      if (types) continue
      const to = resolveImport(tree, from, specifier)
      if (to !== null) next.set(to, lazy && next.get(to) !== false)
    }
    return next
  }
  const seen = new Set([file])
  for (const from of seen) for (const [to, lazy] of direct(from)) if (!lazy || opened === null || opened.has(to)) seen.add(to)
  return seen
}

/** In the order of Vite (`resolve.extensions`, which no settings here change): of two files with one name it loads the first. */
const ENDINGS = [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"]

function resolveImport(tree, from, specifier) {
  const isFile = (file) => /(?:^| )[0-9a-f]{40}x?$/.test(tree.state(file))
  if (specifier.startsWith(".")) {
    const base = path.join(path.dirname(from), specifier)
    // As it is, with each ending, the source that a name in JavaScript stands for, and as a folder.
    const names = [base, ...ENDINGS.map((ending) => base + ending), base.replace(/\.([mc]?)js(x?)$/, ".$1ts$2"), base.replace(/\.m?js$/, ".ts"), ...ENDINGS.map((ending) => path.join(base, `index${ending}`))]
    return names.find((file) => !file.startsWith("..") && isFile(file)) ?? null
  }
  const [, name, rest] = /^@ts-lean\/([^/]+)(\/.*)?$/.exec(specifier) ?? []
  if (name === undefined) return null
  const manifest = tree.text(`packages/${name}/package.json`)
  const target = manifest === null ? undefined : JSON.parse(manifest).exports?.[`.${rest ?? ""}`]
  return typeof target === "string" ? path.join("packages", name, target) : null
}

// --- Lean -------------------------------------------------------------------

const LEAN_ROOTS = ["lean", "proof"]
const LEAN_SETTINGS = ["lakefile.toml", "lakefile.lean", "lake-manifest.json", "lean-toolchain"]

/**
 * The sources of a file under `.lake/build`: of an object of one module, that module and all it imports; of a program or a
 * library, null, which means every Lean source. An import line in a comment counts too: that is one file more, not less.
 */
export function leanSources(tree, built, known = new Map()) {
  const [, module] = /^\.lake\/build\/(?:lib\/lean|ir)\/([^.]+)\.[\w.]+$/.exec(built) ?? []
  if (module === undefined) return null
  const direct = (name) => {
    if (known.has(name)) return known.get(name)
    const places = LEAN_ROOTS.map((root) => `${root}/${name}.lean`)
    const text = places.map((place) => tree.text(place)).find((found) => found !== null)
    const imports = text === undefined ? [] : [...text.matchAll(/\bimport\s+(?:all\s+)?([^\s]+)/g)].map(([, to]) => to.replaceAll(/[«»]/g, "").replaceAll(".", "/"))
    // A module of the toolchain has no source here; that there is none is a part of the answer.
    known.set(name, { places, imports: imports.filter((to) => LEAN_ROOTS.some((root) => tree.text(`${root}/${to}.lean`) !== null)) })
    return known.get(name)
  }
  const seen = new Set([module])
  const sources = new Set(LEAN_SETTINGS)
  for (const name of seen) {
    const { places, imports } = direct(name)
    for (const place of places) sources.add(place)
    for (const to of imports) seen.add(to)
  }
  return sources
}

// --- from a log to a list ---------------------------------------------------

/** How busy the machine is, or for how long it runs. */
const LOAD = /^\/proc\/(?:loadavg|stat|uptime|vmstat|pressure(?:\/.*)?)$/

/** A file of the disk by a way through a process, which the tracer writes down as it is. */
const THROUGH_PROC = /^\/proc\/[^/]+\/(?:task\/[^/]+\/)?(?:cwd|root|fd\/\d+)\/./

/**
 * The parts of the machine every key names already (`shared`), or that belong to the process itself. Not `/dev/shm`: files like all
 * others are there. NOT SEEN: the limits of the group of processes under `/sys/fs/cgroup`. Every Node reads its own there when it
 * starts, so that can be no reason against a key; the number of processors it may use is in the key.
 */
const MACHINE = /^\/(?:proc|sys|dev(?!\/shm(?:\/|$)))(?:\/|$)/

/**
 * Where libselinux looks for the file system of SELinux, one after the other, when a program that has it starts (on Ubuntu 26.04 also
 * `cat` and `mkdir`). It reads the kind of the answer and whether it is read-only, not how full it is. These paths and none below
 * them; whether something is at `/selinux` stays an input.
 */
const SELINUX = ["/sys/fs/selinux", "/selinux"]

/**
 * Where vitest notes, at the end of every run of its own, how long each file took and whether it failed, to choose the order of the next
 * run. A test that starts vitest reads it, and the other tests of the worktree write it at any time. Only this file: whatever
 * else changes among the installed packages during a run ends its key.
 */
const VITEST_TIMES = /^node_modules\/\.vite\/vitest\/[0-9a-f]{40}\/results\.json$/

const NOT_WHOLE = "the log of the run is not whole"
/** The kinds of line that the tracer writes, each a letter, with the error of the call. Of another line nobody can say what the run asked: there is no key. */
const LINE = /^[dfilmnrsuvwx]\0\d+$/

const under = (file, dir) => file === dir || file.startsWith(dir === "/" ? dir : `${dir}/`)

/**
 * What a log of the tracer says: `{ looks, lists, none }`. `looks` are the paths whose state counts, `lists` the folders
 * whose names count, relative to `root` or absolute; `none` is why there can be no key, or null. `own` are folders that were
 * empty before the run. For the check that nothing changed meanwhile: `installed` are the paths of installed packages, and `seen`
 * says of a path in `root` whether it was found (true), missing (false), or both. `opened` are the files in `root` that were opened or
 * started, not only asked about. `wrote` are the paths in `root`
 * that the run made, emptied or moved something to, also those that it removed again, but no build of Lean and no installed package.
 * `isOutput` names the paths in `root` that the run may remove: the caller holds their state before the run against that after it.
 *
 * @param {Buffer} log @param {{ root: string, own?: readonly string[], gitFolders?: readonly string[], tools?: readonly string[], isOutput?: (file: string) => boolean }} where
 */
export function readLog(log, { root, own = [], gitFolders = [], tools = [], isOutput = () => false }) {
  const fields = log.toString("utf8").split("\0")
  const looks = new Set()
  const lists = new Set()
  const written = new Set(own)
  const reasons = new Set()
  const installed = new Set()
  const seen = new Map()
  const opened = new Set()
  const wrote = new Set()
  const isOwn = (file) => {
    for (let dir = file; ; dir = path.dirname(dir)) {
      if (written.has(dir)) return true
      if (dir === path.dirname(dir)) return false
    }
  }
  /** What a look found before the run wrote it: it stays an input when the run replaces it. */
  const found = new Set()
  /** Was it there before the run, and an input? At the end, when its state is taken, a removed one looks like one that never was. */
  const isGiven = (file) => (found.has(file) || !isOwn(file)) && !under(file, `${root}/.lake`) && !tools.some((dir) => under(file, dir)) && !(under(file, root) && isOutput(file.slice(root.length + 1)))
  const look = (file, into = looks) => {
    if (isOwn(file)) return
    if (file === "/proc" && into === lists) reasons.add("lists the processes of the machine")
    if (THROUGH_PROC.test(file)) reasons.add(`looks at a file through /proc (${file})`)
    if (LOAD.test(file)) reasons.add(`reads how busy the machine is (${file})`)
    if (MACHINE.test(file) || tools.some((dir) => under(file, dir)) || under(root, file)) {
      // The root itself is a name to list, and a folder above it exists.
      if (file === root && into === lists) into.add("")
      return
    }
    if (gitFolders.some((dir) => under(file, dir)) || file.startsWith(`${root}/.git/`)) {
      reasons.add("asks git about this repository")
      return
    }
    if (!under(file, root)) {
      // The TypeScript compiler asks for its own path in the other case, to learn whether the file system tells them apart.
      if (!under(file.toLowerCase(), root.toLowerCase())) into.add(file)
      return
    }
    const inside = file.slice(root.length + 1)
    if (VITEST_TIMES.test(inside)) return
    // The installed packages are a part of every key.
    const known = isInstalled(inside)
    if (known) installed.add(inside)
    if (known || inside === ".git" || inside === ".lake") return
    into.add(inside)
  }
  if ((fields.length - 1) % 4 !== 0) return { looks: [], lists: [], none: NOT_WHOLE, installed: new Set(), seen: new Map(), opened: null, wrote: [] }
  for (let i = 0; i + 3 < fields.length; i += 4) {
    const [operation, error, first, second] = fields.slice(i, i + 4)
    if (!LINE.test(`${operation}\0${error}`)) {
      reasons.add(`has a line in its log that is not understood (${operation} ${error})`)
      continue
    }
    if (operation === "n") {
      if (first === "shared:") reasons.add("uses memory, a semaphore or a queue that other processes can find")
      else if (first.startsWith("family:") || !isOwn(first.slice("unix:".length))) reasons.add(`connects (${first})`)
      continue
    }
    const file = path.normalize(first).replace(/(.)\/$/, "$1")
    const end = second === "" ? null : path.normalize(second)
    if ("rslix".includes(operation) && error === "0" && !isOwn(file)) found.add(file)
    if ((operation === "r" || operation === "x") && error === "0") for (const place of [file, end]) if (place !== null && under(place, root)) opened.add(place.slice(root.length + 1))
    // Whether something was there. Not of a change (rename, removal), whose error may be about the other path.
    if ("rslix".includes(operation) && ["0", String(os.constants.errno.ENOENT)].includes(error) && under(file, root) && !isOwn(file)) {
      const name = file.slice(root.length + 1)
      seen.set(name, (seen.get(name) ?? new Set()).add(error === "0"))
    }
    // The state of a path says neither how full its disk is, nor what a path means after a mount.
    if (operation === "f" && !MACHINE.test(file) && !SELINUX.includes(file)) reasons.add("asks how full a disk is")
    if (operation === "v") {
      const why = { lost: "looks behind mounts at a file whose place here is not known", format: "starts a file by a program that the kernel does not name", late: "has a call that did not end, so a file was moved under it", start: "starts from a folder that another thread replaced in that moment" }
      reasons.add(`${why[second] ?? "changes its view of the files"} (${file})`)
      continue
    }
    if (operation === "i") look(file, lists)
    if (operation === "l") look(file, lists)
    else if (error === "0" && (operation === "w" || operation === "d" || operation === "m")) {
      if (operation === "m" && end !== null) {
        look(end)
        if (!isOwn(end) && under(end, root) && statSync(file, { throwIfNoEntry: false })?.isDirectory()) reasons.add("moves a folder of the repository")
      }
      // A file that is moved away is gone at the end, when its state is taken.
      if (operation === "m" && end !== null && isGiven(end) && !existsSync(end)) reasons.add("removes a file it did not write")
      for (const place of operation === "w" ? [file, end] : [file]) {
        if (place === null || !under(place, root) || own.some((dir) => under(place, dir))) continue
        const inside = place.slice(root.length + 1)
        if (!under(inside, ".lake") && !isInstalled(inside)) wrote.add(inside)
      }
      if (operation === "w" && !isOwn(file) && end !== null) written.add(end)
      written.add(file)
    } else {
      if (operation === "u" && error === "0" && isGiven(file)) reasons.add("removes a file it did not write")
      look(file)
      if (end !== null) look(end)
    }
  }
  return { looks: [...looks].sort(compare), lists: [...lists].sort(compare), none: reasons.size === 0 ? null : [...reasons].sort(compare).join("; "), installed, seen, opened, wrote: [...wrote].sort(compare) }
}

// --- keys -------------------------------------------------------------------

/**
 * The environment a test file gets when it runs alone, and its key holds: the variables of the list (`isGiven`) and no other. So the check, the gate and
 * an agent differ in nothing that a test can see, whatever their shells export (T-P6-737: a `MERGE=--merge` ended every record of a landing place).
 * One of the list is in no key, though the test gets it: `TSL_TEST_COMMAND`, another word for each command (`environment` in record-key.mjs).
 */
export function runEnvironment(env = process.env) {
  const kept = Object.entries(env).filter(([name, value]) => value !== undefined && isGiven(name))
  return Object.fromEntries(kept.map(([name, value]) => [name, name === "PATH" ? pathOfTests(value) : value]))
}

/** The settings files every test shares, with what they import. */
function sharedSettings(tree) {
  return [...staticImports(tree, "vitest.config.ts")].sort(compare)
}

/**
 * The parts of a key that are the same for every test file run by `root` in `env`. Slow (it reads the installed packages),
 * so it is made once. Throws when a part is not known; then no test file has a key.
 */
export function sharedPart(root, env = process.env) {
  if (env.TSL_LAKE) throw new Error("TSL_LAKE names another lake")
  return partsText({
    scripts: { "record-key.mjs": keyScript(), ...Object.fromEntries(["test-record.mjs", "test-record-run.mjs", "end-of-output.mjs", "shared-modules.mjs", "shared-modules-run.mjs", "shared-modules-plugin.mjs", "test-record-clock.mjs", "test-record-trace.c"].map((name) => [name, sha256(readFileSync(path.join(HERE, name)))])) },
    packages: installedPackages(root),
    // The run is started with this Node; the programs a test starts by name get the one of the PATH.
    tools: { started: process.versions, ...toolVersions(root, runEnvironment(env)) },
    // What is installed says what a test meets. A lockfile that asks for something else is a change nobody has installed yet.
    lockfile: worktree(root).state("pnpm-lock.yaml"),
    machine: machine(),
    environment: Object.fromEntries(environment(root, runEnvironment(env))),
  })
}

/** One line for each part, or for each thing in it that has a name, and a hash: so a log can say which one is another than before. */
const partsText = (parts) =>
  Object.entries(parts).flatMap(([part, value]) => {
    const hash = (what) => sha256(JSON.stringify(what))
    return typeof value === "object" && !Array.isArray(value) ? Object.entries(value).map(([name, each]) => `${part}:${name} ${hash(each)}`) : [`${part} ${hash(value)}`]
  }).join("\n")

/** The names of the parts that are not the same in two texts of `sharedPart`, each with the things in it that differ: `the environment (PATH, TZ)`. */
export function changedParts(before, after) {
  const [old, now] = [before, after].map((text) => text.split("\n"))
  const names = [...old.filter((line) => !now.includes(line)), ...now.filter((line) => !old.includes(line))].map((line) => line.split(" ")[0].split(":"))
  return [...Map.groupBy(names, ([part]) => part)].map(([part, things]) => {
    const which = [...new Set(things.flatMap(([, ...name]) => (name.length === 0 ? [] : [name.join(":")])))].sort(compare)
    return `the ${part}${which.length === 0 ? "" : ` (${which.join(", ")})`}`
  })
}

/** What alone keeps the records of a file from counting, when one has the same settings and inputs and only parts of every key differ, else null. */
export function onlyShared(dir, file, keyOf, now = Date.now()) {
  const of = readRecords(dir, file, now).filter(({ none, marks }) => none === null && marks !== undefined).sort((a, b) => b.startedAt - a.startedAt)
  for (const record of of) {
    const is = keyOf.marks(record)
    if (record.marks.shared !== is.shared && record.marks.settings === is.settings && record.marks.inputs === is.inputs) return changedParts(record.marks.shared, is.shared).join(" and ")
  }
  return null
}

/** The settings files with their texts. A check reads the settings of its runs once, so the keys it writes hold the texts of that time.
 * @returns {[file: string, text: string | null][]} */
export const settingsOf = (tree) => sharedSettings(tree).map((file) => [file, tree.text(file)])

/** Characters of the mark of one input. */
const MARK = 4

/**
 * Makes keys over one tree: `keyOf(record)` for each of many records. `keyOf.marks(record)` says the same input by input, for `whyNoRecord`: a short mark of
 * each look and list, in their order. A mark can miss a change, so it is for the log only and decides nothing.
 */
export function keyMaker(tree, shared, settings = settingsOf(tree)) {
  const known = new Map()
  const mark = (name, state) => {
    if (!known.has(name)) known.set(name, createHash("sha1").update(state()).digest("base64").slice(0, MARK))
    return known.get(name)
  }
  const marks = ({ file, looks, lists }) => ({
    shared,
    settings: sha256(JSON.stringify(settings.map(([, text]) => text === null ? null : settingsText(text, file)))),
    inputs: [...looks.map((name) => mark(name, () => tree.state(name))), ...lists.map((name) => mark(`${name}/`, () => tree.names(name)))].join(""),
  })
  const keyOf = ({ file, looks, lists }) => {
    const hash = createHash("sha256")
    hash.update(JSON.stringify([shared, file, settings.map(([name, text]) => [name, text === null ? null : sha256(settingsText(text, file))])]))
    for (const name of looks) hash.update(`${name}\0${tree.state(name)}\0`)
    hash.update("\0lists\0")
    for (const name of lists) hash.update(`${name}\0${tree.names(name)}\0`)
    return hash.digest("hex")
  }
  return Object.assign(keyOf, { marks })
}

/**
 * Why no record of a file counts, for the log: the first input that is not as it was, and how many more there are. It is held against the newest record of `dir` that was made on
 * this machine with this environment, and only without one against the newest of all, `newest`: a run by hand can have another time zone or fewer processors, and nothing has changed here by that.
 */
export function whyNoRecord(dir, newest, keyOf) {
  if (newest === undefined) return "it has no record"
  const isHere = ({ marks, ...record }) => marks !== undefined && !changedParts(marks.shared, keyOf.marks(record).shared).some((part) => /^the (?:machine|environment)\b/.test(part))
  const known = readRecords(dir, newest.file).sort((a, b) => b.endedAt - a.endedAt).find(isHere) ?? newest
  const { marks, looks, lists } = known
  if (marks === undefined) return "its record does not say what changed"
  const now = keyOf.marks(known)
  const changed = [
    ...changedParts(marks.shared, now.shared),
    ...(marks.settings === now.settings ? [] : ["the settings"]),
    ...[...looks, ...lists.map((name) => `${name}/`)].filter((_, at) => marks.inputs.slice(at * MARK, (at + 1) * MARK) !== now.inputs.slice(at * MARK, (at + 1) * MARK)),
  ]
  if (changed.length === 0 && !isUnmarked(dir, known.file, known.list, keyOf(known), known.startedAt)) return "a run that did it again has not ended green"
  if (changed.length === 0 && known.none !== null) return `its last run with these inputs had no key: ${known.none}`
  if (changed[0] === "the machine") return `its newest record is of a run with another time zone, other processors or another system, in ${path.basename(known.root)}`
  return changed.length === 0 ? "its record cannot be read, or an input changed that has the same mark" : `${changed[0]} changed${changed.length === 1 ? "" : `, and ${changed.length - 1} more`}`
}

/** The names of `record` whose state is not the same in two trees, `"settings"` for the shared files; empty when the keys are equal. */
export function differences(before, after, { file, looks, lists }) {
  const settings = (tree) => sharedSettings(tree).map((name) => settingsText(tree.text(name) ?? "", file)).join("\0")
  return [
    ...looks.filter((name) => before.state(name) !== after.state(name)),
    ...lists.filter((name) => before.names(name) !== after.names(name)).map((name) => `${name}/`),
    ...(settings(before) === settings(after) ? [] : ["settings"]),
  ]
}

// --- records ----------------------------------------------------------------

/*
 * `<records>/<test file>/<list>.json` is a list, `<list>.<key>.json` a green run with that list. A run on another branch, or before
 * a change that is taken back, keeps its own record beside the others. A list is written once per content: it is long.
 */
const checksum = ({ sum, ...rest }) => sha256(JSON.stringify(rest))
const folderOf = (dir, file) => path.join(dir, file.replaceAll("/", "__"))
const NO_KEY = "none"
/** More lists of one test file than this are not looked at, the newest first. */
const MAX_LISTS = 12
/** So often a record is written whose folder another run drops at the same time. */
const MAX_WRITES = 100
/** The folder of records that a run is removing. One that was killed leaves it. */
const DROPPED = "dropped-"

function readWhole(place) {
  try {
    const read = JSON.parse(readFileSync(place, "utf8"))
    return read.sum === checksum(read) ? read : null
  } catch {
    return null
  }
}

function writeWhole(place, content) {
  const temporary = path.join(path.dirname(place), `.${process.pid}.${path.basename(place)}`)
  writeFileSync(temporary, JSON.stringify({ ...content, sum: checksum(content) }))
  renameSync(temporary, place)
}

const namesIn = (folder) => {
  try {
    return readdirSync(folder)
  } catch {
    return []
  }
}

/** Where the marks of the records are (`marks.mjs`). */
export const marksOf = (dir) => path.join(dir, "marks")
const nameOf = (file, list, key) => `${file}/${list}.${key}`
/** Does a record of `file` count whose run began at `startedAt`: is there no mark on it, and were the records of the file not dropped since? */
const isUnmarked = (dir, file, list, key, startedAt) => isCurrent(marksOf(dir), nameOf(file, list, key), startedAt) && isCurrent(marksOf(dir), file, startedAt)

/** The record of `file` under a list and a key, when it is green and counts. */
function greenRecord(dir, file, list, key, now) {
  const record = readWhole(path.join(folderOf(dir, file), `${list}.${key}.json`))
  // A copy of these tools from before the rule on skipped tests may have written it.
  return record !== null && record.file === file && record.key === key && record.counts?.skipped === 0 && current(record, now) && isUnmarked(dir, file, list, key, record.startedAt) ? record : null
}

/**
 * What a mark on `file` with the inputs it has now is placed on: `[{ name, counts }]`, one for each list that is known of it, whether there is
 * a record now or not; another run may be about to write it. `counts` is that of the record, or null.
 */
export function markable(dir, file, tree, keyOf, now = Date.now()) {
  return namesIn(folderOf(dir, file)).flatMap((each) => {
    const [, list] = /^([0-9a-f]{64})\.json$/.exec(each) ?? []
    const read = list === undefined ? null : readWhole(path.join(folderOf(dir, file), each))
    if (read === null || read.file !== file) return []
    const key = keyOf({ file, looks: read.looks, lists: read.lists })
    return [{ name: nameOf(file, list, key), counts: greenRecord(dir, file, list, key, now)?.counts ?? null }]
  })
}

const current = (record, now) => now - record.endedAt >= 0 && now - record.endedAt <= MAX_AGE_MS

/** The current records of `file`, the newest first; of each list only its newest one. A damaged one is none. */
export function readRecords(dir, file, now = Date.now()) {
  const folder = folderOf(dir, file)
  const newest = new Map()
  for (const name of namesIn(folder)) {
    const [, list] = /^([0-9a-f]{64})\.(?:[0-9a-f]{64}|none)\.json$/.exec(name) ?? []
    const record = list === undefined ? null : readWhole(path.join(folder, name))
    if (record === null || record.file !== file || record.list !== list || !current(record, now)) continue
    if (!(newest.get(list)?.endedAt >= record.endedAt)) newest.set(list, record)
  }
  return [...newest.values()].sort((a, b) => b.endedAt - a.endedAt).slice(0, MAX_LISTS).flatMap((record) => {
    const list = readWhole(path.join(folder, `${record.list}.json`))
    return list === null || list.file !== file ? [] : [{ ...record, looks: list.looks, lists: list.lists, marks: list.marks }]
  })
}

/** When the last record of `file` was written, by the clock of the files; 0 without one. It can be long after its run has ended: `test-reuse.mjs` holds them back. */
export const writtenAt = (dir, file) => statSync(folderOf(dir, file), { throwIfNoEntry: false })?.mtimeMs ?? 0

const listHash = ({ looks, lists }) => sha256(JSON.stringify([looks, lists]))

/** The newest record of `file`, or null. */
export const readRecord = (dir, file, now = Date.now()) => readRecords(dir, file, now)[0] ?? null

/**
 * What is known about `file` in a tree: `{ record }`, a green run with exactly these inputs; or `{ none }`, why it can have no key,
 * as long as the test file itself is the one that was measured; or `{}`.
 */
export function lookUp(dir, file, tree, keyOf, now = Date.now()) {
  const records = readRecords(dir, file, now)
  for (const { list, looks, lists } of records) {
    const key = keyOf({ file, looks, lists })
    const record = greenRecord(dir, file, list, key, now)
    if (record !== null) return { record: { ...record, looks, lists }, known: records[0] }
  }
  const [newest] = records
  if (newest === undefined) return {}
  return newest.none !== null && newest.self === tree.state(file) ? { none: newest.none, known: newest } : { known: newest }
}

/**
 * Keeps a green record, or one that says why there is no key.
 *
 * @param {string} dir @param {{ file: string, looks: readonly string[], lists: readonly string[], marks?: object, harmed?: string, key?: string | null, [more: string]: unknown }} record
 */
export function writeRecord(dir, { looks, lists, marks, harmed, ...rest }) {
  if (harmed !== undefined) return
  const folder = folderOf(dir, rest.file)
  const list = listHash({ looks, lists })
  for (let left = MAX_WRITES; ; left--) {
    try {
      mkdirSync(folder, { recursive: true })
      // Written again each time: its age is that of its newest record.
      writeWhole(path.join(folder, `${list}.json`), { file: rest.file, looks, lists, marks })
      writeWhole(path.join(folder, `${list}.${rest.key ?? NO_KEY}.json`), { ...rest, list })
      return
    } catch (error) {
      if (error.code !== "ENOENT" || left === 1) throw error // else another run has dropped the folder meanwhile
    }
  }
}

/** Removes a folder that `dropRecord` has moved away. What cannot be removed stays for the next clearing: nothing reads it. */
function clearDropped(folder) {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 })
  } catch {
    // it stays
  }
}

/**
 * Ends every record of a file: after a red run that may have had the inputs of one of them. So does it with one that a run writes later which has begun by now, also
 * in another worktree with other inputs: that costs a run, where one that came back could be the one just refuted. No record of another file is ended.
 */
export function dropRecord(dir, file) {
  mkdirSync(dir, { recursive: true })
  try {
    mark(marksOf(dir), file, newRun())
  } finally {
    moveAway(dir, file) // also when no mark can be written, as on a full disk: what is there is wrong
  }
}

/** Away in one step: another run may write a record meanwhile, and the removal of a folder that gets a file on the way ends with ENOTEMPTY. */
function moveAway(dir, file) {
  const gone = path.join(dir, `${DROPPED}${newRun()}`)
  try {
    renameSync(folderOf(dir, file), gone)
  } catch (error) {
    if (error.code === "ENOENT") return
    throw error
  }
  // One file can still come: of a run that was about to open it when the folder moved. The removal is tried again at once; what remains then, `pruneRecords` clears.
  clearDropped(gone)
}

/** Where the outputs of the red runs alone are, and how many of them are kept, the newest. In bytes: of one output, and of all together. */
export const redOutputsOf = (dir) => path.join(dir, "red-outputs")
export const MAX_RED_OUTPUTS = 200
export const MAX_RED_OUTPUT_BYTES = 4 << 20
export const MAX_RED_FOLDER_BYTES = 256 << 20

/** `text` when it has at most `limit` bytes, else its beginning and its end, half of that each, and between them what is left out. */
function bothEnds(text, limit) {
  const bytes = Buffer.from(text)
  if (bytes.length <= limit) return bytes
  const half = Math.floor(limit / 2)
  return Buffer.concat([bytes.subarray(0, half), Buffer.from(`\n\n[${bytes.length - 2 * half} bytes are left out here]\n\n`), bytes.subarray(bytes.length - half)])
}

/**
 * Keeps the output of a run alone that was red, in a file of its own, and says where (T-P6-603): the log of the check is written again by the next one.
 * `loads`: those of the machine during the run. `ending`: how it ended (`endingOf`), null when it did not begin. `how`: what was not usual in it. Only its owner can read it: a test may print anything. Nothing fails when it cannot be kept.
 */
export function keepRedOutput(dir, { file, commit, startedAt, ms, loads, output, ending = null, how = null, limit = MAX_RED_OUTPUT_BYTES }) {
  try {
    const folder = redOutputsOf(dir)
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const place = path.join(folder, `${file.replaceAll("/", "__")}.${commit?.slice(0, 12) ?? "no-commit"}.${new Date(startedAt).toISOString().replaceAll(":", "-")}.${process.pid}${how === null ? "" : ".first-try"}.txt`)
    const load = loads.length === 0 ? "not known" : `${Math.min(...loads).toFixed(1)} to ${Math.max(...loads).toFixed(1)}`
    const head = `${file}, red alone after ${ms} ms\ncommit: ${commit ?? "none"}\nload of the machine during the run: ${load}\nend of the run: ${ending ?? "not known"}\n${how === null ? "" : `how it ran: ${how}\n`}\n`
    writeFileSync(place, Buffer.concat([Buffer.from(head), bothEnds(output, limit)]), { flag: "wx", mode: 0o600 })
    return `its output is in ${place}`
  } catch (error) {
    return `its output is not kept (${error.message})`
  }
}

/** What `keepRedOutput` needs of a run with the date moved ahead that was red. */
export const firstRedOf = (file, run) => ({ file, startedAt: run.startedAt, ms: run.ms, output: run.output, ending: endingOf(run), how: "with the date moved ahead; a second try with the right date came after it" })

/** Removes what is too old to be used, and of the outputs of red runs the oldest above their number and their `bytes` too. */
export function pruneRecords(dir, now = timeOfFiles(dir), bytes = MAX_RED_FOLDER_BYTES) {
  if (now === null) return
  const old = (place) => now - (statSync(place, { throwIfNoEntry: false })?.mtimeMs ?? now) > MAX_AGE_MS
  for (const name of namesIn(dir)) {
    const place = path.join(dir, name)
    // One file per test file is how T-P6-374 kept them.
    if (/\.test\.ts\.json$/.test(name) && old(place)) rmSync(place, { force: true })
    if (name.startsWith(DROPPED)) clearDropped(place)
    if (!/\.test\.ts$/.test(name)) continue
    for (const each of namesIn(place)) if (old(path.join(place, each))) rmSync(path.join(place, each), { force: true })
  }
  const outputs = namesIn(redOutputsOf(dir)).map((name) => path.join(redOutputsOf(dir), name))
  // One that another check removes meanwhile has no size.
  const newest = outputs.map((place) => ({ place, stat: statSync(place, { throwIfNoEntry: false }) })).filter(({ stat }) => stat !== undefined).sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
  let size = 0
  for (const [index, { place, stat }] of newest.entries()) {
    size += stat.size
    if (index >= MAX_RED_OUTPUTS || size > bytes || old(place)) rmSync(place, { force: true })
  }
}

// --- a measurement ----------------------------------------------------------

/** Why such a run leaves no key; what it read follows. */
const STALE_BUILD = "read a build of Lean that is not made from the sources"

/**
 * Calls `work` with the temporary folder for runs of `runAlone`: `.tmp` of the worktree. A program written there finds the installed
 * packages. And a test looks at the folders above its temporary ones, for a package.json or a tsconfig.json: the folder a check makes for
 * itself and removes at its end would be on the list of nearly every test, and no later check would find the same.
 */
export async function withScratch(root, work) {
  const before = process.env.TMPDIR
  process.env.TMPDIR = path.join(root, ".tmp")
  mkdirSync(process.env.TMPDIR, { recursive: true })
  try {
    return await work()
  } finally {
    if (before === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = before
  }
}

/** How the folder of a run begins; the number of the process follows. It and `t` in it are short: the path of a local socket has room for 108 characters, and
 * the folders of the worktree and of the test are in it too. */
export const MEASURE = "tm"

/** Lets this user empty `folder` and every folder below it. A link is not followed: the recorded answers of Lean are behind one. */
function unlock(folder) {
  try {
    chmodSync(folder, 0o700)
    for (const each of readdirSync(folder, { withFileTypes: true })) if (each.isDirectory()) unlock(path.join(folder, each.name))
  } catch {
    // It is gone, or of another user: the removal says so.
  }
}

/** Removes the folder of a run, also with folders in it that nobody may write to: the shared modules have one, and a test can leave one. */
export function removeRun(folder) {
  unlock(folder)
  rmSync(folder, { recursive: true, force: true })
}

/** Removes the folders of runs whose process was killed before it could do so. One that cannot be removed stays: it must not end every later check here. */
export function pruneRuns(folder) {
  for (const name of namesIn(folder)) {
    const pid = Number(new RegExp(`^${MEASURE}(\\d+)-`).exec(name)?.[1])
    if (!(pid > 0)) continue
    try {
      process.kill(pid, 0)
    } catch (error) {
      if (error.code !== "ESRCH") continue
      try {
        removeRun(path.join(folder, name))
      } catch {
        // The run of the file that left it was red for it (`runAlone`).
      }
    }
  }
}

/** Builds the tracer for this machine, once per text of its source. Throws where it cannot be built: nothing is measured there. */
export function buildTracer(dir) {
  const source = path.join(HERE, "test-record-trace.c")
  const program = path.join(dir, `trace-${sha256(readFileSync(source)).slice(0, 16)}`)
  if (existsSync(program)) return program
  mkdirSync(dir, { recursive: true })
  const temporary = `${program}.${process.pid}`
  const { status, stderr, error } = spawnSync("cc", ["-O2", "-o", temporary, source], { encoding: "utf8" })
  if (status !== 0) throw new Error(`the tracer cannot be built here: ${error?.message ?? stderr}`)
  renameSync(temporary, program)
  return program
}

/** Every file may take this long (T-P6-452). */
const HARD_LIMIT_MS = 30 * 60_000
/** How long an ended run waits for what holds its output, and then once more for what does not end: about 10 s after the kill, which can
 * take 5 s itself (`STOP_MS`), and twice when an interrupt and the limit both come. */
const PATIENCE_MS = 5_000
/**
 * Far beyond every good run: of 8,915 records on 2026-12-28 the longest was 682 s, and a file took up to 56 times what it had taken the time before, when
 * the recorded answers of Lean were not there (3 s, then 189 s). A run that stands back on a full machine is slower still. A busy machine makes no file red here.
 */
export const limitOf = (longest) => Math.max(HARD_LIMIT_MS, 10 * (longest ?? 0))

/**
 * Resolves when the command has ended, also after `signal` or the limit: `execFile` with a signal of its own answers before that, and ends only the command, not what it started.
 * Vitest's workers are processes (T-P6-564): one whose test hangs would go on without the program that started it, so both end the whole tree, inside `abort()`, since an
 * interrupted check exits right after it. The answer is never green then, and comes when what was told to end has ended too. `limitMs` and `kill`: other ones, for the tests.
 * `status`: its exit code, or 128 and the number of the signal that ended it, as the tracer says it; only 128 when the limit or `signal` did. `stopped`: the limit or `signal` ended it; `late`: the limit did. With `mark` it ends what the command leaves alive, and gives it as `left`: a process that holds the output would keep this waiting for ever.
 * @param {string} command
 * @param {readonly string[]} args
 * @param {Omit<import("node:child_process").ExecFileOptions, "signal"> & { signal?: AbortSignal | undefined, limitMs?: number, kill?: (pid: number) => ReadonlyMap<number, string | null | undefined>, mark?: string | null }} options
 * @returns {Promise<{ status: number, output: string, memory: number, stopped: boolean, late: boolean, left: { pid: number, age?: number, command?: string, file?: string, unknown?: boolean }[] }>}
 */
export const finished = (command, args, { signal, limitMs = HARD_LIMIT_MS, kill = killTree, mark = null, ...options }) =>
  new Promise((resolve) => {
    let left = Promise.resolve([])
    let late = false
    let ended = false
    let givenUp
    const told = new Map()
    const child = execFile(command, args, { ...options, encoding: "utf8", maxBuffer: 1 << 28, killSignal: "SIGKILL" }, (error, stdout, stderr) => {
      clearTimeout(limit)
      clearTimeout(givenUp)
      signal?.removeEventListener("abort", end)
      const answer = { status: error === null && !ended ? 0 : typeof error?.code === "number" ? error.code : 128 + (ended ? 0 : (os.constants.signals[error?.signal] ?? 0)), stopped: ended, late, output: `${stdout}${stderr}`, memory: stop() }
      // Node waits for the command only, and what is below it can take longer to die.
      Promise.all([left, endOf(told, PATIENCE_MS)]).then(([left]) => resolve({ ...answer, left }))
    })
    // Nobody waits for the processes of a run that was ended.
    if (mark !== null) child.once("exit", () => (left = late || signal?.aborted ? endMarked(mark, 0) : endMarked(mark)))
    const stop = child.pid === undefined ? () => 0 : watchTree(child.pid)
    const end = () => {
      ended = true
      if (child.pid === undefined) return
      // Once Node has collected the command, its number is free, and can be that of somebody else.
      // An interrupt and the limit can both come here: the second list has no more what the first one has already told to end.
      if (child.exitCode === null && child.signalCode === null) for (const [pid, start] of kill(child.pid)) told.set(pid, start)
      // What has left the tree can hold the output open for as long as it lives: the answer waits a moment for the last lines, and not for that.
      givenUp ??= setTimeout(() => [child.stdout, child.stderr].forEach((stream) => stream.destroy()), PATIENCE_MS)
    }
    const limit = setTimeout(() => {
      late = true
      end()
    }, limitMs)
    if (signal?.aborted) end()
    else signal?.addEventListener("abort", end, { once: true })
  })

/**
 * How a run alone ended (T-P6-693): its exit code, or the signal by its name, and whether it broke off before the line of counts, which is its last. 128 is the
 * answer of `finished` for a program that did not start or that this check ended.
 * @param {{ ended: number, counts: object | null }} run
 */
export function endingOf({ ended, counts }) {
  const [signal] = Object.entries(os.constants.signals).find(([, number]) => 128 + number === ended) ?? []
  return `${ended === 128 ? "no exit code, it did not start or was stopped here" : signal === undefined ? `exit code ${ended}` : `signal ${signal}`}${counts === null ? ", BROKE OFF before its totals: no test is named as failed" : ""}`
}

/**
 * Runs `file` once alone in `root` and returns `{ green, counts, retried, ms, memory, log, own, output }`, `memory` the peak in MiB, undefined when it was never read. The run gets a folder of its own for
 * temporary files and caches, empty: an answer from a cache would hide what it was made from. Only the recorded answers of
 * Lean are there (`packages/translate/test/support/lean-probe-cache.ts`): to find one, the run reads all it was made from,
 * and without them most of the time of a run is Lean. `wrap` puts a
 * command before the run (`prove` of scripts/test-record.mjs); without `tracer` nothing is logged; `signal` ends the run.
 *
 * `spent`, null for a good run, is why this one is red whatever its tests said (T-P6-452): it took longer than `limitMs`, or it left processes alive, which the
 * tracer, or the mark of scripts/lib/leftovers.mjs, found LEFT_GRACE_MS after the end of the tests. Each is named with its command line and its age. `settledMs` is how long all of them took to end.
 * Or its temporary folder could not be removed: that is the red of this file, and the files after it still run.
 *
 * @param {{
 *   root: string, file: string, settings: object, env?: NodeJS.ProcessEnv, tracer?: string | null, clock?: boolean, wrap?: readonly string[], signal?: AbortSignal,
 *   limitMs?: number, modules?: string | null, program?: string,
 * }} run
 */
export async function runAlone({ root, file, settings, env = process.env, tracer = null, clock = true, wrap = [], signal, limitMs = limitOf(), modules = null, program = "test-record-run.mjs" }) {
  const own = realpathSync(mkdtempSync(path.join(os.tmpdir(), `${MEASURE}${process.pid}-`)))
  let run
  try {
    const log = path.join(own, "trace.log")
    const temporary = path.join(own, "t")
    const cache = path.join(own, "cache")
    mkdirSync(temporary)
    mkdirSync(path.join(cache, "tslean"), { recursive: true })
    const probes = leanAnswers(env)
    if (probes !== null) {
      mkdirSync(probes, { recursive: true })
      symlinkSync(probes, path.join(cache, "tslean", "lean-probe"))
    }
    const options = clock ? { NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --import=${pathToFileURL(path.join(HERE, "test-record-clock.mjs")).href}`.trim() } : {}
    const startedAt = Date.now()
    const command = [...wrap, ...(tracer === null ? [] : [tracer, "-g", String(LEFT_GRACE_MS), "-o", own, log]), process.execPath, path.join(HERE, program), file, JSON.stringify(settings)]
    const ended = noteLive(file, env[LIVE_DIR])
    const mark = tracer === null ? newMark() : null
    const { left: found, status, stopped, late, output, memory } = await finished(command[0], command.slice(1), { cwd: root, signal, limitMs, mark, env: { ...runEnvironment(env), ...(mark === null ? {} : { [RUN_MARK]: mark }), PWD: root, TMPDIR: temporary, XDG_CACHE_HOME: cache, ...options, ...(modules === null ? {} : { TSL_TEST_MODULES: modules }) } })
    ended()
    // The tracer of a run that was stopped has ended with it, and has no list.
    const { left, settledMs, waited } = tracer === null || stopped ? { left: found } : readLeft(`${log}.left`)
    const spent = late ? `${file} was ended after ${Math.round(limitMs / 60_000)} min: no good run of it takes that long` : left.length > 0 ? `${file} ${describeLeft(left)}` : null
    let counts = null
    let retried = 0
    try {
      ;({ retried, ...counts } = JSON.parse(output.trimEnd().split("\n").findLast((line) => line.startsWith('{"passed"'))))
    } catch {
      // The run ended before its last line: it is red.
    }
    run = { green: status === 0 && counts !== null && spent === null, ended: status, spent, settledMs, waited, counts, retried, startedAt, ms: Date.now() - startedAt, memory: memory === 0 ? undefined : Math.round(memory * 1024), log: tracer === null ? null : readFileSync(log), own, output: spent === null ? output : `${output}\n${spent}` }
  } catch (error) {
    removeRun(own)
    throw error
  }
  try {
    rmSync(own, { recursive: true, force: true })
    return run
  } catch (error) {
    const why = `${file} left a temporary folder that cannot be removed: ${error.message}`
    try {
      removeRun(own)
    } catch {
      // It stays, and its name is in the message.
    }
    return { ...run, green: false, spent: run.spent === null ? why : `${run.spent}\n${why}`, output: `${run.output}\n${why}` }
  }
}

/** The folder of the recorded answers of Lean. Its entries are named by a hash of all they are made from, so none is an input. */
const leanAnswers = (env) => recordDirectoryOf("lean-probe", env)

/** The folders of git for this repository: that of the worktree and the common one. */
export const gitFoldersOf = (root) => [...new Set(["--absolute-git-dir", "--git-common-dir"].map((name) => path.resolve(root, git(root, ["rev-parse", name]).trimEnd())))]

/**
 * What every record names by its version: the Lean toolchains, with the program that chooses one and its notes, and
 * Node. The default toolchain (`settings.toml` of elan) is no part of it.
 */
export const toolFolders = (env) => [
  ...["bin", "env", "known-projects", "tmp", "toolchains"].map((name) => path.join(env.ELAN_HOME ?? path.join(os.homedir(), ".elan"), name)),
  realpathSync(process.execPath),
  ...[leanAnswers(env)].filter((dir) => dir !== null && existsSync(dir)).map((dir) => realpathSync(dir)),
]

/** Every folder below `dir` and every file in them, as looks and lists. */
function wholeFolder(root, dir, looks, lists) {
  lists.add(dir)
  for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (entry.isDirectory()) wholeFolder(root, `${dir}/${entry.name}`, looks, lists)
    else looks.add(`${dir}/${entry.name}`)
  }
}

/** Replaces what is under `.lake` by the sources it is made from, and adds the imports of the test file, an `import("x")` when `opened` has its target. */
export function completeList(root, tree, file, { looks, lists, opened = null }, known = { imports: new Map(), lean: new Map() }) {
  const allLooks = new Set(staticImports(tree, file, known.imports, opened))
  const allLists = new Set(lists.filter((name) => !name.startsWith(".lake/")))
  let whole = false
  for (const name of [...looks, ...lists.filter((dir) => dir.startsWith(".lake/"))]) {
    if (!name.startsWith(".lake/")) {
      allLooks.add(name)
      continue
    }
    for (const setting of LEAN_SETTINGS) allLooks.add(setting)
    // A folder of modules, or one of Lake's own files beside the build.
    if (!name.startsWith(".lake/build/") || tree.state(name) === FOLDER) continue
    // Not built: a test can go another way then (skip, say so), and a build makes it another run. What is built counts as its sources.
    if (tree.state(name) === ABSENT) allLooks.add(name)
    const sources = leanSources(tree, name, known.lean)
    // The system looks for its libraries there too. What is not there, and is no module, only the lakefile could name.
    if (sources === null) whole ||= tree.state(name) !== ABSENT
    else for (const source of sources) allLooks.add(source)
  }
  if (whole) for (const dir of LEAN_ROOTS) if (tree.state(dir) === FOLDER) wholeFolder(root, dir, allLooks, allLists)
  return { looks: [...allLooks].sort(compare), lists: [...allLists].sort(compare) }
}

/**
 * Is what a run read under `.lake/build` made from the sources as they are? A list names the sources in its place, so a test that
 * starts an old program, or imports an old module, without a build of its own says nothing about them. Lake itself answers. Null when it is, else what is not:
 * the first file without a source, or the first target that Lake names (T-P6-713).
 */
export async function oldBuild(root, tree, looks, env, signal) {
  const targets = new Set()
  for (const name of looks) {
    if (!name.startsWith(".lake/build/") || [ABSENT, FOLDER].includes(tree.state(name))) continue
    const [, program] = /^\.lake\/build\/bin\/([^./]+)/.exec(name) ?? []
    const [, module] = /^\.lake\/build\/(?:lib\/lean|ir)\/([^.]+)\.[\w.]+$/.exec(name) ?? []
    if (program !== undefined) targets.add(program)
    // What was built from a source that is gone, or by nobody knows what, is still found by the programs that look for it.
    else if (module === undefined || LEAN_ROOTS.every((dir) => tree.text(`${dir}/${module}.lean`) === null)) return name
    else targets.add(`+${module.replaceAll("/", ".")}`)
  }
  if (targets.size === 0) return null
  try {
    // The option goes before the targets: Lake then only says whether it would have to build.
    const { exit, lines } = await processToolchain(resolveLake(env)).buildAsync(root, ["--no-build", ...targets], { signal })
    return exit === 0 ? null : (lines.map((line) => /^✖ \[\d+\/\d+\] \w+ (\S+)/.exec(line)?.[1]).find((name) => name !== undefined) ?? `lake build --no-build ended with ${exit}`)
  } catch (error) {
    return `Lake could not be asked: ${error.message.split("\n")[0]}`
  }
}

/** The commit of a worktree, with a mark when its files are not those of the commit; null where there is none. */
export function commitOf(root) {
  try {
    return `${git(root, ["rev-parse", "HEAD"]).trimEnd()}${git(root, ["status", "--porcelain", "--untracked-files=no"]) === "" ? "" : " with changes"}`
  } catch {
    return null
  }
}

/**
 * The first of the paths that a run looked at which is no longer as the run found it, or was not for a moment since `startedAt`; else undefined. For the run
 * of a test file and for the one that makes the shared modules.
 */
export function changedDuring(root, tree, { looks, lists, installed, seen }, startedAt, ignores = () => false) {
  const listed = new Set(lists)
  // A folder that was moved away and back has no other time in what is in it: a call in between found nothing there (T-P6-855).
  const folders = new Set()
  for (const name of [...looks, ...lists]) for (let dir = path.dirname(name); dir !== "." && dir !== "/" && !folders.has(dir); dir = path.dirname(dir)) folders.add(dir)
  return (
    [...looks, ...lists, ...installed].find((name) => !ignores(name) && changedSince(path.resolve(root, name), startedAt, listed.has(name))) ??
    // It came or went in the meantime, and has no time of change that says so.
    [...seen].find(([name, found]) => !ignores(name) && !under(name, ".lake") && (found.size > 1 || (found.has(true) ? tree.state(name) === ABSENT : !/^-$|^link .* -$/.test(tree.state(name)))))?.[0] ??
    [...folders].find((name) => !ignores(name) && movedSince(path.resolve(root, name), startedAt))
  )
}

/** Why a file has no key that was red with the date moved ahead and green after that. Whether the date is the cause, two runs do not say. */
export const FIRST_RED = "red first, with the date moved ahead, and green at a second try with the right date: it may depend on the date"

/**
 * Measures `file` and returns its record, or `{ file, red, output, read }` with the end of the output, the whole, and what the run read (T-P6-638), where that is known. The run is made under another date;
 * when it is red, it is made again under the right one, `firstRed` is given what the red run said before that (T-P6-575), and a green record says that there is no key. Without `again` it is made once, and
 * without `clock` under the right date alone. With `harmed`, a reason, it is no record at
 * all, and `writeRecord` keeps none: the file runs again.
 *
 * @param {{
 *   root: string, file: string, settings: object, shared: string, texts?: ReturnType<typeof settingsOf>, tracer: string | null, env?: NodeJS.ProcessEnv, signal?: AbortSignal,
 *   again?: boolean, clock?: boolean, ignores?: (name: string) => boolean, kills?: () => { group: string, count: number } | null, limitMs?: number,
 *   modules?: Awaited<ReturnType<typeof import("./shared-modules.mjs").prepareModules>> | null, firstRed?: (run: ReturnType<typeof firstRedOf>) => void,
 * }} options
 */
export async function measure({ root, file, settings, shared, texts, tracer, env = process.env, signal, again = true, clock = true, ignores = () => false, kills, limitMs, modules = null, firstRed }) {
  const harm = harmSince(kills)
  const folder = modules?.folder ?? null
  let run = await runAlone({ root, file, settings, env, tracer, clock, signal, limitMs, modules: folder })
  let dated = null
  if (!run.green && again && clock && run.spent === null) {
    dated = FIRST_RED
    firstRed?.(firstRedOf(file, run))
    run = await runAlone({ root, file, settings, env, tracer, clock: false, signal, limitMs, modules: folder })
  }
  const log = readLog(run.log, { root, own: [run.own, ...(folder === null ? [] : [folder])], gitFolders: gitFoldersOf(root), tools: toolFolders(env) })
  const tree = worktree(root)
  const took = modules !== null && log.looks.some((name) => modules.files.has(name))
  // An entry can be made of a text or a settings file that was there for a moment. The run read what is there now, and has the wrong code: it is
  // made again without them. A red run only for such a change, else a test would get a second try. A log that is not whole says of no run what it took.
  if (modules !== null && ((run.green && log.none === NOT_WHOLE) || (took && modules.changed(tree, log.looks) !== undefined))) return measure({ root, file, settings, shared, texts, tracer, env, signal, again, clock, ignores, kills, limitMs, firstRed })
  // What the translation of the shared modules looked at, in place of this run. Which of them the run loaded, only its own log tells: it opens the text of each to
  // find the translation.
  const listed = () => completeList(root, tree, file, took ? { looks: [...log.looks, ...modules.looks], lists: [...log.lists, ...modules.lists], opened: log.opened } : log)
  if (!run.green) {
    // No list where it could name too little, or a source in place of an old build (T-P6-638). It must not cost what the run said.
    const whole = async () => (log.none !== NOT_WHOLE && (await oldBuild(root, tree, log.looks, env, signal)) === null ? { read: { ...listed(), installed: log.installed, seen: log.seen, startedAt: run.startedAt } } : {})
    return { file, red: run.output.slice(-4000), output: run.output, ending: endingOf(run), spent: run.spent, ms: run.ms, counts: run.counts, ...(await whole().catch(() => ({}))) }
  }
  const { looks, lists } = listed()
  // First the texts, then whether one of them changed after the start, also when it was put back: a change in between is seen.
  const keyOf = keyMaker(tree, shared, texts)
  const key = keyOf({ file, looks, lists })
  const old = await oldBuild(root, tree, log.looks, env, signal)
  const changed = changedDuring(root, tree, { looks, lists, installed: log.installed, seen: log.seen }, run.startedAt, ignores)
  const none = [
    dated,
    log.none,
    run.retried > 0 ? "a test was green only at a later try" : null,
    // Why it was skipped may be an answer that is no input, such as a service of the machine that did not reply in time.
    run.counts.skipped > 0 ? SKIPPED : null,
    changed === undefined ? null : `${changed || "the root"} changed while it ran`,
    old === null ? null : `${STALE_BUILD} (${old})`,
  ].filter((reason) => reason !== null)
  const record = { file, counts: run.counts, ms: run.ms, memory: run.memory, settledMs: run.settledMs, waited: run.waited, startedAt: run.startedAt, endedAt: Date.now(), root, commit: commitOf(root), self: tree.state(file), none: none.length === 0 ? null : none.join("; "), looks, lists, marks: keyOf.marks({ file, looks, lists }) }
  const harmed = harm() // the last question: every run is over
  return { ...record, key: record.none === null ? key : null, ...(harmed === null ? {} : { harmed }) }
}

/** A file system stamps with the time of the last clock tick, a few ms ago. A folder that is only there has no content to change. */
export function changedSince(place, startedAt, listed) {
  try {
    // A link that was turned elsewhere and back.
    if (lstatSync(place).ctimeMs >= startedAt - 20 && lstatSync(place).isSymbolicLink()) return true
    const stat = statSync(place)
    return (listed || !stat.isDirectory()) && stat.ctimeMs >= startedAt - 20
  } catch {
    // What this process cannot look at, the run could not either; that is the state of the path.
    return false
  }
}

/**
 * Was the folder itself moved, or a link put in its place? A new name in it sets both its times at once, and who only sets its time or its rights does not change the folder
 * above it, as a move does. It does not find a folder that got a new name in it after it was moved back, nor a move of the root or of what is above it: nobody asks about those.
 */
function movedSince(place, startedAt) {
  try {
    const folder = lstatSync(place)
    if (folder.ctimeMs < startedAt - 20 || (!folder.isSymbolicLink() && folder.ctimeMs === folder.mtimeMs)) return false
    return lstatSync(path.dirname(place)).ctimeMs >= startedAt - 20
  } catch {
    // It is not there, or it is no path: a list can hold words of a comment that look like an import.
    return false
  }
}

// --- the judgement of the shadow mode ---------------------------------------

/**
 * What would have happened to each file of `run` between two trees: `{ skipped, ran }`, `ran` with the reason. `run` maps a test
 * file to what it did, `{ red, ms }`. A file that is skipped and red is wrong, whatever made it red.
 */
export function judge(before, after, records, run) {
  const skipped = []
  const ran = []
  for (const [file, { red, ms }] of run) {
    const record = records.get(file) ?? null
    const why = record === null ? ["no record"] : record.none !== null ? [record.none] : differences(before, after, record)
    if (why.length === 0) skipped.push({ file, red, ms })
    else ran.push({ file, red, ms, why })
  }
  return { skipped, ran, wrong: skipped.filter(({ red }) => red) }
}

/**
 * The test files in the output of a check, `Map<file, { red, ms }>`. The first run of a file counts, unless the check itself found
 * that the load made it red (`LOAD FLAKE`, scripts/lib/load-flakes.mjs): no change of a file did that.
 */
export function readCheckLog(text) {
  const files = new Map()
  const plain = text.replace(/\u001b\[[\d;]*m/g, "")
  for (const [, mark, file, ms] of plain.matchAll(/^ ([✓❯×↓]) \|[\w-]+\| (\S+\.test\.ts) \(\d+ tests?[^)]*\)(?: (\d+)ms)?/gm)) {
    if (!files.has(file)) files.set(file, { red: mark === "❯" || mark === "×", ms: Number(ms ?? 0) })
  }
  for (const [, file] of plain.matchAll(/^ {2}(\S+\.test\.ts): LOAD FLAKE$/gm)) if (files.has(file)) files.get(file).red = false
  return files
}
