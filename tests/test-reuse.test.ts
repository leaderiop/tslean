import { spawnSync } from "node:child_process"
import { chmodSync, copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { lean } from "../packages/translate/test/support/lean-probe.ts"
import { record } from "../packages/translate/test/support/lean-probe-cache.ts"
import { greenCounts } from "../scripts/lib/suite-record.mjs"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { buildTracer, keyMaker, readRecord, sharedPart, worktree, writeRecord } from "../scripts/lib/test-record.mjs"
import { installedPackages } from "../scripts/lib/record-key.mjs"
import { DAILY_MS, dailyReason, FRESH_TESTS, isOfMain, offReason, resultsOf, startReuse, turnOn } from "../scripts/lib/test-reuse.mjs"

/**
 * What a check reuses (T-P6-375), in a small repository with its own packages, a Lean library and real runs of vitest. The danger
 * is a failure that is hidden by a record, so most rows plant one and expect the right file to be red.
 */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000 })

const REPO = process.cwd()
const linux = process.platform === "linux" && process.arch === "x64" && spawnSync("cc", ["--version"]).status === 0
// A program has one tracer. So this file cannot run alone in a check: it is red there at once, and vitest runs it.
if (linux && !/^TracerPid:\t0$/m.test(readFileSync("/proc/self/status", "utf8"))) throw new Error("this file starts the tracer, and is traced itself")

let dir: string
let root: string
let store: string
let out: string[]

const put = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
const git = (...args: string[]): string => {
  const result = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root, encoding: "utf8" })
  expect(result.status, result.stderr).toBe(0)
  return result.stdout.trim()
}
const commit = (message: string) => {
  git("add", "-A")
  git("commit", "-q", "--allow-empty", "-m", message)
  return git("rev-parse", "HEAD")
}
const environment = (extra: Record<string, string> = {}): Record<string, string | undefined> => {
  // None of the variables of the repository: this file also runs inside a check, which hands its place in the queue to its children.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:TSL_\w+|NODE_OPTIONS|GITHUB_ACTIONS)$/.test(name)))
  return { ...env, TSL_CHECK_PROFILE: "ci", XDG_CACHE_HOME: path.join(dir, "cache"), ...extra }
}
const test = (file: string, body: string, head = "") => put(file, `import { execFileSync } from "node:child_process"\nimport fs from "node:fs"\nimport { expect, it } from "vitest"\n${head}\nit("t", () => {\n${body}\n})\n`)

const LEAF = "packages/p/test/leaf.test.ts"
const DATA = "packages/p/test/data.test.ts"
const LEAN = "packages/p/test/lean.test.ts"
const PACKAGE = "packages/q/test/package.test.ts"
const GIT = "packages/q/test/git.test.ts"
const ALL = [DATA, LEAF, LEAN, GIT, PACKAGE]

