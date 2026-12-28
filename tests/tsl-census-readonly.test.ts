import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { LIMIT_MS, runCommand } from "./support/run-command.mjs"

/**
 * T-TRK-16 (D-01, finding T17). The qadi checkout is read-only: `scripts/tsl-census.mjs` (the main run, its
 * `--worker` children and the timing-only `measureQadiTimings` that bench-front.mjs imports) never creates,
 * modifies or deletes a file under it. The per-file tsconfigs the census needs live in a scratch directory
 * under the OS temp root, removed when the run ends.
 *
 * A fixture copy stands in for qadi (via QADI_SRC): a tiny packages/core/src, tsconfig.base.json,
 * packages/core/tsconfig.src.json (the root marker the census looks for) and a node_modules stub. The tree's
 * names, file contents and the mtimes of every file and directory are recorded before the run and compared after.
 */

const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname.replace(/\/$/, ""))
const CENSUS = path.join(REPO, "scripts", "tsl-census.mjs")
const RUN_PREFIX = "tsl-census-run-"

const scratch = mkdtempSync(path.join(tmpdir(), "tsl-census-readonly-"))
/**
 * The children's TMPDIR (T-TRK-50): the census's `tsl-census-run-*` directories land here, not in the shared
 * temp root, where a census another test file or worktree is running would count as a leftover of ours.
 */
const SCRATCH_BASE = path.join(scratch, "tmp")
mkdirSync(SCRATCH_BASE)
afterAll(() => {
  makeWritable(scratch)
  rmSync(scratch, { recursive: true, force: true })
})

function writeTree(root: string, files: Record<string, string>): void {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    writeFileSync(path.join(root, rel), text)
  }
}

/** A minimal stand-in for the qadi checkout. */
function makeQadiFixture(name: string): string {
  const root = path.join(scratch, name)
  writeTree(root, {
    "tsconfig.base.json": JSON.stringify({ compilerOptions: { target: "ES2022", module: "Preserve", moduleResolution: "Bundler", strict: true, noEmit: true, skipLibCheck: true } }, null, 2) + "\n",
    "packages/core/tsconfig.src.json": JSON.stringify({ extends: "../../tsconfig.base.json", include: ["src"] }, null, 2) + "\n",
    "packages/core/src/Arith.ts": "export function add(a: number, b: number): number {\n  return a + b\n}\n",
    "packages/core/src/Twice.ts": 'import { add } from "./Arith"\n\nexport function twice(n: number): number {\n  return add(n, n)\n}\n',
    "node_modules/stub/package.json": JSON.stringify({ name: "stub", version: "0.0.0", types: "index.d.ts" }) + "\n",
    "node_modules/stub/index.d.ts": "export declare const stub: number\n",
  })
  return root
}

/** Sorted `kind path mtime [sha256]` lines for every entry below (and including) `root`. */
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
  const visit = (abs: string): void => {
    if (!lstatSync(abs).isDirectory()) return
    chmodSync(abs, mode)
    for (const entry of readdirSync(abs)) visit(path.join(abs, entry))
  }
  visit(root)
}
function makeWritable(root: string): void {
  if (existsSync(root)) setDirMode(root, 0o755)
}

function runNode(args: string[], qadiRoot: string) {
  const { code, stdout, stderr } = runCommand(process.execPath, ["--experimental-strip-types", ...args], {
    cwd: REPO,
    // The stand-in is no repository, wherever the folder of temporary files is: git does not look for one above it.
    env: { ...process.env, GIT_CEILING_DIRECTORIES: scratch, TMPDIR: SCRATCH_BASE, QADI_SRC: path.join(qadiRoot, "packages", "core", "src") },
    limitMs: 25_000,
  })
  return { status: code, stdout, stderr }
}

/** The census scratch directories a run left behind (none, once it ends). */
function leftoverRuns(): string[] {
  return readdirSync(SCRATCH_BASE).filter((e) => e.startsWith(RUN_PREFIX))
}

