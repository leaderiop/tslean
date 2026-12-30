import "./lib/handed-over.mjs"
import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkJobs, runPool } from "./lib/check-pool.mjs"
import { openQadi } from "./lib/qadi-snapshot.mjs"
import { requireEnded } from "./lib/worker-result.mjs"

const NODE_ARGS = ["--experimental-strip-types", "src/cli.ts"]

/** TSIR determinism gate (T-P0-11): extract the fixture corpus via the new
 * TS7 pipeline twice in separate child processes, write the canonical TSIR
 * JSON to two temp directories, and compare byte-for-byte. */
function runTsirDeterminism() {
  const { mkdtempSync, readdirSync, readFileSync, writeFileSync } = fs
  const root = mkdtempSync(path.join(os.tmpdir(), "tsl-tsir-det-"))
  const dirs = [path.join(root, "first"), path.join(root, "second")]
  const repoUrl = `file://${process.cwd()}`
  const runnerScript = `
    import { extractProgram } from "${repoUrl}/packages/front/src/lower/module.ts"
    import { writeProgram } from "${repoUrl}/packages/front/src/write.ts"
    const [outDir, repoRoot] = process.argv.slice(2)
    const { program } = await extractProgram(
      "packages/front/test/fixtures/types/tsconfig.json",
      { repoRoot },
    )
    writeProgram(program, outDir)
  `
  const runnerPath = path.join(root, "runner.mjs")
  fs.writeFileSync(runnerPath, runnerScript)
  try {
    for (const dir of dirs) fs.mkdirSync(dir, { recursive: true })
    for (const dir of dirs) {
      const result = spawnSync(
        process.execPath,
        ["--experimental-strip-types", path.join(root, "runner.mjs"), dir, process.cwd()],
        { cwd: process.cwd(), stdio: "pipe", encoding: "utf8" },
      )
      requireEnded(result, "tsir-determinism")
      if (result.status !== 0) {
        const stderr = result.stderr?.toString() ?? ""
        console.error(`tsir-determinism: child process failed (exit ${result.status})\n${stderr.slice(0, 2000)}`)
        process.exitCode = 1
        return
      }
    }
    const snapshots = dirs.map((dir) => {
      const entries = {}
      for (const file of readdirSync(dir).sort()) {
        entries[file] = readFileSync(path.join(dir, file), "utf8")
      }
      return entries
    })
    const [first, second] = snapshots
    const allFiles = [...new Set([...Object.keys(first), ...Object.keys(second)])].sort()
    let passCount = 0
    for (const file of allFiles) {
      if (first[file] !== second[file]) {
        console.error(`tsir-determinism: byte difference in ${file}`)
        process.exitCode = 1
        return
      }
      passCount += 1
    }
    // Two runs that both write nothing are equal too (T-P6-557).
    if (passCount === 0) {
      console.error("tsir-determinism: the extraction wrote no files, so nothing was compared")
      process.exitCode = 4
      return
    }
    console.log(`tsir-determinism: ${passCount} files passed two-process byte comparison`)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
  process.exit(process.exitCode ?? 0)
}

/** Lean output determinism gate (T-P2-14, TSL-S6): translate the corpus twice
 * in SEPARATE child processes and fail on any byte difference in the
 * generated Lean (modules, `External.lean`, `Shapes.lean`, root import list)
 * or the source maps (`*.sourcemap.json`). The two passes are also perturbed
 * so that hidden inputs show up as differences: the second pass runs under a
 * different time zone, locale and temp dir and visits the TSIR goldens in the
 * REVERSE order, so a dependence on the clock, the locale, the environment or
 * the module visiting order changes bytes. A missing or extra file is a
 * difference too.
 *
 * `--self-test` proves the comparator itself: the second pass appends one
 * random byte sequence to one generated file, and the gate must then FAIL
 * (exit 1); the self-test exits 0 only when it does, and 1 when the injected
 * difference went unnoticed. */
function runLeanDeterminism(selfTest) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "tsl-lean-det-"))
  const repoUrl = `file://${process.cwd()}`
  const runnerScript = `
    import { mkdirSync, writeFileSync } from "node:fs"
    import { dirname, join } from "node:path"
    import { buildCorpus } from "${repoUrl}/scripts/gen-corpus-lean.mjs"
    const [outDir, reverse, inject] = process.argv.slice(2)
    const { files } = buildCorpus({ reverse: reverse === "reverse" })
    const names = Object.keys(files)
    if (inject === "inject") files[names[names.length - 1]] += "-- " + Math.random() + "\\n"
    for (const [rel, content] of Object.entries(files)) {
      const p = join(outDir, rel)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, content, "utf8")
    }
  `
  const runnerPath = path.join(root, "runner.mjs")
  fs.writeFileSync(runnerPath, runnerScript)
  const passes = [
    { dir: path.join(root, "first"), order: "forward", inject: "clean", env: { TZ: "UTC", LC_ALL: "C", LANG: "C" } },
    {
      dir: path.join(root, "second"),
      order: "reverse",
      inject: selfTest ? "inject" : "clean",
      env: { TZ: "Pacific/Auckland", LC_ALL: "en_US.UTF-8", LANG: "en_US.UTF-8", TMPDIR: root },
    },
  ]
  const listFiles = (dir, base = "") =>
    fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? listFiles(dir, `${base}${entry.name}/`) : [`${base}${entry.name}`],
    )
  try {
    for (const pass of passes) {
      fs.mkdirSync(pass.dir, { recursive: true })
      const result = spawnSync(
        process.execPath,
        ["--experimental-strip-types", runnerPath, pass.dir, pass.order, pass.inject],
        { cwd: process.cwd(), stdio: "pipe", encoding: "utf8", env: { ...process.env, ...pass.env } },
      )
      requireEnded(result, "lean-determinism")
      if (result.status !== 0) {
        console.error(`lean-determinism: child process failed (exit ${result.status})\n${(result.stderr ?? "").slice(0, 2000)}`)
        return 4
      }
    }
    const [first, second] = passes.map((pass) => new Map(listFiles(pass.dir).sort().map((rel) => [rel, fs.readFileSync(path.join(pass.dir, rel))])))
    const names = [...new Set([...first.keys(), ...second.keys()])].sort()
    const differing = []
    let maps = 0
    for (const name of names) {
      const a = first.get(name)
      const b = second.get(name)
      if (a === undefined || b === undefined) differing.push(`${name}: present in only one pass`)
      else if (!a.equals(b)) differing.push(`${name}: first differing byte offset ${firstDifference(a, b)}`)
      if (name.endsWith(".sourcemap.json")) maps += 1
    }
    if (selfTest) {
      if (differing.length === 0) {
        console.error("lean-determinism --self-test: an injected byte difference was NOT detected")
        return 1
      }
      console.log(`lean-determinism --self-test: injected difference detected (${differing[0]})`)
      return 0
    }
    if (differing.length > 0) {
      console.error(`lean-determinism: ${differing.length} file(s) differ between the two processes:`)
      for (const line of differing.slice(0, 20)) console.error(`  ${line}`)
      return 1
    }
    if (names.length === 0) {
      console.error("lean-determinism: the corpus translation produced no files")
      return 4
    }
    console.log(
      `lean-determinism: ${names.length} generated files (${maps} source maps) byte-identical across two processes ` +
        "(second pass: other TZ/locale/TMPDIR, reversed module order)",
    )
    return 0
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

if (process.argv.includes("--lean")) {
  process.exit(runLeanDeterminism(process.argv.includes("--self-test")))
}

if (process.argv.includes("--tsir")) {
  runTsirDeterminism()
  process.exit(process.exitCode ?? 0)
}

const MAX_BUFFER = 64 * 1024 * 1024

class DeterminismDifference extends Error {}

function runNode(args, options = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: process.cwd(),
    maxBuffer: MAX_BUFFER,
    ...options,
  })
  requireEnded(result, args.join(" "))
  return result
}

