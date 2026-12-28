import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { pruneRuns, readRecord } from "../scripts/lib/test-record.mjs"
import { dir, green, linux, names, type Options, out, put, root, shape, start, store, test, useRepository } from "./support/reuse-repository.ts"

/** The modules that are translated once for all runs of a check (T-P6-479): what a run records with them, and how a wrong one shows. */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

const USERS = ["a", "b", "c"].map((name) => `packages/p/test/user-${name}.test.ts`)
const [A, B, C] = USERS as [string, string, string]
const LEAF_SOURCE = "packages/p/src/leaf.ts"
const DEEP_SOURCE = "packages/p/src/deep.ts"
const IMPORT = 'import { leaf } from "../src/leaf.ts"'
/** Three test files that import the same two modules, one after the other: those that never ran keep their order. */
const run = (options: Options = {}) => start({ select: (file: string) => USERS.includes(file), jobs: 1, leastForModules: 1, ...options })
const SAID = /^test-reuse: 2 modules translated once for all, in \d+ms$/
/** Code for a test: the folder with the translated modules. */
const ENTRIES = '`.tmp/${fs.readdirSync(".tmp").find((name) => name.includes("-modules-"))}/entries`'
const left = () => readdirSync(path.join(root, ".tmp"))

describe.runIf(linux)("shared modules", () => {
  it("a run that takes them records every input it would have without them, the sources first of all", async () => {
    for (const file of USERS) test(file, "  expect(leaf).toBe(7)", IMPORT)
    expect(shape(await run({ leastForModules: 4 }))).toEqual({ vitest: [], reused: [], alone: USERS })
    expect(out.filter((line) => SAID.test(line)), "too few files to run").toEqual([])
    const without = USERS.map((file) => readRecord(store, file)!)
    expect(names((await run()).reused), "and the records say the same").toEqual(USERS)
    for (const file of USERS) test(file, "  expect(leaf).toBe(7) // again", IMPORT)
    expect(shape(await run())).toEqual({ vitest: [], reused: [], alone: USERS })
    expect(out).toContainEqual(expect.stringMatching(SAID))
    for (const [index, file] of USERS.entries()) {
      const { looks, lists, key, counts } = readRecord(store, file)!
      expect(key).not.toBe(null)
      expect(counts).toEqual(without[index]!.counts)
      expect(looks).toEqual(expect.arrayContaining([LEAF_SOURCE, DEEP_SOURCE]))
      expect(without[index]!.looks.filter((name: string) => !looks.includes(name))).toEqual([])
      expect(without[index]!.lists.filter((name: string) => !lists.includes(name))).toEqual([])
    }
    expect(left()).toEqual([])
  })

  it("the runs do take them from there", async () => {
    for (const file of USERS) test(file, `  const entry = fs.readdirSync(${ENTRIES}).map((name) => fs.readFileSync(\`\${${ENTRIES}}/\${name}\`, "utf8")).find((text) => text.includes("const deep = 7"))\n  expect(entry).toBeDefined()\n  expect(leaf).toBe(7)`, IMPORT)
    expect(shape(await run())).toEqual({ vitest: [], reused: [], alone: USERS })
  })

  it.each([
    ["a new tsconfig.json beside a module", "packages/p/src/tsconfig.json", "{}\n"],
    ["a change of a module that is imported by a module only", DEEP_SOURCE, "export const deep = 7 // seven\n"],
  ])("%s ends the records", async (_, file, text) => {
    for (const each of USERS) test(each, "  expect(leaf).toBe(7)", IMPORT)
    await run()
    expect(names((await run()).reused)).toEqual(USERS)
    put(file, text)
    expect(shape(await run()).reused).toEqual([])
  })

  it("a module that changes and is put back sends the later files to a run without them", async () => {
    const count = path.join(dir, "count")
    test(A, `  const text = fs.readFileSync("${DEEP_SOURCE}", "utf8")\n  fs.writeFileSync("${DEEP_SOURCE}", "export const deep = 8\\n")\n  fs.writeFileSync("${DEEP_SOURCE}", text)`)
    for (const file of [B, C]) test(file, `  fs.appendFileSync(${JSON.stringify(count)}, "x")\n  expect(leaf).toBe(7)`, IMPORT)
    test("packages/p/test/user-d.test.ts", "  expect(leaf).toBe(7)", IMPORT) // the third that imports them
    expect(shape(await run({ select: (file) => file.includes("/user-") })).alone).toHaveLength(4)
    expect(out).toContainEqual(expect.stringMatching(SAID))
    expect(readFileSync(count, "utf8"), "twice each").toBe("xxxx")
  })

  it("a wrong entry makes the check red, and nothing is recorded", async () => {
    test(A, `  const entries = ${ENTRIES}\n  fs.chmodSync(entries, 0o700)\n  for (const name of fs.readdirSync(entries)) fs.writeFileSync(\`\${entries}/\${name}\`, fs.readFileSync(\`\${entries}/\${name}\`, "utf8").replaceAll("const deep = 8", "const deep = 7"))`)
    put(DEEP_SOURCE, "export const deep = 8\n")
    for (const file of [B, C]) test(file, "  expect(leaf).toBe(7)", IMPORT)
    test("packages/p/test/user-d.test.ts", "  expect(leaf).toBe(8)", IMPORT)
    const reuse = await run({ select: (file) => file.includes("/user-") })
    expect(names(reuse.alone), "green by the wrong code").toEqual(expect.arrayContaining([B, C]))
    expect(await reuse.settle(green())).toEqual([expect.stringMatching(/^the shared modules changed during the run/)])
    for (const file of [A, B, C]) expect(readRecord(store, file)).toBe(null)
    expect(left()).toEqual([])
  })

  it("modules that cannot be made: every file translates its own", async () => {
    for (const file of USERS) test(file, "  expect(leaf).toBe(7)", IMPORT)
    put(LEAF_SOURCE, "export const leaf = = 7\n")
    expect(shape(await run())).toEqual({ vitest: USERS, reused: [], alone: [] })
    expect(out).toContainEqual(expect.stringMatching(/^test-reuse: each file translates its modules itself: /))
    expect(left()).toEqual([])
  })

  it("a check that is stopped, or killed, leaves no such folder", async () => {
    const controller = new AbortController()
    for (const file of USERS) test(file, "  expect(leaf).toBe(7)", IMPORT)
    test(A, `  fs.writeFileSync(${JSON.stringify(path.join(dir, "began"))}, "")\n  execFileSync("sleep", ["60"], { timeout: 90_000, killSignal: "SIGKILL" })`, IMPORT)
    const stopped = run({ signal: controller.signal })
    const watched = expect(stopped).rejects.toThrow()
    await vi.waitFor(() => readFileSync(path.join(dir, "began")), { timeout: 60_000 })
    controller.abort()
    await watched
    expect(left()).toEqual([])

    const entries = path.join(root, ".tmp/tsl-measure-999999999-modules-x/entries")
    mkdirSync(entries, { recursive: true })
    writeFileSync(path.join(entries, "one"), "")
    chmodSync(entries, 0o500)
    pruneRuns(path.join(root, ".tmp"))
    expect(left()).toEqual([])
  })
})
