import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const NODE_ARGS = ["--experimental-strip-types", "src/cli.ts"]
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
