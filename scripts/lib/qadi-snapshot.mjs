/**
 * T-TRK-29 (D-01, finding T29): the qadi source every census run reads.
 *
 * The census scripts (`tsl-census.mjs`, `qadi-census.mjs`, the timing run `measureQadiTimings` and
 * check-step 14's `check-determinism.mjs`) measure ONE pinned qadi commit, never the live `../qadi`
 * working tree. `openQadi` exports the commit named by `scripts/qadi-pin.json` from qadi's git object
 * database into a scratch directory under the OS temp root (`os.tmpdir()`, which the worktree convention
 * `TMPDIR=$PWD/.tmp` and the check runner place under this repository's `.tmp/`; T-TRK-08 forbids a
 * repository-relative `mkdtemp`), so a census is a function of
 * (the pin, this repository's code) alone: a dirty or moved `../qadi` gives a note, never a failure.
 *
 *   openQadi({ repoRoot, env?, qadiSrcOverride? }) →
 *     { kind: "pinned",   root, srcDir, sha, tree, notes, dispose() }   the export of the pinned commit
 *     { kind: "explicit", root, srcDir, sha, notes: [], dispose() }      QADI_SRC / --qadi-src, used as given
 *     { kind: "skipped",  reason }                                       the caller prints `reason`, exits 0
 *
 * Rules, in order:
 *   1. `qadiSrcOverride` or `QADI_SRC` set: explicit mode (no pin, no git gate; fixtures and tests).
 *   2. The checkout is `QADI_ROOT` (default `<repoRoot>/../qadi`); the pin is `QADI_PIN` (default
 *      `<repoRoot>/scripts/qadi-pin.json`). No checkout or no `.git` in it: skipped.
 *   3. The pinned commit is absent, or its tree is not the pinned tree (rewritten history): skipped.
 *   4. `git archive <sha> packages/core tsconfig.base.json package.json | tar -x` into
 *      `<os.tmpdir()>/qadi-snapshot-<pid>-<random>`; the checkout's `node_modules` (root and
 *      `packages/core`) are linked entry by entry (not under the pin: the resolved `effect` version is a note).
 *      A failing `git archive` or `tar` on a present pin is a thrown error, not a skip.
 *   5. Drift notes (uncommitted paths, a `HEAD` other than the pin) are returned for the caller to print;
 *      they never reach a census file.
 *   6. `dispose()` removes the export; callers call it in `finally`. Opening also sweeps the
 *      `qadi-snapshot-*` directories of the temp root of dead owners older than an hour, and SIGINT/SIGTERM remove the
 *      open exports and exit 128+n before any output is written (callers yield with `interruptPoint()` per file and
 *      before writing, and pass each `spawnSync` worker result to `abortIfInterrupted`).
 *
 * Read-only on qadi: the only git verbs used are `archive`, `rev-parse`, `cat-file` and `status`, each with
 * `GIT_OPTIONAL_LOCKS=0` (so `status` never refreshes the index); a qadi path is otherwise passed only to
 * `fs.existsSync`, `fs.readdirSync`, `fs.readFileSync` and as a symlink target.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export const SNAPSHOT_PREFIX = "qadi-snapshot-"
const OWNER_FILE = "owner"
/** A dead owner's export is swept only once it is this old (a run between mkdtemp and its owner write is spared). */
const SWEEP_AGE_MS = 60 * 60 * 1000
const HEX40 = /^[0-9a-f]{40}$/

/** The pathspecs exported from the pinned commit: the core package and the two root files its tsconfigs read. */
export const EXPORT_PATHS = ["packages/core", "tsconfig.base.json", "package.json"]

function gitEnv(env) {
  return { ...env, GIT_OPTIONAL_LOCKS: "0" }
}

function git(qadi, args, env, options = {}) {
  return spawnSync("git", ["-C", qadi, ...args], { encoding: "utf8", env: gitEnv(env), ...options })
}

function processAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

function display(repoRoot, abs) {
  return path.relative(repoRoot, abs) || "."
}

/** Remove the `qadi-snapshot-*` directories of `tmpRoot` whose owner process is gone and that are older than an hour. */
export function sweepSnapshots(tmpRoot, now = Date.now()) {
  let entries = []
  try {
    entries = fs.readdirSync(tmpRoot)
  } catch {
    return
  }
  for (const entry of entries) {
    if (!entry.startsWith(SNAPSHOT_PREFIX)) continue
    const dir = path.join(tmpRoot, entry)
    let pid = null
    let started = null
    try {
      const [p, s] = fs.readFileSync(path.join(dir, OWNER_FILE), "utf8").trim().split(/\s+/)
      pid = Number(p)
      started = Number(s)
    } catch {}
    if (pid !== null && Number.isInteger(pid) && pid > 0 && processAlive(pid)) continue
    let age = 0
    try {
      age = now - (Number.isFinite(started) && started !== null ? started : fs.statSync(dir).mtimeMs)
    } catch {
      continue
    }
    if (age < SWEEP_AGE_MS) continue
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {}
  }
}

