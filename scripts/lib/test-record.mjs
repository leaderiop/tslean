/**
 * What each test file reads, and so which test files a change can affect (T-P6-374, D-33). SHADOW MODE: nothing is skipped
 * because of this file. `scripts/test-record.mjs` measures, says what could have been skipped, and checks whether that was right.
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
 * - the static imports of the test file, followed through the repository: a second net under the first one.
 *
 * There is no key, with the reason, and the test file always runs, when the run
 *
 * - was not green, or was never measured, or is older than `MAX_AGE_MS`;
 * - asked git about this repository, or made a socket of a network;
 * - read how busy the machine is, or which processes it has, or does not pass when the date is another one (`test-record-clock.mjs`);
 * - saw a file change while it ran.
 *
 * What a build of Lean leaves in `.lake/build` counts as the sources it is made from. What the run itself wrote is no input.
 *
 * Not in the key, because no list can hold it: what another test file leaves behind in the memory of a shared vitest worker
 * (`isolate: false`). A test file that depends on it is wrong in itself; the run without reuse, once a day, finds it (D-33).
 */
import { execFile, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, globSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { LeanToolchainMissing, processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"

export const MAX_AGE_MS = 3 * 24 * 3_600_000

const HERE = import.meta.dirname
const sha256 = (data) => createHash("sha256").update(data).digest("hex")
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Where records are kept, or null when none may be read or written. */
export function recordDirectory(env = process.env) {
  if (env.GITHUB_ACTIONS === "true" || env.TSL_CHECK_PROFILE === "local") return null
  const xdg = env.XDG_CACHE_HOME ?? ""
  return path.join(path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), ".cache"), "tslean", "test-record")
}

