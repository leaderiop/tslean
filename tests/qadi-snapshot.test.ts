import { spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { openQadi } from "../scripts/lib/qadi-snapshot.mjs"
import { childrenOf } from "../packages/drt/test/support/children.ts"
import { LIMIT_MS, outputOf, runCommand } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

/**
 * T-TRK-29 (D-01, finding T29). Every census run reads ONE pinned qadi commit, exported from the checkout's git
 * object database into `<os.tmpdir()>/qadi-snapshot-<pid>-*` (T-TRK-08: no repository-relative mkdtemp; the
 * worktrees' TMPDIR is their `.tmp/`), never the live working tree. A stand-in checkout (a
 * `git init` repository under the OS temp root with a tiny `packages/core/src/a.ts`, `tsconfig.base.json`,
 * `package.json` and an untracked `node_modules` stub) plays qadi; `QADI_ROOT`/`QADI_PIN` point the scripts at it.
 * No test edits or reads the real `../qadi`.
 */

const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname.replace(/\/$/, ""))
const QADI_CENSUS = path.join(REPO, "scripts", "qadi-census.mjs")
const TSL_CENSUS = path.join(REPO, "scripts", "tsl-census.mjs")
const DETERMINISM = path.join(REPO, "scripts", "check-determinism.mjs")
/** The children inherit TMPDIR, so their exports land in this process's temp root. */
const TMP = tmpdir()
const PREFIX = "qadi-snapshot-"

/** Not named like an export: the sweep, which this file tests in the same folder, may take those that are old by its clock. */
const scratch = mkdtempSync(path.join(tmpdir(), "tsl-qadi-snapshot-test-"))
afterAll(() => {
  setDirMode(scratch, 0o755)
  rmSync(scratch, { recursive: true, force: true })
})

const GIT_ENV = {
  ...process.env,
  GIT_OPTIONAL_LOCKS: "0",
  GIT_AUTHOR_NAME: "stand-in",
  GIT_AUTHOR_EMAIL: "stand-in@example.invalid",
  GIT_COMMITTER_NAME: "stand-in",
  GIT_COMMITTER_EMAIL: "stand-in@example.invalid",
  GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z",
}

function git(dir: string, args: string[]): string {
  return outputOf("git", ["-C", dir, ...args], { env: GIT_ENV }).trim()
}

function writeTree(root: string, files: Record<string, string>): void {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    writeFileSync(path.join(root, rel), text)
  }
}

const FIRST_A = "export const add = (a: number, b: number): number => a + b\n"
const SECOND_A = FIRST_A + "export const twice = (n: number): number => n + n\n"
const DIRTY_A = SECOND_A + "export const thrice = (n: number): number => n + n + n\n"

type StandIn = { root: string; first: string; firstTree: string; pin: string }

/** A stand-in qadi checkout whose first commit is pinned (`pin` is the pin file's path). */
function makeStandIn(name: string, { withPackageJson = true, extraModules = 0 } = {}): StandIn {
  const root = path.join(scratch, name)
  const extra: Record<string, string> = {}
  // Extra modules make a census loop long enough to be interrupted in the middle (the signal cases).
  for (let i = 0; i < extraModules; i += 1) extra[`packages/core/src/m${String(i).padStart(2, "0")}.ts`] = `export const v${i} = (n: number): number => n + ${i}\n`
  writeTree(root, {
    ...extra,
    "tsconfig.base.json": JSON.stringify({ compilerOptions: { target: "ES2022", module: "Preserve", moduleResolution: "Bundler", strict: true, noEmit: true, skipLibCheck: true } }, null, 2) + "\n",
    "packages/core/tsconfig.src.json": JSON.stringify({ extends: "../../tsconfig.base.json", include: ["src"] }, null, 2) + "\n",
    "packages/core/src/a.ts": FIRST_A,
    "README.md": "not exported\n",
    ".gitignore": "node_modules\n",
    ...(withPackageJson ? { "package.json": JSON.stringify({ name: "stand-in", private: true }) + "\n" } : {}),
  })
  git(root, ["init", "-q", "-b", "main"])
  git(root, ["add", "-A"])
  git(root, ["commit", "-q", "-m", "first"])
  writeTree(root, {
    "node_modules/effect/package.json": JSON.stringify({ name: "effect", version: "9.9.9-stub" }) + "\n",
    "node_modules/effect/index.d.ts": "export declare const stub: number\n",
    "packages/core/node_modules/core-only-dep/package.json": JSON.stringify({ name: "core-only-dep", version: "1.0.0" }) + "\n",
  })
  const first = git(root, ["rev-parse", "HEAD"])
  const firstTree = git(root, ["rev-parse", "HEAD^{tree}"])
  const pin = path.join(scratch, `${name}.pin.json`)
  writeFileSync(pin, JSON.stringify({ sha: first, tree: firstTree }) + "\n")
  return { root, first, firstTree, pin }
}

