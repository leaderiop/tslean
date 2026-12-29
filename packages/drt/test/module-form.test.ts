import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import { BLIND_SPOTS, mergeReports, otherFormBlindSpot, runDrt, type DrtFunction, type DrtReport } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"

/* T-P6-626: TypeScript takes a file for a CommonJS module and Node runs it as an ES module. Nobody can write the exports of that one, so the comparison
 * cannot refute an entry that says nobody writes them, and the report names the file. */

const execPath = (process as unknown as { execPath: string }).execPath
const FILES = {
  "package.json": "{}",
  // Node reads `export` in them and takes them for ES modules.
  "a.ts": `import { b } from "./b.ts"\nimport { c } from "./c.cts"\nexport const f = (): number => b + c\n`,
  "b.ts": "export const b: number = 1\n",
  "lone.ts": `import { c } from "./c.cts"\nexport const f = (): number => c + 1\n`,
  // CommonJS modules for Node too.
  "c.cts": "const { d } = require('./d.js')\nexports.c = d as number\n",
  "d.js": "exports.d = 1\n",
  // Only a call loads it.
  "late.ts": `export const f = async (): Promise<number> => (await import("./b.ts")).b + 1\n`,
  "unused.ts": "export const u: number = 1\n",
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
  mkdirSync(join(dir, "typed"))
  for (const [name, text] of Object.entries({ ...FILES, "oracle.mjs": ORACLE })) writeFileSync(join(dir, name), text)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const all = (): ReadonlyMap<string, string> => new Map(Object.keys(FILES).filter((name) => !name.endsWith(".json")).map((name) => [join(dir, name), name]))
const drt = (modules: readonly string[], notEs: ReadonlyMap<string, string> | undefined, more: Partial<DrtFunction> = {}): Promise<DrtReport> =>
  runDrt({
    functions: modules.map((module): DrtFunction => ({ key: `v:${module}#f`, module, name: "f", kind: "function", exported: true, params: [], result: { k: "num" }, throws: null, refused: null, modulePath: join(dir, module), mutatesParams: [], mutatesCaptures: false, async: false, ...more })),
    codec: valueCodec(typeTable([])), oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 2, timeoutMs: 20_000, profile: "test",
    ...(notEs === undefined ? {} : { notEs }),
  })

describe("the files that Node runs as ES modules though TypeScript does not (T-P6-626)", { timeout: 60_000 }, () => {
  it("each one that the run loads is named, and no other one", async () => {
    const report = await drt(["a.ts"], all())
    expect(report.verdict).toBe("pass")
    expect(report.ranAsEs).toEqual(["a.ts", "b.ts"])
    expect(report.blindSpots).toEqual([...BLIND_SPOTS, otherFormBlindSpot(["a.ts", "b.ts"])])
    expect(report.blindSpots.at(-1)).toContain("this run has loaded them as such: a.ts, b.ts.")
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