function firstDifference(left, right) {
  const shared = Math.min(left.length, right.length)
  for (let offset = 0; offset < shared; offset++) {
    if (left[offset] !== right[offset]) return offset
  }
  return left.length === right.length ? -1 : shared
}

function assertSame(label, left, right) {
  const offset = firstDifference(left, right)
  if (offset !== -1) {
    throw new DeterminismDifference(`${label}: first differing byte offset ${offset}`)
  }
}

function artifactPath(directory, fixture, extension) {
  return path.join(directory, `${path.basename(fixture, ".ts")}.${extension}`)
}

/** Async twin of `runNode`: one child process, output buffered (never interleaved with siblings). */
function runNodeAsync(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] })
    const out = []
    const err = []
    let size = 0
    child.stdout.on("data", (chunk) => {
      size += chunk.length
      if (size > MAX_BUFFER) child.kill()
      out.push(chunk)
    })
    child.stderr.on("data", (chunk) => err.push(chunk))
    child.on("error", reject)
    child.on("close", (status, signal) => {
      const ended = { status, signal, stdout: Buffer.concat(out), stderr: Buffer.concat(err) }
      try {
        requireEnded(ended, args.join(" "))
        resolve(ended)
      } catch (error) {
        reject(error)
      }
    })
  })
}

