import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { BESIDE, BLIND, FRONT, LISTED, seenBeside, takenBy, THREADS } from "../scripts/lib/front-doors.mjs"
import { staticImports, worktree } from "../scripts/lib/test-record.mjs"

const REPO = path.resolve(import.meta.dirname, "..")
const TEST = "packages/translate/test/a.test.ts"
const CHANGED = `${FRONT}lower/call.ts`
const FILES = {
  "packages/front/package.json": JSON.stringify({ exports: { ".": "./src/index.ts", "./write.ts": "./src/write.ts" } }),
  [`${FRONT}index.ts`]: 'export { extractTypeValid, ProjectErrors } from "./extract.ts"\n',
  [`${FRONT}extract.ts`]: 'import { lower } from "./lower/call.ts"\n',
  [`${FRONT}write.ts`]: 'import { name } from "./name.ts"\n',
  [`${FRONT}name.ts`]: "export const name = 1\n",
  [CHANGED]: "export const lower = 1\n",
}
const treeOf = (files: Record<string, string>) => {
  const all: Record<string, string> = { ...FILES, ...files }
  return { text: (file: string) => all[file] ?? null, state: (file: string) => (file in all ? "0".repeat(40) : "") }
}
/** Why the file runs after a change of `changed`, when its list holds these modules; null when its extractions stand for it. */
const why = (files: Record<string, string>, changed = [CHANGED]) => seenBeside(treeOf(files), Object.keys({ ...FILES, ...files }), changed)

