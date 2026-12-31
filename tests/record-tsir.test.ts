import { mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import * as tsapi from "../packages/front/src/tsapi.ts"
import { dropKept, onKept, shareKeys } from "../scripts/lib/kept-typescript.mjs"
import { TEMP_ROOTS, check, emptyPlace, record, recordAll, recordKept } from "../scripts/record-tsir.mjs"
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

/* T-P6-795: the recorder keeps one TypeScript process for many programs, only for those that may share it, and the full check keeps none. */
const OTHER = "packages/translate/test/fixtures/a-name-that-is-no-text/tsconfig.json"
afterEach(() => {
  dropKept()
  vi.restoreAllMocks()
})

describe("which programs share a process", () => {
  const keys = (configs: Readonly<Record<string, object>>, root = scratch()) => {
    for (const [name, compilerOptions] of Object.entries(configs)) writeFileSync(join(root, `${name}.json`), JSON.stringify({ compilerOptions, files: ["input.ts"] }))
    const made = shareKeys(tsapi, root, Object.keys(configs).map((name) => `${name}.json`))
    return Object.keys(configs).map((name) => made.get(`${name}.json`))
  }
  const BASE = { strict: true, target: "es2022", module: "nodenext", types: [] }

  it("those of one root with the same options, in whatever order they are written", () => {
    const [one, two] = keys({ one: BASE, two: { types: [], module: "nodenext", target: "ES2022", strict: true } })
    expect(one).toEqual(expect.any(String))
    expect(two).toBe(one)
  })

  it.each([
    ["another option", { ...BASE, noUncheckedIndexedAccess: true }],
    ["another library", { ...BASE, lib: ["es2022", "dom"] }],
    ["another resolution", { ...BASE, module: "esnext", moduleResolution: "bundler" }],
    ["paths", { ...BASE, paths: { "a/*": ["./b/*"] } }],
    ["another place of the types", { ...BASE, typeRoots: ["./types"] }],
  ])("not one with %s", (_what, other) => {
    const [one, two] = keys({ one: BASE, two: other })
    expect(two).toEqual(expect.any(String))
    expect(two).not.toBe(one)
  })

  it("not one of another root", () => {
    expect(keys({ one: BASE })).not.toEqual(keys({ one: BASE }))
  })
})

describe("the kept process", () => {
  /** A front end that opens one program, and an inner one while that is open; `log` says which process did what. */
  const world = () => {
    const log: string[] = []
    let started = 0
    let begin: ((cwd: string, start: () => unknown) => any) | undefined
    const start = () => {
      const id = ++started
      log.push(`start ${id}`)
      return { client: { echo: (text: string) => text }, updateSnapshot: (asked: { openProjects?: string[] }) => (log.push(`${id} ${asked.openProjects === undefined ? "closes" : `opens ${asked.openProjects}`}`), { dispose: () => {} }), close: () => log.push(`end ${id}`) }
    }
    const front = { startCheckersWith: (given: typeof begin) => void (begin = given) }
    const open = (name: string, inner?: () => void) => {
      const api = begin === undefined ? start() : begin("/", start)
      api.updateSnapshot({ openProjects: [name] })
      inner?.()
      api.close()
    }
    return { log, front, open }
  }

  it("opens each program with the same key, and closes the one before it; another key gets another process", async () => {
    const { log, front, open } = world()
    await onKept(front, "k", async () => open("a"))
    await onKept(front, "k", async () => open("b"))
    await onKept(front, "l", async () => open("c"))
    expect(log).toEqual(["start 1", "1 opens a", "1 closes", "1 opens b", "end 1", "start 2", "2 opens c"])
  })

  it("is not used for a program without a key, nor for one that is opened while another is", async () => {
    const { log, front, open } = world()
    await onKept(front, "k", async () => open("a", () => open("inner")))
    await onKept(front, undefined, async () => open("own"))
    expect(log).toEqual(["start 1", "1 opens a", "start 2", "2 opens inner", "end 2", "start 3", "3 opens own", "end 3"])
  })

  it("ends when a program throws, and the next program gets a new one", async () => {
    const { log, front, open } = world()
    await expect(onKept(front, "k", async () => open("a", () => { throw new Error("broken") }))).rejects.toThrow("broken")
    await onKept(front, "k", async () => open("b"))
    expect(log).toEqual(["start 1", "1 opens a", "end 1", "start 2", "2 opens b"])
  })
})

describe("the recorder with a kept process", { timeout: 120_000 }, () => {
  const request = programRequest(CONFIG)
  const children = () => readdirSync("/proc/self/task").flatMap((task) => readFileSync(`/proc/self/task/${task}/children`, "utf8").split(" ").filter((pid) => pid.trim() !== ""))

  it("records the same text in a kept process, the first time and again, and after the process was ended", async () => {
    const own = await record(request)
    const before = new Set(children())
    expect(await recordKept(request, "k")).toEqual({ text: own })
    const kept = children().filter((pid) => !before.has(pid))
    expect(kept).toHaveLength(1)
    expect(await recordKept(request, "k")).toEqual({ text: own })
    expect(children().filter((pid) => !before.has(pid))).toEqual(kept)
    process.kill(Number(kept[0]), "SIGKILL")
    expect(await recordKept(request, "k")).toEqual({ text: own, restarted: expect.any(String) })
  })

  it("records what the files hold now, also when they changed since the kept process read them", async () => {
    const root = scratch()
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "es2022", module: "nodenext", allowImportingTsExtensions: true, noEmit: true, types: [] }, files: ["input.ts"] }))
    writeFileSync(join(root, "package.json"), `{ "type": "module" }`)
    writeFileSync(join(root, "input.ts"), `import { k } from "./lib.ts"\nexport const f = () => k\n`)
    const kept = async (lib: string) => {
      writeFileSync(join(root, "lib.ts"), lib)
      return (await recordKept({ tsconfig: "tsconfig.json" }, "k", root)).text
    }
    const first = await kept("export const k: number = 1\n")
    const second = await kept(`export const k: string = "x"\n`)
    expect(second).not.toBe(first)
    expect(second).toBe(await record({ tsconfig: "tsconfig.json" }, root))
  })

  /** A thread that answers with the key of each program, and dies at `dies` as often as it says. */
  const thread = (dies = "none", times = 0) => {
    const dir = scratch()
    const file = join(dir, "thread.mjs")
    writeFileSync(file, `import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { parentPort } from "node:worker_threads"
parentPort.on("message", ({ id, request, key }) => {
  const died = ${JSON.stringify(join(dir, "died"))}
  if (request.tsconfig === ${JSON.stringify(dies)} && (existsSync(died) ? readFileSync(died, "utf8").length : 0) < ${times}) { appendFileSync(died, "x"); throw new Error("no memory") }
  parentPort.postMessage({ id, error: "key " + key })
})
`)
    return file
  }

  it("names the program whose thread died, and records it once more in a process of its own; twice is a fault of that program only", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {})
    const other = programRequest(OTHER)
    const [once, beside] = await recordAll([request, other], 1, { keep: true, thread: thread(CONFIG, 1) })
    expect(once).toEqual({ error: "key undefined" })
    expect(beside.error).toContain(`key ["${REPO}"`)
    expect(said.mock.calls).toEqual([[expect.stringContaining(`${CONFIG}: its thread ended (no memory)`)]])
    const [twice, after] = await recordAll([request, other], 1, { keep: true, thread: thread(CONFIG, 2) })
    expect(twice.error).toContain("no memory")
    expect(after).toEqual(beside)
  })

  it("keeps no process in the full check, which calls `check` without `keep`, and keeps one with it", async () => {
    const directory = copy()
    expect((await check(directory, 1, undefined, { thread: thread() })).problems).toEqual([expect.stringContaining("key undefined")])
    expect((await check(directory, 1, undefined, { keep: true, thread: thread() })).problems).toEqual([expect.stringContaining(`key ["${REPO}"`)])
  })
})