async function runFixturePass(fixture, directory) {
  fs.mkdirSync(directory, { recursive: true })
  const elir = artifactPath(directory, fixture, "elir.json")
  const lean = artifactPath(directory, fixture, "lean")
  const extracted = await runNodeAsync([...NODE_ARGS, "extract", fixture, "--out", elir])

  if (extracted.status !== 0) {
    if (extracted.status !== 1) {
      const message = extracted.stderr.toString("utf8").trim()
      throw new Error(
        `extract failed for ${fixture} (exit ${extracted.status ?? 4}): ${message}`,
      )
    }
    return {
      status: extracted.status,
      stderr: extracted.stderr,
      elir: null,
      lean: null,
    }
  }

  const emitted = await runNodeAsync([...NODE_ARGS, "emit", elir, "--out", lean])
  if (emitted.status !== 0) {
    const message = emitted.stderr.toString("utf8").trim()
    throw new Error(`emit failed for ${fixture} (exit ${emitted.status ?? 4}): ${message}`)
  }

  return {
    status: 0,
    stderr: Buffer.alloc(0),
    elir: fs.readFileSync(elir),
    lean: fs.readFileSync(lean),
  }
}

/**
 * The diagnostic of a refusal without the line `context canceled`, which the TypeScript 7 server process writes to the shared
 * stderr when it is stopped at an unlucky moment: 1 of 160 runs of volume-quote.ts at a load of 90, the diagnostic itself the
 * same in all of them (red sentinel of 5c89d7143). Only a whole line of exactly that text is left out.
 */
const diagnosticOf = (stderr) => Buffer.from(stderr.toString("latin1").replace(/^context canceled\r?\n/gm, ""), "latin1")

/** Returns the log line for the fixture; throws on a difference or an infrastructure failure. */
async function checkFixture(fixture, firstDirectory, secondDirectory) {
  // Each pass invokes the CLI in a fresh process. This is essential: EV-03's
  // leaked extractor context could not be exposed by two calls in one process.
  // The two passes of ONE fixture stay sequential and in separate processes;
  // only different fixtures run concurrently (their artifact names differ).
  const first = await runFixturePass(fixture, firstDirectory)
  const second = await runFixturePass(fixture, secondDirectory)

  if (first.status !== second.status) {
    throw new DeterminismDifference(
      `${fixture}: extraction exit differed (${first.status} vs ${second.status}) at byte offset 0`,
    )
  }

  if (first.status !== 0) {
    assertSame(`${fixture} extraction diagnostic`, diagnosticOf(first.stderr), diagnosticOf(second.stderr))
    return `${fixture}: deterministic refusal (exit ${first.status})`
  }

  assertSame(`${fixture} ELIR`, first.elir, second.elir)
  assertSame(`${fixture} Lean`, first.lean, second.lean)
  return `${fixture}: deterministic (${first.elir.length} ELIR bytes, ${first.lean.length} Lean bytes)`
}