/** The output of git. The caller's GIT_* variables could name another tree. */
export function git(root, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")))
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env, maxBuffer: 1 << 28 })
  if (result.error !== undefined || result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr}`)
  return result.stdout
}

// --- the test files and their settings --------------------------------------

/** Every test file with the settings of its vitest project, from `vitest.config.ts` of `root`: `Map<file, settings>`. */
export async function testFiles(root) {
  const { default: config } = await import(pathToFileURL(path.join(root, "vitest.config.ts")).href)
  const files = new Map()
  for (const { test } of config.test.projects) {
    const { name, include, exclude, sequence, maxWorkers, fileParallelism, tags, ...rest } = test
    // The tags of a gherkin project come from its feature files: the run reads them itself, so that they are on the list.
    const settings = { isolate: config.test.isolate, pool: config.test.pool, ...rest, ...(tags === undefined ? {} : { tags: "features/**/*.feature" }) }
    for (const file of include.flatMap((pattern) => globSync(pattern, { cwd: root }))) {
      if (exclude.some((pattern) => path.matchesGlob(file, pattern)) || file.includes("node_modules")) continue
      if (files.has(file)) throw new Error(`${file} is in two vitest projects`)
      files.set(file, settings)
    }
  }
  return new Map([...files].sort(([a], [b]) => compare(a, b)))
}

/** A line of a list of test files, as `SPAWNING_TESTS` has one per file. */
const LISTED_TEST = /^\s*"([^"]+\.test\.ts)",?\s*(?:\/\/.*)?$/

/**
 * The text of a settings file as far as it concerns `file`: without the lines that name another test file in a list, and with
 * the name of the list before a line that names this one. A new test file is a line in such a list, and changes no other test.
 */
export function settingsText(text, file) {
  let list = ""
  return text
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
const ABSENT = "-"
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
      return sha256(readdirSync(path.resolve(root, dir), { withFileTypes: true }).filter(({ name }) => !(dir === "" && name === ".tmp")).map((entry) => `${entry.name}${entry.isDirectory() ? "/" : ""}`).sort(compare).join("\0"))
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
    for (let name = file, leaf = ""; name !== ""; leaf = "/") {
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

/** `import … from "x"`, `export … from "x"`, `import "x"`, `import("x")`; an import of types only is no input of a run. */
const IMPORT = /(?:^|[^\w$.])(?:(?:import|export)(\s+type)?\s[^"'`;]*?\bfrom\s*|import\s*\(?\s*)["']([\w@./-]+)["']/g

/** The files of the repository that `file` can reach by imports, itself included. */
export function staticImports(tree, file, known = new Map()) {
  const direct = (from) => {
    if (known.has(from)) return known.get(from)
    const next = new Set()
    known.set(from, next)
    for (const [, types, specifier] of (tree.text(from) ?? "").matchAll(IMPORT)) {
      if (types !== undefined) continue
      const to = resolveImport(tree, from, specifier)
      if (to !== null) next.add(to)
    }
    return next
  }
  const seen = new Set([file])
  for (const from of seen) for (const to of direct(from)) seen.add(to)
  return seen
}

function resolveImport(tree, from, specifier) {
  const isFile = (file) => /(?:^| )[0-9a-f]{40}x?$/.test(tree.state(file))
  if (specifier.startsWith(".")) {
    const base = path.join(path.dirname(from), specifier)
    return [base, `${base}.ts`, `${base}.mjs`, base.replace(/\.m?js$/, ".ts"), path.join(base, "index.ts")].find((file) => !file.startsWith("..") && isFile(file)) ?? null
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

/** The parts of the machine every key names already (`shared`), or that belong to the process itself. */
const MACHINE = /^\/(?:proc|sys|dev)(?:\/|$)/

const under = (file, dir) => file === dir || file.startsWith(dir === "/" ? dir : `${dir}/`)

/**
 * What a log of the tracer says: `{ looks, lists, none }`. `looks` are the paths whose state counts, `lists` the folders
 * whose names count, relative to `root` or absolute; `none` is why there can be no key, or null. `own` are folders that were
 * empty before the run.
 */
export function readLog(log, { root, own = [], gitFolders = [], tools = [] }) {
  const fields = log.toString("utf8").split("\0")
  const looks = new Set()
  const lists = new Set()
  const written = new Set(own)
  const reasons = new Set()
  const isOwn = (file) => {
    for (let dir = file; ; dir = path.dirname(dir)) {
      if (written.has(dir)) return true
      if (dir === path.dirname(dir)) return false
    }
  }
  const look = (file, into = looks) => {
    if (isOwn(file)) return
    if (file === "/proc" && into === lists) reasons.add("lists the processes of the machine")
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
    // The installed packages are a part of every key.
    if (inside.split("/").includes("node_modules") || inside === ".git" || inside === ".lake") return
    into.add(inside)
  }
  if ((fields.length - 1) % 4 !== 0) return { looks: [], lists: [], none: "the log of the run is not whole" }
  for (let i = 0; i + 3 < fields.length; i += 4) {
    const [operation, error, first, second] = fields.slice(i, i + 4)
    if (operation === "n") {
      if (first.startsWith("family:") || !isOwn(first.slice("unix:".length))) reasons.add(`connects (${first})`)
      continue
    }
    const file = path.normalize(first).replace(/(.)\/$/, "$1")
    const end = second === "" ? null : path.normalize(second)
    if (operation === "l") look(file, lists)
    else if (error === "0" && (operation === "w" || operation === "d" || operation === "m")) {
      if (operation === "m" && end !== null) {
        look(end)
        if (!isOwn(end) && under(end, root) && statSync(file, { throwIfNoEntry: false })?.isDirectory()) reasons.add("moves a folder of the repository")
      }
      // A file that is moved away is gone at the end, when its state is taken.
      if (operation === "m" && end !== null && !isOwn(end) && under(end, root) && !under(end, `${root}/.lake`) && !existsSync(end)) reasons.add("removes a file it did not write")
      if (operation === "w" && !isOwn(file) && end !== null) written.add(end)
      written.add(file)
    } else {
      if (operation === "u" && error === "0" && !isOwn(file) && under(file, root) && !under(file, `${root}/.lake`)) reasons.add("removes a file it did not write")
      look(file)
      if (end !== null) look(end)
    }
  }
  return { looks: [...looks].sort(compare), lists: [...lists].sort(compare), none: reasons.size === 0 ? null : [...reasons].sort(compare).join("; ") }
}

// --- keys -------------------------------------------------------------------

/** What pnpm and vitest keep about the installation and earlier runs: times and paths, no code. */
const NOT_INSTALLED_CODE = new Set([".modules.yaml", ".pnpm-workspace-state-v1.json", ".vite", ".vite-temp"])

/** The content of every installed package, the same in every worktree with the same installation. */
function installedPackages(root) {
  if (!existsSync(path.join(root, "node_modules", ".pnpm", "lock.yaml"))) throw new Error("no packages are installed")
  const hash = createHash("sha256")
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => compare(a.name, b.name))) {
      const file = path.join(dir, entry.name)
      if (path.basename(dir) === "node_modules" && NOT_INSTALLED_CODE.has(entry.name)) continue
      if (entry.isDirectory()) walk(file)
      else if (entry.isSymbolicLink()) {
        const target = readlinkSync(path.join(root, file))
        if (path.isAbsolute(target) || path.join(dir, target).startsWith("..")) throw new Error(`${file} links out of the worktree`)
        hash.update(`link ${file}\0${target}\0`)
      } else {
        // The start scripts of pnpm name the worktree.
        const text = readFileSync(path.join(root, file))
        hash.update(`file ${file}\0${sha256(path.basename(dir) === ".bin" ? text.toString("latin1").replaceAll(root, "<root>") : text)}\0`)
      }
    }
  }
  walk("node_modules")
  for (const name of readdirSync(path.join(root, "packages")).sort()) {
    const modules = path.join("packages", name, "node_modules")
    if (existsSync(path.join(root, modules))) walk(modules)
  }
  return hash.digest("hex")
}

