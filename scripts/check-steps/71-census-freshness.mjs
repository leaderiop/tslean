// T-P0-64: the committed front census `.reports/tsl/census/qadi.json` (TSL-C1, `scripts/tsl-census.mjs`)
// states what the CURRENT front end extracts from qadi at the commit the file records (`qadi.sha`).
//
// T-TRK-29: that commit is the committed pin `scripts/qadi-pin.json`, and the census itself reads it through
// `scripts/lib/qadi-snapshot.mjs` (an export from qadi's object database, read-only on `../qadi`). The step:
//   1. requires the committed file's `qadi.sha`/`qadi.tree` to equal the pin (a pin bump regenerates the
//      census in the same diff, and a census regenerated elsewhere names the wrong commit);
//   2. replays `tsl-census.mjs` through a scratch repository root (the script and the snapshot module copied,
//      `packages/`, `src/` and `node_modules` linked to this checkout), so the replay's `qadi.json` and the
//      export land there and never in a tracked file or under qadi;
//   3. compares the replay's bytes with the committed file.
// Skips (exit 0, with a notice): no qadi checkout, or the pinned commit is not in it (rewritten or another
// clone). Fails: a census that differs, a committed file that does not name the pin, a failing replay.
//
// Refresh rule (T-TRK-29, stated in the tsl-census.mjs header): a change that moves the census (front end,
// refusal codes, registry) regenerates the file in its own diff with
// `node --experimental-strip-types scripts/tsl-census.mjs` against the unchanged pin; a pin bump
// (`node scripts/qadi-pin.mjs <rev>`) regenerates it in the bump's diff. Moving or editing qadi never fails this step.

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { qadiInputs } from "../lib/qadi-snapshot.mjs"
import { leave } from "../lib/left-files.mjs"
import { TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "front census qadi.json equals a replay of tsl-census.mjs at its recorded qadi commit (TSL-C1)"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const COMMITTED = ".reports/tsl/census/qadi.json"
const GIT_ENV = { ...process.env, GIT_OPTIONAL_LOCKS: "0" }

const PIN = "scripts/qadi-pin.json"

/** The qadi checkout the census exports from: `QADI_ROOT`, else `../qadi` (as `openQadi` resolves it). */
function qadiCheckout() {
  return path.resolve(process.env.QADI_ROOT ?? path.join(REPO_ROOT, "..", "qadi"))
}

function git(qadi, args, options = {}) {
  return spawnSync("git", ["-C", qadi, ...args], { encoding: "utf8", env: GIT_ENV, ...options })
}

/** What the result depends on (scripts/lib/step-record.mjs): the census, the front end and the TSIR package, the old front end in `src`, and
 * qadi. The census imports nothing of the other packages: the full trace of a run opens no file of `packages/{drt,smt,translate}`, and of
 * `packages/cli` only what `step-record.mjs` imports. Throws under `EL_PARSER`: src/parseTree.ts reads it, and `go` runs a binary that is not
 * declared. */
export function inputs({ root, env }) {
  if (env.EL_PARSER !== undefined) throw new Error("EL_PARSER is set")
  const qadi = qadiInputs({ root, env })
  return {
    files: [
      "package.json",
      ...["front", "tsir"].flatMap((name) => ["package.json", "src", "node_modules"].map((part) => `packages/${name}/${part}`)),
      "src",
      "node_modules/effect",
      "node_modules/typescript",
      ...["@typescript+*", "effect@*", "typescript@*"].map((name) => `node_modules/.pnpm/${name}`),
      COMMITTED,
      PIN,
      "scripts/tsl-census.mjs",
      "scripts/lib/handed-over.mjs",
      "scripts/lib/left-files.mjs",
      "scripts/lib/qadi-snapshot.mjs",
      "scripts/lib/worker-result.mjs",
      ...qadi.files,
    ],
    optional: TS_LEAN_OPTIONAL,
    tools: ["git"],
    values: qadi.values,
  }
}

/** A scratch repository root: the census script and its modules copied, the code it imports linked. */
function scratchRepo(dir) {
  fs.mkdirSync(path.join(dir, "scripts", "lib"), { recursive: true })
  for (const file of ["tsl-census.mjs", ...["handed-over.mjs", "qadi-snapshot.mjs", "worker-result.mjs"].map((name) => path.join("lib", name))]) {
    fs.copyFileSync(path.join(REPO_ROOT, "scripts", file), path.join(dir, "scripts", file))
  }
  for (const linked of ["packages", "src", "node_modules"]) {
    fs.symlinkSync(path.join(REPO_ROOT, linked), path.join(dir, linked))
  }
}

/** What a replay printed of each module it lost: the line of the module and the indented stderr of its worker below it.
 * @param {string} stdout @returns {string[]} */
export const degradedOf = (stdout) => stdout.match(/^.* degraded \(.*(?:\n {4}.*)*/gm)?.flatMap((entry) => entry.split("\n")) ?? []

/** What a replay says of the committed text. One that lost a module is no census, whatever the file says (T-P6-684).
 * @param {string} committedText @param {{ replay: { summary?: { panicTotal?: number } }, replayText: string }} result @returns {"lost" | "fresh" | "old"} */
export const verdictOf = (committedText, { replay, replayText }) => ((replay.summary?.panicTotal ?? 0) > 0 ? "lost" : replayText === committedText ? "fresh" : "old")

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
  const tree = committed.qadi?.tree
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha) || typeof tree !== "string" || !/^[0-9a-f]{40}$/.test(tree)) {
    console.error(`census freshness: ${COMMITTED} records no pinned qadi commit (qadi.sha = ${JSON.stringify(sha)}, qadi.tree = ${JSON.stringify(tree)}); regenerate it with node --experimental-strip-types scripts/tsl-census.mjs`)
    return 1
  }
  const pin = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, PIN), "utf8"))
  if (pin.sha !== sha || pin.tree !== tree) {
    console.error(`census freshness: ${COMMITTED} records qadi ${sha.slice(0, 8)} (tree ${tree.slice(0, 8)}) but ${PIN} pins ${String(pin.sha).slice(0, 8)} (tree ${String(pin.tree).slice(0, 8)}); regenerate the census at the pin in the same diff (node --experimental-strip-types scripts/tsl-census.mjs)`)
    return 1
  }
  const qadi = qadiCheckout()
  if (!fs.existsSync(path.join(qadi, ".git"))) {
    console.log(`census freshness: skipped (no qadi checkout at ${path.relative(REPO_ROOT, qadi) || "."})`)
    return 0
  }
  if (git(qadi, ["cat-file", "-e", `${sha}^{commit}`]).status !== 0 || git(qadi, ["rev-parse", `${sha}^{tree}`]).stdout.trim() !== tree) {
    console.log(`census freshness: skipped (pinned qadi commit ${sha.slice(0, 8)} recorded in ${COMMITTED} is not in ${path.relative(REPO_ROOT, qadi)})`)
    return 0
  }
  const head = git(qadi, ["rev-parse", "HEAD"]).stdout.trim()
  if (head !== sha) console.log(`census freshness: note: qadi HEAD is ${head.slice(0, 8)}; replaying the recorded commit ${sha.slice(0, 8)}`)

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "tsl-census-freshness-"))
  try {
    const repo = path.join(scratch, "repo")
    scratchRepo(repo)
    const env = { ...process.env, QADI_ROOT: qadi, QADI_PIN: path.join(REPO_ROOT, PIN) }
    delete env.QADI_SRC
    const replayOnce = () => {
      const census = spawnSync(process.execPath, ["--experimental-strip-types", path.join(repo, "scripts", "tsl-census.mjs")], {
        cwd: repo,
        encoding: "utf8",
        maxBuffer: 1 << 28,
        // The census exports the pinned commit itself, into the OS temp root.
        env,
      })
      const replayPath = path.join(repo, ".reports", "tsl", "census", "qadi.json")
      // It ends with 1 and a file when it lost a module: `verdictOf` says so below.
      if ((census.status !== 0 && census.status !== 1) || !fs.existsSync(replayPath)) {
        process.stdout.write(census.stdout ?? "")
        process.stderr.write(census.stderr ?? "")
        console.error(`census freshness: the replay of tsl-census.mjs ${census.status !== 0 ? `exited ${census.status}` : "wrote no qadi.json"}`)
        return undefined
      }
      const replay = JSON.parse(fs.readFileSync(replayPath, "utf8"))
      fs.rmSync(replayPath)
      return { replay, replayText: JSON.stringify(replay, null, 2) + "\n", degraded: degradedOf(census.stdout) }
    }
    let result = replayOnce()
    if (result === undefined) return 1
    // A census worker whose extraction fails (a checker panic) degrades its module to an `extraction-failed` row; one that
    // was killed or passed its time limit stops the replay (T-P6-446). A replay with such a row is replayed once more
    // (PROTOCOL §11.10); one that persists fails.
    if (verdictOf(committedText, result) === "lost") {
      console.log(`census freshness: the replay has ${result.replay.summary.panicTotal} extraction-failed module(s); replaying once more`)
      for (const line of result.degraded) console.log(`  ${line}`)
      result = replayOnce()
      if (result === undefined) return 1
    }
    const { replay, replayText, degraded } = result
    if (verdictOf(committedText, result) === "lost") {
      console.error(`census freshness: red: the replay lost ${replay.summary.panicTotal} module(s), twice, so it says nothing about ${COMMITTED}`)
      for (const line of degraded) console.error(`  ${line}`)
      return 1
    }
    if (verdictOf(committedText, result) === "fresh") {
      const s = committed.summary
      console.log(`census freshness: ${COMMITTED} is fresh (${s.extractedTotal}/${s.declaredTotal} extracted across ${s.modules} modules, qadi @ ${sha.slice(0, 8)})`)
      return 0
    }
    leave(REPO_ROOT, "71-census-freshness", COMMITTED, replayText)
    const s = committed.summary
    const r = replay.summary
    console.error(`census freshness: ${COMMITTED} is stale at qadi ${sha.slice(0, 8)}: committed ${s.extractedTotal}/${s.declaredTotal} extracted, ${s.refusedTotal} refused; replay ${r.extractedTotal}/${r.declaredTotal} extracted, ${r.refusedTotal} refused`)
    const lines = moduleDelta(committed, replay)
    for (const line of lines.length > 0 ? lines : ["  (module rows equal; the difference is in the summary, ranking or legacy comparison)"]) console.error(line)
    console.error("census freshness: regenerate it in the change that moved it: node --experimental-strip-types scripts/tsl-census.mjs (it reads the pinned qadi commit), and explain the delta in the handoff")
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