function runCensus(qadiRoot: string, out: string) {
  const before = new Set(leftoverRuns())
  const run = runNode([CENSUS, "--out", out], qadiRoot)
  expect(run.status, `census failed:\n${run.stdout}\n${run.stderr}`).toBe(0)
  expect(leftoverRuns().filter((e) => !before.has(e)), "the run removed its scratch directory").toEqual([])
  const census = JSON.parse(readFileSync(out, "utf8"))
  // Not vacuous: a worker opened each fixture module (Twice's cross-file call is refused per file, as on qadi).
  expect(census.modules.map((m: { source: string; declared: number; extracted: number }) => [m.source, m.declared, m.extracted])).toEqual([
    ["Arith.ts", 1, 1],
    ["Twice.ts", 1, 0],
  ])
  expect(census.summary.panicTotal, run.stdout).toBe(0)
  // Whoever reads the count sees what it is a count of (T-P6-512), in the file and in what is printed.
  expect(census.project).toMatch(/^each file is opened as a project of its own with what it imports, and only the file itself is extracted\. Code outside that project is not looked at/)
  expect(run.stdout.split("\n").map((line) => line.trim())).toContain(census.project)
  return census
}

describe("tsl-census leaves the qadi checkout untouched (T-TRK-16)", () => {
  it("a census run changes no name, content or mtime under the qadi root", () => {
    const qadi = makeQadiFixture("qadi-a")
    const before = treeState(qadi)
    runCensus(qadi, path.join(scratch, "a.json"))
    expect(treeState(qadi)).toEqual(before)
  })

  it("a census run succeeds when every directory of the qadi checkout is read-only", () => {
    const qadi = makeQadiFixture("qadi-b")
    const before = treeState(qadi)
    setDirMode(qadi, 0o555)
    try {
      runCensus(qadi, path.join(scratch, "b.json"))
    } finally {
      setDirMode(qadi, 0o755)
    }
    // chmod changes ctime only; names, contents and mtimes are as before.
    expect(treeState(qadi)).toEqual(before)
  })

  it("a run sweeps the scratch directory of a killed run (owner process gone) and keeps a live one's", () => {
    const qadi = makeQadiFixture("qadi-d")
    const deadPid = spawnSync(process.execPath, ["-e", ""], { timeout: LIMIT_MS, killSignal: "SIGKILL" }).pid
    const dead = mkdtempSync(path.join(SCRATCH_BASE, RUN_PREFIX))
    writeFileSync(path.join(dead, "owner.pid"), `${deadPid}\n`)
    const live = mkdtempSync(path.join(SCRATCH_BASE, RUN_PREFIX))
    writeFileSync(path.join(live, "owner.pid"), `${process.pid}\n`)
    const fresh = mkdtempSync(path.join(SCRATCH_BASE, RUN_PREFIX))
    // Just created by the clock the census reads: the file system has its own.
    utimesSync(fresh, new Date(), new Date())
    try {
      const run = runNode([CENSUS, "--out", path.join(scratch, "d.json")], qadi)
      expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
      expect(existsSync(dead), "the killed run's directory is swept").toBe(false)
      expect(existsSync(live), "a live owner's directory is kept").toBe(true)
      expect(existsSync(fresh), "a just-created directory without an owner file yet is kept").toBe(true)
    } finally {
      for (const dir of [dead, live, fresh]) rmSync(dir, { recursive: true, force: true })
    }
  })

  it("measureQadiTimings (bench-front.mjs's import) leaves the read-only qadi checkout untouched", () => {
    const qadi = makeQadiFixture("qadi-c")
    const before = treeState(qadi)
    const out = path.join(scratch, "c.json")
    const probe = `const m = await import(${JSON.stringify(`file://${CENSUS}`)}); const t = await m.measureQadiTimings(); console.log("TIMINGS " + JSON.stringify({ files: t.files, ok: t.ok }))`
    setDirMode(qadi, 0o555)
    const runsBefore = new Set(leftoverRuns())
    let run
    try {
      // Importing the module also runs its main census (to --out); measureQadiTimings then runs on its own.
      run = runNode(["--input-type=module", "-e", probe, "_", "--out", out], qadi)
    } finally {
      setDirMode(qadi, 0o755)
    }
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
    const line = run.stdout.split("\n").find((l) => l.startsWith("TIMINGS "))
    expect(JSON.parse(line!.slice("TIMINGS ".length))).toEqual({ files: ["Arith.ts", "Twice.ts"], ok: 2 })
    expect(leftoverRuns().filter((e) => !runsBefore.has(e)), "no scratch directory left").toEqual([])
    expect(treeState(qadi)).toEqual(before)
  })
})
