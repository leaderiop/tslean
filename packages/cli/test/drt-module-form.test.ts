import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { decodeGoldens } from "@ts-lean/tsir"
import { runDrtCommand } from "../src/commands/drt.ts"
import { tsirGoldenFiles } from "../src/corpus.ts"
import { extractTypeValid } from "../src/pipeline/extract.ts"

/* T-P6-626, from the project to the report of `ts-lean drt`: the front end says which files are no ES modules for TypeScript, the manifest of the TSIR has them,
 * and the report names those that Node ran as ES modules. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})
const SOURCES = {
  "apps/a.ts": `import { b } from "./b.ts"\nexport const f = (): number => b + 1\n`,
  "apps/b.ts": "export const b: number = 1\n",
  "apps/c.ts": "export const g = (): number => 2\n",
  "apps/e.mts": "export const h = (): number => 2\n",
}
const ORACLE = `#!${(process as unknown as { execPath: string }).execPath}
import { createInterface } from "node:readline"
for await (const line of createInterface({ input: process.stdin })) {
  const { fn } = JSON.parse(line)
  console.log(fn.startsWith("v:apps/") ? JSON.stringify({ ok: { int: fn.endsWith("#b") ? "1" : "2" } }) : JSON.stringify({ error: "unknown function " + fn }))
}
`
/** The compiler of a project, and one that writes nothing: then Node runs the sources, as before T-P6-627. */
const NO_OUTPUT = "node_modules/.bin/tsc"
const WRITES_NOTHING = { [NO_OUTPUT]: "#!/bin/sh\necho 'Version 5.4.2'\n" }
/** A root as `ts-lean drt` reads it, with the TSIR of its sources. */
async function rootOf(manifest: string, more: Readonly<Record<string, string>> = {}): Promise<{ readonly root: string; readonly notEs: readonly string[] | undefined }> {
  const root = mkdtempSync(join(tmpdir(), "tsl-drt-form-"))
  scratch.push(root)
  const write = (name: string, text: string): void => {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  const options = { strict: true, noEmit: true, target: "es2024", module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true, types: [] }
  for (const [name, text] of Object.entries({ "package.json": manifest, "tsconfig.json": JSON.stringify({ compilerOptions: options, include: ["apps/**/*"] }), ...SOURCES, ...more })) write(`fixtures/${name}`, text)
  if (more[NO_OUTPUT] !== undefined) chmodSync(join(root, "fixtures", NO_OUTPUT), 0o755)
  write("oracle", ORACLE)
  chmodSync(join(root, "oracle"), 0o755)
  const sources = join(root, "fixtures")
  const { files, manifest: golden } = tsirGoldenFiles(await extractTypeValid(join(sources, "tsconfig.json"), sources), { prefix: "apps/", source: "fixtures/tsconfig.json", scope: "fixtures/apps" })
  for (const [name, text] of Object.entries(files)) write(`fixtures/golden/tsir/${name}`, text)
  expect(decodeGoldens({ list: () => Object.keys(files), read: (name) => files[name]! }).manifest.notEs).toEqual(golden.notEs)
  return { root, notEs: golden.notEs }
}
async function reportOf(root: string, more: readonly string[]): Promise<{ readonly verdict: string; readonly ranAsEs?: readonly string[]; readonly sourcesRan?: unknown; readonly blindSpots: readonly string[] }> {
  const said = [vi.spyOn(console, "log").mockImplementation(() => {}), vi.spyOn(console, "error").mockImplementation(() => {})]
  try {
    expect(await runDrtCommand(["--root", root, "--oracle", join(root, "oracle"), "--cases", "2", "--out", "out", ...more]), said.map((spy) => spy.mock.calls.join("\n")).join("\n")).toBe(0)
  } finally {
    for (const spy of said) spy.mockRestore()
  }
  return JSON.parse(readFileSync(join(root, "out/pr.json"), "utf8"))
}

describe("ts-lean drt names the files that Node ran in another module form (T-P6-626)", { timeout: 120_000 }, () => {
  it.each([["in one process", []], ["in two processes", ["--jobs", "2"]]])("a CommonJS project runs as the output of its compiler, and no file is named, %s (T-P6-627)", async (_, more) => {
    const { root, notEs } = await rootOf("{}")
    expect(notEs).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
    const report = await reportOf(root, more)
    expect(report).not.toHaveProperty("ranAsEs")
    expect(report).not.toHaveProperty("sourcesRan")
    expect(report.blindSpots.join("\n")).not.toContain("the module form")
  })
  it.each([["in one process", []], ["in two processes", ["--jobs", "2"]]])("a CommonJS project without an output, %s", async (_, more) => {
    const { root, notEs } = await rootOf("{}", WRITES_NOTHING)
    expect(notEs).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
    const report = await reportOf(root, more)
    expect(report.ranAsEs).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
    expect(report.sourcesRan).toEqual({ why: expect.stringMatching(/^the project was not compiled to CommonJS: .*tsc does not say the files of/), files: ["apps/a.ts", "apps/b.ts", "apps/c.ts"] })
    expect(report.blindSpots.at(-1)).toContain("apps/a.ts, apps/b.ts, apps/c.ts")
    const one = await reportOf(root, [...more, "--only", "v:apps/a.ts#f"])
    expect(one.ranAsEs).toEqual(["apps/a.ts", "apps/b.ts"])
  })
  it("an ES project: neither the manifest nor the report says anything", async () => {
    const { root, notEs } = await rootOf(`{ "type": "module" }`)
    expect(notEs).toBeUndefined()
    expect(readFileSync(join(root, "fixtures/golden/tsir/manifest.json"), "utf8")).not.toContain("notEs")
    expect(await reportOf(root, [])).not.toHaveProperty("ranAsEs")
  })
  it("a root that is reached by a link: Node names the files by their real paths", async () => {
    const { root } = await rootOf("{}", WRITES_NOTHING)
    const link = `${root}-link`
    scratch.push(link)
    symlinkSync(root, link)
    expect((await reportOf(link, [])).ranAsEs).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
  })
  it("a package.json that nobody can read: a file can be either, and it is listed", async () => {
    expect((await rootOf("{")).notEs).toEqual(["apps/a.ts", "apps/b.ts", "apps/c.ts"])
  })
  it("a manifest whose list holds anything but names is refused", async () => {
    const { root } = await rootOf(`{ "type": "module" }`)
    const text = readFileSync(join(root, "fixtures/golden/tsir/manifest.json"), "utf8").replace(/\}\s*$/, `, "notEs": [1] }`)
    expect(() => decodeGoldens({ list: () => ["manifest.json"], read: () => text })).toThrow(/notEs\[0\]/)
  })
})
