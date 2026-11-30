// T-P0-64: the committed front census `.reports/tsl/census/qadi.json` (TSL-C1, `scripts/tsl-census.mjs`)
// states what the CURRENT front end extracts from qadi at the commit the file records (`qadi.sha`).
//
// The step replays the census on that commit and compares bytes with the committed file:
//   1. The commit is exported from qadi's object database (`git archive`, read-only on `../qadi`) into a
//      scratch directory, so neither a moved `HEAD` nor uncommitted edits in `../qadi` change the input.
//      qadi's `node_modules` is not under git: the export links the checkout's own dependencies (entry by
//      entry, so the census cache it writes under `node_modules/.cache` lands in the scratch directory).
//   2. `tsl-census.mjs` runs on the export through a scratch repository root (a copy of the script, with
//      `packages/` and `src/` linked to this checkout), so it writes its `qadi.json` there and never into a
//      tracked file.
//   3. The export has no qadi `.git`, so the replay's `qadi.sha` is set back to the committed one before the
//      byte comparison; every other byte must be equal.
// Skips (exit 0, with a notice): no qadi checkout, or the recorded commit is not in it (rewritten or
// another clone). Fails: a census that differs, a committed file without `qadi.sha`, a failing replay.
//
// Refresh rule: a change that moves the census (front end, refusal codes, registry) regenerates the file in
// its own diff with `node --experimental-strip-types scripts/tsl-census.mjs` from a qadi checkout whose
// `packages/core` is clean; the file then records that checkout's `HEAD`, and this step replays it.
// Moving qadi alone never fails this step (T-TRK-29 later replaces the recorded commit by a committed pin).

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

export const title = "front census qadi.json equals a replay of tsl-census.mjs at its recorded qadi commit (TSL-C1)"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const COMMITTED = ".reports/tsl/census/qadi.json"
const GIT_ENV = { ...process.env, GIT_OPTIONAL_LOCKS: "0" }

/** The qadi checkout root: `QADI_SRC` (as the census reads it) walked up to the directory owning
 * `packages/core/tsconfig.src.json`, else `../qadi`. */
function qadiCheckout() {
  const src = path.resolve(REPO_ROOT, process.env.QADI_SRC ?? path.join("..", "qadi", "packages", "core", "src"))
  let root = src
  for (let i = 0; i < 4; i += 1) {
    root = path.dirname(root)
    if (fs.existsSync(path.join(root, "packages", "core", "tsconfig.src.json"))) return root
  }
  return path.dirname(path.dirname(path.dirname(src)))
}

function git(qadi, args, options = {}) {
  return spawnSync("git", ["-C", qadi, ...args], { encoding: "utf8", env: GIT_ENV, ...options })
}

/** Exports commit `sha` of `qadi` into `dir` and links the checkout's dependencies. */
function exportCommit(qadi, sha, dir) {
  fs.mkdirSync(dir, { recursive: true })
  const archive = spawnSync("git", ["-C", qadi, "archive", "--format=tar", sha], {
    env: GIT_ENV,
    maxBuffer: 1 << 30,
  })
  if (archive.status !== 0) throw new Error(`git archive ${sha} failed: ${String(archive.stderr).trim()}`)
  const untar = spawnSync("tar", ["-x", "-C", dir], { input: archive.stdout })
  if (untar.status !== 0) throw new Error(`tar -x failed: ${String(untar.stderr).trim()}`)
  // Root node_modules: a real directory of links, so the census's `node_modules/.cache` stays in the export.
  const liveModules = path.join(qadi, "node_modules")
  if (fs.existsSync(liveModules)) {
    const modules = path.join(dir, "node_modules")
    fs.mkdirSync(modules, { recursive: true })
    for (const entry of fs.readdirSync(liveModules)) {
      if (entry === ".cache") continue
      fs.symlinkSync(path.join(liveModules, entry), path.join(modules, entry))
    }
  }
  const coreModules = path.join(qadi, "packages", "core", "node_modules")
  if (fs.existsSync(coreModules)) fs.symlinkSync(coreModules, path.join(dir, "packages", "core", "node_modules"))
}

/** A scratch repository root: the census script copied, the code it imports linked. */
function scratchRepo(dir) {
  fs.mkdirSync(path.join(dir, "scripts"), { recursive: true })
  fs.copyFileSync(path.join(REPO_ROOT, "scripts", "tsl-census.mjs"), path.join(dir, "scripts", "tsl-census.mjs"))
  for (const linked of ["packages", "src", "node_modules"]) {
    fs.symlinkSync(path.join(REPO_ROOT, linked), path.join(dir, linked))
  }
}

function moduleDelta(committed, replay) {
  const rows = new Map()
  for (const m of committed.modules ?? []) rows.set(m.source, { before: m })
  for (const m of replay.modules ?? []) rows.set(m.source, { ...rows.get(m.source), after: m })
  const show = (m) => (m === undefined ? "absent" : `${m.extracted}/${m.declared} (refused ${m.refused})`)
  const lines = []
  for (const [source, { before, after }] of [...rows].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (JSON.stringify(before) !== JSON.stringify(after)) lines.push(`  ${source}: committed ${show(before)}, replay ${show(after)}`)
  }
  return lines
}