describe("the extractions stand for a test that takes nothing else of the front end (T-P6-520)", () => {
  it.each([
    ["the door", 'import { extractTypeValid } from "../../front/src/extract.ts"'],
    ["more than one name of it", 'import {\n  CheckerEndedError,\n  ProjectErrors,\n  extractTypeValid as extract,\n} from "../../front/src/extract.ts"'],
    ["the door by the name of the package, when it is needed", 'const { extractTypeValid: front, ProjectErrors } = await import("@ts-lean/front")'],
    ["types", 'import type { Lower } from "../../front/src/lower/call.ts"\nimport { type Result, extractTypeValid } from "@ts-lean/front"'],
    ["the front end in a comment", '// import { lower } from "../../front/src/lower/call.ts"\n/* packages/front/src */'],
    ["a word that is a value", 'const from = { reporter: "front" }\nif (from.reporter === "front") throw from'],
    ["a fixture, which is an input of its own", 'const place = "packages/front/test/fixtures/types"'],
  ])("%s", (_, text) => {
    expect(why({ [TEST]: text })).toBeNull()
  })

  it.each([
    ["a module behind the door", 'import { lower } from "../../front/src/lower/call.ts"'],
    ["only a type of such a module, in braces, which loads it all the same", 'import { type Lower } from "../../front/src/lower/call.ts"'],
    ["such a module beside a type", 'import { type Lower, lower } from "../../front/src/lower/call.ts"'],
    ["another name of the door", 'import { extractTypeValid, assertTypeValid } from "../../front/src/extract.ts"'],
    ["all of the door", 'import * as front from "../../front/src/extract.ts"'],
    ["the default of the door", 'import front from "../../front/src/extract.ts"'],
    ["the door handed on as a whole", `export * from "${"@ts-lean/front"}"`],
    ["a module for what it does when it is loaded", 'import "../../front/src/lower/call.ts"'],
    ["a module loaded when it is needed", 'const call = await import("../../front/src/lower/call.ts")'],
    ["all of the door, when it is needed", 'const front = await import("@ts-lean/front")'],
    ["a type by a call, which looks the same", 'type Lower = import("../../front/src/lower/call.ts").Lower'],
  ])("but not for one that takes %s", (_, text) => {
    expect(why({ [TEST]: text })).toMatch(/^packages\/translate\/test\/a\.test\.ts takes packages\/front\/src\/(?:lower\/call|extract|index)\.ts$/)
  })

  it.each([
    ["its text", 'readFileSync(join(REPO, "packages/front/src/lower/call.ts"), "utf8")'],
    ["its folder", 'readdirSync(join(REPO, "packages/front"), { recursive: true })'],
    ["its folder in pieces", 'readdirSync(join(REPO, "packages", "front"))'],
    ["its folder in pieces of a list", '["packages", "front"].join("/")'],
    ["a module by a path of its own", "import(`${REPO}/packages/front/src/lower/call.ts`)"],
    ["modules by a pattern", 'import.meta.glob("../packages/*/src/*.ts")'],
    ["a module by `require`", 'createRequire(import.meta.url)("@ts-lean/front")'],
  ])("nor for one that names %s", (_, text) => {
    expect(why({ [TEST]: text })).toMatch(/names the front end in another way than an import/)
  })

  it("nor for one that starts threads, unless the module is on the list", () => {
    const text = "const thread = new Worker(file)"
    expect(why({ [TEST]: text })).toMatch(/starts threads/)
    expect(why({ [[...THREADS.keys()][0]!]: text })).toBeNull()
  })

  it.each(["/opt/packages/rolldown/index.mjs", "node_modules/.pnpm/x@1/node_modules/x/index.js"])("an installed package is not asked: %s", (file) => {
    expect(why({ [file]: 'const thread = new Worker(file)\nimport("../front/src/lower/call.ts")' })).toBeNull()
  })

  it.each([
    ["times", "const at = performance.now()"],
    ["times", "const at = Date.now()"],
    ["times", "const at = new Date().getTime()"],
    ["times", "const at = +new Date"],
    ["times", 'console.time("front")'],
    ["times", "const at = process.uptime()"],
    ["measures the memory of", "const { used_heap_size } = v8.getHeapStatistics()"],
    ["measures the memory of", "globalThis.gc()"],
    ["replaces a part of", "globalThis.fetch = count"],
    ["replaces a part of", 'globalThis["fetch"] = count'],
    ["replaces a part of", "fs.readFileSync = count"],
    ["replaces a part of", 'process.env.HOME = "/"'],
    ["replaces a part of", 'Object.defineProperty(globalThis, "fetch", { value: count })'],
    ["measures the memory of", "expect(process.memoryUsage().rss).toBeLessThan(1e9)"],
    ["measures the memory of", 'spawn(node, ["--max-old-space-size=64"])'],
    ["may interrupt", "child.kill()"],
    ["may interrupt", 'process.kill(child.pid, "SIGINT")'],
    ["may interrupt", "const stop = new AbortController()"],
    ["replaces a function under", "Checker.prototype.getTypeAtLocation = (node) => count(node)"],
    ["replaces a function under", 'vi.spyOn(checker, "getTypeAtLocation")'],
    ["changes", 'vi.mock("node:fs")'],
    ["changes", 'vi.doMock("node:fs", () => ({}))'],
    ["changes", 'vi.stubGlobal("Map", Counted)'],
    ["changes", 'vi.stubEnv("X", "1")'],
    ["changes", "vi.useFakeTimers()"],
    ["changes", "vi\n  .setSystemTime(0)"],
  ])("nor for one that %s what runs: %s", (what, text) => {
    expect(why({ [TEST]: text })).toContain(`${TEST} ${what} what runs: `)
    expect(why({ "packages/translate/test/support/help.ts": text })).toContain(what)
    // The product measures its own time, and the list of modules that see nothing by it is for the others.
    expect(why({ "packages/cli/src/a.ts": text })).toBeNull()
    expect(why({ [[...BLIND.keys()][0]!]: text })).toBeNull()
  })

  it.each([
    ["before", "const at = performance.now()\n", "", ""],
    ["between", "", "const at = performance.now()\n", ""],
    ["after", "", "", "const at = performance.now()\n"],
  ])("wherever it says so: %s its imports of the front end", (_, before, between, after) => {
    const text = `${before}import { extractTypeValid } from "@ts-lean/front"\n${between}import type { Lower } from "../../front/src/lower/call.ts"\n${after}`
    expect(why({ [TEST]: text })).toContain("times what runs: performance")
  })

  it.each(['vi.spyOn(console, "log")', 'vi.spyOn(process, "exit")', "it('t', { timeout: 5 }, run)", "const own = Object.prototype.hasOwnProperty.call(a, b)", "if (a.prototype === b) stop()", "const day = new Date(2026, 1, 2)", 'if (process.platform === "linux") run()', "const own = { path: fs.sep }"])("but for one that says %s", (text) => {
    expect(why({ [TEST]: text })).toBeNull()
  })

  it.each(['console.error("x")', 'process.stderr.write("x")', "process.emitWarning(text)"])("not when a changed module of the front end says %s", (text) => {
    expect(why({ [CHANGED]: text })).toBe(`${CHANGED} writes to a stream, which a test may listen to`)
    expect(why({ [CHANGED]: `// ${text}` })).toBeNull()
  })

  it("a table that has the name of a stream writes nothing; a text with more than the name counts", () => {
    expect(why({ [CHANGED]: 'const MEMBERS = new Map([["process.stderr", 1], [\'process.stdout\', 2]])' })).toBeNull()
    for (const text of ['run("process.stderr.write(1)")', 'const at = { "process.stderr": process.stderr }']) expect(why({ [CHANGED]: text })).toBe(`${CHANGED} writes to a stream, which a test may listen to`)
  })

  it("nor for one that goes through a folder with the sources of the front end, without a name of it", () => {
    const through = (...lists: string[]) => seenBeside(treeOf({}), Object.keys(FILES), [CHANGED], { lists })
    for (const folder of ["packages", "packages/front", "packages/front/src", "packages/front/src/lower", `${LISTED}/areas`]) expect(through("tests", folder)).toBe(`it lists the folder ${folder}, and may read the front end there`)
    // The first folder is the one of the repository: who goes on from there lists `packages` too.
    expect(through("", LISTED, "packages/frontier", "packages/front/test/fixtures/types", "packages/cli")).toBeNull()
  })

  it("by all that the test loaded, not by its own text alone", () => {
    const door = { [TEST]: 'import { help } from "./support/help.ts"' }
    expect(why({ ...door, "packages/translate/test/support/help.ts": 'import { extractTypeValid } from "../../../front/src/extract.ts"' })).toBeNull()
    expect(why({ ...door, "packages/translate/test/support/help.ts": 'import { lower } from "../../../front/src/lower/call.ts"' })).toMatch(/support\/help\.ts takes/)
    expect(why({ [TEST]: 'import { reuse } from "../../front/test/support/reuse.ts"', "packages/front/test/support/reuse.ts": 'import { lower } from "../../src/lower/call.ts"' })).toMatch(/support\/reuse\.ts takes/)
  })

  it("not when it takes a module that finds others by a path of its own, whatever changed", () => {
    const registry = {
      [`${FRONT}registry/index.ts`]: "for (const file of readdirSync(import.meta.dirname)) areas.push(await import(pathToFileURL(file).href))",
      [TEST]: 'import { areas } from "../../front/src/registry/index.ts"',
    }
    expect(why(registry, [`${FRONT}registry/effect.ts`])).toMatch(/takes packages\/front\/src\/registry\/index\.ts$/)
    expect(why(registry, [`${FRONT}lower/new.ts`])).toMatch(/takes packages\/front\/src\/registry\/index\.ts$/)
  })

  it("a changed module that it takes itself counts, also when the door reaches it too", () => {
    const both = { [`${FRONT}extract.ts`]: 'import { writeProgram } from "./write.ts"\n', [TEST]: 'import { writeProgram } from "@ts-lean/front/write.ts"' }
    expect(why(both)).toBeNull()
    expect(why(both, [`${FRONT}write.ts`])).toMatch(/holds or reaches packages\/front\/src\/write\.ts$/)
  })

  it("when the module that writes the results reaches no changed source; by the strict rule not even then", () => {
    const writes = { "packages/cli/src/a.ts": 'import { writeProgram } from "@ts-lean/front/write.ts"' }
    expect(seenBeside(treeOf(writes), Object.keys({ ...FILES, ...writes }), [CHANGED], { allowed: new Set() })).toMatch(/cli\/src\/a\.ts takes packages\/front\/src\/write\.ts$/)
    expect(why(writes)).toBeNull()
    expect(why(writes, [`${FRONT}write.ts`])).toMatch(/cli\/src\/a\.ts takes/)
    expect(why(writes, [CHANGED, `${FRONT}name.ts`])).toMatch(/reaches packages\/front\/src\/name\.ts/)
  })

  it("when only sources of the front end changed", () => {
    expect(why({}, [CHANGED, "packages/tsir/src/a.ts"])).toBe("packages/tsir/src/a.ts is no source of the front end")
    expect(why({}, ["packages/front/package.json"])).toMatch(/no source/)
  })
})

