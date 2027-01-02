import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import { runDrt, type DrtFunction, type DrtOptions } from "../src/run.ts"
import { BLIND_SPOTS, mergeReports, otherFormBlindSpot, type DrtReport } from "../src/report.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/* T-P6-626: TypeScript takes a file for a CommonJS module and Node runs it as an ES module. Nobody can write the exports of that one, so the comparison
 * cannot refute an entry that says nobody writes them, and the report names the file. */

const execPath = (process as unknown as { execPath: string }).execPath
const IS_NODE_22 = (process as unknown as { versions: { node: string } }).versions.node.startsWith("22.")
const FILES = {
  "package.json": "{}",
  // Node reads `export` in them and takes them for ES modules.
  "a.ts": `import { b } from "./b.ts"\nimport { c } from "./c.cts"\nexport const f = (): number => b + c\n`,
  "b.ts": "export const b: number = 1\n",
  "lone.ts": `import { c } from "./c.cts"\nexport const f = (): number => c + 1\n`,
  // CommonJS modules for Node too.
  "c.cts": "const { d } = require('./d.js')\nexports.c = d as number\n",
  "d.js": "#!/usr/bin/env node\nexports.d = 1\n",
  // Only a call loads it.
  "late.ts": `export const f = async (): Promise<number> => (await import("./b.ts")).b + 1\n`,
  "unused.ts": "export const u: number = 1\n",
  // `require` of a file that states no form: the one that writes `export` runs as an ES module, the other as a CommonJS module.
  "by-require.ts": `import { createRequire } from "node:module"\nconst { q } = createRequire(import.meta.url)("./asks.cts")\nexport const f = (): number => q + createRequire(import.meta.url)("./late-es.ts").y - 2\n`,
  // The same, where an ES module imports the file that asks.
  "by-import.ts": `import { q } from "./asks-one.cts"\nexport const f = (): number => q + 1\n`,
  "asks-one.cts": "exports.q = require('./es.ts').x\n",
  "asks.cts": "exports.q = require('./es.ts').x + require('./es-js.js').z + require('./typed-cjs.ts').v + require('./d.js').d - 2\nrequire('./own-require.js')\nrequire('./es/plain.js')\nrequire('./es/plain.ts')\ntry { require('./typed/no-es.js') } catch {}\n",
  "es.ts": "export const x: number = 1\n",
  "es-js.js": "#!/usr/bin/env node\nexport const z = 1\n",
  // A CommonJS module cannot declare the name again.
  "own-require.js": "const require = 1\nvoid require\n",
  "es/package.json": `{ "type": "module" }`,
  "es/plain.js": "globalThis.plain = 1\n",
  "es/plain.ts": "globalThis.plain = 2\n",
  // Node does not load it: the package says CommonJS.
  "typed/no-es.js": "export const n = 1\n",
  "late-es.ts": "export const y: number = 2\n",
  "typed-cjs.ts": "const v: number = 1\nmodule.exports.v = v\n",
  "typed/package.json": `{ "type": "commonjs" }`,
  "typed/t.ts": "const f = (): number => 2\nmodule.exports = { f }\n",
}
const ORACLE = `import { createInterface } from "node:readline"
for await (const line of createInterface({ input: process.stdin })) {
  const { fn } = JSON.parse(line)
  console.log(fn.endsWith("#f") ? '{"ok":{"int":"2"}}' : JSON.stringify({ error: "unknown function " + fn }))
}
`