/** Move the stand-in: a second commit (HEAD moves) and an uncommitted edit of a tracked file (dirty tree). */
function drift(standIn: StandIn): void {
  writeFileSync(path.join(standIn.root, "packages/core/src/a.ts"), SECOND_A)
  git(standIn.root, ["commit", "-q", "-am", "second"])
  writeFileSync(path.join(standIn.root, "packages/core/src/a.ts"), DIRTY_A)
}

/** Sorted `kind path mtime [size sha256]` lines for every entry below `root`, `.git` included. */
function treeState(root: string): string[] {
  const lines: string[] = []
  const visit = (abs: string): void => {
    const st = lstatSync(abs)
    const rel = path.relative(root, abs) || "."
    if (st.isDirectory()) {
      lines.push(`dir ${rel} ${st.mtimeMs}`)
      for (const entry of readdirSync(abs)) visit(path.join(abs, entry))
    } else {
      const digest = st.isFile() ? createHash("sha256").update(readFileSync(abs)).digest("hex") : "-"
      lines.push(`file ${rel} ${st.mtimeMs} ${st.size} ${digest}`)
    }
  }
  visit(root)
  return lines.sort()
}

function setDirMode(root: string, mode: number): void {
  if (!existsSync(root)) return
  const visit = (abs: string): void => {
    if (!lstatSync(abs).isDirectory()) return
    chmodSync(abs, mode)
    for (const entry of readdirSync(abs)) visit(path.join(abs, entry))
  }
  visit(root)
}

function snapshotsOf(tmpRoot: string, pid: number): string[] {
  return existsSync(tmpRoot) ? readdirSync(tmpRoot).filter((e) => e.startsWith(`${PREFIX}${pid}-`)) : []
}

function runScript(script: string, args: string[], env: Record<string, string | undefined>) {
  const childEnv: Record<string, string | undefined> = { ...process.env, ...env }
  if (!("QADI_SRC" in env)) delete childEnv.QADI_SRC
  const result = spawnSync(process.execPath, ["--experimental-strip-types", script, ...args], { cwd: REPO, encoding: "utf8", env: childEnv, timeout: 25_000, killSignal: "SIGKILL" })
  // (g) every run removes its own export, whatever its outcome.
  expect(snapshotsOf(TMP, result.pid), "the run removed its export").toEqual([])
  return result
}

function qadiCensus(standIn: StandIn, out: string, env: Record<string, string | undefined> = {}) {
  return runScript(QADI_CENSUS, ["--out", out], { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin, ...env })
}

