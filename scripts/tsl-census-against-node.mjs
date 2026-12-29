/**
 * One library compared with Node, for the generality census (T-P6-314, EL-COMP-009 §8.8):
 * `TZ=UTC node --experimental-strip-types scripts/tsl-census-against-node.mjs <tsconfig> <out.json>`.
 *
 * Writes what `compareProjectWithNode` gives. A process of its own, since both sides read local time as UTC. Every run compares every
 * value: the sources of the libraries are pinned, so what changes is this repository, and a change of the front end, the translator, the
 * Lean library or the comparison can change any verdict. A stored result would need all of them in its key, and saves seconds.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { compareProjectWithNode } from "../packages/cli/src/pipeline/against-node.ts"
import { PR_CASES } from "../packages/cli/src/pipeline/drt-corpus.ts"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

/** The seed of the comparison. Fixed: the census is byte-identical across runs. */
export const SEED = 0x5eed4050
const CALL_TIMEOUT_MS = 5000

const [tsconfig, out] = process.argv.slice(2)
if (tsconfig === undefined || out === undefined) {
  console.error("usage: tsl-census-against-node.mjs <tsconfig> <out.json>")
  process.exit(2)
}
if (process.env.TZ !== "UTC") {
  console.error("tsl-census-against-node: run it with TZ=UTC (the comparison reads local time as UTC)")
  process.exit(2)
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), "tsl-against-node-"))
try {
  const result = await compareProjectWithNode({ tsconfig: path.resolve(tsconfig), repository: REPO_ROOT, work, seed: SEED, casesPerFunction: PR_CASES, timeoutMs: CALL_TIMEOUT_MS })
  fs.writeFileSync(out, JSON.stringify(result))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
} finally {
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
}