function runQadiPass(directory, qadiSource) {
  const env = {
    ...process.env,
    // qadi-census keeps its normal wall-clock default. The standard
    // reproducible-build override makes the evidence metadata comparable.
    SOURCE_DATE_EPOCH: "0",
  }
  // Without QADI_SRC each pass exports the pinned qadi commit itself (T-TRK-29).
  if (qadiSource === undefined) delete env.QADI_SRC
  else env.QADI_SRC = qadiSource
  const result = runNode(["scripts/qadi-census.mjs", "--out", directory], { env })
  if (result.status !== 0) {
    const message = result.stderr.toString("utf8").trim()
    throw new Error(`qadi census failed (exit ${result.status ?? 4}): ${message}`)
  }
  return fs.readFileSync(path.join(directory, "qadi-census.json"))
}

/**
 * T-TRK-29: with no QADI_SRC, both passes read the qadi commit pinned in scripts/qadi-pin.json, each through its
 * own export of that commit, so an edit to ../qadi between the passes cannot change their input. A pin absent from
 * the checkout (or no checkout) is a skip; the drift notes are printed, never a failure.
 */
function checkQadi(firstDirectory, secondDirectory) {
  const qadiSource = process.env.QADI_SRC === "" ? undefined : process.env.QADI_SRC
  if (qadiSource !== undefined) {
    if (!fs.existsSync(qadiSource)) {
      console.log("qadi census: skipped (no checkout)")
      return
    }
  } else {
    const snapshot = openQadi({ repoRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..") })
    if (snapshot.kind === "skipped") {
      console.log(snapshot.reason)
      return
    }
    for (const note of snapshot.notes) console.log(note)
    snapshot.dispose()
  }

  const first = runQadiPass(path.join(firstDirectory, "qadi"), qadiSource)
  const second = runQadiPass(path.join(secondDirectory, "qadi"), qadiSource)
  assertSame("qadi-census.json", first, second)
  console.log(`qadi census: deterministic (${first.length} JSON bytes)`)
}

const args = process.argv.slice(2)

// `--qadi` runs only the qadi census comparison (T-TRK-29: tests/qadi-snapshot.test.ts drives it on a stand-in).
const qadiOnly = args.length === 1 && args[0] === "--qadi"
if (args.length > 0 && !qadiOnly) {
  console.error("usage: node scripts/check-determinism.mjs [--tsir | --qadi | --lean [--self-test]]")
  process.exit(4)
}

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "effect-lean-determinism-"))
const firstDirectory = path.join(temporaryRoot, "first")
const secondDirectory = path.join(temporaryRoot, "second")

try {
  if (qadiOnly) {
    checkQadi(firstDirectory, secondDirectory)
  } else {
    const fixtures = fs
      .readdirSync("fixtures/apps")
      .filter((file) => file.endsWith(".ts"))
      .sort()
      .map((file) => path.join("fixtures/apps", file))
    if (fixtures.length === 0) throw new Error("fixtures/apps holds no program, so nothing was compared")

    const lines = new Map()
    const errors = new Map()
    const { failed } = await runPool(fixtures, checkJobs(), async (fixture) => {
      try {
        lines.set(fixture, await checkFixture(fixture, firstDirectory, secondDirectory))
        return 0
      } catch (error) {
        errors.set(fixture, error)
        return 1
      }
    })
    for (const fixture of fixtures) if (lines.has(fixture)) console.log(lines.get(fixture))
    if (failed.length > 0) throw errors.get(failed[0])
    checkQadi(firstDirectory, secondDirectory)
    console.log(`determinism: ${fixtures.length} fixtures passed two-process byte comparison`)
  }
} catch (error) {
  if (error instanceof DeterminismDifference) {
    console.error(`determinism: difference in ${error.message}`)
    process.exitCode = 1
  } else {
    console.error(`determinism: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 4
  }
} finally {
  fs.rmSync(temporaryRoot, { recursive: true, force: true })
}
