import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"
import { keepFirst, readFirst } from "../scripts/lib/first-stage.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

/** T-P6-893: the test files that a round changes run under the Node of `.node-version` too. That Node is a stand-in here, which says how it was started. */
const SCRIPT = path.resolve("scripts/other-node.mjs")
const FILE = "packages/p/test/a.test.ts"
let dir = ""
let nodes = ""
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-other-node-"))
  nodes = path.join(dir, "nodes")
  writeFileSync(path.join(dir, ".node-version"), "1.2.3\n")
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const binOf = () => path.join(nodes, `node-v1.2.3-${process.platform}-${process.arch}`, "bin")
function standIn(version: string, code = 0) {
  mkdirSync(binOf(), { recursive: true })
  const file = path.join(binOf(), "node")
  writeFileSync(file, `#!/bin/sh\n[ "$1" = --version ] && { echo v${version}; exit 0; }\necho "args $*"\necho "first $(command -v node)"\nexit ${code}\n`)
  chmodSync(file, 0o755)
}
const run = (args: string[], env: Record<string, string> = {}) => {
  const { GITHUB_ACTIONS: _, TSL_CHECK_PROFILE: __, ...rest } = process.env
  return runCommand(process.execPath, [SCRIPT, "--nodes", nodes, ...args], { cwd: dir, env: { ...rest, XDG_CACHE_HOME: path.join(dir, "cache"), ...env } })
}

it("starts the recorder by that Node, which is the first in the PATH, with records of its own, and ends as it does", () => {
  standIn("1.2.3", 7)
  const { code, stdout } = run(["--stage", "first", FILE, "tests/b.test.ts"])
  expect(stdout).toContain(`other-node: 2 test file(s) that changed, under Node 1.2.3 (here ${process.versions.node})`)
  expect(stdout).toContain(`args scripts/test-record.mjs run --records ${path.join(dir, "cache/tslean/test-record-node-1.2.3")} --stage first --fill ${FILE} tests/b.test.ts\n`)
  expect(stdout).toContain(`first ${path.join(binOf(), "node")}\n`)
  expect(code).toBe(7)
  standIn("1.2.3")
  expect(run([FILE])).toMatchObject({ code: 0, stdout: expect.stringContaining(`test-record-node-1.2.3 ${FILE}\n`) })
  expect(run([FILE], { TSL_CHECK_PROFILE: "local" }).stdout, "where no records are kept").toContain(`args scripts/test-record.mjs run ${FILE}\n`)
})

it("has nothing to do where that Node runs everything", () => {
  writeFileSync(path.join(dir, ".node-version"), `${process.versions.node}\n`)
  expect(run([FILE])).toMatchObject({ code: 0, stdout: `other-node: this is Node ${process.versions.node}, so the other checks run the 1 test file(s) under it\n` })
})

it("is red, with the place, when that Node is not there or is another one, and without a test file", () => {
  expect(run([FILE])).toMatchObject({ code: 1, stderr: `other-node: Node 1.2.3 of .node-version is not at ${path.join(binOf(), "node")}: unpack it there from https://nodejs.org/dist/v1.2.3/\n` })
  standIn("1.2.4")
  expect(run([FILE])).toMatchObject({ code: 1, stderr: expect.stringContaining("(that says v1.2.4)") })
  standIn("1.2.3")
  expect(run([])).toMatchObject({ code: 1, stderr: "other-node: no test file is named\n" })
})

it("the first stage of many single files keeps what it found under a name that a file can have", () => {
  outputOf("git", ["init", "-q"], { cwd: dir })
  const files = Array.from({ length: 40 }, (_, at) => `packages/p/test/a-long-name-${at}.test.ts`)
  keepFirst(dir, files, null, [], [files[3]])
  expect(readFirst(dir, files, null).red).toEqual(new Set([files[3]]))
  expect(readFirst(dir, files.slice(1), null).red, "other files, another result").toEqual(new Set())
})