// Compiled once: each row has records of its own.
let compiled: string
beforeAll(() => {
  if (linux) compiled = buildTracer(mkdtempSync(path.join(os.tmpdir(), "tsl-tracer-")))
})
afterAll(() => {
  if (linux) rmSync(path.dirname(compiled), { recursive: true, force: true })
})
beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-test-reuse-")))
  root = path.join(dir, "tree")
  store = path.join(dir, "cache/tslean/test-record")
  out = []
  mkdirSync(root)
  if (linux) {
    mkdirSync(store, { recursive: true })
    copyFileSync(compiled, path.join(store, path.basename(compiled)))
  }
  put("package.json", '{ "type": "module" }\n')
  put("vitest.config.ts", 'export default { test: { isolate: false, pool: "threads", projects: [{ test: { name: "unit", include: ["packages/*/test/*.test.ts"], exclude: [], testTimeout: 30000, hookTimeout: 30000 } }] } }\n')
  put("node_modules/.pnpm/lock.yaml", "")
  put("node_modules/dep/package.json", '{ "name": "dep", "type": "module", "exports": "./index.js" }')
  put("node_modules/dep/index.js", "export const seven = 7\n")
  put("node_modules/vitest/package.json", '{ "name": "vitest", "type": "module", "exports": { ".": "./index.js", "./node": "./node.js" } }')
  put("node_modules/vitest/index.js", `export * from ${JSON.stringify(path.join(REPO, "node_modules/vitest/dist/index.js"))}\n`)
  put("node_modules/vitest/node.js", `export * from ${JSON.stringify(path.join(REPO, "node_modules/vitest/dist/node.js"))}\n`)
  put("lean-toolchain", readFileSync(path.join(REPO, "lean-toolchain"), "utf8"))
  put("lakefile.toml", 'name = "t"\n\n[[lean_lib]]\nname = "Seven"\nsrcDir = "lean"\n')
  put("lake-manifest.json", '{"version": "1.2.0", "packagesDir": ".lake/packages", "packages": [], "name": "t", "lakeDir": ".lake"}\n')
  put("lean/Seven.lean", "def seven : Nat := 7\ntheorem seven_eq : seven = 7 := rfl\n")
  put(".gitignore", "node_modules\n.tmp/\n.lake/\n")
  put("packages/p/src/deep.ts", "export const deep = 7\n")
  put("packages/p/src/leaf.ts", 'import { deep } from "./deep.ts"\nexport const leaf = deep\n')
  put("packages/p/test/fixtures/in.json", "7\n")
  test(LEAF, "  expect(leaf).toBe(7)", 'import { leaf } from "../src/leaf.ts"')
  test(DATA, '  for (const name of fs.readdirSync("packages/p/test/fixtures")) expect(fs.readFileSync(`packages/p/test/fixtures/${name}`, "utf8")).toBe("7\\n")')
  test(LEAN, '  expect(processToolchain(resolveLake()).build(process.cwd(), ["Seven"]).exit).toBe(0)', `import { processToolchain, resolveLake } from ${JSON.stringify(path.join(REPO, "packages/cli/src/lean/index.ts"))}`)
  test(PACKAGE, "  expect(seven).toBe(7)", 'import { seven } from "dep"')
  test(GIT, '  expect(execFileSync("git", ["log", "--oneline"], { encoding: "utf8" })).not.toBe("")')
  git("init", "-q", "-b", "main")
  commit("1")
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

