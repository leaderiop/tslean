/**
 * One library compared with Node, for the generality census (T-P6-314, EL-COMP-009 §8.8):
 * `TZ=UTC node --experimental-strip-types scripts/tsl-census-against-node.mjs <tsconfig> <out.json>`.
 *
 * Writes what `compareProjectWithNode` gives in UTC and, when a value of the library reads local time, in each of {@link ZONES} too
 * (`zones`). A process of its own for each zone, which is the zone of the process on both sides (realm.8). Every run compares every
 * value: the sources of the libraries are pinned, so what changes is this repository, and a change of the front end, the translator, the
 * Lean library or the comparison can change any verdict. A stored result would need all of them in its key, and saves seconds.
 *
 * Exit codes: 0 a result, 1 none, 2 usage, {@link NO_RESULT_EXIT} none because the TypeScript server or the run of a zone was ended from
 * outside, which says nothing of the library (T-P6-671).
 */
import "./lib/memory-limit.mjs"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { compareProjectWithNode } from "../packages/cli/src/pipeline/against-node.ts"
import { NO_RESULT_EXIT, NoResult } from "../packages/cli/src/pipeline/defects.ts"
import { ZONE_ENV, zoneOf } from "../packages/drt/src/index.ts"
import { WorkerStopped, requireResult } from "./lib/worker-result.mjs"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

/** The seed of the comparison. Fixed: the census is byte-identical across runs. */
export const SEED = 0x5eed4050
const CALL_TIMEOUT_MS = 5000
/** Drawn cases for each function with parameters, the same number for all. A date parameter of tempo also takes a text and nothing at all, so with
 * two of them about one case in fifteen reaches the work: 200 cases gave 11 to 29 values, too few to count (EL-COMP-009 §8.8). */
const CASES = 1000
/** Beside UTC: one with summer time, and one that is half an hour off the whole ones. */
export const ZONES = ["Europe/Paris", "Asia/Kolkata"]

// The third argument is this script's own: the zone of a second run.
const [tsconfig, out, zoneName = "UTC"] = process.argv.slice(2)
if (tsconfig === undefined || out === undefined) {
  console.error("usage: tsl-census-against-node.mjs <tsconfig> <out.json>")
  process.exit(2)
}
if (process.env.TZ !== zoneName) {
  console.error(`tsl-census-against-node: run it with TZ=${zoneName} (both sides read local time in the zone of the process)`)
  process.exit(2)
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), "tsl-against-node-"))
try {
  const zone = zoneName === "UTC" ? {} : { zone: { name: zoneName, table: process.env[ZONE_ENV] ?? "" } }
  const result = await compareProjectWithNode({ tsconfig: path.resolve(tsconfig), repository: REPO_ROOT, work, seed: SEED, casesPerFunction: CASES, timeoutMs: CALL_TIMEOUT_MS, ...zone })
  const zones = []
  for (const name of zoneName === "UTC" && result.readsLocalTime ? ZONES : []) {
    const part = path.join(work, "zone.json")
    const run = spawnSync(process.execPath, ["--experimental-strip-types", fileURLToPath(import.meta.url), tsconfig, part, name], { encoding: "utf8", env: { ...process.env, TZ: name, [ZONE_ENV]: (await zoneOf(name)).table }, maxBuffer: 64 * 1024 * 1024 })
    requireResult(run, `in ${name}`, NO_RESULT_EXIT)
    if (run.status !== 0) throw new Error(`in ${name}: ${(run.stderr ?? "").trim() || `no result (${run.status})`}`)
    const { declarations, trouble } = JSON.parse(fs.readFileSync(part, "utf8"))
    zones.push({ name, declarations, trouble })
  }
  fs.writeFileSync(out, JSON.stringify({ ...result, zones }))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = error instanceof NoResult || error instanceof WorkerStopped ? NO_RESULT_EXIT : 1
} finally {
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
}
