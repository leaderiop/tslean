/**
 * Front-end benchmarks (T-P0-13): ms for the 47-fixture corpus (TSL-P1) and
 * ms/kLOC for the real qadi core (TSL-P2), both through the NEW pipeline
 * (per-file worker processes, same isolation as the census — one native
 * checker fault costs its file only).
 *
 * Durations are wall-clock and inherently vary between runs: this artifact
 * is a benchmark record, not a tracked-determinism surface (the census's
 * qadi.json carries the byte-stability requirement). No wall-clock stamps.
 *
 * Usage: node scripts/bench-front.mjs [--qadi]   (--qadi adds the ms/kLOC run)
 * Writes .reports/tsl/bench/front.json.
 */
import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { workerResult } from "./lib/worker-result.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..")
const BENCH_VERSION = "tsl-bench/0"
const WORKER_TIMEOUT_MS = 120_000

const args = process.argv.slice(2)
const withQadi = args.includes("--qadi")

// --- fixture corpus (TSL-P1) -------------------------------------------------

const fixturesDir = path.join(REPO_ROOT, "fixtures", "apps")
const fixtures = fs
  .readdirSync(fixturesDir)
  .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
  .sort()

const fixturesCache = path.join(REPO_ROOT, "node_modules", ".cache", "tsl-bench")
fs.mkdirSync(fixturesCache, { recursive: true })

function fixtureTsconfig(fixture) {
  const tsconfigPath = path.join(fixturesCache, `${fixture}.json`)
  fs.writeFileSync(
    tsconfigPath,
    JSON.stringify(
      {
        extends: "fixtures/tsconfig.json",
        compilerOptions: { types: [] },
        files: [path.join("fixtures", "apps", fixture)],
      },
      null,
      2,
    ) + "\n",
  )
  return tsconfigPath
}

/** Run one extraction in a fresh worker process; returns the worker's own
 * extraction ms (wall ms for a failed extraction). A worker that did not end
 * by itself stops the benchmark (lib/worker-result.mjs). */
function runWorker(tsconfigPath, repoRoot, relFile) {
  const started = performance.now()
  const run = spawnSync(
    process.execPath,
    ["--experimental-strip-types", path.join(SCRIPT_DIR, "tsl-census.mjs"), "--worker", tsconfigPath, repoRoot, relFile],
    { encoding: "utf8", timeout: WORKER_TIMEOUT_MS },
  )
  const wallMs = Math.round(performance.now() - started)
  const { result, log } = workerResult(run, relFile, WORKER_TIMEOUT_MS)
  if (result === null) console.log(`bench-front: ${relFile} failed: ${log}`)
  return { ms: result?.ms ?? wallMs, ok: result !== null, typescriptVersion: result?.typescriptVersion ?? null }
}

const perFixture = []
let fixturesOk = 0
let fixturesTotalMs = 0
let typescriptVersion = null
for (const fixture of fixtures) {
  const result = runWorker(fixtureTsconfig(fixture), REPO_ROOT, `fixtures/apps/${fixture}`)
  const { ms, ok } = result
  if (result.typescriptVersion !== null) typescriptVersion = result.typescriptVersion
  const loc = fs.readFileSync(path.join(fixturesDir, fixture), "utf8").split("\n").length
  perFixture.push({ fixture, ms, loc, ok })
  if (ok) {
    fixturesOk += 1
    fixturesTotalMs += ms
  }
}

// --- qadi core (TSL-P2) ------------------------------------------------------

let qadi = null
if (withQadi) {
  const { measureQadiTimings } = await import(`file://${path.join(SCRIPT_DIR, "tsl-census.mjs")}`)
  qadi = await measureQadiTimings()
}

// --- artifact + report -------------------------------------------------------

const bench = {
  benchVersion: BENCH_VERSION,
  typescriptVersion,
  fixtures: {
    count: fixtures.length,
    ok: fixturesOk,
    totalMs: fixturesTotalMs,
    perFixture,
  },
  qadi:
    qadi === null
      ? null
      : {
          modules: qadi.files.length,
          ok: qadi.ok,
          totalMs: qadi.totalMs,
          totalLoc: qadi.totalLoc,
          msPerKloc: qadi.totalLoc === 0 ? 0 : Math.round(qadi.totalMs / (qadi.totalLoc / 1000)),
        },
}
const outDir = path.join(REPO_ROOT, ".reports", "tsl", "bench")
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, "front.json"), JSON.stringify(bench, null, 2) + "\n")

console.log(`bench-front: ${fixturesOk}/${fixtures.length} fixtures extracted in ${fixturesTotalMs} ms`)
for (const row of perFixture) console.log(`  ${row.fixture}: ${row.ms} ms (${row.loc} LOC)${row.ok ? "" : " [failed]"}`)
if (qadi !== null) {
  console.log(`bench-front: qadi core ${qadi.totalMs} ms for ${qadi.totalLoc} LOC (${bench.qadi.msPerKloc} ms/kLOC)`)
}
console.log(`wrote ${path.relative(REPO_ROOT, path.join(outDir, "front.json"))}`)