describe("openQadi exports the pinned commit (T-TRK-29)", () => {
  it("(a) exports the pinned commit's bytes, not a later commit or an uncommitted edit", () => {
    const standIn = makeStandIn("a")
    drift(standIn)
    const repoRoot = path.join(scratch, "a-repo")
    const before = snapshotsOf(TMP, process.pid)
    const snapshot = openQadi({ repoRoot, env: { ...process.env, QADI_SRC: undefined, QADI_ROOT: standIn.root, QADI_PIN: standIn.pin } })
    try {
      expect(snapshot.kind).toBe("pinned")
      if (snapshot.kind !== "pinned") return
      expect(snapshot.root.startsWith(path.join(TMP, `${PREFIX}${process.pid}-`))).toBe(true)
      expect(snapshot.sha).toBe(standIn.first)
      expect(snapshot.tree).toBe(standIn.firstTree)
      for (const rel of ["packages/core/src/a.ts", "packages/core/tsconfig.src.json", "tsconfig.base.json", "package.json"]) {
        expect(readFileSync(path.join(snapshot.root, rel), "utf8"), rel).toBe(git(standIn.root, ["show", `${standIn.first}:${rel}`]) + "\n")
      }
      expect(readFileSync(path.join(snapshot.srcDir, "a.ts"), "utf8")).toBe(FIRST_A)
      expect(existsSync(path.join(snapshot.root, "README.md")), "only the core package and the root files are exported").toBe(false)
      expect(JSON.parse(readFileSync(path.join(snapshot.root, "node_modules", "effect", "package.json"), "utf8")).version).toBe("9.9.9-stub")
      // The core package's own node_modules is linked too (on qadi, effect resolves from there).
      expect(JSON.parse(readFileSync(path.join(snapshot.root, "packages", "core", "node_modules", "core-only-dep", "package.json"), "utf8")).name).toBe("core-only-dep")
    } finally {
      if (snapshot.kind !== "skipped") snapshot.dispose()
    }
    expect(snapshotsOf(TMP, process.pid), "dispose removes the export").toEqual(before)
  })

  it("(g) a failing export on a present pin throws and leaves no export behind", () => {
    const standIn = makeStandIn("g-throw", { withPackageJson: false })
    const repoRoot = path.join(scratch, "g-repo")
    const before = snapshotsOf(TMP, process.pid)
    expect(() => openQadi({ repoRoot, env: { ...process.env, QADI_SRC: undefined, QADI_ROOT: standIn.root, QADI_PIN: standIn.pin } })).toThrow(/git archive/)
    expect(snapshotsOf(TMP, process.pid)).toEqual(before)
  })

  it("(g) opening sweeps a dead owner's export older than an hour and keeps a live or recent one", () => {
    const standIn = makeStandIn("g-sweep")
    const repoRoot = path.join(scratch, "sweep-repo")
    const tmp = TMP
    mkdirSync(tmp, { recursive: true })
    const tag = path.basename(scratch)
    const deadPid = spawnSync(process.execPath, ["-e", ""], { timeout: LIMIT_MS, killSignal: "SIGKILL" }).pid
    const make = (name: string, owner: string) => {
      const dir = path.join(tmp, `${PREFIX}${name}`)
      mkdirSync(dir)
      writeFileSync(path.join(dir, "owner"), owner)
      return dir
    }
    const stale = make(`${deadPid}-old-${tag}`, `${deadPid} ${Date.now() - 2 * 3600_000}\n`)
    const recent = make(`${deadPid}-new-${tag}`, `${deadPid} ${Date.now()}\n`)
    const live = make(`${process.pid}-live-${tag}`, `${process.pid} ${Date.now() - 2 * 3600_000}\n`)
    try {
      const snapshot = openQadi({ repoRoot, env: { ...process.env, QADI_SRC: undefined, QADI_ROOT: standIn.root, QADI_PIN: standIn.pin } })
      if (snapshot.kind !== "skipped") snapshot.dispose()
      expect(snapshot.kind).toBe("pinned")
      expect(existsSync(stale), "a dead owner's export older than an hour is swept").toBe(false)
      expect(existsSync(recent), "a dead owner's export younger than an hour is kept").toBe(true)
      expect(existsSync(live), "a live owner's export is kept").toBe(true)
    } finally {
      for (const dir of [stale, recent, live]) rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("qadi-census.mjs reads the pin, never the live checkout (T-TRK-29)", () => {
  it("(b, c, e, h) two runs across a moved HEAD and a dirty tree are byte-identical, leave the read-only stand-in untouched, print the notes and carry no scratch path", () => {
    const standIn = makeStandIn("b")
    const first = qadiCensus(standIn, path.join(scratch, "b1"))
    expect(first.status, `${first.stdout}\n${first.stderr}`).toBe(0)
    expect(first.stdout, "a clean checkout at the pin gives no drift note").not.toMatch(/qadi note: .*(uncommitted|HEAD is)/)
    drift(standIn)
    // An untracked file is not an uncommitted path (`--untracked-files=no`): the note below still counts 1.
    writeFileSync(path.join(standIn.root, "untracked.txt"), "untracked\n")
    const before = treeState(standIn.root)
    setDirMode(standIn.root, 0o555)
    let second
    try {
      second = qadiCensus(standIn, path.join(scratch, "b2"))
    } finally {
      setDirMode(standIn.root, 0o755)
    }
    expect(second.status, `${second.stdout}\n${second.stderr}`).toBe(0)
    // (c) names, contents and mtimes under the stand-in (its .git included) are unchanged by the run.
    expect(treeState(standIn.root)).toEqual(before)
    const firstJson = readFileSync(path.join(scratch, "b1", "qadi-census.json"))
    const secondJson = readFileSync(path.join(scratch, "b2", "qadi-census.json"))
    // (b) determinism under drift.
    expect(secondJson.equals(firstJson)).toBe(true)
    const census = JSON.parse(firstJson.toString("utf8"))
    // Not vacuous: the census measured the pinned first commit (one declaration), not the second (two) or the dirty tree (three).
    expect(census.summary.declaredTotal).toBe(1)
    // (h) the source names the pinned commit, never the export directory.
    expect(census.source).toBe(`qadi@${standIn.first.slice(0, 7)}:packages/core/src`)
    expect(firstJson.toString("utf8")).not.toContain(".tmp")
    expect(firstJson.toString("utf8")).not.toContain(TMP)
    expect(firstJson.toString("utf8")).not.toContain(PREFIX)
    // (e) the drift notes.
    const shown = path.relative(REPO, standIn.root)
    expect(second.stdout).toContain(`qadi note: 1 uncommitted paths in ${shown}; the census measures pinned commit ${standIn.first.slice(0, 7)}, not the working tree`)
    expect(second.stdout).toContain(`qadi note: ${shown} HEAD is ${git(standIn.root, ["rev-parse", "HEAD"]).slice(0, 7)}, the census measures pinned commit ${standIn.first.slice(0, 7)}`)
    expect(second.stdout).toContain("qadi note: effect 9.9.9-stub resolved from")
  })

  it("(c) on a WRITABLE stand-in whose tracked file has a new mtime, the run rewrites nothing (git status takes no optional lock)", () => {
    const standIn = makeStandIn("c-writable")
    // An mtime-only change: the index's stat data no longer matches, so a plain `git status` would refresh and
    // rewrite .git/index; with GIT_OPTIONAL_LOCKS=0 it must not. The content is unchanged (no uncommitted path).
    const tracked = path.join(standIn.root, "packages/core/src/a.ts")
    utimesSync(tracked, new Date("2026-02-02T00:00:00Z"), new Date("2026-02-02T00:00:00Z"))
    const before = treeState(standIn.root)
    // The child must not inherit the variable from this process: the script itself has to set it.
    const run = qadiCensus(standIn, path.join(scratch, "c-writable-out"), { GIT_OPTIONAL_LOCKS: undefined })
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
    expect(treeState(standIn.root)).toEqual(before)
    expect(run.stdout).not.toContain("uncommitted paths")
  })

  it("(d) a pin naming an absent commit, a wrong tree and a missing checkout each exit 0 with the skip message and write nothing", () => {
    const standIn = makeStandIn("d")
    const absent = path.join(scratch, "d-absent.pin.json")
    writeFileSync(absent, JSON.stringify({ sha: "0123456789abcdef0123456789abcdef01234567", tree: standIn.firstTree }) + "\n")
    const wrongTree = path.join(scratch, "d-tree.pin.json")
    writeFileSync(wrongTree, JSON.stringify({ sha: standIn.first, tree: "0123456789abcdef0123456789abcdef01234567" }) + "\n")
    const cases: Array<[string, Record<string, string>, string]> = [
      ["absent commit", { QADI_PIN: absent }, "qadi census: skipped (pinned qadi commit 0123456 is not in"],
      ["wrong tree", { QADI_PIN: wrongTree }, `qadi census: skipped (pinned qadi commit ${standIn.first.slice(0, 7)} is not in`],
      ["missing checkout", { QADI_ROOT: path.join(scratch, "no-such-checkout") }, "qadi census: skipped (no checkout)"],
    ]
    for (const [label, env, message] of cases) {
      const out = path.join(scratch, `d-${label.replace(/ /g, "-")}`)
      const run = qadiCensus(standIn, out, env)
      expect(run.status, `${label}: ${run.stdout}\n${run.stderr}`).toBe(0)
      expect(run.stdout, label).toContain(message)
      expect(existsSync(path.join(out, "qadi-census.json")), `${label}: no output`).toBe(false)
    }
  })

  it("(f) QADI_SRC reads the directory as given: no pin, no git", () => {
    const standIn = makeStandIn("f")
    drift(standIn)
    const src = path.join(standIn.root, "packages", "core", "src")
    const run = qadiCensus(standIn, path.join(scratch, "f"), { QADI_SRC: src, QADI_PIN: path.join(scratch, "no-such-pin.json") })
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
    expect(run.stdout).not.toContain("qadi note:")
    const census = JSON.parse(readFileSync(path.join(scratch, "f", "qadi-census.json"), "utf8"))
    expect(census.source).toBe(src)
    expect(census.summary.declaredTotal, "the working tree, dirty edit included").toBe(3)
  })
})

describe("tsl-census.mjs reads the pin (T-TRK-29)", () => {
  it("(b, h) the front census of a moved, dirty stand-in measures the pinned commit and records it", () => {
    const standIn = makeStandIn("t")
    drift(standIn)
    const out = path.join(scratch, "t.json")
    const run = runScript(TSL_CENSUS, ["--out", out], { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin })
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
    const text = readFileSync(out, "utf8")
    const census = JSON.parse(text)
    expect(census.qadi).toEqual({ src: "packages/core/src", sha: standIn.first, tree: standIn.firstTree, snapshot: "git-archive" })
    expect(census.modules.map((m: { source: string; declared: number }) => [m.source, m.declared])).toEqual([["a.ts", 1]])
    expect(text).not.toContain(".tmp")
    expect(text).not.toContain(TMP)
    expect(text).not.toContain(PREFIX)
  })
})

describe("check-step 14 (check-determinism.mjs) compares two exports of the pin (T-TRK-29)", () => {
  it("both passes read the pinned commit of a moved, dirty checkout, and an absent pin is a skip", () => {
    const standIn = makeStandIn("det")
    drift(standIn)
    const reference = qadiCensus(standIn, path.join(scratch, "det-ref"))
    expect(reference.status, `${reference.stdout}\n${reference.stderr}`).toBe(0)
    const bytes = readFileSync(path.join(scratch, "det-ref", "qadi-census.json")).length
    const run = runScript(DETERMINISM, ["--qadi"], { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin })
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
    expect(run.stdout).toContain(`qadi census: deterministic (${bytes} JSON bytes)`)
    expect(run.stdout).toContain(`qadi note: 1 uncommitted paths in ${path.relative(REPO, standIn.root)}`)
    const absent = path.join(scratch, "det-absent.pin.json")
    writeFileSync(absent, JSON.stringify({ sha: "0123456789abcdef0123456789abcdef01234567", tree: standIn.firstTree }) + "\n")
    const skipped = runScript(DETERMINISM, ["--qadi"], { QADI_ROOT: standIn.root, QADI_PIN: absent })
    expect(skipped.status, `${skipped.stdout}\n${skipped.stderr}`).toBe(0)
    expect(skipped.stdout).toContain("qadi census: skipped (pinned qadi commit 0123456 is not in")
  })
})

// --- interrupts: a SIGINT/SIGTERM ends the run before it writes, and removes its export ------------------------

type Finished = { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string; pid: number }

/** The census `--worker` children of `pid` (not its short-lived git/tar children). */
function workersOf(pid: number): number[] {
  return childrenOf(pid).filter(({ args }) => args.includes(" --worker ")).map((child) => child.pid)
}

/**
 * Start `script` detached (its own process group, like a terminal job), call `interrupt` once `ready` holds for its
 * stdout, and resolve when it ends. `interrupt` returns false to be called again (the worker it wanted was gone).
 */
function interruptedRun(
  script: string,
  args: string[],
  env: Record<string, string | undefined>,
  ready: (stdout: string, pid: number) => boolean,
  interrupt: (pid: number) => boolean,
): Promise<Finished> {
  const childEnv: Record<string, string | undefined> = { ...process.env, ...env }
  delete childEnv.QADI_SRC
  const child = spawn(process.execPath, ["--experimental-strip-types", script, ...args], { cwd: REPO, env: childEnv, detached: true, stdio: ["ignore", "pipe", "pipe"] })
  let stdout = ""
  let stderr = ""
  let done = false
  child.stdout.on("data", (chunk) => (stdout += chunk))
  child.stderr.on("data", (chunk) => (stderr += chunk))
  const poll = setInterval(() => {
    if (done || child.pid === undefined || !ready(stdout, child.pid)) return
    try {
      done = interrupt(child.pid)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error
    }
  }, 20)
  return new Promise((resolve) => {
    child.on("close", (code, signal) => {
      clearInterval(poll)
      resolve({ code, signal, stdout, stderr, pid: child.pid ?? -1 })
    })
  })
}

describe("an interrupted census writes nothing and leaves no export (T-TRK-29)", () => {
  it("qadi-census.mjs: SIGINT during the synchronous extraction exits 130 before writing", async () => {
    const standIn = makeStandIn("sig-qc", { extraModules: 16 })
    const out = path.join(scratch, "sig-qc-out")
    const run = await interruptedRun(
      QADI_CENSUS,
      ["--out", out],
      { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin },
      (stdout) => stdout.includes("qadi note: effect"),
      (pid) => {
        process.kill(pid, "SIGINT")
        return true
      },
    )
    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(130)
    expect(run.stdout).not.toContain("qadi-census:")
    expect(existsSync(path.join(out, "qadi-census.json")), "no output written").toBe(false)
    expect(snapshotsOf(TMP, run.pid), "the export is removed").toEqual([])
  })

  it("tsl-census.mjs: SIGINT to the process group (Ctrl-C) while a worker runs exits 130 before writing", async () => {
    const standIn = makeStandIn("sig-tc-group", { extraModules: 3 })
    const out = path.join(scratch, "sig-tc-group.json")
    const run = await interruptedRun(
      TSL_CENSUS,
      ["--out", out],
      { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin },
      (_stdout, pid) => workersOf(pid).length > 0,
      (pid) => {
        process.kill(-pid, "SIGINT")
        return true
      },
    )
    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(130)
    expect(run.stdout).not.toContain("degraded")
    expect(existsSync(out), "no output written").toBe(false)
    expect(snapshotsOf(TMP, run.pid), "the export is removed").toEqual([])
  })

  it("tsl-census.mjs: a worker killed by SIGTERM aborts the run (exit 143), never a degraded row", async () => {
    const standIn = makeStandIn("sig-tc-worker", { extraModules: 3 })
    const out = path.join(scratch, "sig-tc-worker.json")
    const run = await interruptedRun(
      TSL_CENSUS,
      ["--out", out],
      { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin },
      (_stdout, pid) => workersOf(pid).length > 0,
      (pid) => {
        const [worker] = workersOf(pid)
        if (worker === undefined) return false
        process.kill(worker, "SIGTERM")
        return true
      },
    )
    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(143)
    expect(run.stdout).not.toContain("degraded")
    expect(existsSync(out), "no output written").toBe(false)
    expect(snapshotsOf(TMP, run.pid), "the export is removed").toEqual([])
  })

  it("tsl-census.mjs: SIGINT to the parent alone while its only worker runs exits 130 before writing", async () => {
    const standIn = makeStandIn("sig-tc-parent")
    const out = path.join(scratch, "sig-tc-parent.json")
    const run = await interruptedRun(
      TSL_CENSUS,
      ["--out", out],
      { QADI_ROOT: standIn.root, QADI_PIN: standIn.pin },
      (_stdout, pid) => workersOf(pid).length > 0,
      (pid) => {
        process.kill(pid, "SIGINT")
        return true
      },
    )
    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(130)
    expect(existsSync(out), "no output written").toBe(false)
    expect(snapshotsOf(TMP, run.pid), "the export is removed").toEqual([])
  })

  it("abortIfInterrupted: a signal-killed worker exits 128+n; a timeout kill and a normal exit return", () => {
    const probe = (child: string) => {
      const { code, stdout } = runCommand(
        process.execPath,
        ["--input-type=module", "-e", `const m = await import(${JSON.stringify(path.join(REPO, "scripts", "lib", "qadi-snapshot.mjs"))}); m.abortIfInterrupted(${child}); console.log("returned")`],
      )
      return { status: code, stdout }
    }
    const sigint = probe(`{ status: null, signal: "SIGINT" }`)
    expect([sigint.status, sigint.stdout]).toEqual([130, ""])
    const sigterm = probe(`{ status: null, signal: "SIGTERM" }`)
    expect([sigterm.status, sigterm.stdout]).toEqual([143, ""])
    const timeout = probe(`{ status: null, signal: "SIGTERM", error: Object.assign(new Error("spawnSync ETIMEDOUT"), { code: "ETIMEDOUT" }) }`)
    expect([timeout.status, timeout.stdout.trim()]).toEqual([0, "returned"])
    const normal = probe(`{ status: 1, signal: null }`)
    expect([normal.status, normal.stdout.trim()]).toEqual([0, "returned"])
  })

  it("the signal handlers live only while an export is open (a caller that disposes keeps the default disposition)", () => {
    const standIn = makeStandIn("sig-handlers")
    const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]
    const snapshot = openQadi({ repoRoot: path.join(scratch, "sig-repo"), env: { ...process.env, QADI_SRC: undefined, QADI_ROOT: standIn.root, QADI_PIN: standIn.pin } })
    expect(snapshot.kind).toBe("pinned")
    expect([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]).toEqual([present(before[0]) + 1, present(before[1]) + 1])
    if (snapshot.kind !== "skipped") snapshot.dispose()
    expect([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]).toEqual(before)
  })
})
