import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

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
    console.log(`tsir-determinism: ${passCount} files passed two-process byte comparison`)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
  process.exit(process.exitCode ?? 0)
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
  if (result.error !== undefined) throw result.error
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

function runFixturePass(fixture, directory) {
  fs.mkdirSync(directory, { recursive: true })
  const elir = artifactPath(directory, fixture, "elir.json")
  const lean = artifactPath(directory, fixture, "lean")
  const extracted = runNode([...NODE_ARGS, "extract", fixture, "--out", elir])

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

  const emitted = runNode([...NODE_ARGS, "emit", elir, "--out", lean])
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

function checkFixture(fixture, firstDirectory, secondDirectory) {
  // Each pass invokes the CLI in a fresh process. This is essential: EV-03's
  // leaked extractor context could not be exposed by two calls in one process.
  const first = runFixturePass(fixture, firstDirectory)
  const second = runFixturePass(fixture, secondDirectory)

  if (first.status !== second.status) {
    throw new DeterminismDifference(
      `${fixture}: extraction exit differed (${first.status} vs ${second.status}) at byte offset 0`,
    )
  }

  if (first.status !== 0) {
    assertSame(`${fixture} extraction diagnostic`, first.stderr, second.stderr)
    console.log(`${fixture}: deterministic refusal (exit ${first.status})`)
    return
  }

  assertSame(`${fixture} ELIR`, first.elir, second.elir)
  assertSame(`${fixture} Lean`, first.lean, second.lean)
  console.log(
    `${fixture}: deterministic (${first.elir.length} ELIR bytes, ${first.lean.length} Lean bytes)`,
  )
}

function runQadiPass(directory, qadiSource) {
  const result = runNode(["scripts/qadi-census.mjs", "--out", directory], {
    env: {
      ...process.env,
      QADI_SRC: qadiSource,
      // qadi-census keeps its normal wall-clock default. The standard
      // reproducible-build override makes the evidence metadata comparable.
      SOURCE_DATE_EPOCH: "0",
    },
  })
  if (result.status !== 0) {
    const message = result.stderr.toString("utf8").trim()
    throw new Error(`qadi census failed (exit ${result.status ?? 4}): ${message}`)
  }
  return fs.readFileSync(path.join(directory, "qadi-census.json"))
}

function checkQadi(firstDirectory, secondDirectory) {
  const qadiSource = process.env.QADI_SRC ?? "../qadi/packages/core/src"
  if (!fs.existsSync(qadiSource)) {
    console.log("qadi census: skipped (no checkout)")
    return
  }

  const first = runQadiPass(path.join(firstDirectory, "qadi"), qadiSource)
  const second = runQadiPass(path.join(secondDirectory, "qadi"), qadiSource)
  assertSame("qadi-census.json", first, second)
  console.log(`qadi census: deterministic (${first.length} JSON bytes)`)
}

const args = process.argv.slice(2)
if (args.length === 1 && args[0] === "--tsir") {
  console.log("determinism: --tsir not yet implemented (T-P0-11)")
  process.exit(0)
}

if (args.length > 0) {
  console.error("usage: node scripts/check-determinism.mjs [--tsir]")
  process.exit(4)
}

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "effect-lean-determinism-"))
const firstDirectory = path.join(temporaryRoot, "first")
const secondDirectory = path.join(temporaryRoot, "second")

try {
  const fixtures = fs
    .readdirSync("fixtures/apps")
    .filter((file) => file.endsWith(".ts"))
    .sort()
    .map((file) => path.join("fixtures/apps", file))

  for (const fixture of fixtures) checkFixture(fixture, firstDirectory, secondDirectory)
  checkQadi(firstDirectory, secondDirectory)
  console.log(`determinism: ${fixtures.length} fixtures passed two-process byte comparison`)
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