let dir: string
beforeAll(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-module-form-")))
  for (const folder of ["typed", "es"]) mkdirSync(join(dir, folder))
  for (const [name, text] of Object.entries({ ...FILES, "oracle.mjs": ORACLE })) writeFileSync(join(dir, name), text)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const all = (): ReadonlyMap<string, string> => new Map(Object.keys(FILES).filter((name) => !name.endsWith(".json")).map((name) => [join(dir, name), name]))
const optionsOf = (modules: readonly string[], more: Partial<DrtFunction> = {}): Omit<DrtOptions, "codec" | "notEs"> => ({
  functions: modules.map((module): DrtFunction => ({ key: `v:${module}#f`, module, name: "f", kind: "function", exported: true, params: [], result: { k: "num" }, throws: null, refused: null, modulePath: join(dir, module), mutatesParams: [], mutatesCaptures: false, async: false, ...more })),
  oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 2, timeoutMs: 20_000, profile: "test",
})
const drt = (modules: readonly string[], notEs: ReadonlyMap<string, string> | undefined, more: Partial<DrtFunction> = {}): Promise<DrtReport> =>
  runDrt({ ...optionsOf(modules, more), codec: valueCodec(typeTable([])), ...(notEs === undefined ? {} : { notEs }) })

describe("the files that Node runs as ES modules though TypeScript does not (T-P6-626)", { timeout: 60_000 }, () => {
  it("each one that the run loads is named, and no other one", async () => {
    const report = await drt(["a.ts"], all())
    expect(report.verdict).toBe("pass")
    expect(report.ranAsEs).toEqual(["a.ts", "b.ts"])
    expect(report.blindSpots).toEqual([...BLIND_SPOTS, otherFormBlindSpot(["a.ts", "b.ts"])])
    expect(report.blindSpots.at(-1)).toContain("this run has loaded them as such: a.ts, b.ts.")
  })
  it("one that `require` runs as an ES module is named, and one that it runs as a CommonJS module is not", async () => {
    const report = await drt(["by-require.ts"], all())
    expect(report.verdict).toBe("pass")
    expect(report.ranAsEs).toEqual(["by-require.ts", "es-js.js", "es.ts", "es/plain.js", "es/plain.ts", "late-es.ts", "own-require.js"])
    expect(report).not.toHaveProperty("mayHaveRunAsEs")
  })
  it("one that is asked for in a file that an ES module imports is named, and Node 22 does not start such a program", async () => {
    const report = await drt(["by-import.ts"], all())
    // Node 22 fails in its own loader: `require` of an ES module in a CommonJS file of TypeScript, when `import` loaded that file.
    if (IS_NODE_22) expect([report.verdict, report.divergences]).toEqual(["fail", []])
    else expect([report.verdict, report.ranAsEs]).toEqual(["pass", ["by-import.ts", "es.ts"]])
  })
  it("on a Node that does not say the form, each file that the caller names may have run as an ES module", async () => {
    // A file that `--require` loads does not reach the worker of a run (T-P6-867), so the worker's own first line takes the function away.
    writeFileSync(join(dir, "no-hooks.cjs"), `const threads = require("node:worker_threads")
threads.Worker = class extends threads.Worker { constructor(source, options) { super('delete require("node:module").registerHooks\\n' + source, options) } }
require("node:module").syncBuiltinESMExports()
`)
    const at = (path: string): string => JSON.stringify(new URL(path, import.meta.url).href)
    writeFileSync(join(dir, "ask.mjs"), `import { runDrt } from ${at("../src/run.ts")}
import { typeTable, valueCodec } from ${at("../../tsir/src/index.ts")}
const { verdict, ranAsEs, mayHaveRunAsEs, blindSpots } = await runDrt({ ...${JSON.stringify(optionsOf(["a.ts"]))}, codec: valueCodec(typeTable([])), notEs: new Map(${JSON.stringify([[join(dir, "a.ts"), "a.ts"], [join(dir, "c.cts"), "c.cts"]])}) })
console.log(JSON.stringify([verdict, ranAsEs ?? null, mayHaveRunAsEs, blindSpots.at(-1)]))
`)
    const { code, stdout, stderr } = runCommand(execPath, ["--no-warnings", "--require", join(dir, "no-hooks.cjs"), join(dir, "ask.mjs")])
    expect(code, stderr).toBe(0)
    expect(JSON.parse(stdout)).toEqual(["pass", null, ["a.ts", "c.cts"], otherFormBlindSpot(["a.ts", "c.cts"], true)])
  })
  it("the report says of such a file that the run may have loaded it so, and not where another shard knows it", async () => {
    const { ranAsEs: _, ...part } = await drt(["a.ts"], all())
    const unsure = { ...part, mayHaveRunAsEs: ["b.ts", "lone.ts"] }
    const merged = mergeReports([unsure, await drt(["lone.ts"], all())])
    expect([merged.ranAsEs, merged.mayHaveRunAsEs]).toEqual([["lone.ts"], ["b.ts"]])
    expect(merged.blindSpots).toEqual([...BLIND_SPOTS, otherFormBlindSpot(["lone.ts"]), otherFormBlindSpot(["b.ts"], true)])
    expect(merged.blindSpots.at(-1)).toContain("this run may have loaded them as such: b.ts.")
  })
  it.each([["one worker for the module", false], ["one worker for each call", true]])("one that only a call loads is named, %s", async (_, mutatesCaptures) => {
    expect((await drt(["late.ts"], all(), { async: true, mutatesCaptures })).ranAsEs).toEqual(["b.ts", "late.ts"])
  })
  it("a file that the caller does not name is an ES module for TypeScript too", async () => {
    expect((await drt(["a.ts"], new Map([[join(dir, "b.ts"), "b.ts"]]))).ranAsEs).toEqual(["b.ts"])
  })
  it("a file that Node runs as CommonJS adds nothing, and neither does a project without such files", async () => {
    for (const report of [await drt(["typed/t.ts"], all()), await drt(["a.ts"], undefined), await drt(["a.ts"], new Map())]) {
      expect(report.verdict).toBe("pass")
      expect(report).not.toHaveProperty("ranAsEs")
      expect(report.blindSpots).toEqual(BLIND_SPOTS)
    }
  })
  it("the reports of several shards name each file once", async () => {
    const parts = [await drt(["a.ts"], all()), await drt(["lone.ts"], all()), await drt(["typed/t.ts"], all())]
    const merged = mergeReports(parts)
    expect(merged.ranAsEs).toEqual(["a.ts", "b.ts", "lone.ts"])
    expect(merged.blindSpots).toEqual([...BLIND_SPOTS, otherFormBlindSpot(["a.ts", "b.ts", "lone.ts"])])
    expect(mergeReports([parts[2]!])).not.toHaveProperty("ranAsEs")
    expect(merged).toEqual(await drt(["a.ts", "lone.ts", "typed/t.ts"], all()))
  })
  it("one shard alone that ran the sources is enough for the report to say why (T-P6-627)", async () => {
    const [one, two] = [await drt(["a.ts"], all()), await drt(["lone.ts"], all())]
    const said = (why: string, ...files: string[]) => ({ why, files })
    expect(mergeReports([one, { ...two, sourcesRan: said("w", "b.ts") }]).sourcesRan).toEqual(said("w", "b.ts"))
    expect(mergeReports([{ ...one, sourcesRan: said("w", "b.ts") }, { ...two, sourcesRan: said("v", "a.ts", "b.ts") }]).sourcesRan).toEqual(said("v; w", "a.ts", "b.ts"))
    expect(mergeReports([one, two])).not.toHaveProperty("sourcesRan")
  })
  it("Node names a file by its real path, whatever path leads to it", async () => {
    symlinkSync(dir, `${dir}-link`)
    const runner = openTsRunner(join(`${dir}-link`, "a.ts"), { timeoutMs: 20_000, isolation: "per-module", watched: [join(dir, "a.ts")] })
    try {
      expect((await runner.run([{ exportName: "f", kind: "function", async: false, args: [] }])).map(({ k }) => k)).toEqual(["returned"])
      expect(runner.ranAsEs()).toEqual([join(dir, "a.ts")])
    } finally {
      runner.close()
      rmSync(`${dir}-link`)
    }
  })
})
