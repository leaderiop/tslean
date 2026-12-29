import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { onDemand } from "./support/asked-rows.ts"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-621: what `askedRows` gives a shared preparation, in a run of vitest of its own over a small file. */

const REPO = path.resolve(import.meta.dirname, "..")
let dir = ""

beforeAll(() => {
  dir = realpathSync(mkdtempSync(path.join(tmpdir(), "tsl-asked-rows-")))
  symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules"))
  writeFileSync(path.join(dir, "vitest.config.mjs"), "export default {}\n")
  writeFileSync(path.join(dir, "small.test.ts"), `import { appendFileSync } from "node:fs"
import { beforeAll, describe, expect, it } from "vitest"
import { askedRows } from ${JSON.stringify(path.join(REPO, "tests/support/asked-rows.ts"))}
const ITEMS = ["one", "two", "100%", "two"]
const prepared = (at: string) => ({}, suite: never) => {
  const made = askedRows(ITEMS, (item) => \`row \${item}\`, suite)
  appendFileSync(${JSON.stringify(path.join(dir, "made"))}, at + ": " + made.join(" ") + "\\n")
}
describe("rows", () => {
  beforeAll(prepared("rows"))
  it.each(ITEMS)("row %s", () => {})
  it("reads all", () => {})
  it.skip("never", () => {})
  describe("inside", () => { it("reads some", () => {}) })
})
describe("others", () => { it("reads nothing", () => {}) })
`)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** What was prepared in a run with these arguments, and how many rows ran. */
const run = (...args: readonly string[]): readonly [made: string, passed: number] => {
  const made = path.join(dir, "made")
  rmSync(made, { force: true })
  writeFileSync(made, "")
  const json = path.join(dir, "out.json")
  const { code, stdout, stderr } = runCommand(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run", "--root", dir, "--reporter=json", `--outputFile=${json}`, ...args])
  expect(code, stdout + stderr).toBe(0)
  return [readFileSync(made, "utf8").trim(), (JSON.parse(readFileSync(json, "utf8")) as { numPassedTests: number }).numPassedTests]
}

describe("a shared preparation makes what the rows of a run ask for", () => {
  it.each([
    ["a whole run: all", [], "rows: one two 100% two", 7],
    ["one row: its item", ["-t", "row one"], "rows: one", 1],
    ["two items under one title: both", ["-t", "row two"], "rows: two two", 2],
    ["a title that vitest writes in the same way, with a sign of its own", ["-t", "row 100%"], "rows: 100%", 1],
    ["a row that is of no item: all", ["-t", "reads all"], "rows: one two 100% two", 1],
    ["beside a row of an item too: all", ["-t", "row one|reads all"], "rows: one two 100% two", 2],
    ["a row of a group inside: all", ["-t", "reads some"], "rows: one two 100% two", 1],
    ["a row elsewhere: nothing is prepared", ["-t", "reads nothing"], "", 1],
  ] as const)("%s", { timeout: 60_000 }, (_, args, made, passed) => {
    expect(run(...args)).toEqual([made, passed])
  })
})

describe("what several rows read is made on demand", () => {
  it("not before a row asks, and once for all of them", async () => {
    let made = 0
    const value = onDemand(async () => ({ at: ++made }))
    expect(made).toBe(0)
    const [first, second] = await Promise.all([value(), value()])
    expect([made, second === first, (await value()) === first]).toEqual([1, true, true])
  })
  it("a preparation that fails is red for each row that asks, and is not tried again", async () => {
    let tried = 0
    const value = onDemand(async () => { throw new Error(`try ${++tried}`) })
    for (const _ of [1, 2]) await expect(value()).rejects.toThrow("try 1")
    expect(tried).toBe(1)
  })
})
