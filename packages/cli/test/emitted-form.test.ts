import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { openTsRunner } from "@ts-lean/drt"
import { withSchemaDomains } from "../src/pipeline/drt-corpus.ts"
import { emittedForm, type EmittedForm } from "../src/pipeline/emitted-form.ts"

/* T-P6-627: a file that TypeScript compiles to CommonJS runs as what the compiler writes for it, with the options of the project, and not as the ES module
 * that Node makes of it. The answers of both forms are the forms' own: each row runs the source and the output in Node. */

const REPOSITORY = resolve(import.meta.dirname, "../../..")
const scratch: string[] = []
afterAll(() => { for (const dir of scratch) rmSync(dir, { recursive: true, force: true }) })
const folder = (name: string): string => {
  const dir = mkdtempSync(join(tmpdir(), name))
  scratch.push(dir)
  return dir
}
type Files = Readonly<Record<string, string>>
function projectOf(files: Files, options: object = { module: "commonjs", moduleResolution: "bundler" }): string {
  const dir = folder("tsl-form-")
  const config = { compilerOptions: { strict: true, noEmit: true, target: "es2024", allowImportingTsExtensions: true, types: [], ...options }, include: ["**/*"] }
  for (const [name, text] of Object.entries({ "package.json": "{}\n", "tsconfig.json": JSON.stringify(config), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const formOf = (sources: string, notEs: readonly string[]): Promise<EmittedForm> => emittedForm({ tsconfig: join(sources, "tsconfig.json"), sources, notEs, work: folder("tsl-form-work-"), repository: REPOSITORY })
/** What the call of `f` in the file gives: its value, or why it could not be asked. */
async function answer(file: string, exportName = "f"): Promise<unknown> {
  const runner = openTsRunner(file, { timeoutMs: 5000, isolation: "per-call", settleMs: 5 })
  try {
    const [o] = await runner.run([{ exportName, kind: "function", async: false, args: [] }])
    return o!.k === "returned" ? o!.value : o!.k === "runner" ? o!.cause : o!.k
  } finally {
    runner.close()
  }
}

/** Every difference that the handoff lists and that a value shows: the files, the answer of the source as an ES module, and that of the output. */
const DIFFERENT: Readonly<Record<string, readonly [files: Files, es: unknown, commonJs: unknown]>> = {
  "`this` at the top of a file": [{ "a.ts": "const top: unknown = this as unknown\nexport const f = (): number => (top === undefined ? 1 : 2)\n" }, 1, 2],
  "the lines between two imports": [{
    "log.ts": "export const log: number[] = []\n",
    "b.ts": 'import { log } from "./log.ts"\nlog.push(2)\nexport const b = 0\n',
    "a.ts": 'import { log } from "./log.ts"\nlog.push(1)\nimport { b } from "./b.ts"\nconst first = log[0]! + b\nexport const f = (): number => first\n',
  }, 2, 1],
  "a constant of a cycle that is read too early": [{
    "b.ts": 'import { one } from "./a.ts"\nexport const early: number = (() => { try { return one === undefined ? 5 : 6 } catch { return 8 } })()\n',
    "a.ts": 'import { early } from "./b.ts"\nexport const one: number = 1\nexport const f = (): number => early\n',
  }, 8, 5],
  "the order of the names of a module": [{ "b.ts": "export const z: number = 1\nexport const a: number = 2\n", "a.ts": 'import * as b from "./b.ts"\nexport const f = (): string => Object.keys(b).join()\n' }, "a,z", "z,a"],
  "an export that code writes": [{ "a.ts": "declare const exports: { n: number }\nexport const n: number = 1\nexport const f = (): number => { try { exports.n = 3 } catch { return 9 } return n }\n" }, 1, 3],
  "an import without an ending": [{ "b.ts": "export const n: number = 1\n", "a.ts": 'import { n } from "./b"\nexport const f = (): number => n\n' }, "load", 1],
  "an enum": [{ "a.ts": "enum E { A = 1, B }\nexport const f = (): number => E.B\n" }, "load", 2],
}

describe("the program that the user runs, where TypeScript writes CommonJS for it", { timeout: 60_000 }, () => {
  it.each(Object.entries(DIFFERENT))("%s", async (_, [files, es, commonJs]) => {
    const dir = projectOf(files)
    const form = await formOf(dir, Object.keys(files))
    expect(form.unavailable).toBeUndefined()
    expect([await answer(join(dir, "a.ts")), await answer(form.fileOf(join(dir, "a.ts")))]).toEqual([es, commonJs])
  })

  it("a default export, a member of a class, and an export that a later call has written are read from the object of the exports", async () => {
    const dir = projectOf({ "a.ts": "declare const exports: { late: () => number }\nexport default function g(): number { return 4 }\nexport class C { static s(): number { return 5 } }\nexport const late = (): number => 1\nexport const f = (): number => { exports.late = () => 7; return 0 }\n" })
    const file = (await formOf(dir, ["a.ts"])).fileOf(join(dir, "a.ts"))
    expect([await answer(file, "default"), await answer(file, "C.s")]).toEqual([4, 5])
    const runner = openTsRunner(file, { timeoutMs: 5000, isolation: "per-module", settleMs: 5 })
    try {
      const outcomes = await runner.run(["late", "f", "late"].map((exportName) => ({ exportName, kind: "function" as const, async: false, args: [] })))
      expect(outcomes.map((o) => (o.k === "returned" ? o.value : o.k))).toEqual([1, 0, 7])
    } finally {
      runner.close()
    }
  })

  it("an object of a class that is the default export is made by the constructor in the object of the exports", async () => {
    const dir = projectOf({ "a.ts": "export default class C { readonly n: number; constructor(n: number) { this.n = n } }\nexport const read = (c: C): number => c.n\n" })
    const file = (await formOf(dir, ["a.ts"])).fileOf(join(dir, "a.ts"))
    const runner = openTsRunner(file, { timeoutMs: 5000, isolation: "per-call", settleMs: 5 })
    try {
      const call = { moduleUrl: pathToFileURL(file).href, exportName: "default.constructor", args: [6] }
      const [o] = await runner.run([{ exportName: "read", kind: "function", async: false, args: [{ n: 6 }], objects: [{ path: [0], call }] }])
      expect(o).toMatchObject({ k: "returned", value: 6 })
    } finally {
      runner.close()
    }
  })

  it("finds the packages of the project, in its own folder and above it", async () => {
    const files = { "node_modules/near/package.json": '{ "name": "near", "main": "i.js", "types": "i.d.ts" }', "node_modules/near/i.js": "exports.n = 6\n", "node_modules/near/i.d.ts": "export declare const n: number\n", "app/tsconfig.json": "", "app/a.ts": 'import { n } from "near"\nexport const f = (): number => n\n' }
    const dir = projectOf(files)
    writeFileSync(join(dir, "app/tsconfig.json"), readFileSync(join(dir, "tsconfig.json"), "utf8"))
    const form = await formOf(join(dir, "app"), ["a.ts"])
    expect(await answer(form.fileOf(join(dir, "app/a.ts")))).toBe(6)
  })

  it("under `module: commonjs` a package of `type: module` gives no ES module out of the output", async () => {
    const dir = projectOf({ "package.json": '{ "type": "module" }', "a.ts": "const top: unknown = this as unknown\nexport const f = (): number => (top === undefined ? 1 : 2)\n" })
    expect(await answer((await formOf(dir, ["a.ts"])).fileOf(join(dir, "a.ts")))).toBe(2)
  })

  it("a project of both forms: each folder keeps its own", async () => {
    const top = "const top: unknown = this as unknown\nexport const f = (): number => (top === undefined ? 1 : 2)\n"
    const dir = projectOf({ "es/package.json": '{ "type": "module" }', "es/a.ts": top.replace("this as unknown", "(globalThis as { none?: number }).none"), "cjs/package.json": "{}", "cjs/a.ts": top, "m.mts": "export const f = (): number => 3\n" }, { module: "nodenext", moduleResolution: "nodenext" })
    const form = await formOf(dir, ["cjs/a.ts"])
    expect(form.unavailable).toBeUndefined()
    expect([await answer(form.fileOf(join(dir, "es/a.ts"))), await answer(form.fileOf(join(dir, "cjs/a.ts"))), await answer(form.fileOf(join(dir, "m.mts")))]).toEqual([1, 2, 3])
  })

  it("a project of ES modules is not compiled", async () => {
    const form = await emittedForm({ tsconfig: "/nowhere/tsconfig.json", sources: "/nowhere", notEs: [], work: "/nowhere/work", repository: "/nowhere" })
    expect([form.unavailable, form.fileOf("/nowhere/a.ts")]).toEqual([undefined, "/nowhere/a.ts"])
  })

  it("the compiler of the project is asked, and one that writes nothing is said, and the sources run", async () => {
    const dir = projectOf({ "a.ts": "export const f = (): number => 1\n" })
    mkdirSync(join(dir, "node_modules/.bin"), { recursive: true })
    const tsc = join(dir, "node_modules/.bin/tsc")
    writeFileSync(tsc, '#!/bin/sh\n[ "$1" = --version ] && echo "Version 5.4.2" && exit 0\necho "a.ts(1,1): error TS0: no output"\nexit 2\n')
    chmodSync(tsc, 0o755)
    const form = await formOf(dir, ["a.ts"])
    expect(form.unavailable).toBe("the project was not compiled to CommonJS: a.ts has no output: a.ts(1,1): error TS0: no output")
    expect(form.fileOf(join(dir, "a.ts"))).toBe(join(dir, "a.ts"))
  })

  it("a file outside the folder of the sources has no output, which is said", async () => {
    const dir = projectOf({ "app/a.ts": 'import { n } from "../n.ts"\nexport const f = (): number => n\n', "n.ts": "export const n: number = 1\n" })
    writeFileSync(join(dir, "app/tsconfig.json"), readFileSync(join(dir, "tsconfig.json"), "utf8"))
    const form = await formOf(join(dir, "app"), ["../n.ts", "a.ts"])
    expect(form.unavailable).toMatch(/^the project was not compiled to CommonJS: \.\.\/n\.ts has no output/)
  })

  it("a schema that inputs are drawn from is loaded out of the output too", async () => {
    const dir = projectOf({ "n.ts": 'import { Schema } from "effect"\nexport const N = Schema.Number\n', "a.ts": 'import { N } from "./n"\nexport const Same = N\n' })
    symlinkSync(join(REPOSITORY, "packages/drt/node_modules"), join(dir, "node_modules"))
    const domains = [{ decl: "v:a.ts#f", param: 0, schema: { module: "a.ts", name: "Same", exported: true } }] as unknown as Parameters<typeof withSchemaDomains>[1]
    const own = [{ key: "v:a.ts#f" }] as unknown as Parameters<typeof withSchemaDomains>[0]
    const { fileOf } = await formOf(dir, ["a.ts", "n.ts"])
    // vitest would load the source, which Node does not: without it only the output is left.
    rmSync(join(dir, "a.ts"))
    const [f] = await withSchemaDomains(own, domains, dir, fileOf)
    expect(f!.schemaDomains?.[0]).toMatchObject({ param: 0, schemaId: "a.ts#Same", schema: expect.anything() })
  })
})