export function run() {
  const committedPath = path.join(REPO_ROOT, COMMITTED)
  const committedText = fs.readFileSync(committedPath, "utf8")
  const committed = JSON.parse(committedText)
  const sha = committed.qadi?.sha
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha)) {
    console.error(`census freshness: ${COMMITTED} records no qadi commit (qadi.sha = ${JSON.stringify(sha)}); regenerate it from a qadi git checkout`)
    return 1
  }
  const qadi = qadiCheckout()
  if (!fs.existsSync(path.join(qadi, ".git"))) {
    console.log(`census freshness: skipped (no qadi checkout at ${path.relative(REPO_ROOT, qadi) || "."})`)
    return 0
  }
  if (git(qadi, ["cat-file", "-e", `${sha}^{commit}`]).status !== 0) {
    console.log(`census freshness: skipped (qadi commit ${sha.slice(0, 8)} recorded in ${COMMITTED} is not in ${path.relative(REPO_ROOT, qadi)})`)
    return 0
  }
  const head = git(qadi, ["rev-parse", "HEAD"]).stdout.trim()
  if (head !== sha) console.log(`census freshness: note: qadi HEAD is ${head.slice(0, 8)}; replaying the recorded commit ${sha.slice(0, 8)}`)

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "tsl-census-freshness-"))
  try {
    const exportRoot = path.join(scratch, "qadi")
    const repo = path.join(scratch, "repo")
    exportCommit(qadi, sha, exportRoot)
    scratchRepo(repo)
    const replayOnce = () => {
      const census = spawnSync(process.execPath, ["--experimental-strip-types", path.join(repo, "scripts", "tsl-census.mjs")], {
        cwd: repo,
        encoding: "utf8",
        maxBuffer: 1 << 28,
        // The export has no .git; the ceiling keeps git from finding this repository above the scratch directory.
        env: { ...process.env, QADI_SRC: path.join(exportRoot, "packages", "core", "src"), GIT_CEILING_DIRECTORIES: scratch },
      })
      const replayPath = path.join(repo, ".reports", "tsl", "census", "qadi.json")
      if (census.status !== 0 || !fs.existsSync(replayPath)) {
        process.stdout.write(census.stdout ?? "")
        process.stderr.write(census.stderr ?? "")
        console.error(`census freshness: the replay of tsl-census.mjs ${census.status !== 0 ? `exited ${census.status}` : "wrote no qadi.json"}`)
        return undefined
      }
      const replay = JSON.parse(fs.readFileSync(replayPath, "utf8"))
      fs.rmSync(replayPath)
      replay.qadi = { ...replay.qadi, sha }
      const degraded = (census.stdout ?? "").split("\n").filter((line) => line.includes(" degraded ("))
      return { replay, replayText: JSON.stringify(replay, null, 2) + "\n", degraded }
    }
    let result = replayOnce()
    if (result === undefined) return 1
    // A census worker that fails (a checker panic or the 120 s worker timeout, seen under heavy machine load)
    // degrades its module to an `extraction-failed` row. When the replay differs from the committed file and
    // has more such rows, it is replayed once more (PROTOCOL §11.10); a difference that persists fails.
    if (result.replayText !== committedText && (result.replay.summary?.panicTotal ?? 0) > (committed.summary?.panicTotal ?? 0)) {
      console.log(`census freshness: the replay has ${result.replay.summary.panicTotal} extraction-failed module(s); replaying once more`)
      for (const line of result.degraded) console.log(`  ${line}`)
      result = replayOnce()
      if (result === undefined) return 1
    }
    const { replay, replayText, degraded } = result
    if (replayText === committedText) {
      const s = committed.summary
      console.log(`census freshness: ${COMMITTED} is fresh (${s.extractedTotal}/${s.declaredTotal} extracted across ${s.modules} modules, qadi @ ${sha.slice(0, 8)})`)
      return 0
    }
    const s = committed.summary
    const r = replay.summary
    console.error(`census freshness: ${COMMITTED} is stale at qadi ${sha.slice(0, 8)}: committed ${s.extractedTotal}/${s.declaredTotal} extracted, ${s.refusedTotal} refused; replay ${r.extractedTotal}/${r.declaredTotal} extracted, ${r.refusedTotal} refused`)
    const lines = moduleDelta(committed, replay)
    for (const line of lines.length > 0 ? lines : ["  (module rows equal; the difference is in the summary, ranking or legacy comparison)"]) console.error(line)
    for (const line of degraded) console.error(`  ${line}`)
    console.error("census freshness: regenerate it in the change that moved it: node --experimental-strip-types scripts/tsl-census.mjs (from a qadi checkout whose packages/core is clean), and explain the delta in the handoff")
    return 1
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
}

// Direct invocation for standalone verification (`node scripts/check-steps/71-census-freshness.mjs`);
// the check runner imports { title, run } instead.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = run()
}
