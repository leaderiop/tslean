import { spawnSync } from "node:child_process"
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, expect } from "vitest"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { buildTracer } from "../../scripts/lib/test-record.mjs"
import { startReuse } from "../../scripts/lib/test-reuse.mjs"
import { outputOf, runCommand } from "./run-command.mjs"

/**
 * The small repository of tests/test-reuse*.test.ts (T-P6-375): packages of its own, a Lean library and five test files for real runs of
 * vitest. What every row needs is made once for a test file and copied: the repository, the tracer, and, for the rows that begin with
 * records, those of a real first run.
 */

export const REPO = process.cwd()
/** A machine without a C compiler skips the rows; one whose compiler hangs does not. */
const compiles = () => {
  const { error, status } = spawnSync("cc", ["--version"], { timeout: 100_000, killSignal: "SIGKILL" })
  if (error !== undefined && (error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  return status === 0
}
export const linux = process.platform === "linux" && process.arch === "x64" && compiles()

/** Of this row: the folder it may use, the repository in it, its records, and what the reuse said. */
export let dir: string
export let root: string
export let store: string
export let out: string[]

/** For all rows of a file. `lake` in `tools` is the real one, but for the question for the version, which each start of the reuse asks. */
let made: string
let tools: string

export const put = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
export const git = (...args: string[]): string => {
  // Else each commit leaves a process behind that puts a lock into `.git/objects` for a moment, and a copy made then fails.
  return outputOf("git", ["-c", "maintenance.auto=false", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root }).trim()
}
export const commit = (message: string) => {
  git("add", "-A")
  git("commit", "-q", "--allow-empty", "-m", message)
  return git("rev-parse", "HEAD")
}
/** The PATH of a row, after the folders `first`. */
export const pathWithTools = (...first: string[]) => [...first, tools, process.env.PATH].join(":")
export const environment = (extra: Record<string, string> = {}): Record<string, string | undefined> => {
  // None of the variables of the repository: this file also runs inside a check, which hands its place in the queue to its children.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:TSL_\w+|NODE_OPTIONS|GITHUB_ACTIONS)$/.test(name)))
  return { ...env, TSL_CHECK_PROFILE: "ci", XDG_CACHE_HOME: path.join(dir, "cache"), PATH: pathWithTools(), ...extra }
}
export const test = (file: string, body: string, head = "") => put(file, `import { execFileSync } from "node:child_process"\nimport fs from "node:fs"\nimport { expect, it } from "vitest"\n${head}\nit("t", () => {\n${body}\n})\n`)

export const LEAF = "packages/p/test/leaf.test.ts"
export const DATA = "packages/p/test/data.test.ts"
export const LEAN = "packages/p/test/lean.test.ts"
export const PACKAGE = "packages/q/test/package.test.ts"
export const GIT = "packages/q/test/git.test.ts"
export const ALL = [DATA, LEAF, LEAN, GIT, PACKAGE]

const write = () => {
  put("package.json", '{ "type": "module" }\n')
  put("vitest.config.ts", 'export default { test: { isolate: false, pool: "forks", projects: [{ test: { name: "unit", include: ["packages/*/test/*.test.ts"], exclude: [], testTimeout: 30000, hookTimeout: 30000 } }] } }\n')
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
}

const place = (folder: string) => {
  dir = folder
  root = path.join(dir, "tree")
  store = path.join(dir, "cache/tslean/test-record")
  out = []
}
const copy = (from: string, to: string) => cpSync(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true })

/** To call once at the top of a test file. */
export function useRepository(): void {
  // A program has one tracer. So these files cannot run alone in a check: they are red there at once, and vitest runs them.
  if (linux && !/^TracerPid:\t0$/m.test(readFileSync("/proc/self/status", "utf8"))) throw new Error("this file starts the tracer, and is traced itself")
  beforeAll(() => {
    made = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-test-reuse-made-")))
    tools = path.join(made, "tools")
    mkdirSync(tools)
    const lake = resolveLake()
    writeFileSync(path.join(tools, "lake"), `#!/bin/sh\nexec '${lake.path}' "$@"\n`, { mode: 0o755 })
    writeFileSync(path.join(tools, "lean"), `#!/bin/sh\n[ "$*" = "--version" ] && exec echo '${processToolchain(lake).version(REPO)}'\nexec '${path.join(path.dirname(lake.path), "lean")}' "$@"\n`, { mode: 0o755 })
    place(path.join(made, "bare"))
    mkdirSync(root, { recursive: true })
    if (linux) buildTracer(store)
    write()
  })
  afterAll(() => rmSync(made, { recursive: true, force: true }))
  beforeEach(() => {
    place(realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-test-reuse-"))))
    copy(path.join(made, "bare"), dir)
  })
  afterEach(({ task }) => {
    // Why a file ran and has no record is in what the reuse said last.
    if (task.result?.state === "fail") console.log(`${task.name}: the reuse said\n${out.join("\n")}`)
    rmSync(dir, { recursive: true, force: true })
  })
}

export type Options = Partial<Parameters<typeof startReuse>[0]>
/** Later than one clock tick after the last edit, which would be a change during the run. The load of the machine is that of an overloaded one. */
export const start = async (options: Options = {}) => {
  await new Promise((resolve) => setTimeout(resolve, 40))
  out = []
  return startReuse({ root, directory: store, jobs: 3, env: environment(), log: (line: string) => out.push(line), loadNow: () => Infinity, ...options })
}
export const names = (part: Map<string, unknown> | string[] | null) => (part === null ? null : [...(part instanceof Map ? part.keys() : part)].sort())
export const shape = ({ vitest, reused, alone }: Awaited<ReturnType<typeof start>>) => ({ vitest: names(vitest), reused: names(reused), alone: names(alone) })
/** What vitest would say when every file is green, with the changes of a row. */
export const green = (over: Record<string, { green?: boolean; counts?: { passed: number; failed: number; skipped: number }; during?: number[] } | undefined> = {}) =>
  new Map(ALL.filter((file) => !(file in over) || over[file] !== undefined).map((file) => [file, { green: true, counts: { passed: 1, failed: 0, skipped: 0 }, ...over[file] }]))

/** The row begins after a first run of every file: the repository has built, and the records are there. */
export const recorded = async () => {
  const from = path.join(made, "recorded")
  if (!existsSync(from)) {
    const row = dir
    place(from)
    copy(path.join(made, "bare"), dir)
    try {
      expect(shape(await start())).toEqual({ vitest: [], reused: [], alone: ALL })
    } catch (error) {
      rmSync(from, { recursive: true })
      throw error
    } finally {
      place(row)
    }
  }
  for (const part of ["cache", "tree/.lake"]) copy(path.join(from, part), path.join(dir, part))
}

/** The scripts of this repository in the small one, as a checkout has them, and a `npx` that runs the installed vitest. */
export const install = () => {
  for (const folder of ["scripts", "packages/cli/src"]) {
    mkdirSync(path.dirname(path.join(root, folder)), { recursive: true })
    outputOf("cp", ["-r", path.join(REPO, folder), path.join(root, folder)])
  }
  put("packages/cli/package.json", readFileSync(path.join(REPO, "packages/cli/package.json"), "utf8"))
  const vitest = `exec ${JSON.stringify(process.execPath)} ${JSON.stringify(path.join(REPO, "node_modules/vitest/vitest.mjs"))} "$@"\n`
  put("node_modules/.bin/vitest", `#!/bin/sh\n${vitest}`)
  chmodSync(path.join(root, "node_modules/.bin/vitest"), 0o755)
  // The real one may ask the network for its own version.
  mkdirSync(path.join(dir, "bin"))
  // npx takes longer to find vitest than vitest to run these tests.
  writeFileSync(path.join(dir, "bin/npx"), `#!/bin/sh\nshift\n${vitest}`, { mode: 0o755 })
  commit("installed")
}
export const node = (args: string[], extra: Record<string, string> = {}) => {
  const { code: status, stdout, stderr } = runCommand(process.execPath, args, { cwd: root, limitMs: 170_000, env: environment({ PATH: pathWithTools(path.join(dir, "bin")), ...extra }) })
  return { status, text: `${stdout}${stderr}`.replace(/\u001b\[[\d;]*m/g, "") }
}