// --- open exports, removed on SIGINT / SIGTERM -------------------------------
//
// While an export is open, SIGINT/SIGTERM remove every open export and exit 128+n. Node runs a signal handler
// only when the event loop turns, so a caller that loops synchronously (per-file `spawnSync` workers, in-process
// extraction) must let it run: `await interruptPoint()` once per file and once before it writes its output, and
// `abortIfInterrupted(child)` after each `spawnSync` (Ctrl-C reaches the whole process group, so the worker dies
// of the signal first). Either way an interrupted run exits before it writes anything. The handlers are removed
// when the last export is disposed, so a caller that disposes early (check-determinism) keeps the default
// disposition: a signal kills it at once.

const SIGNAL_EXIT = { SIGINT: 130, SIGTERM: 143 }
const openDirs = new Set()
const handlers = new Map()

function abort(code) {
  for (const dir of openDirs) fs.rmSync(dir, { recursive: true, force: true })
  openDirs.clear()
  process.exit(code)
}

function installSignalCleanup() {
  if (handlers.size > 0) return
  for (const [signal, code] of Object.entries(SIGNAL_EXIT)) {
    const handler = () => abort(code)
    handlers.set(signal, handler)
    process.on(signal, handler)
  }
}

function removeSignalCleanup() {
  for (const [signal, handler] of handlers) process.off(signal, handler)
  handlers.clear()
}

/** Yield to the event loop so a SIGINT/SIGTERM received during synchronous work aborts the run here. */
export function interruptPoint() {
  return new Promise((resolve) => setImmediate(resolve))
}

/**
 * A `spawnSync` child killed by SIGINT or SIGTERM (Ctrl-C, or a kill of the process group) aborts the run: the
 * open exports are removed and the process exits 128+n without writing. A worker killed by the `timeout` option
 * (`ETIMEDOUT`, SIGTERM) is no interrupt, and returns normally.
 */
export function abortIfInterrupted(child) {
  if (child.error?.code === "ETIMEDOUT") return
  const code = SIGNAL_EXIT[child.signal]
  if (code !== undefined) abort(code)
}

/** Link every entry of `from` (except `.cache`) into a fresh real directory `to`. */
function linkEntries(from, to) {
  if (!fs.existsSync(from)) return
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from).sort()) {
    if (entry === ".cache") continue
    fs.symlinkSync(path.join(from, entry), path.join(to, entry))
  }
}

function effectVersion(qadi) {
  for (const dir of [path.join(qadi, "packages", "core", "node_modules"), path.join(qadi, "node_modules")]) {
    try {
      const version = JSON.parse(fs.readFileSync(path.join(dir, "effect", "package.json"), "utf8")).version
      if (typeof version === "string") return { version, from: dir }
    } catch {}
  }
  return null
}

/** Read and validate the pin file. A malformed pin is a repository error (thrown), not a skip. */
export function readPin(pinPath) {
  const pin = JSON.parse(fs.readFileSync(pinPath, "utf8"))
  if (typeof pin?.sha !== "string" || !HEX40.test(pin.sha) || typeof pin?.tree !== "string" || !HEX40.test(pin.tree)) {
    throw new Error(`qadi pin ${pinPath}: expected { "sha": <40-hex commit>, "tree": <40-hex tree> }`)
  }
  return { sha: pin.sha, tree: pin.tree }
}

/** What a check-step that reads the pinned qadi depends on there (`inputs`, scripts/lib/step-record.mjs): the exported bytes of the pinned
 * commit, and what qadi has installed (its `effect` is read), which is not under the pin. Throws where such a step skips: a skip is never
 * recorded. */
export function qadiInputs({ root, env }) {
  const qadi = path.resolve(env.QADI_ROOT ?? path.join(root, "..", "qadi"))
  const core = path.join(qadi, "packages", "core", "node_modules")
  const { sha } = JSON.parse(fs.readFileSync(path.join(root, "scripts", "qadi-pin.json"), "utf8"))
  const archive = git(qadi, ["archive", "--format=tar", sha, "--", ...EXPORT_PATHS], process.env, { encoding: "buffer", maxBuffer: 1 << 30 })
  if (archive.status !== 0) throw new Error("the pinned qadi commit cannot be exported")
  // Where each installed package leads. The names with a dot are caches of qadi's own tools.
  const installed = [path.join(qadi, "node_modules"), core].map((dir) =>
    fs.readdirSync(dir).filter((name) => !name.startsWith(".")).sort().map((name) => [name, path.relative(qadi, fs.realpathSync(path.join(dir, name)))]),
  )
  return {
    files: [path.relative(root, path.resolve(fs.realpathSync(path.join(core, "effect")), "..", ".."))],
    values: { archive: createHash("sha256").update(archive.stdout).digest("hex"), installed },
  }
}

