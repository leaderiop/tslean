import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { prepareModules } from "../scripts/lib/shared-modules.mjs"
import { withoutHelpers } from "../scripts/lib/test-reuse.mjs"
import { buildTracer, MEASURE, measure, pruneRuns, readRecord, settingsOf, sharedPart, testFiles, withScratch, worktree } from "../scripts/lib/test-record.mjs"
import { DATA, dir, environment, green, linux, names, type Options, out, put, root, shape, start, store, test, useRepository } from "./support/reuse-repository.ts"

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
/** Code for a test that leaves a file of its own for each run: one that all write to would be an input that changes. */
const counted = () => `  fs.writeFileSync(${JSON.stringify(path.join(dir, "ran-"))} + process.pid, "")\n`
const runs = () => readdirSync(dir).filter((name) => name.startsWith("ran-")).length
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

  it("what an import() leads to is an input of the run that loaded it from there, and of no other one (T-P6-519)", async () => {
    const LATE = "packages/p/src/late.ts"
    const BEHIND = "packages/p/src/behind.ts"
    put(LATE, 'export { late } from "./behind.ts"\n')
    put(BEHIND, "export const late = 7\n")
    const lazy = 'const ask = () => import("../src/late.ts")\n'
    test(A, "  expect(leaf).toBe(7)\n  return ask().then(({ late }) => expect(late).toBe(7))", `${IMPORT}\n${lazy}`)
    test(B, "  expect(leaf).toBe(7)\n  expect(ask).toBeTypeOf(\"function\")", `${IMPORT}\n${lazy}`)
    test(C, "  expect(leaf).toBe(7)", `${IMPORT}\n${lazy}`)
    expect(shape(await run())).toEqual({ vitest: [], reused: [], alone: USERS })
    expect(out, "it is one of those that are translated").toContainEqual(expect.stringMatching(/^test-reuse: 4 modules translated once for all/))
    // Vitest asks whether the target is there, loaded or not. What the target imports, only a run that loads it can see.
    const on = (name: string) => USERS.map((file) => readRecord(store, file)!.looks.includes(name))
    expect([on(LATE), on(BEHIND)]).toEqual([[true, true, true], [true, false, false]])
    put(BEHIND, "export const late = 7 // seven\n")
    expect(shape(await run())).toEqual({ vitest: [], reused: [B, C], alone: [A] })
  })

  describe("a helper in JavaScript behind one of them (T-P6-885)", () => {
    const SIDE = "packages/p/src/side.ts"
    const HELPER = "packages/p/src/helper.mjs"
    const D = "packages/p/test/user-d.test.ts"
    const ALL = [...USERS, D]
    const write = () => {
      put(SIDE, 'import { help } from "./helper.mjs"\nexport const side = help\n')
      put(HELPER, "export const help = 7\n")
      for (const file of USERS) test(file, "  expect(leaf).toBe(side)", `${IMPORT}\nimport { side } from "../src/side.ts"`)
      test(D, "  expect(leaf).toBe(7)", IMPORT)
    }

    it("is an input of the files that can reach it, and of no other one", async () => {
      write()
      const select = (file: string) => ALL.includes(file)
      expect(shape(await run({ select }))).toEqual({ vitest: [], reused: [], alone: ALL })
      expect(out).toContainEqual(expect.stringMatching(/^test-reuse: 3 modules translated once for all/))
      const on = (name: string) => ALL.map((file) => readRecord(store, file)!.looks.includes(name))
      expect([on(LEAF_SOURCE), on(HELPER)]).toEqual([[true, true, true, true], [true, true, true, false]])
      put(HELPER, "export const help = 7 // seven\n")
      expect(shape(await run({ select }))).toEqual({ vitest: [], reused: [D], alone: USERS })
    })

    it("stays for all when a file can reach it only by an import(), or none can, or when it is no code", () => {
      write()
      const [LATER, UNREACHED, MANIFEST] = ["packages/p/src/later.mjs", "packages/p/src/unreached.mjs", "packages/p/package.json"]
      const left = () => withoutHelpers(worktree(root), ALL, [HELPER, LATER, UNREACHED, MANIFEST, "packages/p/src/gone.mjs"])
      put(MANIFEST, '{ "name": "p", "type": "module" }\n')
      for (const name of [LATER, UNREACHED]) put(name, "export const later = 7\n")
      const side = (late: string) => put(SIDE, `import { help } from "./helper.mjs"\nimport "../package.json"\n${late}export const side = help\n`)
      side('import "./later.mjs"\n')
      expect(left(), "each file that can reach them has them on its list").toEqual([UNREACHED, MANIFEST, "packages/p/src/gone.mjs"])
      side("")
      test(A, "  expect(1).toBe(1)", 'import "../src/later.mjs"')
      put(LEAF_SOURCE, 'export const leaf = 7\nexport const ask = () => import("./later.mjs")\n')
      expect(left(), "the last file may not have it").toEqual([LATER, UNREACHED, MANIFEST, "packages/p/src/gone.mjs"])
    })
  })

  it("the runs do take them from there", async () => {
    for (const file of USERS) test(file, `  const entry = fs.readdirSync(${ENTRIES}).map((name) => fs.readFileSync(\`\${${ENTRIES}}/\${name}\`, "utf8")).find((text) => text.includes("const deep = 7"))\n  expect(entry).toBeDefined()\n  expect(leaf).toBe(7)`, IMPORT)
    expect(shape(await run())).toEqual({ vitest: [], reused: [], alone: USERS })
  })

  it("runs that go on at the same moment find every entry whole, and none of them can write there", async () => {
    const at = (name: string) => JSON.stringify(path.join(dir, name))
    // Each waits for the other two, so all three hold the folder open together.
    const body = `  const entries = ${ENTRIES}
  fs.writeFileSync(${at("at-")} + process.pid, "")
  for (let i = 0; i < 1200 && fs.readdirSync(${JSON.stringify(dir)}).filter((name) => name.startsWith("at-")).length < 3; i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
  expect(() => fs.writeFileSync(\`\${entries}/half\`, "")).toThrow("EACCES")
  fs.writeFileSync(${at("seen-")} + process.pid, JSON.stringify(fs.readdirSync(entries).sort().map((name) => [name, fs.statSync(\`\${entries}/\${name}\`).mtimeMs, fs.readFileSync(\`\${entries}/\${name}\`, "utf8")])))
  expect(leaf).toBe(7)`
    for (const file of USERS) test(file, body, IMPORT)
    expect(shape(await run({ jobs: 3 }))).toMatchObject({ vitest: [] })
    expect(out).toContainEqual(expect.stringMatching(SAID))
    expect(readdirSync(dir).filter((name) => name.startsWith("at-"))).toHaveLength(3)
    const seen = readdirSync(dir).filter((name) => name.startsWith("seen-")).map((name) => readFileSync(path.join(dir, name), "utf8"))
    expect(seen).toHaveLength(3)
    expect(new Set(seen).size).toBe(1)
    const entries = JSON.parse(seen[0]!) as Array<[string, number, string]>
    // Vitest writes an entry beside its place, under a name that begins so, and renames it.
    expect(entries.filter(([name]) => name.startsWith(".tmp-"))).toEqual([])
    expect(entries.filter(([, , text]) => /const (?:leaf|deep) =/.test(text) && /\n\/\/# vitestCache=\S+$/.test(text))).toHaveLength(2)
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

  it.each<[string, string, string]>([
    ["a tsconfig.json that was there only", "packages/p/src/tsconfig.json", "{}\n"],
    ["a module that was another one, and gone for a moment,", LEAF_SOURCE, 'import { deep } from "./deep.ts"\nexport const leaf = deep + 1\n'],
    ["an installed file that was another one", "node_modules/dep/package.json", '{ "name": "dep", "type": "module", "exports": "./index.js", "description": "another" }'],
  ])("%s while they were made sends every file to a run without them", async (_, file, other) => {
    put(DEEP_SOURCE, 'import { seven } from "dep"\nexport const deep = seven\n')
    for (const each of USERS) test(each, `${counted()}  expect(leaf).toBe(7)`, IMPORT)
    const before = existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : null
    const log = (line: string) => {
      out.push(line)
      // Said when the keys have the tools and the packages, and just before the modules are made.
      if (line.includes(`${DATA} runs in vitest`)) put(file, other)
      // The first line after that: no test file has started.
      if (!SAID.test(line)) return
      expect(runs()).toBe(0)
      rmSync(path.join(root, file))
      if (before !== null) put(file, before)
    }
    const select = (each: string) => [DATA, ...USERS].includes(each)
    expect(shape(await run({ log, select, always: new Set([DATA]) }))).toEqual({ vitest: [DATA], reused: [], alone: USERS })
    expect(out).toContainEqual(expect.stringMatching(SAID))
    expect(runs(), "twice each").toBe(2 * USERS.length)
    expect(names((await run()).reused), "and what was recorded is that of the tree as it is").toEqual(USERS)
  })

  /** One run with the shared modules, whose tracer is `broken` by a line of shell after it; `$log` is its log. */
  const measured = async (broken: string, body: string, between = () => {}, clock = true) => {
    test(A, `${counted()}${body}`, IMPORT)
    const settings = (await testFiles(root)).get(A)!
    const real = buildTracer(store)
    const tracer = path.join(dir, "tracer")
    writeFileSync(tracer, `#!/bin/sh\nlog=$5\n'${real}' "$@"\nstatus=$?\n${broken}\nexit $status\n`, { mode: 0o755 })
    const env = environment()
    await new Promise((resolve) => setTimeout(resolve, 40))
    return withScratch(root, async () => {
      const modules = await prepareModules({ root, modules: [DEEP_SOURCE, LEAF_SOURCE], settings, tracer: real, env })
      if ("none" in modules) throw new Error(modules.none)
      between()
      const record = await measure({ root, file: A, settings, shared: sharedPart(root, env), texts: settingsOf(worktree(root)), tracer, env, modules, again: false, clock })
      modules.remove()
      return { record, runs: runs() }
    })
  }
  it("a log that is not whole does not say what the run took: it is made again without them", async () => {
    const { record, runs: made } = await measured('[ -z "$TSL_TEST_MODULES" ] || printf "x\\0" >> "$log"', "  expect(leaf).toBe(7)")
    expect(made).toBe(2)
    expect(record).toMatchObject({ none: null })
  })
  it.each([true, false])("the run made again is under the date of the first one (another one: %s)", async (clock) => {
    const dates = path.join(dir, "dates")
    const { runs: made } = await measured('[ -z "$TSL_TEST_MODULES" ] || printf "x\\0" >> "$log"', `  fs.appendFileSync(${JSON.stringify(dates)}, Date.now() + "\\n")`, undefined, clock)
    expect(made).toBe(2)
    const ahead = readFileSync(dates, "utf8").trim().split("\n").map((date) => Number(date) - Date.now() > 24 * 3_600_000)
    expect(ahead).toEqual([clock, clock])
  })
  it.each<[string, (text: string) => string, object]>([
    // What is left is whole JavaScript with another result, so only the missing mark at its end tells it.
    ["before the last statement is none: the module is translated again", (text) => text.slice(0, text.lastIndexOf("leaf += 1")), { runs: 1, record: { none: null } }],
    ["in the mark behind its code is an error and not green", (text) => text.slice(0, -40), { record: { red: expect.any(String) } }],
  ])("an entry that breaks off %s", async (_, cut, end) => {
    put(LEAF_SOURCE, 'import { deep } from "./deep.ts"\nexport let leaf = deep\nleaf += 1\n')
    const between = () => {
      const folder = path.join(root, ".tmp", left().find((name) => name.includes("-modules-"))!, "entries")
      const entries = readdirSync(folder).map((name) => path.join(folder, name)).filter((file) => readFileSync(file, "utf8").includes("leaf += 1"))
      expect(entries).toHaveLength(1)
      chmodSync(folder, 0o700)
      writeFileSync(entries[0]!, cut(readFileSync(entries[0]!, "utf8")))
      chmodSync(folder, 0o500)
    }
    expect(await measured("", "  expect(leaf).toBe(8)", between)).toMatchObject(end)
  })
  it("a red run is made again when a source changed, and only then", async () => {
    expect(await measured("", "  expect(leaf).toBe(8)")).toMatchObject({ runs: 1, record: { red: expect.stringContaining("expected 7 to be 8") } })
    const again = await measured("", "  expect(leaf).toBe(8)", () => put(DEEP_SOURCE, readFileSync(path.join(root, DEEP_SOURCE), "utf8")))
    expect(again.runs, "one before, and two now").toBe(3)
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

    const entries = path.join(root, `.tmp/${MEASURE}999999999-modules-x/entries`)
    mkdirSync(entries, { recursive: true })
    writeFileSync(path.join(entries, "one"), "")
    chmodSync(entries, 0o500)
    pruneRuns(path.join(root, ".tmp"))
    expect(left()).toEqual([])
  })
})
