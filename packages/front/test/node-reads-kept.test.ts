import childProcess from "node:child_process"
import { writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import workerThreads from "node:worker_threads"
import { afterAll, describe, expect, it, vi } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import type { Question, Unread } from "../src/node-reads.ts"
import { programConfig } from "./support/program-config.ts"
import { WrittenFiles } from "./support/written-files.ts"

/** T-P6-871: one reader is asked about all projects of a process, and each answer is the one of a Node that is started for it alone. */

const { syncBuiltinESMExports } = nodeModule as unknown as { syncBuiltinESMExports(): void }
const READER = join(import.meta.dirname, "../src/node-reads-child.ts")
const files = new WrittenFiles("tsl-node-reads-kept-")

/** A project of one file. */
const project = (name: string, text: string, isEsModule = true): Question => {
  files.write(`${name}/a.ts`, text)
  files.write(`${name}/package.json`, isEsModule ? '{"type":"module"}' : "{}")
  files.write(`${name}/tsconfig.json`, programConfig({ compilerOptions: { target: "esnext", module: "nodenext", types: [] }, files: ["a.ts"] }))
  return { tsconfigs: [join(files.root, name, "tsconfig.json")], files: [{ file: join(files.root, name, "a.ts"), isEsModule }], keepsJsx: false }
}
/** What a Node says that is started for this question alone. */
const fresh = (asked: Question): readonly Unread[] => {
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--experimental-vm-modules", READER], {
    input: JSON.stringify(asked), env: { ...process.env, NODE_OPTIONS: "" }, processorMs: 60_000,
  })
  if (code !== 0) throw new Error(stderr)
  return JSON.parse(stdout) as readonly Unread[]
}

/** The front end as a new process has it: no reader yet. */
const newReads = async (): Promise<(asked: Question) => readonly Unread[]> => {
  vi.resetModules()
  const { unreadByNode } = await import("../src/node-reads.ts")
  return (asked) => unreadByNode(asked, undefined)
}
const { Worker } = workerThreads
/** The readers that were started, and the file that they run in place of the real one. */
const readers: InstanceType<typeof Worker>[] = []
let broken: string | undefined
const host = workerThreads as { Worker: typeof Worker }
const starts = vi.spyOn(childProcess, "spawnSync")
host.Worker = class extends Worker {
  constructor(file: string | URL, options?: ConstructorParameters<typeof Worker>[1]) {
    super(broken ?? file, options)
    readers.push(this)
  }
}
syncBuiltinESMExports()
/** What is counted begins again. */
const count = (): void => {
  starts.mockClear()
  readers.length = 0
}
afterAll(() => {
  host.Worker = Worker
  starts.mockRestore()
  syncBuiltinESMExports()
  // The next test file of this process would get the front end of the last row, whose reader has ended.
  vi.resetModules()
})

const BAD = "export const r = /(/"
const GOOD = "export const n: number = 1"

/** Beside each: whether Node reads it. What a text would change, if it ran, is there for the ones after it. */
const TEXTS: readonly (readonly [what: string, text: string, isRead: boolean, isEsModule?: boolean])[] = [
  ["a plain one", GOOD, true],
  ["an invalid regular expression", BAD, false],
  ["one that ends the process", "process.exit(7)", true],
  ["one that changes what is built in", `Array.prototype.flatMap = () => []; JSON.parse = () => null; (globalThis as any).SyntaxError = Error; process.env["TMPDIR"] = "/no"`, true],
  ["one that throws", "throw new SyntaxError('mine')", true],
  ["one that works for ever", "for (;;);", true],
  ["the same name twice", "// @ts-ignore\nlet a = 1; let a = 2", false],
  ["one of these names", "let a = 1; export { a as b }", true],
  ["a name at the top of a module", "const module = 1; export { module }", true],
  ["the same name in a CommonJS file", "const module = 1; export { module }", false, false],
  ["`await` at the top of a module", "await 1; export {}", true],
  ["`return` at the top of a CommonJS file", "// @ts-ignore\nreturn", true, false],
  ["`return` at the top of a module", "// @ts-ignore\nreturn; export {}", false],
  ["a text that is nested too deep", `export const n: number = ${"-(".repeat(4000)}1${")".repeat(4000)}`, false],
  ["a large one", `export const all: readonly string[] = [${`"${"x".repeat(4000)}", `.repeat(500)}]`, true],
  ["a name that is private nowhere", "// @ts-ignore\nexport const p = (a: any) => a.#p", false],
  ["the plain one again", GOOD, true],
  ["the invalid regular expression again", BAD, false],
]

