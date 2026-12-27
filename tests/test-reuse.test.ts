import { spawnSync } from "node:child_process"
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { lean } from "../packages/translate/test/support/lean-probe.ts"
import { record } from "../packages/translate/test/support/lean-probe-cache.ts"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { keyMaker, readRecord, sharedPart, worktree } from "../scripts/lib/test-record.mjs"
import { MAX_START_LOAD } from "../scripts/lib/check-slots.mjs"
import { installedPackages } from "../scripts/lib/record-key.mjs"
import { DAILY_MS, dailyReason, FRESH_TESTS, isOfMain, offReason, resultsOf, turnOn } from "../scripts/lib/test-reuse.mjs"
import { ALL, commit, DATA, dir, environment, GIT, git, green, LEAF, LEAN, linux, names, type Options, out, PACKAGE, pathWithTools, put, recorded, root, shape, start, store, test, useRepository } from "./support/reuse-repository.ts"

/**
 * What a check reuses (T-P6-375), in a small repository with its own packages, a Lean library and real runs of vitest. The danger
 * is a failure that is hidden by a record, so most rows plant one and expect the right file to be red. The commands: tests/test-reuse-commands.test.ts.
 */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

describe.runIf(linux)("what runs, and what is reused", () => {
  it("everything runs once; then only what can have no key; the output names each file, and the commit of a result", async () => {
    const first = git("rev-parse", "HEAD")
    const one = await start()
    expect(shape(one)).toEqual({ vitest: [], reused: [], alone: ALL })
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ ✓ \\|unit\\| ${LEAF} \\(1 tests\\) \\d+ms alone$`)))
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ ✓ \\|unit\\| ${GIT} \\(1 tests\\) \\d+ms alone, no key: asks git about this repository$`)))
    put("packages/q/src/new.ts", "export {}\n")
    commit("2")
    const two = await start()
    expect(shape(two)).toEqual({ vitest: [GIT], reused: ALL.filter((file) => file !== GIT), alone: [] })
    expect(two.reused.get(LEAF)).toMatchObject({ passed: 1, failed: 0 })
    expect(out).toContain(` = |unit| ${LEAF} (1 tests) reused from ${first}`)
    expect(out).toContain(` > |unit| ${GIT} runs in vitest: asks git about this repository`)
    expect(out.at(-1)).toBe("test-reuse: 5 test files: 4 reused, 0 ran alone, 1 run in vitest")
    expect(await two.settle(green())).toEqual([])
  })

  // Acceptance 1 of the task.
  it.each<readonly [string, string, () => void]>([
    ["a leaf file", LEAF, () => put("packages/p/src/deep.ts", "export const deep = 8\n")],
    ["a fixture", DATA, () => put("packages/p/test/fixtures/in.json", "8\n")],
    ["a new fixture in a folder that is listed", DATA, () => put("packages/p/test/fixtures/more.json", "8\n")],
    ["a Lean file", LEAN, () => put("lean/Seven.lean", "def seven : Nat := 8\ntheorem seven_eq : seven = 7 := rfl\n")],
    ["an installed package", PACKAGE, () => put("node_modules/dep/index.js", "export const seven = 8\n")],
  ])("a failure planted in %s makes the right test red, and nothing else; without it the old result counts again", async (_, file, plant) => {
    const at = git("rev-parse", "HEAD")
    await recorded()
    const dep = readFileSync(path.join(root, "node_modules/dep/index.js"), "utf8")
    plant()
    const after = await start()
    expect(after.vitest).toContain(file)
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ > \\|unit\\| ${file} runs in vitest: it was red alone after \\d+ms: FAIL .*Error: `)))
    expect(names(after.vitest)).toEqual([file, GIT].sort())
    // Every test shares the installed packages; of the others only this one read the file.
    if (file === PACKAGE) expect(after.reused.size).toBe(0)
    else expect(names(after.reused)).toEqual(ALL.filter((each) => each !== file && each !== GIT))
    git("checkout", "-q", ".")
    git("clean", "-fdq", "packages")
    put("node_modules/dep/index.js", dep)
    const back = await start()
    expect(back.reused.has(file)).toBe(true)
    expect(out).toContain(` = |unit| ${file} (1 tests) reused from ${at}`)
  })

  /** A plant that changes what the test sees; without the reuse the test would be red, or could be. */
  interface Plant {
    readonly name: string
    readonly file: string
    readonly before?: () => void
    readonly plant: () => void
    readonly options?: () => Options
    /** What the run after the plant says about the file, when it is not red. */
    readonly says?: string
  }
  /** A program that says its version, at a place below `tools/bin`. */
  const tool = (place: string, version: string) => {
    mkdirSync(path.join(dir, "tools/bin"), { recursive: true })
    writeFileSync(path.join(dir, place), `#!/bin/sh\necho '${version}'\n`, { mode: 0o755 })
  }
  const withTools = (): Options => ({ env: environment({ PATH: `${dir}/tools/bin:${process.env.PATH}`, ELAN_HOME: `${dir}/tools` }) })
  const LEAN_VERSION = (version: string) => `Lean (version ${version}, x86_64-unknown-linux-gnu, commit 0000000000000000000000000000000000000000, Release)`
  const plants: readonly Plant[] = [
    {
      name: "a source that is read only through a re-export",
      file: LEAF,
      before: () => put("packages/p/src/leaf.ts", 'export * from "./middle.ts"\nexport { deep as leaf } from "./middle.ts"\n') ?? put("packages/p/src/middle.ts", 'export * from "./deep.ts"\n'),
      plant: () => put("packages/p/src/deep.ts", "export const deep = 8\n"),
    },
    {
      name: "a file that is gone, of which only the presence was asked",
      file: LEAF,
      before: () => put("packages/p/src/mark", "") ?? test(LEAF, '  expect(fs.existsSync("packages/p/src/mark")).toBe(true)'),
      plant: () => rmSync(path.join(root, "packages/p/src/mark")),
    },
    {
      name: "a file that was not there and now is",
      file: LEAF,
      before: () => test(LEAF, '  expect(fs.existsSync("packages/p/src/mark")).toBe(false)'),
      plant: () => put("packages/p/src/mark", ""),
    },
    {
      name: "a deleted file of a folder that is listed",
      file: DATA,
      before: () => put("packages/p/test/fixtures/more.json", "7\n") ?? test(DATA, '  expect(fs.readdirSync("packages/p/test/fixtures")).toHaveLength(2)'),
      plant: () => rmSync(path.join(root, "packages/p/test/fixtures/more.json")),
    },
    {
      name: "a file that only a child of a child process reads",
      file: LEAF,
      before: () => put("packages/p/src/child.txt", "7") ?? test(LEAF, '  expect(execFileSync("sh", ["-c", "sh -c \'cat packages/p/src/child.txt\'"], { encoding: "utf8" })).toBe("7")'),
      plant: () => put("packages/p/src/child.txt", "8"),
    },
    {
      name: "a file outside the repository",
      file: LEAF,
      before: () => writeFileSync(path.join(dir, "outside"), "7") ?? test(LEAF, `  expect(fs.readFileSync(${JSON.stringify("../outside")}, "utf8")).toBe("7")`),
      plant: () => writeFileSync(path.join(dir, "outside"), "8"),
    },
    ...(["packages/p/tsconfig.json", "packages/p/base.json"] as const).map((name) => ({
      name: `useDefineForClassFields in ${name}`,
      file: LEAF,
      before: () => {
        put("packages/p/base.json", '{ "compilerOptions": { "target": "ES2022", "useDefineForClassFields": false } }\n')
        put("packages/p/tsconfig.json", '{ "extends": "./base.json", "compilerOptions": { "strict": true } }\n')
        put("packages/p/src/leaf.ts", "class A { constructor() { (this as unknown as { x: number }).x = 7 } }\nclass B extends A { declare y: number; x!: number }\nexport const leaf = new B().x\n")
      },
      plant: () => put(name, `{ ${name.endsWith("tsconfig.json") ? '"extends": "./base.json", ' : ""}"compilerOptions": { "target": "ES2022", "strict": true, "useDefineForClassFields": true } }\n`),
    })),
    {
      name: "the imports of a package.json",
      file: LEAF,
      before: () => {
        put("packages/p/package.json", '{ "type": "module", "imports": { "#leaf": "./src/deep.ts" } }')
        put("packages/p/src/eight.ts", "export const deep = 8\n")
        test(LEAF, "  expect(deep).toBe(7)", 'import { deep } from "#leaf"')
      },
      plant: () => put("packages/p/package.json", '{ "type": "module", "imports": { "#leaf": "./src/eight.ts" } }'),
    },
    {
      name: "the exports of a package of the workspace",
      file: LEAF,
      before: () => {
        put("packages/w/package.json", '{ "name": "w", "type": "module", "exports": "./seven.ts" }')
        put("packages/w/seven.ts", "export const deep = 7\n")
        put("packages/w/eight.ts", "export const deep = 8\n")
        mkdirSync(path.join(root, "packages/p/node_modules"), { recursive: true })
        symlinkSync("../../w", path.join(root, "packages/p/node_modules/w"))
        test(LEAF, "  expect(deep).toBe(7)", 'import { deep } from "w"')
      },
      plant: () => put("packages/w/package.json", '{ "name": "w", "type": "module", "exports": "./eight.ts" }'),
    },
    {
      name: "a new file that wins an import over the index of a folder",
      file: LEAF,
      before: () => put("packages/p/src/m/index.ts", "export const deep = 7\n") ?? test(LEAF, "  expect(deep).toBe(7)", 'import { deep } from "../src/m"'),
      plant: () => put("packages/p/src/m.ts", "export const deep = 8\n"),
    },
    {
      name: "a new file that import.meta.glob finds",
      file: LEAF,
      before: () => put("packages/p/src/some/a.ts", "export {}\n") ?? test(LEAF, '  expect(Object.keys((import.meta as unknown as { glob: (of: string) => object }).glob("../src/some/*.ts"))).toHaveLength(1)'),
      plant: () => put("packages/p/src/some/b.ts", "export {}\n"),
    },
    {
      name: "a new file that fs.globSync finds in a folder below",
      file: LEAF,
      before: () => put("packages/p/src/some/x/a.txt", "") ?? test(LEAF, '  expect(fs.globSync("packages/p/src/some/**/*.txt")).toHaveLength(1)'),
      plant: () => put("packages/p/src/some/x/b.txt", ""),
    },
    { name: "the version of Lean, for a test that starts none", file: LEAF, before: () => tool("tools/bin/lake", LEAN_VERSION("4.0.0")), plant: () => tool("tools/bin/lake", LEAN_VERSION("4.0.1")), options: withTools, says: "alone" },
    { name: "the version of Node on the path", file: LEAF, before: () => tool("tools/bin/node", '{"node":"1"}'), plant: () => tool("tools/bin/node", '{"node":"2"}'), options: withTools, says: "alone" },
    { name: "the program of an installed package, as tsgo is one", file: LEAF, before: () => put("node_modules/.pnpm/tsgo/lib/tsgo", "1"), plant: () => put("node_modules/.pnpm/tsgo/lib/tsgo", "2"), says: "alone" },
    { name: "the lockfile, although nobody installed it", file: LEAF, before: () => put("pnpm-lock.yaml", "a: 1\n"), plant: () => put("pnpm-lock.yaml", "a: 2\n"), says: "alone" },
    { name: "vitest.config.ts", file: LEAF, plant: () => put("vitest.config.ts", readFileSync(path.join(root, "vitest.config.ts"), "utf8").replace("testTimeout: 30000", "testTimeout: 30001")), says: "alone" },
    {
      name: "a file that vitest.config.ts imports",
      file: LEAF,
      before: () => put("settings.ts", "export const limit = 30000\n") ?? put("vitest.config.ts", `import { limit } from "./settings.ts"\n${readFileSync(path.join(root, "vitest.config.ts"), "utf8").replace("testTimeout: 30000", "testTimeout: limit")}`),
      // The process that decides has the module of before in its memory; the text counts.
      plant: () => put("settings.ts", "export const limit = 30001\n"),
      says: "alone",
    },
    { name: "a variable of the environment", file: LEAF, before: () => test(LEAF, "  expect(process.env.SOME_LIMIT).toBeUndefined()"), plant: () => {}, options: () => ({ env: environment({ SOME_LIMIT: "1" }) }) },
    { name: "the state of git", file: GIT, before: () => test(GIT, '  expect(execFileSync("git", ["log", "--oneline"], { encoding: "utf8" }).trim().split("\\n")).toHaveLength(2)'), plant: () => git("commit", "-q", "--allow-empty", "-m", "3"), says: "runs in vitest: asks git about this repository" },
  ]
  it.each(plants)("not reused after a change of $name", async ({ file, before, plant, options, says }) => {
    before?.()
    commit("before")
    const tools = options === withTools ? withTools() : {}
    const select = (each: string) => each === file
    const one = await start({ select, ...tools })
    expect(names(one.alone)).toEqual([file])
    // Without the plant the record counts, or this row shows nothing.
    if (file !== GIT) expect(names((await start({ select, ...tools })).reused)).toEqual([file])
    plant()
    const two = await start({ select, ...options?.() })
    expect(two.reused.size).toBe(0)
    if (says === "alone") expect(names(two.alone)).toEqual([file])
    else expect(out).toContainEqual(expect.stringContaining(` > |unit| ${file} ${says ?? "runs in vitest: it was red alone"}`))
  })

  it("a record of another worktree with other content is not used", async () => {
    await recorded()
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", "--detach", other)
    spawnSync("cp", ["-r", path.join(root, "node_modules"), other])
    writeFileSync(path.join(other, "packages/p/src/deep.ts"), "export const deep = 8\n")
    const there = await start({ root: other })
    expect(there.reused.has(LEAF)).toBe(false)
    expect(there.vitest).toContain(LEAF)
    expect(there.reused.has(DATA)).toBe(true)
  })

  it("a test that passes only the second time is not green: it has no key, and runs each time", async () => {
    const count = path.join(dir, "count")
    test(LEAF, `  fs.appendFileSync(${JSON.stringify(count)}, "x")\n  expect(fs.readFileSync(${JSON.stringify(count)}, "utf8").length % 2).toBe(0)`)
    const select = (file: string) => file === LEAF
    expect(names((await start({ select })).alone)).toEqual([LEAF])
    expect(readRecord(store, LEAF)).toMatchObject({ key: null })
    expect(shape(await start({ select }))).toEqual({ vitest: [LEAF], reused: [], alone: [] })
  })

  it("a check that is stopped half way leaves only whole records, and a record that is cut off is none", async () => {
    const select = (file: string) => file === LEAF
    await start({ select })
    const place = path.join(store, LEAF.replaceAll("/", "__"))
    const [record] = readdirSync(place).filter((name) => name.split(".").length === 3)
    const text = readFileSync(path.join(place, record!), "utf8")
    writeFileSync(path.join(place, record!), text.slice(0, -20))
    expect((await start({ select })).reused.size).toBe(0)
    writeFileSync(path.join(place, record!), text.replace('"passed":1', '"passed":2'))
    expect((await start({ select })).reused.size).toBe(0)
  })

  it("the folder for the temporary files of a check is no input: the next check has another one", async () => {
    // As TypeScript does: it asks for the settings in every folder above.
    test(LEAF, '  for (let at = process.env.TMPDIR!; at !== "/"; at = at.slice(0, at.lastIndexOf("/")) || "/") fs.existsSync(`${at}/tsconfig.json`)')
    const select = (file: string) => file === LEAF
    const check = async (name: string) => {
      const place = path.join(root, ".reports/tmp", name)
      mkdirSync(place, { recursive: true })
      vi.stubEnv("TMPDIR", place)
      try {
        return await start({ select })
      } finally {
        vi.unstubAllEnvs()
        rmSync(place, { recursive: true })
      }
    }
    expect((await check("check-1")).alone.size).toBe(1)
    expect((await check("check-2")).reused.size).toBe(1)
    expect(readdirSync(path.join(root, ".tmp"))).toEqual([])
    put(".tmp/tsconfig.json", "{}")
    expect((await start({ select })).reused.size, "a file in that place is an input").toBe(0)
  })

  it("what a killed check left in the worktree is removed, and not what another one uses", async () => {
    const gone = spawnSync("true").pid
    for (const pid of [gone, process.pid]) put(`.tmp/tsl-measure-${pid}-abc/tmp/x`, "")
    await start({ select: () => false })
    expect(readdirSync(path.join(root, ".tmp"))).toEqual([`tsl-measure-${process.pid}-abc`])
  })

  it("a test that uses a build of Lean older than its sources leaves no key", async () => {
    const PROGRAM = '\n[[lean_exe]]\nname = "say"\nsrcDir = "lean"\nroot = "Say"\n'
    put("lakefile.toml", `${readFileSync(path.join(root, "lakefile.toml"), "utf8")}${PROGRAM}`)
    put("lean/Say.lean", 'def main : IO Unit := IO.println "7"\n')
    test(LEAF, '  expect(execFileSync(".lake/build/bin/say", { encoding: "utf8" })).toBe("7\\n")')
    const select = (file: string) => file === LEAF
    const build = () => {
      const { exit, lines } = processToolchain(resolveLake()).build(root, ["say"])
      expect(exit, lines.join("\n")).toBe(0)
    }
    build()
    await start({ select })
    expect((await start({ select })).reused.size).toBe(1)
    // The old program still says 7; the sources do not.
    put("lean/Say.lean", 'def main : IO Unit := IO.println "8"\n')
    expect((await start({ select })).alone.size).toBe(1)
    expect(out).toContainEqual(expect.stringMatching(/alone, no key: read a build of Lean that is not made from the sources$/))
    build()
    const after = await start({ select })
    expect(after.reused.size).toBe(0)
  })

  /** Runs LEAF, which reads `read`, and calls `edit` when it has started and `undo` before it ends. */
  const during = async (body: string, edit: () => void, undo: () => void, first = "") => {
    // The signals are in the folder of the run itself, which is no input.
    const wait = (name: string) => `  while (!fs.existsSync(\`\${process.env.TMPDIR}/${name}\`)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)\n`
    const say = (name: string) => `  fs.writeFileSync(\`\${process.env.TMPDIR}/${name}\`, "")\n`
    test(LEAF, `${first}${say("started")}${wait("edited")}${body}\n${say("read")}${wait("undone")}`)
    let over = false
    const until = async (name: string) => {
      // Where the tracer cannot run (under another one) the file is red at once, and this row must be too.
      while (!over) {
        const [place] = globSync(path.join(root, ".tmp/tsl-measure-*/tmp", name))
        if (place !== undefined) return path.dirname(place)
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      throw new Error(`the run ended before it said "${name}": ${out.join("\n")}`)
    }
    const run = start({ select: (file) => file === LEAF }).finally(() => (over = true))
    const place = await until("started")
    edit()
    writeFileSync(path.join(place, "edited"), "")
    await until("read")
    undo()
    writeFileSync(path.join(place, "undone"), "")
    const done = await run
    expect(names(done.alone), out.join("\n")).toEqual([LEAF])
    return out.join("\n")
  }
  const DEEP = '"packages/p/src/deep.ts"'
  const index = () => path.join(root, "node_modules/dep/index.js")
  it.each<readonly [string, string, () => void, () => void, string]>([
    ["a file that is edited and put back", `  fs.readFileSync(${DEEP})`, () => put("packages/p/src/deep.ts", "8"), () => put("packages/p/src/deep.ts", "export const deep = 7\n"), "packages/p/src/deep.ts"],
    ["a file that comes and goes", '  fs.existsSync("packages/p/src/new.ts")', () => put("packages/p/src/new.ts", ""), () => rmSync(path.join(root, "packages/p/src/new.ts")), "packages/p/src/new.ts"],
    ["a folder that is moved away and back", `  fs.existsSync(${DEEP})`, () => renameSync(path.join(root, "packages/p/src"), path.join(dir, "away")), () => renameSync(path.join(dir, "away"), path.join(root, "packages/p/src")), "packages/p/src/deep.ts"],
    ["a link that is turned elsewhere and back", '  fs.readFileSync("packages/p/src/link")', () => rmSync(path.join(root, "packages/p/src/link")) ?? symlinkSync("leaf.ts", path.join(root, "packages/p/src/link")), () => rmSync(path.join(root, "packages/p/src/link")) ?? symlinkSync("deep.ts", path.join(root, "packages/p/src/link")), "packages/p/src/link"],
    ["an installed file that is edited and put back", '  fs.readFileSync("node_modules/dep/index.js")', () => writeFileSync(index(), "8"), () => writeFileSync(index(), "export const seven = 7\n"), "node_modules/dep/index.js"],
  ])("no key for a run beside %s", async (_, body, edit, undo, name) => {
    symlinkSync("deep.ts", path.join(root, "packages/p/src/link"))
    expect(await during(body, edit, undo)).toContain(`${name} changed while it ran`)
    expect(readRecord(store, LEAF)).toMatchObject({ key: null })
  })
  it("no key for a run that found a file, and did not while its folder was away: only the two answers say so", async () => {
    const [here, away] = [path.join(root, "packages/p/src"), path.join(dir, "away")]
    const asks = `  fs.existsSync(${DEEP})\n`
    expect(await during(asks, () => renameSync(here, away), () => renameSync(away, here), asks)).toContain("packages/p/src/deep.ts changed while it ran")
  })
  it("settings that change during the run are not in its key: the run had the old ones", async () => {
    const text = readFileSync(path.join(root, "vitest.config.ts"), "utf8")
    const other = text.replace("testTimeout: 30000", "testTimeout: 1")
    await during("", () => put("vitest.config.ts", other), () => {})
    const record = readRecord(store, LEAF)!
    const keyNow = () => keyMaker(worktree(root), sharedPart(root, environment()))(record)
    expect(record.key).not.toBe(keyNow())
    put("vitest.config.ts", text)
    expect(record.key).toBe(keyNow())
  })

  it.each([
    [`.vite/vitest/${"0a".repeat(20)}/results.json`, true],
    [`.vite/vitest/${"0a".repeat(20)}/other.json`, false],
    ["dep/results.json", false],
  ])("a change of node_modules/%s during the run is no change of the packages: %s", async (name, harmless) => {
    const file = `node_modules/${name}`
    put(file, "1")
    const said = await during(`  fs.readFileSync("${file}")`, () => put(file, "2"), () => put(file, "1"))
    expect(said.includes(`${file} changed while it ran`)).toBe(!harmless)
    expect(readRecord(store, LEAF)?.key === null).toBe(!harmless)
  })

  it("a module of Lean without a source leaves no key: only an old build has it", async () => {
    put(".lake/build/lib/lean/Gone.olean", "old")
    test(LEAF, '  expect(fs.readFileSync(".lake/build/lib/lean/Gone.olean", "utf8")).toBe("old")')
    expect((await start({ select: (file) => file === LEAF })).alone.size).toBe(1)
    expect(out[0]).toContain("no key: read a build of Lean that is not made from the sources")
  })

  it("packages that change during the run leave no record", async () => {
    test(LEAF, '  fs.writeFileSync("node_modules/dep/index.js", "export const seven = 9\\n")')
    const select = (file: string) => file === LEAF
    expect((await start({ select })).alone.size).toBe(1)
    expect(out).toContain("test-reuse: the packages, the tools or the scripts changed during the run: no record is kept")
    expect(readRecord(store, LEAF)).toBeNull()
  })

  it("the Node that runs the tests is in the key, not only the one of the path", () => {
    const one = sharedPart(root, environment())
    expect(sharedPart(root, environment())).toBe(one)
    const versions = process.versions
    try {
      Object.defineProperty(process, "versions", { value: { ...versions, node: "0" }, configurable: true })
      expect(sharedPart(root, environment())).not.toBe(one)
    } finally {
      Object.defineProperty(process, "versions", { value: versions, configurable: true })
    }
  })

  it("a test that is red alone runs in vitest every time, and one that is green there is not tried alone again until it changes", async () => {
    test(LEAF, "  expect(process.env.TSL_CHECK_PROFILE).toBe('ci')")
    const only = { select: (file: string) => file === LEAF }
    const one = await start(only)
    expect(shape(one)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    await one.settle(green({ [LEAF]: { green: false } }))
    expect(readRecord(store, LEAF)).toBeNull()
    await one.settle(null)
    expect(readRecord(store, LEAF)).toBeNull()
    await one.settle(green())
    const two = await start(only)
    expect(two.vitest).toEqual([LEAF])
    expect(out).toContain(` > |unit| ${LEAF} runs in vitest: red alone, green in vitest`)
    test(LEAF, "  expect(1).toBe(1)")
    expect(shape(await start(only))).toEqual({ vitest: [], reused: [], alone: [LEAF] })
  })

  it("the log names the files that run, while they run", async () => {
    const wait = "  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)"
    for (const file of [DATA, LEAF]) test(file, wait)
    await start({ select: (file) => file === DATA || file === LEAF, jobs: 1, sayMs: 200 })
    const said = (file: string) => out.flatMap((line, at) => (line.startsWith("test-reuse: running alone: ") && line.includes(`${file} (`) ? [at] : []))
    const ended = (file: string) => out.findIndex((line) => line.includes(`${file} (1 tests)`))
    for (const file of [DATA, LEAF]) expect(said(file).length, file).toBeGreaterThan(0)
    for (const file of [DATA, LEAF]) expect(said(file).at(-1), file).toBeLessThan(ended(file))
  })

  it("a red run alone is the last word where only the change can be the reason; the next check asks vitest", async () => {
    const quiet = { select: (file: string) => file === LEAF, loadNow: () => MAX_START_LOAD }
    await start(quiet)
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    // Under load, the load rule of the caller has to see it fail.
    const loaded = await start({ ...quiet, loadNow: () => MAX_START_LOAD + 0.1 })
    expect(shape(loaded)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    expect(await loaded.settle(null)).toEqual([])
    const one = await start(quiet)
    expect(shape(one)).toEqual({ vitest: [], reused: [], alone: [] })
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ × \\|unit\\| ${LEAF} RED after \\d+ms alone: FAIL [^\\n]*Error: [^\\n]*\\n[^]*expected 8 to be 7`)))
    expect(out.at(-1)).toContain("0 run in vitest, 1 RED")
    expect(await one.settle(null)).toEqual([`${LEAF} is red: it failed alone, see above`])
    // The code may depend on the date since: then only vitest finds it green.
    const two = await start(quiet)
    expect(shape(two)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    expect(await two.settle(green())).toEqual([])
    put("packages/p/src/deep.ts", "export const deep = 7\n")
    expect(shape(await start(quiet))).toEqual({ vitest: [], reused: [LEAF], alone: [] })
  })

  it("a red run alone of a test that was never green alone, or has another text now, is for vitest", async () => {
    const quiet = { select: (file: string) => file === LEAF, loadNow: () => 0 }
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    expect((await start(quiet)).vitest).toEqual([LEAF])
    put("packages/p/src/deep.ts", "export const deep = 7\n")
    await start(quiet)
    test(LEAF, "  expect(leaf).toBe(9)", 'import { leaf } from "../src/leaf.ts"')
    expect((await start(quiet)).vitest).toEqual([LEAF])
  })

  it("a file that was called red is measured again when it is repaired", async () => {
    const quiet = { select: (file: string) => file === LEAF, loadNow: () => 0 }
    await start(quiet)
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    await start(quiet)
    put("packages/p/src/deep.ts", "export const deep = 3 + 4\n")
    expect(shape(await start(quiet))).toEqual({ vitest: [], reused: [], alone: [LEAF] })
  })

  it("a file with a known failure is never reused and never runs alone", async () => {
    await recorded()
    const two = await start({ always: new Set([LEAF]) })
    expect(two.vitest).toContain(LEAF)
    expect(out).toContain(` > |unit| ${LEAF} runs in vitest: it is in the list of known failures`)
  })

  it("another tree with the same content uses the records, with another caller's variables; a variable nobody knows ends them", async () => {
    await recorded()
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", "--detach", other)
    spawnSync("cp", ["-r", path.join(root, "node_modules"), other])
    // Both have built: whether `.lake` is there is a part of the names at the root only.
    const env = environment({ TSL_HEAVY_TOKEN: "x", TSL_VITEST_WORKERS: "8", npm_command: "run", PATH: pathWithTools(`${other}/node_modules/.bin`) })
    const there = await start({ root: other, env })
    expect(names(there.reused)).toEqual(ALL.filter((file) => file !== GIT))
    expect((await start({ env: environment({ SOMETHING: "1" }) })).reused.size).toBe(0)
  })

  it("a start script that names its program through a link or by its place, as pnpm happens to write it, is one installation; another program is not", () => {
    put("node_modules/.pnpm/tool/cli.js", "")
    put("node_modules/.pnpm/tool/other.js", "")
    mkdirSync(path.join(root, "node_modules/.pnpm/user"))
    symlinkSync("../tool", path.join(root, "node_modules/.pnpm/user/tool"))
    const installed = (to: string) => {
      put("node_modules/.pnpm/user/node_modules/.bin/tool", `#!/bin/sh\nexec node "$basedir/${to}" "$@"\n`)
      return installedPackages(root)
    }
    const one = installed("../../tool/cli.js")
    expect(installed("../../../tool/cli.js")).toBe(one)
    for (const other of ["../../tool/other.js", "../../tool/none.js", "../../../../../../outside.js"]) expect(installed(other), other).not.toBe(one)
    writeFileSync(path.join(dir, "outside.js"), "")
    expect(installed("../../../../../../outside.js")).not.toBe(one)
  })

  it("the files of the gherkin project run after all others and one at a time", async () => {
    const line = (name: string) => `  fs.appendFileSync(${JSON.stringify(path.join(dir, "order"))}, "+${name}")\n  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)\n  fs.appendFileSync(${JSON.stringify(path.join(dir, "order"))}, "-${name}")`
    for (const name of ["a", "b"]) test(`features/${name}.test.ts`, line(name))
    test(LEAF, line("u"))
    put("vitest.config.ts", 'const of = (name, include) => ({ test: { name, include: [include], exclude: [], testTimeout: 30000 } })\nexport default { test: { isolate: false, pool: "threads", projects: [of("gherkin", "features/*.test.ts"), of("unit", "packages/p/test/leaf.test.ts")] } }\n')
    expect((await start()).alone.size).toBe(3)
    expect(readFileSync(path.join(dir, "order"), "utf8")).toMatch(/^\+u-u(?:\+a-a\+b-b|\+b-b\+a-a)$/)
  })

  it("an interrupted check ends what it started and keeps nothing", async () => {
    test(LEAF, `  fs.writeFileSync(${JSON.stringify(path.join(dir, "pid"))}, String(process.pid))\n  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120000)`)
    const interrupt = new AbortController()
    const startedAt = Date.now()
    const run = start({ signal: interrupt.signal, select: (file) => file === LEAF })
    const ended = expect(run).rejects.toThrow("aborted")
    while (!existsSync(path.join(dir, "pid")) && Date.now() - startedAt < 30_000) await new Promise((resolve) => setTimeout(resolve, 20))
    interrupt.abort()
    await ended
    expect(Date.now() - startedAt, "it does not wait for the end of the test").toBeLessThan(60_000)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(() => process.kill(Number(readFileSync(path.join(dir, "pid"), "utf8")), 0)).toThrow("ESRCH")
    expect(readRecord(store, LEAF)).toBeNull()
  })
})

describe.runIf(linux)("a run without reuse", () => {
  it.each<readonly [string, Options, string]>([
    ["asked for", { fresh: "TSL_CHECK_FRESH=1" }, "TSL_CHECK_FRESH=1"],
    ["where there are no records", { directory: null }, "there are no records on GitHub Actions and under TSL_CHECK_PROFILE=local"],
    ["with a compiler of unknown content", { env: { TSL_LAKE: "/x" } }, "no key can be made: TSL_LAKE names another lake"],
    ["for the order of the files", { env: { TSL_VITEST_SERIAL: "1" } }, "TSL_VITEST_SERIAL=1 asks for their order"],
  ])("%s: vitest gets no list", async (_, options, reason) => {
    const run = await start(options)
    expect(shape(run)).toEqual({ vitest: null, reused: [], alone: [] })
    expect(out).toEqual([`test-reuse: every test file runs in vitest: ${reason}`])
    expect(await run.settle(green())).toEqual([])
  })

  it("the check of main runs everything once a day; a check of another commit, one that left no report, and one that failed to compare do not count", async () => {
    await recorded()
    const now = Date.now()
    const daily = "test-reuse: every test file runs in vitest: once a day the check of main reuses nothing"
    expect(await start({ now })).toMatchObject({ vitest: [GIT], env: {} })
    const crashed = await start({ ofMain: true, now })
    expect([crashed.vitest, out]).toEqual([null, [daily]])
    expect(await crashed.settle(null)).toEqual([])
    const asked = await start({ fresh: "--fresh", now })
    await asked.settle(green())
    const whole = await start({ ofMain: true, now })
    expect(whole.vitest).toBeNull()
    expect(whole.env, "the tests share no work").toEqual({ TSL_TEST_FRESH: "1", TSL_LEAN_PROBE_CACHE: "off" })
    expect(await whole.settle(green())).toEqual([])
    expect(out).toContain("test-reuse: 4 records would have been used, 0 of them wrong")
    expect((await start({ ofMain: true, now: now + DAILY_MS - 1 })).vitest).toEqual([GIT])
    expect((await start({ ofMain: true, now: now + DAILY_MS })).vitest).toBeNull()
    writeFileSync(path.join(store, "daily.json"), "damaged")
    expect((await start({ ofMain: true, now })).vitest).toBeNull()
  })

  it.each<readonly [string, Parameters<typeof green>[0], string]>([
    ["red", { [LEAF]: { green: false, counts: { passed: 0, failed: 1, skipped: 0 } } }, "now 0 passed, 1 failed"],
    ["red outside its tests", { [LEAF]: { green: false } }, "now 1 passed"],
    ["green with another number of tests", { [LEAF]: { counts: { passed: 1, failed: 0, skipped: 1 } } }, "now 1 passed, 1 skipped"],
    ["not there", { [LEAF]: undefined }, "now did not run"],
  ])("a file with a record that is %s turns the reuse off, until somebody turns it on", async (_, over, what) => {
    const at = git("rev-parse", "HEAD")
    await recorded()
    const whole = await start({ fresh: "--fresh" })
    const problems = await whole.settle(green(over))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toBe(`A RECORD WAS WRONG, the reuse is now OFF on this machine, tell the owner: ${LEAF}: recorded 1 passed at ${at}, ${what}; again alone green (1 passed)`)
    expect(readRecord(store, LEAF)).toBeNull()
    const next = await start()
    expect(next.vitest).toBeNull()
    expect(out[0]).toContain("THE REUSE IS OFF, tell the owner. It was turned off at ")
    expect(out[0]).toContain(`${LEAF}: recorded 1 passed`)
    expect(await next.settle(green(over))).toEqual([])
    turnOn(store)
    expect(offReason(store)).toBeNull()
    expect(readdirSync(store).filter((name) => name.includes(".test.ts")), "every record is gone").toEqual([])
  })

  it("a load flake is named and is no difference; a red file without a record says nothing", async () => {
    await recorded()
    const red = { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }
    const flaky = await start({ fresh: "--fresh" })
    expect(await flaky.settle(green({ [LEAF]: red }), { excused: true })).toEqual([])
    expect(out).toContainEqual(expect.stringContaining(`NO DIFFERENCE, red under load and green when it ran again alone: ${LEAF}`))
    const other = await start({ fresh: "--fresh" })
    expect(await other.settle(green({ [GIT]: red }))).toEqual([])
    const fewer = await start({ fresh: "--fresh" })
    expect(await fewer.settle(green({ [LEAF]: { counts: { passed: 0, failed: 0, skipped: 1 } } }), { excused: true }), "the load explains a red test, not a missing one").toHaveLength(1)
  })

  it("a check removes the records that are too old", async () => {
    const old = path.join(store, "packages__p__test__gone.test.ts", "x.json")
    mkdirSync(path.dirname(old), { recursive: true })
    writeFileSync(old, "")
    utimesSync(old, 1, 1)
    await start({ select: () => false })
    expect(existsSync(old)).toBe(false)
  })

  it("a file OFF that nobody can read is off too", () => {
    mkdirSync(store, { recursive: true })
    expect(offReason(store)).toBeNull()
    writeFileSync(path.join(store, "OFF"), "")
    expect(offReason(store)).toContain("OFF is there")
  })
})

it("a wrong answer of Lean that was kept is used by a test, and not in a run without reuse", async () => {
  const answers = path.join(dir, "cache/tslean/lean-probe")
  for (const [name, value] of Object.entries(environment({ TSL_LEAN_PROBE: "", TSL_LEAN_PROBE_CACHE: "" }))) vi.stubEnv(name, value)
  try {
    const ask = () => lean("import Seven\nexample : seven = 7 := rfl\n", { workspace: root, buildTargets: ["Seven"] })
    expect(await ask()).toEqual({ status: 0, output: "" })
    const [entry] = readdirSync(answers)
    record(answers, path.basename(entry!, ".json"), { status: 1, output: "planted" })
    expect(await ask(), "the plant works").toEqual({ status: 1, output: "planted" })
    for (const [name, value] of Object.entries(FRESH_TESTS)) vi.stubEnv(name, value)
    expect(await ask()).toEqual({ status: 0, output: "" })
  } finally {
    vi.unstubAllEnvs()
  }
})

it("the daily run is for a commit of main, on a machine with records whose reuse is on", () => {
  mkdirSync(store, { recursive: true })
  const now = Date.now()
  const reason = (directory: string | null = store) => dailyReason({ root, directory, now })
  expect(reason()).toBe("once a day the check of main reuses nothing")
  expect(reason(null)).toBeNull()
  writeFileSync(path.join(store, "daily.json"), JSON.stringify({ at: now - DAILY_MS + 1 }))
  expect(reason()).toBeNull()
  writeFileSync(path.join(store, "daily.json"), JSON.stringify({ at: now - DAILY_MS }))
  expect(reason()).not.toBeNull()
  writeFileSync(path.join(store, "OFF"), "")
  expect(reason()).toBeNull()
  rmSync(path.join(store, "OFF"))
  put("x", "")
  git("checkout", "-q", "--detach")
  commit("side")
  expect(reason()).toBeNull()
})

it("a commit of main is one that main has", () => {
  expect(isOfMain(root)).toBe(true)
  git("checkout", "-q", "--detach")
  expect(isOfMain(root)).toBe(true)
  put("x", "")
  commit("2")
  expect(isOfMain(root)).toBe(false)
})

it("a folder inside a worktree of main is no commit of main", () => {
  // The full check keeps the scratch projects of the tests inside its own worktree: git finds the repository above them.
  const inside = path.join(root, "scratch")
  mkdirSync(inside)
  expect(isOfMain(inside)).toBe(false)
  expect(dailyReason({ root: inside, directory: store, now: Date.now() })).toBeNull()
  expect(dailyReason({ root, directory: store, now: Date.now() })).not.toBeNull()
})

it("the results of a report: a file with a failed test or a failed hook is red; what did not run is skipped", () => {
  const file = (name: string, status: string, ...states: string[]) => ({ name: `/r/${name}`, status, assertionResults: states.map((state) => ({ status: state })) })
  expect([...resultsOf({ testResults: [file("a", "passed", "passed", "skipped", "todo", "pending"), file("b", "failed", "passed", "failed"), file("c", "failed", "passed")] }, "/r")]).toEqual([
    ["a", { green: true, counts: { passed: 1, failed: 0, skipped: 3 } }],
    ["b", { green: false, counts: { passed: 1, failed: 1, skipped: 0 } }],
    ["c", { green: false, counts: { passed: 1, failed: 0, skipped: 0 } }],
  ])
})