type Options = Partial<Parameters<typeof startReuse>[0]>
/** Later than one clock tick after the last edit, which would be a change during the run. */
const start = async (options: Options = {}) => {
  await new Promise((resolve) => setTimeout(resolve, 40))
  out = []
  return startReuse({ root, directory: store, jobs: 3, env: environment(), log: (line: string) => out.push(line), ...options })
}
const names = (part: Map<string, unknown> | string[] | null) => (part === null ? null : [...(part instanceof Map ? part.keys() : part)].sort())
const shape = ({ vitest, reused, alone }: Awaited<ReturnType<typeof start>>) => ({ vitest: names(vitest), reused: names(reused), alone: names(alone) })
/** What vitest would say when every file is green, with the changes of a row. */
const green = (over: Record<string, { green?: boolean; counts?: Record<string, number> } | undefined> = {}) =>
  new Map(ALL.filter((file) => !(file in over) || over[file] !== undefined).map((file) => [file, { green: true, counts: { passed: 1, failed: 0, skipped: 0 }, ...over[file] }]))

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
    await start()
    const dep = readFileSync(path.join(root, "node_modules/dep/index.js"), "utf8")
    plant()
    const after = await start()
    expect(after.vitest).toContain(file)
    expect(out).toContain(` > |unit| ${file} runs in vitest: it was red alone`)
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
    else expect(out).toContain(` > |unit| ${file} ${says ?? "runs in vitest: it was red alone"}`)
  })

  it("a record of another worktree with other content is not used", async () => {
    await start()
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

  it("a file with a known failure is never reused and never runs alone", async () => {
    await start()
    const two = await start({ always: new Set([LEAF]) })
    expect(two.vitest).toContain(LEAF)
    expect(out).toContain(` > |unit| ${LEAF} runs in vitest: it is in the list of known failures`)
  })

  it("another tree with the same content uses the records, with another caller's variables; a variable nobody knows ends them", async () => {
    await start()
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", "--detach", other)
    spawnSync("cp", ["-r", path.join(root, "node_modules"), other])
    // Both have built: whether `.lake` is there is a part of the names at the root only.
    const env = environment({ TSL_HEAVY_TOKEN: "x", TSL_VITEST_WORKERS: "8", npm_command: "run", PATH: `${other}/node_modules/.bin:${process.env.PATH}` })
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
    await start()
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
    await start()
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
    expect((await start()).reused.size, "every record is gone").toBe(0)
  })

  it("a load flake is named and is no difference; a red file without a record says nothing", async () => {
    await start()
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

describe.runIf(linux)("the commands", () => {
  /** The scripts of this repository in the small one, as a checkout has them, and a `npx` that runs the installed vitest. */
  const install = () => {
    for (const folder of ["scripts", "packages/cli/src"]) {
      mkdirSync(path.dirname(path.join(root, folder)), { recursive: true })
      expect(spawnSync("cp", ["-r", path.join(REPO, folder), path.join(root, folder)]).status).toBe(0)
    }
    put("packages/cli/package.json", readFileSync(path.join(REPO, "packages/cli/package.json"), "utf8"))
    const vitest = `exec ${JSON.stringify(process.execPath)} ${JSON.stringify(path.join(REPO, "node_modules/vitest/vitest.mjs"))} "$@"\n`
    put("node_modules/.bin/vitest", `#!/bin/sh\n${vitest}`)
    chmodSync(path.join(root, "node_modules/.bin/vitest"), 0o755)
    // The real one may ask the network for its own version.
    mkdirSync(path.join(dir, "bin"))
    writeFileSync(path.join(dir, "bin/pnpm"), `#!/bin/sh\nshift\n${vitest}`, { mode: 0o755 })
    commit("installed")
  }
  const node = (args: string[], extra: Record<string, string> = {}) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", env: environment({ PATH: `${path.join(dir, "bin")}:${process.env.PATH}`, ...extra }) })
    return { status, text: `${stdout}${stderr}`.replace(/\u001b\[[\d;]*m/g, "") }
  }
  const run = (...args: string[]) => node(["scripts/test-record.mjs", "run", ...args])

  it("run --fresh tells the tests to share no work", () => {
    install()
    test(LEAF, '  console.log("FRESH", process.env.TSL_TEST_FRESH, process.env.TSL_LEAN_PROBE_CACHE)')
    expect(run("--fresh", LEAF).text).toContain("FRESH 1 off")
  })

  it("run: each file once, then from its record; `--fresh` and TSL_CHECK_FRESH=1 run all; the last lines are those of vitest", () => {
    install()
    const one = run("packages/p")
    expect(one, one.text).toMatchObject({ status: 0 })
    expect(one.text).toContain("test-reuse: 3 test files: 0 reused, 3 ran alone, 0 run in vitest")
    const two = run("packages/p/", GIT)
    expect(two, two.text).toMatchObject({ status: 0 })
    expect(two.text).toContain("test-reuse: 4 test files: 3 reused, 1 ran alone, 0 run in vitest")
    expect(greenCounts(two.text)).toEqual({ files: "4 passed (4)", tests: "4 passed (4)" })
    expect(two.text).toContain("test-record: 3 of the files reused, not run\n")
    // Now git's file goes to vitest, and its tests are in the sum.
    const three = run(LEAF, GIT)
    put("tests/known-failures.json", JSON.stringify([{ id: `${LEAF} > t` }]))
    expect(run(LEAF).text).toContain("runs in vitest: it is in the list of known failures")
    expect(three.text).toContain("1 reused, 0 ran alone, 1 run in vitest")
    expect(greenCounts(three.text)).toEqual({ files: "2 passed (2)", tests: "2 passed (2)" })
    for (const [args, extra] of [[["--fresh"], {}], [[], { TSL_CHECK_FRESH: "1" }]] as const) {
      const fresh = node(["scripts/test-record.mjs", "run", ...args, LEAF], extra)
      expect(fresh, fresh.text).toMatchObject({ status: 0 })
      expect(fresh.text).toContain("every test file runs in vitest")
      expect(greenCounts(fresh.text)).toEqual({ files: "1 passed (1)", tests: "1 passed (1)" })
    }
  })

  it("run: red in vitest is red, a name without a test file is red, and a project can be left out", () => {
    install()
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    const red = run(LEAF, PACKAGE)
    expect(red, red.text).toMatchObject({ status: 1 })
    expect(red.text).toContain("expected 8 to be 7")
    expect(greenCounts(red.text)).toBeNull()
    expect(run("packages/p", "packages/none")).toMatchObject({ status: 1, text: "test-record: no test file in packages/none\n" })
    expect(run()).toMatchObject({ status: 1, text: "test-record: no test file in no argument\n" })
    expect(run("--project=!unit", LEAF).text).toContain("no test file in")
    expect(run("--project=stress", LEAF).text).toContain("no test file in")
    expect(run("--project=unit", PACKAGE)).toMatchObject({ status: 0 })
    expect(run("--project=!stress", PACKAGE)).toMatchObject({ status: 0 })
  })

  it("run: other rules of the key end the records, and a run without reuse that finds a wrong record is red", () => {
    install()
    run(LEAF)
    const rules = path.join(root, "scripts/lib/record-key.mjs")
    const text = readFileSync(rules, "utf8")
    writeFileSync(rules, `${text}// other rules\n`)
    expect(run(LEAF).text).toContain("0 reused, 1 ran alone")
    writeFileSync(rules, text)
    expect(run(LEAF).text).toContain("1 reused, 0 ran alone")
    // The newest record is the one of the other rules; this one is of the rules as they are.
    run("--fresh", LEAF)
    turnOn(store)
    run(LEAF)
    writeRecord(store, { ...readRecord(store, LEAF)!, counts: { passed: 2, failed: 0, skipped: 0 } })
    const wrong = run("--fresh", LEAF)
    expect(wrong, wrong.text).toMatchObject({ status: 1 })
    expect(wrong.text).toContain("test-record: A RECORD WAS WRONG")
    expect(greenCounts(wrong.text.slice(wrong.text.indexOf("A RECORD WAS WRONG")))).toBeNull()
  })

  it("on: turns the reuse on and drops the records", () => {
    install()
    run(LEAF)
    writeFileSync(path.join(store, "OFF"), JSON.stringify({ at: "x", commit: "y", differences: ["z"] }))
    expect(run(LEAF).text).toContain("THE REUSE IS OFF, tell the owner. It was turned off at x by the check of y: z")
    expect(node(["scripts/test-record.mjs", "on"])).toMatchObject({ status: 0 })
    expect(run(LEAF).text).toContain("0 reused, 1 ran alone")
  })

  it("a suite of the heavy-run queue reuses the files that did not change, and `--fresh` none", () => {
    // The queue keeps no record of a suite that leaves what it does not know, as this small Lake does.
    rmSync(path.join(root, LEAN))
    const shares = path.join(dir, "shares")
    test(LEAF, `  if (process.env.TSL_TEST_FRESH === "1") fs.writeFileSync(${JSON.stringify(shares)}, "no")\n  expect(leaf).toBe(7)`, 'import { leaf } from "../src/leaf.ts"')
    install()
    const queue = { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TMPDIR: os.tmpdir() }
    const suite = (...flags: string[]) => node(["scripts/heavy.mjs", "--kind", "suite", ...flags, "--", "npx", "vitest", "run", "packages/p"], queue)
    const one = suite()
    expect(one, one.text).toMatchObject({ status: 0 })
    expect(one.text).toContain("0 reused, 2 ran alone")
    expect(one.text).toContain("heavy: RECORDED npx vitest run packages/p → exit 0, 2 passed (2), files 2 passed (2)")
    expect(suite().text).toContain("heavy: REUSED")
    put("packages/p/test/fixtures/in.json", "7\n\n")
    commit("a fixture")
    const red = suite()
    expect(red, red.text).toMatchObject({ status: 1 })
    expect(red.text).toContain("1 reused, 0 ran alone, 1 run in vitest")
    put("packages/p/test/fixtures/in.json", "7\n")
    put("packages/p/src/other.ts", "")
    commit("back")
    expect(existsSync(shares)).toBe(false)
    expect(suite("--fresh").text).not.toContain("test-reuse:")
    expect(existsSync(shares), "the tests share no work").toBe(true)
    put("packages/p/src/other.ts", "1\n")
    commit("other")
    const last = suite()
    expect(last.text).toContain("2 reused, 0 ran alone, 0 run in vitest")
    expect(last.text).toContain("heavy: RECORDED")
  })

  it("the vitest phase of the full check: once a day everything, then the records, and a wrong record makes it red", () => {
    install()
    put("tests/known-failures.json", "[]\n")
    // As TypeScript does, it asks in every folder above; a check has another temporary folder each time.
    test(GIT, `  fs.appendFileSync(${JSON.stringify(path.join(dir, "fresh"))}, process.env.TSL_TEST_FRESH + ",")\n  execFileSync("git", ["log"])`)
    test(DATA, `  for (let at = process.env.TMPDIR!; at !== "/"; at = at.slice(0, at.lastIndexOf("/")) || "/") fs.existsSync(\`\${at}/tsconfig.json\`)`)
    commit("known")
    const check = (extra: Record<string, string> = {}) => node(["scripts/run-check.mjs", "--tests-only"], { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0", TSL_PARTIAL_OK: "1", ...extra })
    const daily = check()
    expect(daily, daily.text).toMatchObject({ status: 0 })
    expect(daily.text).toContain("test-reuse: every test file runs in vitest: once a day the check of main reuses nothing")
    expect(daily.text).toContain("run-check: every check-step runs, none is reused (once a day the check of main reuses nothing)")
    expect(daily.text).toContain("0 records would have been used, 0 of them wrong")
    const next = check()
    expect(next, next.text).toMatchObject({ status: 0 })
    expect(next.text).toContain("0 reused, 5 ran alone, 0 run in vitest")
    const third = check()
    expect(third.text).toContain("4 reused, 0 ran alone, 1 run in vitest")
    expect(third.text).not.toContain("every check-step runs")
    expect(third.text, "vitest gets the one file").toMatch(/ Test Files {2}1 passed \(1\)/)
    expect(readFileSync(path.join(dir, "fresh"), "utf8"), "the daily run, a run alone, one in vitest").toBe("1,undefined,undefined,")
    // An input no list holds: only the run without reuse can find it.
    const record = readRecord(store, LEAF)!
    writeRecord(store, { ...record, counts: { passed: 2, failed: 0, skipped: 0 } })
    const wrong = check({ TSL_CHECK_FRESH: "1" })
    expect(wrong, wrong.text).toMatchObject({ status: 1 })
    expect(wrong.text).toContain(`run-check: A RECORD WAS WRONG, the reuse is now OFF on this machine, tell the owner: ${LEAF}: recorded 2 passed`)
    expect(check().text).toContain("THE REUSE IS OFF")
  })

  it("the full check hands the known failures to vitest", () => {
    install()
    put("tests/known-failures.json", JSON.stringify([{ id: `${LEAF} > t`, reason: "r", owner: "o", retiredBy: "T" }]))
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    git("checkout", "-q", "-b", "side")
    commit("known")
    const listed = node(["scripts/run-check.mjs", "--tests-only"], { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0", TSL_PARTIAL_OK: "1" })
    expect(listed, listed.text).toMatchObject({ status: 0 })
    expect(listed.text).toContain(`${LEAF} runs in vitest: it is in the list of known failures`)
    expect(listed.text).toContain(`KNOWN-FAILURE ${LEAF} > t`)
  })
})
