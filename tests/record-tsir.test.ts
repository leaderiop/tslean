import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { TEMP_ROOTS, emptyPlace, record } from "../scripts/record-tsir.mjs"
import { REPO, asked, decodeRecording, packRecording, programRequest, recordingFile, recordingName } from "../packages/translate/test/support/recorded-program.ts"
import { CONFIG, LIST, TEST, copy, dirs, problems, scratch, useScratch } from "./support/recorded-tsir-copy.ts"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-363 (D-33): what `scripts/record-tsir.mjs` records of a program, and what it refuses to record. */
useScratch()

describe("what is recorded", { timeout: 120_000 }, () => {
  const program = (files: Readonly<Record<string, string>>) => {
    const root = scratch()
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), content)
    }
    return (options = {}) => programRequest("tsconfig.json", { root, ...options })
  }
  const CONFIG_TEXT = `{ "compilerOptions": { "strict": true, "target": "es2022", "module": "nodenext", "moduleResolution": "nodenext", "noEmit": true, "types": [] }, "files": ["input.ts"] }`
  const recorded = async (request: ReturnType<typeof programRequest>) => decodeRecording(await record(request)).recording

  it("a program of its own files, the same text from any place", async () => {
    const files = { "tsconfig.json": CONFIG_TEXT, "package.json": `{ "type": "module" }`, "input.ts": "export const f = (n: number): number => n + 1\n" }
    const first = await record(program(files)())
    expect(await record(program(files)())).toBe(first)
    expect(decodeRecording(first).recording).toMatchObject({ result: { outcomes: [{ decl: "v:input.ts#f", status: "extracted" }] } })
    expect(first).not.toContain(tmpdir())
    // all of its files are in its name, so it may read one in a way no scan finds
    const own = { ...files, "package.json": `{ "type": "module", "imports": { "#b": "./b.ts" } }`, "b.ts": "export const b = 1\n", "input.ts": `import { b } from "#b"\nexport const a = b\n` }
    expect(await record(program(own)())).toContain('"v:input.ts#a"')
  })

  it("whether a file is an ES module decides an entry, and the package.json that says so is in the name (T-P6-640)", async () => {
    const own = {
      "tsconfig.json": CONFIG_TEXT,
      "input.ts": `import { one } from "./b.js"\nexport const g = (): number => limit\nexport const k = (): number => one\nconst boom = (n: number): number => { if (n > 0) throw new Error("x"); return n }\nexport const bad: number = boom(1)\nexport const limit: number = 2\n`,
      "b.ts": `import * as input from "./input.js"\nexport const one: number = 1\nexport const h = (): number => input.g()\n`,
    }
    const kinds = [["module", false], ["commonjs", true]] as const
    // A program of its own files, and one of a repository, whose package.json stands above it.
    const names = new Set<string>()
    for (const [type, isHeld] of kinds) {
      const request = program({ ...own, "package.json": `{ "type": "${type}" }` })()
      names.add(recordingName(request))
      expect((await record(request)).includes("a:held-early.g.1")).toBe(isHeld)
      program({ "package.json": `{ "type": "${type}" }`, ...Object.fromEntries(Object.entries(own).map(([name, text]) => [`in/${name}`, text])) })
      names.add(recordingName({ tsconfig: "in/tsconfig.json" }, dirs.at(-1)!))
      expect((await record({ tsconfig: "in/tsconfig.json" }, dirs.at(-1)!)).includes("a:held-early.g.1")).toBe(isHeld)
    }
    expect(names.size).toBe(4)
  })

  /** The recording of the same program of a repository at two places, one with a longer path. */
  const inTwoPlaces = async (files: Readonly<Record<string, string>>) => {
    const texts: string[] = []
    for (const place of ["a", "a/much-longer/place"]) {
      const root = join(scratch(), place)
      for (const [file, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, file)), { recursive: true })
        writeFileSync(join(root, file), content)
      }
      texts.push(await record({ tsconfig: "tsconfig.json" }, root))
    }
    expect(texts[1]).toBe(texts[0])
    return texts[0]!
  }

  it("one text from two checkouts: a program with `paths`, and refusals that name a file", async () => {
    const paths = await inTwoPlaces({ "tsconfig.json": CONFIG_TEXT.replace(`"types": []`, `"types": [], "paths": { "@b": ["./b.ts"] }`), "b.ts": "export const b = 1\n", "input.ts": `import { b } from "@b"\nexport const a = b\n` })
    expect(paths).toContain('"pathsBasePath":"."')
    expect(paths).toContain('"v:input.ts#a"')
    expect(await inTwoPlaces({ "tsconfig.json": CONFIG_TEXT.replace(`["input.ts"]`, `["input.ts", "gone.ts"]`), "input.ts": "" })).toMatch(/TS6053: File '<root>\/gone\.ts' not found/)
    const b = { "package.json": `{ "type": "module" }`, "tsconfig.json": CONFIG_TEXT, "b.ts": "export const b = 1\n" }
    expect(await inTwoPlaces({ ...b, "input.ts": `import * as b from "./b.js"\nexport const a: number = b\n` })).toContain(`typeof import(\\"<root>/b\\")`)
    await expect(record(program({ ...b, "input.ts": `import * as b from "./b.js"\nexport const a: number = [b, b, b, b, b, b] as const\n` })())).rejects.toThrow("TypeScript cut a message")
  })

  it("a program of its own files is recorded with nothing around it, wherever TMPDIR is", async () => {
    const effect = { "tsconfig.json": CONFIG_TEXT, "package.json": `{ "type": "module" }`, "input.ts": `import { Option } from "effect"\nexport const a = Option.none<number>()\n` }
    const meta = { "tsconfig.json": CONFIG_TEXT, "input.ts": "export const u: string = import.meta.url\n" }
    const surrounded = scratch()
    symlinkSync(join(REPO, "node_modules"), join(surrounded, "node_modules"))
    writeFileSync(join(surrounded, "package.json"), `{ "type": "module" }`)
    const outer = process.env["TMPDIR"]
    const empty = emptyPlace(tmpdir(), ...TEMP_ROOTS)
    try {
      for (const [files, code] of [[effect, "TS2307"], [meta, "TS1470"]] as const) {
        const texts: string[] = []
        for (const place of [empty, surrounded]) {
          process.env["TMPDIR"] = place
          texts.push(await record(programRequest("tsconfig.json", { root: (() => { program(files); return dirs.at(-1)! })() })))
        }
        expect(texts[1]).toBe(texts[0])
        expect(texts[0]).toContain(code)
      }
      expect(emptyPlace("/no/such/directory", surrounded, empty)).toBe(empty)
      for (const name of ["node_modules", "package.json"]) {
        const dir = mkdtempSync(join(empty, "recorded-fresh-"))
        dirs.push(dir)
        mkdirSync(join(dir, "below"))
        expect(emptyPlace(join(dir, "below"))).toBe(join(dir, "below"))
        mkdirSync(join(dir, name))
        expect(() => emptyPlace(join(dir, "below")), name).toThrow(/has a node_modules or a package\.json in it or above it/)
      }
    } finally {
      if (outer === undefined) delete process.env["TMPDIR"]
      else process.env["TMPDIR"] = outer
    }
  })

  it("a program that links to the installed packages is recorded with them, and not with other versions", async () => {
    const linked = program({ "tsconfig.json": CONFIG_TEXT.replace(`"noEmit"`, `"skipLibCheck": true, "noEmit"`), "package.json": `{ "type": "module" }`, "input.ts": `import { Option } from "effect"\nexport const a = (o: Option.Option<number>): boolean => Option.isSome(o)\n` })
    symlinkSync(join(REPO, "node_modules"), join(dirs.at(-1)!, "node_modules"))
    const request = linked()
    expect(await recorded(request)).toMatchObject({ result: { program: { modules: [{ path: "input.ts" }] } } })
    // its root is not in the repository: a message that names an installed file has the neutral form of the repository
    const wrong = { ...request, files: { ...request.files, "input.ts": `import * as o from "effect/Option"\nexport const a: number = o\n` } }
    expect(await record(wrong)).toMatch(/typeof import\(\\"<repository>\/node_modules\/[^"]*effect/)
    const other = { ...request, installed: { ...request.installed!, packages: request.installed!.packages.map((name) => name.replace(/^effect@.*/, "effect@0.0.1")) } }
    await expect(record(other)).rejects.toThrow(/was recorded with other installed packages: effect@[^,]*, effect@0\.0\.1$/)
    // so the check of an old recording names the test that has to run again
    const dir = copy()
    const name = recordingName(other)
    writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: CONFIG }, asked(other, name)]))
    writeFileSync(join(dir, recordingFile(name)), packRecording(`${JSON.stringify({ format: "recorded-tsir/1", request: other, refused: [] })}\n`))
    expect(await problems(dir)).toEqual([expect.stringMatching(new RegExp(`cannot be recorded any more: [^]*other installed packages[^]*record-tsir\\.mjs ${TEST}$`))])
    writeFileSync(join(dir, recordingFile(name)), "damaged")
    expect(await problems(dir)).toEqual([expect.stringMatching(new RegExp(`^stale recording [^]*record-tsir\\.mjs ${TEST}$`))])
    const all = runCommand(process.execPath, ["scripts/record-tsir.mjs", "--all", "--directory", dir, "--jobs", "1"], { cwd: REPO })
    expect([all.code, all.stderr]).toEqual([1, expect.stringContaining(`node scripts/record-tsir.mjs ${TEST}`)])
  })

  it("a project the front end refuses, and the untyped answer only where TypeScript rejects the program", async () => {
    const bad = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": `export const n: number = "s"\nexport const ok = 1\n` })
    expect(await recorded(bad())).toMatchObject({ refused: [{ code: "TSL-E001", span: { file: "input.ts", line: 1 } }] })
    expect(await recorded(bad({ illTyped: true }))).toMatchObject({ result: { program: { modules: [{ path: "input.ts" }] } } })
    const good = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": "export const ok = 1\n" })
    await expect(record(good({ illTyped: true }))).rejects.toThrow("TypeScript accepts it")
  })

  it("the options reach the front end", async () => {
    const two = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": `import { b } from "./b.js"\nexport const a = (n: number): number => b(n)\n`, "b.ts": "export const b = (n: number): number => n\n", "package.json": `{ "type": "module" }` })
    const paths = async (options = {}) => {
      const answer = await recorded(two(options))
      return "result" in answer ? answer.result.program.modules.map((m) => m.path) : answer
    }
    expect(await paths()).toEqual(["b.ts", "input.ts"])
    expect(await paths({ onlyModule: "b.ts" })).toEqual(["b.ts"])
    const writes = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": "export const back = (xs: readonly number[]): number[] => { const out = [...xs]; out.reverse(); return out }\n" })
    const functions = async (options = {}) => {
      const answer = await recorded(writes(options))
      return "result" in answer ? answer.result.program.modules[0]!.functions.map((f) => f.name) : answer
    }
    expect(await functions()).toEqual([])
    expect(await functions({ keepReceiverMutation: true })).toEqual(["back"])
  })

  it("refuses a program that read a file or a package its name does not hold, whether TypeScript accepts it or not", async () => {
    const files = { "tsconfig.json": CONFIG_TEXT, "package.json": `{ "type": "module", "imports": { "#b": "./b.ts" } }`, "b.ts": "export const b = 1\n" }
    const inRepository = (own: Readonly<Record<string, string>>) => {
      program({ ...files, ...own })
      return record({ tsconfig: "tsconfig.json" }, dirs.at(-1)!)
    }
    await expect(inRepository({ "input.ts": `import { b } from "#b"\nexport const a = b\n` })).rejects.toThrow(/TypeScript read .*b\.ts, which programInputs/)
    await expect(inRepository({ "input.ts": `import { b } from "#b"\nexport const a: string = b\n` })).rejects.toThrow(/TypeScript read .*b\.ts, which programInputs/)
    await expect(inRepository({ "input.ts": `import { b } from "./b.js"\nexport const a = b\n` })).resolves.toContain('"v:input.ts#a"')
    const installed = { "node_modules/p/package.json": `{ "name": "p", "version": "1.0.0", "types": "index.d.ts" }`, "node_modules/p/index.d.ts": "export declare const p: number\n" }
    await expect(inRepository({ ...installed, "input.ts": `import { p } from "p"\nexport const a = 1\n` })).resolves.toContain('"v:input.ts#a"')
    // an escape in the name hides the package from the scan, alone or beside one that is named
    await expect(inRepository({ ...installed, "input.ts": `import { p } from "\\u0070"\nexport const a = 1\n` })).rejects.toThrow(/TypeScript read .*index\.d\.ts of p@1\.0\.0, which programInputs/)
    const second = { ...installed, "node_modules/q/package.json": `{ "name": "q", "version": "2.0.0", "types": "index.d.ts" }`, "node_modules/q/index.d.ts": "export declare const q: number\n" }
    await expect(inRepository({ ...second, "input.ts": `import { p } from "p"\nimport { q } from "\\u0071"\nexport const a = 1\n` })).rejects.toThrow(/TypeScript read [^,]*index\.d\.ts of q@2\.0\.0, which programInputs/)
    // what a named package depends on is named, what it only happens to find is not
    const uses = { ...second, "node_modules/p/index.d.ts": `export { q as p } from "q"\n`, "input.ts": `import { p } from "p"\nexport const a = 1\n` }
    await expect(inRepository(uses)).rejects.toThrow(/of q@2\.0\.0, which programInputs/)
    await expect(inRepository({ ...uses, "node_modules/p/package.json": `{ "name": "p", "version": "1.0.0", "types": "index.d.ts", "dependencies": { "q": "*" } }` })).resolves.toContain('"v:input.ts#a"')
    // a package without a package.json has no version, and one above the root is not of the program
    await expect(inRepository({ "node_modules/r/index.d.ts": "export declare const r: number\n", "tsconfig.json": CONFIG_TEXT.replaceAll("nodenext", "esnext").replace(`"moduleResolution": "esnext"`, `"moduleResolution": "bundler"`), "input.ts": `import { r } from "r"\nexport const a = 1\n` })).rejects.toThrow(/of r@unknown, which/)
    // a source too deep to be read is known before anything else of the program is
    await expect(inRepository({ "b.ts": `export const b = ${"-(".repeat(400)}1${")".repeat(400)}\n`, "input.ts": `import { b } from "#b"\nexport const a = b\n` })).rejects.toThrow(/TypeScript read .*b\.ts, which programInputs/)
  })
})
