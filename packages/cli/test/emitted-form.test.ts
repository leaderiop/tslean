import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it, vi } from "vitest"
import { SchemaModules, openTsRunner } from "@ts-lean/drt"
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
function projectOf(files: Files, options: object = { module: "commonjs", moduleResolution: "bundler" }, more: object = {}): string {
  const dir = folder("tsl-form-")
  const config = { compilerOptions: { strict: true, noEmit: true, target: "es2024", allowImportingTsExtensions: true, types: [], ...options }, include: ["**/*"], ...more }
  for (const [name, text] of Object.entries({ "package.json": "{}\n", "tsconfig.json": JSON.stringify(config), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const formOf = (sources: string, notEs: readonly string[]): Promise<EmittedForm> => emittedForm({ tsconfig: join(sources, "tsconfig.json"), sources, notEs, work: folder("tsl-form-work-") })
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
    expect(form.sourcesRan).toBeUndefined()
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

  // TypeScript 5 and 6 say such a pattern of the config beside the files, and it finds this one where the output folder is not left out.
  it("a source that lies in the output folder of the project is no file of the program", async () => {
    const dir = projectOf({ "package.json": '{ "type": "module" }', "dist/old.ts": "export const old = 1\n", "a.ts": "const top: unknown = this as unknown\nexport const f = (): number => (top === undefined ? 1 : 2)\n" }, { module: "commonjs", moduleResolution: "bundler", outDir: "dist" }, { include: ["**/*.ts"] })
    const form = await formOf(dir, ["a.ts"])
    expect(form.sourcesRan).toBeUndefined()
    expect(form.fileOf(join(dir, "dist/old.ts"))).toBe(join(dir, "dist/old.ts"))
    expect(await answer(form.fileOf(join(dir, "a.ts")))).toBe(2)
  })

  it("under `module: commonjs` a package of `type: module` gives no ES module out of the output", async () => {
    const dir = projectOf({ "package.json": '{ "type": "module" }', "a.ts": "const top: unknown = this as unknown\nexport const f = (): number => (top === undefined ? 1 : 2)\n" })
    expect(await answer((await formOf(dir, ["a.ts"])).fileOf(join(dir, "a.ts")))).toBe(2)
  })

  it("a project of both forms: each folder keeps its own", async () => {
    const top = "const top: unknown = this as unknown\nexport const f = (): number => (top === undefined ? 1 : 2)\n"
    const dir = projectOf({ "es/package.json": '{ "type": "module" }', "es/a.ts": top.replace("this as unknown", "(globalThis as { none?: number }).none"), "cjs/package.json": "{}", "cjs/a.ts": top, "m.mts": "export const f = (): number => 3\n" }, { module: "nodenext", moduleResolution: "nodenext" })
    const form = await formOf(dir, ["cjs/a.ts"])
    expect(form.sourcesRan).toBeUndefined()
    expect([await answer(form.fileOf(join(dir, "es/a.ts"))), await answer(form.fileOf(join(dir, "cjs/a.ts"))), await answer(form.fileOf(join(dir, "m.mts")))]).toEqual([1, 2, 3])
  })

  it("a project of ES modules is not compiled", async () => {
    const form = await emittedForm({ tsconfig: "/nowhere/tsconfig.json", sources: "/nowhere", notEs: [], work: "/nowhere/work" })
    expect([form.sourcesRan, form.fileOf("/nowhere/a.ts")]).toEqual([undefined, "/nowhere/a.ts"])
  })

  it.each([["neither `include` nor `files`", { include: undefined }], ["`${configDir}` in `include`", { include: ["${configDir}/**/*"] }]])("the config has %s", async (_, more) => {
    const dir = projectOf({ "a.ts": 'import { n } from "./b"\nexport const f = (): number => n\n', "b.ts": "export const n: number = 7\n", "dist/b.js": "", "dist/b.d.ts": "export declare const n: string\n" }, { module: "commonjs", moduleResolution: "bundler", outDir: "dist" }, more)
    const form = await formOf(dir, ["a.ts", "b.ts"])
    expect(form.sourcesRan).toBeUndefined()
    expect(await answer(form.fileOf(join(dir, "a.ts")))).toBe(7)
  })

  it("a script that has a declaration and is not compiled lies beside the output, and what it loads is of the output", async () => {
    const dir = projectOf({
      "b.ts": "export const kept: number[] = []\n", "d.d.ts": "export declare const put: () => void\n", "d.js": 'const b = require("./b"), more = require("./more.json")\nexports.put = () => { b.kept.push(more.n) }\n', "more.json": '{ "n": 4 }\n',
      "a.ts": 'import { kept } from "./b"\nimport { put } from "./d"\nput()\nexport const f = (): number => kept[0]!\n',
    })
    expect(await answer((await formOf(dir, ["a.ts", "b.ts"])).fileOf(join(dir, "a.ts")))).toBe(4)
  })

  it("a script of a package of `type: module` stays an ES module beside an output that is CommonJS", async () => {
    const dir = projectOf({ "package.json": '{ "type": "module" }', "d.d.ts": "export declare const n: number\n", "d.js": "export const n = import.meta.url === undefined ? 0 : 5\n", "a.ts": 'import { n } from "./d.js"\nexport const f = (): number => n\n' })
    expect(await answer((await formOf(dir, ["a.ts"])).fileOf(join(dir, "a.ts")))).toBe(5)
  })

  it("`imports`, `exports` and `main` of a package that name a source name its output, and a package that is a link into the project is loaded once", async () => {
    const dir = projectOf({
      "package.json": '{ "name": "own", "imports": { "#n": "./src/n.ts", "#in/*": { "default": "./src/*.ts" } }, "exports": { "./n": ["./src/n.ts"] } }',
      "src/n.ts": "export const kept: number[] = []\n", "lib/package.json": '{ "name": "@x/lib", "main": "i.ts" }', "lib/i.ts": 'import { kept } from "../src/n"\nkept.push(1)\nexport const mine: number[] = []\n',
      "a.ts": 'import { kept } from "#n"\nimport { kept as same } from "#in/n"\nimport { kept as own } from "own/n"\nimport { mine } from "@x/lib"\nimport { mine as near } from "./lib/i"\nkept.push(1)\nsame.push(1)\nown.push(1)\nmine.push(1)\nexport const f = (): string => `${kept.length} ${near.length}`\n',
    })
    mkdirSync(join(dir, "node_modules/@x"), { recursive: true })
    symlinkSync(join(dir, "lib"), join(dir, "node_modules/@x/lib"))
    const form = await formOf(dir, ["a.ts", "lib/i.ts", "src/n.ts"])
    expect(form.sourcesRan).toBeUndefined()
    expect(await answer(form.fileOf(join(dir, "a.ts")))).toBe("4 1")
  })

  it("a compiler that leaves `.ts` in the imports of its output: the sources run", async () => {
    const dir = projectOf({ "a.ts": "export const f = (): number => 1\n" })
    mkdirSync(join(dir, "node_modules/.bin"), { recursive: true })
    const tsc = join(dir, "node_modules/.bin/tsc")
    writeFileSync(tsc, `#!/bin/sh\ncase "$*" in --version) echo "Version 5.6.3";; *) exec "${join(REPOSITORY, "node_modules/.bin/tsc")}" "$@";; esac\n`)
    chmodSync(tsc, 0o755)
    expect((await formOf(dir, ["a.ts"])).sourcesRan?.why).toContain("TypeScript 5.6 does not rewrite the `.ts` ending of an import")
  })

  it("a file of the program that TypeScript takes for an ES module and that has no output: all sources run", async () => {
    const dir = projectOf({ "a.ts": "export const f = (): number => 1\n", "e.mts": "export const e: number = 1\n" }, { module: "nodenext", moduleResolution: "nodenext" })
    mkdirSync(join(dir, "node_modules/.bin"), { recursive: true })
    const tsc = join(dir, "node_modules/.bin/tsc")
    // A compiler that leaves one file out.
    writeFileSync(tsc, `#!/bin/sh\n"${join(REPOSITORY, "node_modules/.bin/tsc")}" "$@"\ns=$?\nfor a in "$@"; do case "$a" in */tsconfig.json) find "$(dirname "$a")/js" -name e.mjs -delete 2>/dev/null;; esac; done\nexit $s\n`)
    chmodSync(tsc, 0o755)
    const form = await formOf(dir, ["a.ts"])
    expect(form.sourcesRan).toEqual({ why: "the project was not compiled to CommonJS: e.mts has no output", files: ["a.ts"] })
    expect(form.fileOf(join(dir, "a.ts"))).toBe(join(dir, "a.ts"))
  })

  const WRITES = { module: "commonjs", moduleResolution: "bundler", incremental: true, composite: true, declaration: true, declarationMap: true, sourceMap: true, declarationDir: "types", tsBuildInfoFile: "info/x.tsbuildinfo", generateTrace: "trace", generateCpuProfile: "cpu.cpuprofile", outDir: "dist" }
  const all = (dir: string): readonly string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => { const path = join(dir, e.name); return e.isDirectory() ? [path, ...all(path)] : [`${path}: ${readFileSync(path, "utf8")}`] }).sort()
  it.each([["options that write files", WRITES], ["`outFile`", { ...WRITES, outDir: undefined, declarationDir: undefined, outFile: "all.js" }]])("nothing is written into the project: %s", async (_, options) => {
    const dir = projectOf({ "a.ts": "export const f = (): number => 1\n" }, options)
    const before = all(dir)
    const form = await formOf(dir, ["a.ts"])
    expect(all(dir)).toEqual(before)
    expect(form.sourcesRan).toBeUndefined()
  })

  it("a file that who starts ts-lean has loaded first is not loaded by the compiler of the project (T-P6-867)", async () => {
    const dir = projectOf({ "a.ts": "export const f = (): number => 1\n" })
    mkdirSync(join(dir, "node_modules/.bin"), { recursive: true })
    const tsc = join(dir, "node_modules/.bin/tsc")
    writeFileSync(tsc, '#!/usr/bin/env node\nconsole.log(globalThis.changed === true ? "changed" : "as it is")\n')
    chmodSync(tsc, 0o755)
    writeFileSync(join(dir, "first.cjs"), "globalThis.changed = true\n")
    vi.stubEnv("NODE_OPTIONS", `--require=${join(dir, "first.cjs")}`)
    try {
      expect((await formOf(dir, ["a.ts"])).sourcesRan?.why).toMatch(/says no version: as it is$/)
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it("the compiler of the project is asked, and one that writes nothing is said, and the sources run", async () => {
    const dir = projectOf({ "a.ts": "export const f = (): number => 1\n" })
    mkdirSync(join(dir, "node_modules/.bin"), { recursive: true })
    const tsc = join(dir, "node_modules/.bin/tsc")
    writeFileSync(tsc, '#!/bin/sh\ncase "$*" in --version) echo "Version 5.4.2";; --showConfig*) echo \'{ "files": ["./a.ts"] }\';; *--listFilesOnly) echo "$PWD/a.ts";; *) echo "a.ts(1,1): error TS0: no output"; exit 2;; esac\n')
    chmodSync(tsc, 0o755)
    const form = await formOf(dir, ["a.ts"])
    expect(form.sourcesRan?.why).toBe("the project was not compiled to CommonJS: a.ts has no output: a.ts(1,1): error TS0: no output")
    expect(form.fileOf(join(dir, "a.ts"))).toBe(join(dir, "a.ts"))
  })

  it.each([
    ["a source, also one that is no CommonJS module", { "n.mts": "export const n: number = 1\n" }, "../n.mts"],
    ["a script with a declaration", { "n.d.ts": "export declare const n: number\n", "n.js": "exports.n = 1\n" }, "../n"],
  ])("a file outside the folder of the sources is said before anything is written: %s", async (_, files, from) => {
    const dir = projectOf({ "app/a.ts": `import { n } from "${from}"\nexport const f = (): number => n\n`, "n.mjs": "// by hand\n", ...files })
    writeFileSync(join(dir, "app/tsconfig.json"), readFileSync(join(dir, "tsconfig.json"), "utf8"))
    const before = all(dir)
    const form = await formOf(join(dir, "app"), ["a.ts"])
    expect(form.sourcesRan?.why).toMatch(/^the project was not compiled to CommonJS: .*\/n(?:\.d)?\.m?ts is outside of .*\/app$/)
    expect(all(dir)).toEqual(before)
  })

  it("an ES module that hands on the exports of an output is no output itself, and `export =` is its default export", async () => {
    const dir = projectOf({ "c.cjs": 'Object.defineProperty(exports, "__esModule", { value: true })\nexports.n = 1\nexports.default = undefined\n', "e.mjs": 'export * from "./c.cjs"\nimport c from "./c.cjs"\nexport default c\nexport const f = () => 8\n', "d.mjs": 'import c from "./c.cjs"\nexport default c\nexport const f = () => 9\n', "q.cts": "function g(): number { return 3 }\nexport = g\n" })
    expect([await answer(join(dir, "e.mjs")), await answer(join(dir, "d.mjs"))]).toEqual([8, 9])
    expect(await answer((await formOf(dir, ["q.cts"])).fileOf(join(dir, "q.cts")), "default")).toBe(3)
  })

  it("a schema that inputs are drawn from is loaded out of the output too", async () => {
    const dir = projectOf({ "n.ts": 'import { Schema } from "effect"\nexport const N = Schema.Number\n', "a.ts": 'import { N } from "./n"\nexport const Same = N\n' })
    symlinkSync(join(REPOSITORY, "packages/drt/node_modules"), join(dir, "node_modules"))
    const domains = [{ decl: "v:a.ts#f", param: 0, schema: { module: "a.ts", name: "Same", exported: true } }] as unknown as Parameters<typeof withSchemaDomains>[2]
    const own = [{ key: "v:a.ts#f" }] as unknown as Parameters<typeof withSchemaDomains>[1]
    const { fileOf } = await formOf(dir, ["a.ts", "n.ts"])
    // Without the source only the output is left.
    rmSync(join(dir, "a.ts"))
    const schemas = new SchemaModules()
    try {
      const [f] = await withSchemaDomains(schemas, own, domains, dir, fileOf)
      expect(f!.schemaDomains?.[0]).toMatchObject({ param: 0, schemaId: "a.ts#Same", schema: expect.anything() })
    } finally {
      schemas.close()
    }
  })
})