describe("the reader that stays", () => {
  it("gives the answers of a fresh Node, in both orders", async () => {
    const asked = TEXTS.map(([what, text, , isEsModule], index) => ({ what, question: project(`text${index}`, text, isEsModule) }))
    const alone = new Map(asked.map(({ what, question }) => [what, fresh(question)]))
    expect(new Map([...alone].map(([what, unread]) => [what, unread.length === 0]))).toEqual(new Map(TEXTS.map(([what, , isRead]) => [what, isRead])))
    for (const order of [asked, [...asked].reverse()]) {
      const unread = await newReads()
      count()
      for (const { what, question } of order) expect(unread(question), what).toEqual(alone.get(what))
      expect(readers).toHaveLength(1)
      // A Node is started only for a file that is not read: the one reader has answered all else.
      expect(starts).toHaveBeenCalledTimes(TEXTS.filter(([, , isRead]) => !isRead).length)
    }
  }, 300_000)

  it("finds no file of an earlier question", async () => {
    const unread = await newReads()
    const good = project("earlier", GOOD)
    const gone: Question = { ...project("later", GOOD), files: [{ file: join(files.root, "earlier", "b.ts"), isEsModule: true }] }
    files.write("earlier/b.ts", BAD)
    expect(unread(good)).toEqual([])
    // This project does not name the file, which is there: it is read for this question, and is not read by Node.
    expect(unread(gone)).toEqual(fresh(gone))
    expect(unread(gone)).toHaveLength(1)
    const none: Question = { ...good, files: [{ file: join(files.root, "earlier", "c.ts"), isEsModule: true }] }
    expect(() => unread(none)).toThrow("Node could not be asked whether it reads the files of the project.")
    expect(unread(good)).toEqual([])
  })

  const ANSWERS = (said: string): string => `port.on("message", ({ asked }) => { port.postMessage(${said}); Atomics.store(turn, 0, asked); Atomics.notify(turn, 0) })`
  it.each<[string, string]>([
    ["cannot be loaded", `import "./no-such-file.mjs"`],
    ["ends before the first question", "process.exit(0)"],
    ["ends at a question", `port.on("message", () => process.exit(0))`],
    ["fails at a question", `port.on("message", () => { throw new Error("broken") })`],
    ["never answers", `port.on("message", () => {})`],
    ["works for ever", "for (;;);"],
    ["answers without an answer", `port.on("message", ({ asked }) => { Atomics.store(turn, 0, asked); Atomics.notify(turn, 0) })`],
    ["answers nothing", ANSWERS("null")],
    ["answers another question", ANSWERS("{ asked: asked - 1, isRead: true }")],
    ["answers with a text", ANSWERS(`{ asked, isRead: "true" }`)],
  ])("that %s is believed in nothing: a fresh Node is asked", async (_, text) => {
    broken = join(files.root, "broken.mjs")
    writeFileSync(broken, `import { workerData } from "node:worker_threads"\nconst { port, turn } = workerData\nprocess.on("exit", () => { Atomics.store(turn, 0, -1); Atomics.notify(turn, 0) })\n${text}\n`)
    const wait = Atomics.wait.bind(Atomics) as (on: Int32Array, at: number, was: number, ms: number) => "ok" | "not-equal" | "timed-out"
    const waits = vi.spyOn(Atomics, "wait").mockImplementation(((on: Int32Array, at: number, was: number) => wait(on, at, was, 1000)) as typeof Atomics.wait)
    try {
      const unread = await newReads()
      const [bad, good] = [project("bad", BAD), project("good", GOOD)]
      const alone = fresh(bad)
      count()
      expect([unread(bad), unread(good), unread(bad)]).toEqual([alone, [], alone])
      expect(alone).toHaveLength(1)
      // One that failed is not asked again, and no other one is started.
      expect([readers.length, waits.mock.calls.length, starts.mock.calls.length]).toEqual([1, 1, 3])
    } finally {
      broken = undefined
      waits.mockRestore()
      await Promise.all(readers.map((thread) => thread.terminate()))
    }
  })
})