/** Explicit mode: the root is the directory above `srcDir` owning `packages/core/tsconfig.src.json` (today's walk). */
function explicitRoot(srcDir) {
  let root = srcDir
  for (let i = 0; i < 4; i += 1) {
    root = path.dirname(root)
    if (fs.existsSync(path.join(root, "packages", "core", "tsconfig.src.json"))) break
  }
  return root
}

/** The commit pinned, or the sources that the caller or `QADI_SRC` names (see the top of this file).
 * @param {{ repoRoot: string, env?: NodeJS.ProcessEnv, qadiSrcOverride?: string }} [options]
 * @returns {{ kind: "skipped", reason: string } | { kind: "explicit", root: string, srcDir: string, sha: string | null, notes: string[], dispose(): void } | { kind: "pinned", root: string, srcDir: string, sha: string, tree: string, notes: string[], dispose(): void }} */
export function openQadi({ repoRoot, env = process.env, qadiSrcOverride } = {}) {
  const explicitSrc = qadiSrcOverride ?? env.QADI_SRC
  if (explicitSrc !== undefined && explicitSrc !== "") {
    const srcDir = path.resolve(explicitSrc)
    if (!fs.existsSync(srcDir)) return { kind: "skipped", reason: `qadi census: skipped (QADI_SRC ${explicitSrc} not found)` }
    const root = explicitRoot(srcDir)
    const head = git(root, ["rev-parse", "HEAD"], env)
    return { kind: "explicit", root, srcDir, sha: head.status === 0 ? head.stdout.trim() : null, notes: [], dispose() {} }
  }

  const qadi = path.resolve(env.QADI_ROOT ?? path.join(repoRoot, "..", "qadi"))
  const pinPath = path.resolve(env.QADI_PIN ?? path.join(repoRoot, "scripts", "qadi-pin.json"))
  const shown = display(repoRoot, qadi)
  if (!fs.existsSync(qadi) || !fs.existsSync(path.join(qadi, ".git"))) return { kind: "skipped", reason: "qadi census: skipped (no checkout)" }
  const { sha, tree } = readPin(pinPath)
  const sha7 = sha.slice(0, 7)
  const absent = { kind: "skipped", reason: `qadi census: skipped (pinned qadi commit ${sha7} is not in ${shown}; moved or rewritten checkout)` }
  if (git(qadi, ["cat-file", "-e", `${sha}^{commit}`], env).status !== 0) return absent
  const actualTree = git(qadi, ["rev-parse", `${sha}^{tree}`], env)
  if (actualTree.status !== 0 || actualTree.stdout.trim() !== tree) return absent

  fs.mkdirSync(os.tmpdir(), { recursive: true })
  sweepSnapshots(os.tmpdir())
  installSignalCleanup()
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `${SNAPSHOT_PREFIX}${process.pid}-`))
  openDirs.add(root)
  const dispose = () => {
    openDirs.delete(root)
    fs.rmSync(root, { recursive: true, force: true })
    if (openDirs.size === 0) removeSignalCleanup()
  }
  try {
    fs.writeFileSync(path.join(root, OWNER_FILE), `${process.pid} ${Date.now()}\n`)
    const archive = spawnSync("git", ["-C", qadi, "archive", "--format=tar", sha, "--", ...EXPORT_PATHS], { env: gitEnv(env), maxBuffer: 1 << 30 })
    if (archive.status !== 0) throw new Error(`qadi snapshot: git archive ${sha7} failed (exit ${archive.status}): ${String(archive.stderr).trim()}`)
    const untar = spawnSync("tar", ["-x", "-C", root], { input: archive.stdout, maxBuffer: 1 << 26 })
    if (untar.status !== 0) throw new Error(`qadi snapshot: tar -x failed (exit ${untar.status}): ${String(untar.stderr).trim()}`)
    linkEntries(path.join(qadi, "node_modules"), path.join(root, "node_modules"))
    linkEntries(path.join(qadi, "packages", "core", "node_modules"), path.join(root, "packages", "core", "node_modules"))
  } catch (error) {
    dispose()
    throw error
  }

  const notes = []
  const status = git(qadi, ["status", "--porcelain", "--untracked-files=no"], env)
  const dirty = status.status === 0 ? status.stdout.split("\n").filter((line) => line !== "").length : 0
  if (dirty > 0) notes.push(`qadi note: ${dirty} uncommitted paths in ${shown}; the census measures pinned commit ${sha7}, not the working tree`)
  const head = git(qadi, ["rev-parse", "HEAD"], env)
  if (head.status === 0 && head.stdout.trim() !== sha) {
    notes.push(`qadi note: ${shown} HEAD is ${head.stdout.trim().slice(0, 7)}, the census measures pinned commit ${sha7} (bump with node scripts/qadi-pin.mjs, see T-TRK-29)`)
  }
  const effect = effectVersion(qadi)
  if (effect !== null) notes.push(`qadi note: effect ${effect.version} resolved from ${display(repoRoot, effect.from)} (dependencies are not under the pin)`)

  return { kind: "pinned", root, srcDir: path.join(root, "packages", "core", "src"), sha, tree, notes, dispose }
}