/** What the tools the tests start say they are. A missing tool is a known state too: its tests fail or skip. */
function toolVersions(root, env) {
  const ask = (command, args) => {
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8", env })
    if (result.error?.code === "ENOENT") return "absent"
    if (result.error !== undefined || result.status !== 0) throw new Error(`${command} does not report a version`)
    return result.stdout.trim()
  }
  const compiler = () => {
    try {
      return processToolchain(resolveLake(env)).version(root)
    } catch (error) {
      if (error instanceof LeanToolchainMissing) return "absent"
      throw error
    }
  }
  return { node: ask("node", ["-p", "JSON.stringify(process.versions)"]), lean: compiler(), z3: ask("z3", ["--version"]) }
}

/** Variables that name the calling session. Every other variable counts, also one nobody thought of. */
const SESSION_ENV = /^(?:_|OLDPWD|SHLVL|AI_AGENT|CLAUDECODE|CLAUDE_\w+|HC_\w+|GPG_TTY|LS_COLORS|DBUS_SESSION_BUS_ADDRESS|XDG_RUNTIME_DIR|XDG_SESSION_\w+|SSH_\w+|MOTD_SHOWN)$/

/**
 * Variables that name one run of the heavy-run queue or of the check, or a folder made for it, another value each time: that
 * they are set counts. A measurement has a temporary folder of its own whatever TMPDIR says.
 */
const RUN_ENV = new Set(["TMPDIR", "TSL_HEAVY_TOKEN", "TSL_CHECK_SLOT_HELD", "TSL_VITEST_ERRORS_FILE", "TSL_VITEST_TIMES_FILE"])

const environment = (root, env) =>
  Object.entries(env)
    .filter(([name, value]) => value !== undefined && !SESSION_ENV.test(name))
    .map(([name, value]) => [name, RUN_ENV.has(name) ? "<run>" : (name === "PATH" ? [...new Set(value.split(":"))].join(":") : value).replaceAll(root, "<root>")])
    .sort(([a], [b]) => compare(a, b))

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
  return sha256(JSON.stringify({
    scripts: ["test-record.mjs", "test-record-run.mjs", "test-record-clock.mjs", "test-record-trace.c"].map((name) => sha256(readFileSync(path.join(HERE, name)))),
    installed: installedPackages(root),
    tools: toolVersions(root, env),
    machine: [os.hostname(), os.release(), os.arch(), Intl.DateTimeFormat().resolvedOptions().timeZone],
    env: environment(root, env),
  }))
}