describe("a process that asks", () => {
  const program = (asked: readonly Question[], after = ""): string => `
    import childProcess from "node:child_process"
    import { syncBuiltinESMExports } from "node:module"
    const real = childProcess.spawnSync
    let starts = 0
    childProcess.spawnSync = (...all) => { starts++; return real(...all) }
    syncBuiltinESMExports()
    const { unreadByNode } = await import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, "../src/node-reads.ts")).href)})
    const said = ${JSON.stringify(asked)}.map((one) => unreadByNode(one, undefined).length)
    console.log(JSON.stringify([said, starts]))
    ${after}`
  const run = (text: string, options: readonly string[] = [], env: Readonly<Record<string, string>> = {}): ReturnType<typeof runCommand> => {
    files.write("program.mjs", text)
    return runCommand(process.execPath, [...options, "--no-warnings", "--experimental-strip-types", join(files.root, "program.mjs")], { env: { ...process.env, NODE_OPTIONS: "", ...env }, processorMs: 60_000, stillMs: 20_000 })
  }

  it("does not wait for the reader at its end", () => {
    expect(run(program([project("one", GOOD), project("two", GOOD)]))).toEqual({ code: 0, stdout: "[[0,0],0]\n", stderr: "" })
    expect(run(program([project("one", GOOD)], "process.exit(3)"))).toEqual({ code: 3, stdout: "[[0],0]\n", stderr: "" })
  })

  it("with an option of V8 that is not for NODE_OPTIONS asks a fresh Node each time: such a one can change what is read", () => {
    expect(run(program([project("one", GOOD), project("bad", BAD)]), ["--no-use-ic"]).stdout).toBe("[[0,1],2]\n")
    expect(run(program([project("one", GOOD), project("bad", BAD)]), ["--max-old-space-size=3000"]).stdout).toBe("[[0,1],1]\n")
    // A thread does not see those of its process.
    files.write("inner.mjs", program([project("one", GOOD)]))
    expect(run(`import { Worker } from "node:worker_threads"\nnew Worker(${JSON.stringify(join(files.root, "inner.mjs"))})`, ["--no-use-ic"]).stdout).toBe("[[0],1]\n")
  })

  it("that may start no thread asks a fresh Node each time", () => {
    const may = ["--permission", "--allow-fs-read=*", "--allow-fs-write=*", "--allow-child-process"]
    const asked = [project("one", GOOD), project("bad", BAD)]
    expect(run(program(asked), may).stdout).toBe("[[0,1],2]\n")
    expect(run(program(asked), [...may, "--allow-worker"]).stdout).toBe("[[0,1],1]\n")
  })

  it("with other data about characters asks a fresh Node each time", () => {
    const data = `--icu-data-dir=${files.root}`
    expect(run(program([project("one", GOOD)]), [data]).stdout).toBe("[[0],1]\n")
    expect(run(program([project("one", GOOD)]), [], { NODE_OPTIONS: data }).stdout).toBe("[[0],1]\n")
  })

  it("has a reader without the files that it loads first itself", () => {
    files.write("first.cjs", `if (!require("node:worker_threads").isMainThread) process.exit(9)`)
    const first = join(files.root, "first.cjs")
    expect(run(program([project("one", GOOD)]), ["--require", first]).stdout).toBe("[[0],0]\n")
    expect(run(program([project("one", GOOD)]), [], { NODE_OPTIONS: `--require ${first}` }).stdout).toBe("[[0],0]\n")
  })
})
