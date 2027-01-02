/**
 * Runs test files under the Node that `.node-version` names, with records of their own (T-P6-893).
 *
 *   node scripts/other-node.mjs [--stage first|second] [--nodes <folder>] <test file…>
 *
 * GitHub and the box before a push have that Node (22.22.0); the landing places have a later one. A test that says what an engine does can be green here and red there, and then main is
 * red after the merge and nothing can be pushed: on 2027-01-02 four rows of what-a-load-gives.test.ts, and from 31 December to 1 January 35 rows in six files. So the gate runs the test files that a
 * round adds or changes once under that Node too.
 *
 * It is `test-record.mjs run`, started by that Node and with it first in the PATH, so a test that starts `node` gets it as well. The version is part of every key. The records are in a
 * folder of their own: a red run ends all records of its file, and those of the other Node are not refuted by it.
 *
 * A Node that is not there is red and not left out: else a machine without it would call every round green.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { parseArgs } from "node:util"
import { recordDirectoryOf } from "./lib/record-key.mjs"

/** Where the box of the sentinel has its Node too, unpacked from nodejs.org. */
const NODES = path.join(os.homedir(), ".local/share/tslean-box")

const { values, positionals: files } = parseArgs({ allowPositionals: true, options: { stage: { type: "string" }, nodes: { type: "string", default: NODES } } })
const wanted = readFileSync(".node-version", "utf8").trim()

/** Runs them and gives the exit code. */
function run() {
  if (files.length === 0) throw new Error("no test file is named")
  if (process.versions.node === wanted) {
    console.log(`other-node: this is Node ${wanted}, so the other checks run the ${files.length} test file(s) under it`)
    return 0
  }
  const bin = path.join(values.nodes, `node-v${wanted}-${process.platform}-${process.arch}`, "bin")
  const node = path.join(bin, "node")
  const found = existsSync(node) ? spawnSync(node, ["--version"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout?.trim() : undefined
  if (found !== `v${wanted}`) throw new Error(`Node ${wanted} of .node-version is not at ${node}${found === undefined ? "" : ` (that says ${found || "nothing"})`}: unpack it there from https://nodejs.org/dist/v${wanted}/`)
  const records = recordDirectoryOf(`test-record-node-${wanted}`)
  console.log(`other-node: ${files.length} test file(s) that changed, under Node ${wanted} (here ${process.versions.node})`)
  const args = ["scripts/test-record.mjs", "run", ...(records === null ? [] : ["--records", records]), ...(values.stage === undefined ? [] : ["--stage", values.stage, "--fill"]), ...files]
  const { status, error } = spawnSync(node, args, { stdio: "inherit", env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } })
  if (error !== undefined) throw error
  return status ?? 1
}

try {
  process.exitCode = run()
} catch (error) {
  console.error(`other-node: ${error.message}`)
  process.exitCode = 1
}