/** Makes keys over one tree: `keyOf(record)` for each of many records. */
export function keyMaker(tree, shared) {
  const settings = sharedSettings(tree).map((file) => [file, tree.text(file)])
  return ({ file, looks, lists }) => {
    const hash = createHash("sha256")
    hash.update(JSON.stringify([shared, file, settings.map(([name, text]) => [name, text === null ? null : sha256(settingsText(text, file))])]))
    for (const name of looks) hash.update(`${name}\0${tree.state(name)}\0`)
    hash.update("\0lists\0")
    for (const name of lists) hash.update(`${name}\0${tree.names(name)}\0`)
    return hash.digest("hex")
  }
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

const checksum = ({ sum, ...rest }) => sha256(JSON.stringify(rest))
const recordFile = (dir, file) => path.join(dir, `${file.replaceAll("/", "__")}.json`)

/** The green record of `file`, or null: none, an old one, or a file that is not exactly what was written. */
export function readRecord(dir, file, now = Date.now()) {
  try {
    const record = JSON.parse(readFileSync(recordFile(dir, file), "utf8"))
    const age = now - record.endedAt
    return record.file === file && record.sum === checksum(record) && age >= 0 && age <= MAX_AGE_MS ? record : null
  } catch {
    return null
  }
}

/** Keeps a green record in place of an earlier one. */
export function writeRecord(dir, record) {
  mkdirSync(dir, { recursive: true })
  const temporary = path.join(dir, `.${process.pid}.${record.file.replaceAll("/", "__")}`)
  writeFileSync(temporary, JSON.stringify({ ...record, sum: checksum(record) }))
  renameSync(temporary, recordFile(dir, record.file))
}

/** A red result is never kept, and it ends the green one before it. */
export const dropRecord = (dir, file) => rmSync(recordFile(dir, file), { force: true })

// --- a measurement ----------------------------------------------------------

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

const HARD_LIMIT_MS = 30 * 60_000

const finished = (command, args, options) =>
  new Promise((resolve) => {
    execFile(command, args, { ...options, encoding: "utf8", maxBuffer: 1 << 28, timeout: HARD_LIMIT_MS, killSignal: "SIGKILL" }, (error, stdout, stderr) =>
      resolve({ status: error === null ? 0 : typeof error.code === "number" ? error.code : 128, output: `${stdout}${stderr}` }))
  })

/**
 * Runs `file` once alone in `root` and returns `{ green, counts, ms, log, own, output }`. The run gets a folder of its own for
 * temporary files and caches, empty: an answer from a cache would hide what it was made from. `wrap` puts a command before
 * the run (`prove` of scripts/test-record.mjs); without `tracer` nothing is logged.
 */
export async function runAlone({ root, file, settings, env = process.env, tracer = null, clock = true, wrap = [] }) {
  mkdirSync(path.join(root, ".tmp"), { recursive: true })
  const own = mkdtempSync(path.join(root, ".tmp", "test-record-"))
  try {
    const log = path.join(own, "trace.log")
    const temporary = path.join(own, "tmp")
    const cache = path.join(own, "cache")
    mkdirSync(temporary)
    mkdirSync(cache)
    const options = clock ? { NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --import=${pathToFileURL(path.join(HERE, "test-record-clock.mjs")).href}`.trim() } : {}
    const startedAt = Date.now()
    const command = [...wrap, ...(tracer === null ? [] : [tracer, log]), process.execPath, path.join(HERE, "test-record-run.mjs"), file, JSON.stringify(settings)]
    const { status, output } = await finished(command[0], command.slice(1), { cwd: root, env: { ...env, TMPDIR: temporary, XDG_CACHE_HOME: cache, ...options } })
    let counts = null
    try {
      counts = JSON.parse(output.trimEnd().split("\n").findLast((line) => line.startsWith('{"passed"')))
    } catch {
      // The run ended before its last line: it is red.
    }
    return { green: status === 0 && counts !== null, counts, startedAt, ms: Date.now() - startedAt, log: tracer === null ? null : readFileSync(log), own, output }
  } finally {
    rmSync(own, { recursive: true, force: true })
  }
}

/** The folders of git for this repository: that of the worktree and the common one. */
const gitFoldersOf = (root) => [...new Set(["--absolute-git-dir", "--git-common-dir"].map((name) => path.resolve(root, git(root, ["rev-parse", name]).trimEnd())))]

/**
 * What every record names by its version: the Lean toolchains, with the program that chooses one and its notes, and
 * Node. The default toolchain (`settings.toml` of elan) is no part of it.
 */
const toolFolders = (env) => [
  ...["bin", "env", "known-projects", "tmp", "toolchains"].map((name) => path.join(env.ELAN_HOME ?? path.join(os.homedir(), ".elan"), name)),
  realpathSync(process.execPath),
]

/** Every folder below `dir` and every file in them, as looks and lists. */
function wholeFolder(root, dir, looks, lists) {
  lists.add(dir)
  for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (entry.isDirectory()) wholeFolder(root, `${dir}/${entry.name}`, looks, lists)
    else looks.add(`${dir}/${entry.name}`)
  }
}

/** Replaces what is under `.lake` by the sources it is made from, and adds the static imports of the test file. */
export function completeList(root, tree, file, { looks, lists }, known = { imports: new Map(), lean: new Map() }) {
  const allLooks = new Set(staticImports(tree, file, known.imports))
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
    const sources = leanSources(tree, name, known.lean)
    // The system looks for its libraries there too. What is not there, and is no module, only the lakefile could name.
    if (sources === null) whole ||= tree.state(name) !== ABSENT
    else for (const source of sources) allLooks.add(source)
  }
  if (whole) for (const dir of LEAN_ROOTS) if (tree.state(dir) === FOLDER) wholeFolder(root, dir, allLooks, allLists)
  return { looks: [...allLooks].sort(compare), lists: [...allLists].sort(compare) }
}

/**
 * Measures `file` and returns its record, or `{ file, red }` with the end of the output. The run is made under another date;
 * when only that makes it red, it is made again under the right one, and the record says that there is no key.
 */
export async function measure({ root, file, settings, shared, tracer, env = process.env }) {
  let run = await runAlone({ root, file, settings, env, tracer })
  let dated = null
  if (!run.green) {
    dated = "depends on the date"
    run = await runAlone({ root, file, settings, env, tracer, clock: false })
  }
  if (!run.green) return { file, red: run.output.slice(-4000), ms: run.ms }
  const log = readLog(run.log, { root, own: [run.own], gitFolders: gitFoldersOf(root), tools: toolFolders(env) })
  const tree = worktree(root)
  const { looks, lists } = completeList(root, tree, file, log)
  const changed = [...looks, ...lists].find((name) => changedSince(path.resolve(root, name), run.startedAt, lists.includes(name)))
  const none = [dated, log.none, changed === undefined ? null : `${changed || "the root"} changed while it ran`].filter((reason) => reason !== null)
  const record = { file, counts: run.counts, ms: run.ms, startedAt: run.startedAt, endedAt: Date.now(), root, none: none.length === 0 ? null : none.join("; "), looks, lists }
  return { ...record, key: record.none === null ? keyMaker(tree, shared)(record) : null }
}

/** A file system stamps with the time of the last clock tick, a few ms ago. A folder that is only there has no content to change. */
function changedSince(place, startedAt, listed) {
  try {
    const stat = statSync(place)
    return (listed || !stat.isDirectory()) && stat.ctimeMs >= startedAt - 20
  } catch {
    // What this process cannot look at, the run could not either; that is the state of the path.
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