describe("in this repository", () => {
  const tree = worktree(REPO)

  it("the command line takes the door, and the module that writes the results", () => {
    expect(takenBy(tree, "packages/cli/src/pipeline/extract.ts")).toEqual({ beside: new Set() })
    expect(takenBy(tree, "packages/cli/src/commands/extract.ts")).toEqual({ beside: new Set([`${FRONT}write.ts`]) })
  })

  it.each([...BESIDE])("%s takes no other module of the front end, and reads nothing", (module) => {
    expect([...staticImports(tree, module, new Map())].filter((file) => file.startsWith(FRONT))).toEqual([module])
    expect(tree.text(module)).not.toMatch(/\bimport\s*\(|\brequire\b|\bread\w*\(|globalThis/)
  })

  it("the test that opens an inner door is seen", () => {
    expect(takenBy(tree, "packages/translate/test/literal-node-text.test.ts")).toEqual({ beside: new Set([`${FRONT}extract.ts`, `${FRONT}lower/module.ts`]) })
  })

  it("no module of the front end writes to a stream", () => {
    const sources = [...staticImports(tree, `${FRONT}index.ts`, new Map())].filter((file) => file.startsWith(FRONT))
    expect(sources.length).toBeGreaterThan(50)
    expect(sources.map((file) => seenBeside(tree, [], [file])).filter((reason) => reason !== null)).toEqual([])
  })

  it("the front end lists the folder of its registry itself", () => {
    expect(tree.text(`${LISTED}/index.ts`)).toMatch(/\breaddirSync\(/)
  })

  it.each([...BLIND.keys()])("%s is there and still needs its place on the list", (file) => {
    expect(tree.text(file)).toMatch(/SIGKILL/)
  })

  it("the test that interrupts a run is seen", () => {
    expect(takenBy(tree, "packages/cli/test/verify-interrupt.test.ts")).toHaveProperty("none")
  })

  it.each([...THREADS.keys()])("%s still starts threads, so it belongs on the list", (file) => {
    expect(existsSync(path.join(REPO, file))).toBe(true)
    expect(tree.text(file)).toMatch(/\bnew Worker\b/)
  })
})
