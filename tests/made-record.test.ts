import { spawn } from "node:child_process"
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { pathToFileURL } from "node:url"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { insideSlot, MAKERS } from "../scripts/lib/gate-rules.mjs"
import { madeAnswers, recorded, runRecorded } from "../scripts/lib/made-record.mjs"
import { buildTracer, dropRecord, lookUp, pruneRecords, readLog, readRecords, writeRecord } from "../scripts/lib/test-record.mjs"
import { type Branch, branchOf, git, joint, type Joint, put, type World } from "./support/gate-world.ts"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-718: that a generator moves nothing is kept by the content of all it reads, on stand-ins in repositories of their own. */

let tools: string
let cache: string
let env: NodeJS.ProcessEnv
beforeAll(() => {
  tools = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-made-tools-")))
  buildTracer(tools)
})
afterAll(() => rmSync(tools, { recursive: true, force: true }))
beforeEach(() => {
  cache = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-made-cache-")))
  // The tracer is made once, not for each row.
  const records = path.join(cache, "tslean", "made-record")
  mkdirSync(records, { recursive: true })
  for (const name of readdirSync(tools)) copyFileSync(path.join(tools, name), path.join(records, name))
  const { TSL_CHECK_FRESH: _fresh, TSL_CHECK_PROFILE: _profile, GITHUB_ACTIONS: _ci, ...rest } = process.env
  env = { ...rest, XDG_CACHE_HOME: cache }
})
afterEach(() => rmSync(cache, { recursive: true, force: true }))

/** Reads `in/a`, through a module, and `in/b` in another process; writes `out/list` without a look at the old one. */
const GENERATOR = `
import { execFileSync } from "node:child_process"
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { first } from "./helper.mjs"
if (first === "fails\\n") process.exit(7)
if (first === "variables\\n" && (process.env.QADI_PIN !== "1" || process.env.TSL_MADE_WITH !== undefined)) process.exit(8)
const second = execFileSync("cat", ["in/b"], { encoding: "utf8" })
mkdirSync("out", { recursive: true })
if (first === "again\\n") rmSync("out/list")
if (first === "renames\\n") {
  writeFileSync("out/.list.new", first + second)
  renameSync("out/.list.new", "out/list")
} else writeFileSync("out/list", first + second)
if (first === "outside\\n") writeFileSync("elsewhere", "1")
if (first === "takes\\n") {
  rmSync("other")
  writeFileSync("other", "1")
}
if (first === "loses\\n") rmSync("out/list")
if (first === "ignored\\n") writeFileSync("notes.log", "1")
if (first === "removed\\n") {
  writeFileSync("beside", "1")
  rmSync("beside")
}
if (first === "same\\n") writeFileSync("other", "1")
if (first === "changes\\n") writeFileSync("in/b", second)
`
const maker = { check: "c", run: ["node", "generate.mjs"], writes: [["out/", null]] }

describe("the answer of a generator (T-P6-718)", { timeout: 120_000 }, () => {
  let root: string
  beforeEach(() => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-made-")))
    put(root, "generate.mjs", GENERATOR)
    put(root, "helper.mjs", 'import { readFileSync } from "node:fs"\nexport const first = readFileSync("in/a", "utf8")\n')
    put(root, "in/a", "a\n")
    put(root, "in/b", "b\n")
    put(root, "other", "1")
    put(root, "out/list", "a\nb\n")
    put(root, "node_modules/.pnpm/lock.yaml", "")
    put(root, "packages/.keep", "")
    put(root, ".gitignore", "node_modules/\n.tmp/\n*.log\n")
    git(root, "init", "-q", "-b", "main")
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", "0")
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  const run = (of = maker, variables = env) => runRecorded({ root, command: insideSlot(of.run), patterns: of.writes.map(([pattern]) => pattern as string), env: variables })
  const known = (of = maker, variables = env) => madeAnswers(root, variables)(of) !== undefined

  it("is kept for the same content, and the list has what it read by an import and in another process", async () => {
    expect(known()).toBe(false)
    expect(await run()).toEqual({ code: 0, kept: true })
    expect(known()).toBe(true)
    const { looks } = madeAnswers(root, env)(maker)!
    expect(looks).toEqual(expect.arrayContaining(["generate.mjs", "helper.mjs", "in/a", "in/b", "out/list"]))
  })

  it.each([
    ["a file that it read", "in/a"],
    ["one that a process of it read", "in/b"],
    ["its script", "generate.mjs"],
    ["what its script imports", "helper.mjs"],
    ["what it wrote, though it never looked at that", "out/list"],
  ])("ends with a change of %s, and is there again when that is taken back", async (_title, file) => {
    expect((await run()).kept).toBe(true)
    const text = readFileSync(path.join(root, file), "utf8")
    put(root, file, `${text}\n`)
    expect(known()).toBe(false)
    put(root, file, text)
    expect(known()).toBe(true)
  })

  it("is kept when it puts its files in place by a rename, which changes the time of their folder", async () => {
    put(root, "in/a", "renames\n")
    put(root, "out/list", "renames\nb\n")
    expect(await run()).toEqual({ code: 0, kept: true })
    expect(known()).toBe(true)
  })

  it("is kept when it removes its old file first and makes the same one again, and ends with a change of that file (T-P6-744)", async () => {
    put(root, "in/a", "again\n")
    put(root, "out/list", "again\nb\n")
    expect(await run()).toEqual({ code: 0, kept: true })
    expect(known()).toBe(true)
    put(root, "out/list", "again\nc\n")
    expect(known()).toBe(false)
  })

  it("ends with a file among its outputs that it does not make, and stays with a change of what it does not read", async () => {
    expect((await run()).kept).toBe(true)
    put(root, "other", "2")
    put(root, "new/one", "1")
    expect(known()).toBe(true)
    put(root, "out/old", "1")
    expect(known()).toBe(false)
  })

  it("is that of a run with a variable that no list names, which the generator does not get, and not of one with another value of a variable that it gets (T-P6-737)", async () => {
    put(root, "in/a", "variables\n")
    put(root, "out/list", "variables\nb\n")
    const given = { ...env, QADI_PIN: "1" }
    const stray = { ...given, TSL_MADE_WITH: "1" }
    expect(await run(maker, stray)).toEqual({ code: 0, kept: true })
    expect([known(maker, stray), known(maker, given), known()]).toEqual([true, true, false])
  })

  it("is not that of another command, of another row of the table, of other packages or of another environment, and is not asked with TSL_CHECK_FRESH", async () => {
    expect((await run()).kept).toBe(true)
    expect(known({ ...maker, run: ["node", "generate.mjs", "--more"] })).toBe(false)
    expect(known({ ...maker, writes: [["out/", null], ["more/", null]] })).toBe(false)
    expect(known(maker, { ...env, QADI_PIN: "1" })).toBe(false)
    expect(known(maker, { ...env, TSL_CHECK_FRESH: "1" })).toBe(false)
    expect(known(maker, { ...env, TSL_HEAVY_TOKEN: "a place in the queue" })).toBe(true)
    put(root, "node_modules/.pnpm/lock.yaml", "2")
    expect(known()).toBe(false)
  })

  it.each([
    ["a file moved", { "out/list": "old\n" }, 0, "files moved"],
    ["it wrote a file that its row does not name", { "in/a": "outside\n", "out/list": "outside\nb\n" }, 0, "it wrote elsewhere, which"],
    ["it wrote such a file with the content that was there", { "in/a": "same\n", "out/list": "same\nb\n" }, 0, "it wrote other, which"],
    ["it wrote a file that git ignores", { "in/a": "ignored\n", "out/list": "ignored\nb\n" }, 0, "it wrote notes.log, which"],
    ["it wrote such a file and removed it again", { "in/a": "removed\n", "out/list": "removed\nb\n" }, 0, "it wrote beside, which"],
    ["it removed a file that its row does not name, and made it again with the same content", { "in/a": "takes\n", "out/list": "takes\nb\n" }, 0, "removes a file it did not write"],
    ["it removed one that its row names, and did not make it again", { "in/a": "loses\n", "out/list": "loses\nb\n" }, 0, "files moved"],
    ["it was red", { "in/a": "fails\n" }, 7, "it was red"],
    ["an input changed while it ran, to the same content", { "in/a": "changes\n", "out/list": "changes\nb\n" }, 0, "in/b"],
  ])("is not kept when %s", async (_title, files, code, why) => {
    for (const [file, text] of Object.entries(files)) put(root, file, text)
    const answer = await run()
    expect(answer.code).toBe(code)
    expect(answer.kept).toContain(why)
    expect(known()).toBe(false)
  })

  it("a red run ends the older answers of its command", async () => {
    expect((await run()).kept).toBe(true)
    const text = readFileSync(path.join(root, "generate.mjs"), "utf8")
    put(root, "generate.mjs", "process.exit(1)\n")
    expect((await run()).code).toBe(1)
    put(root, "generate.mjs", text)
    expect(known()).toBe(false)
  })

  it("is kept when it read a build of Lean that is made from the sources, and not when that is old or has no source; the reason names it (T-P6-720)", async () => {
    put(root, "lean-toolchain", readFileSync(path.join(import.meta.dirname, "../lean-toolchain"), "utf8"))
    put(root, "lakefile.toml", 'name = "made"\ndefaultTargets = ["Fresh"]\n[[lean_lib]]\nname = "Fresh"\nsrcDir = "lean"\n')
    put(root, "lean/Fresh.lean", "def one : Nat := 1\n")
    put(root, ".gitignore", "node_modules/\n.tmp/\n*.log\n.lake/\n")
    put(root, "generate.mjs", `import { readFileSync } from "node:fs"\nreadFileSync(".lake/build/lib/lean/Fresh.olean")\n${GENERATOR}`)
    expect((await processToolchain(resolveLake(env)).buildAsync?.(root, ["Fresh"]))?.exit).toBe(0)
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", "1")
    expect(await run()).toEqual({ code: 0, kept: true })
    put(root, "lean/Fresh.lean", "def one : Nat := 2\n")
    expect(await run()).toEqual({ code: 0, kept: "it read a build of Lean that is not made from these sources (Fresh)" })
    rmSync(path.join(root, "lean/Fresh.lean"))
    expect(await run()).toEqual({ code: 0, kept: "it read a build of Lean that is not made from these sources (.lake/build/lib/lean/Fresh.olean)" })
    expect(known()).toBe(false)
  })

  it("is not kept when it asks git, and what it said stands", async () => {
    put(root, "generate.mjs", 'import { execFileSync } from "node:child_process"\nexecFileSync("git", ["status"])\n')
    const { code, kept } = await run()
    expect(code).toBe(0)
    expect(kept).toContain("asks git about this repository")
    expect(known()).toBe(false)
  })

  it.each([
    ["the load of the machine", 'import { readFileSync } from "node:fs"\nreadFileSync("/proc/loadavg")\n', "reads how busy the machine is (/proc/loadavg)"],
    ["a connection", 'import net from "node:net"\nnet.connect("/nobody/listens").on("error", () => {})\n', "connects (unix:/nobody/listens)"],
  ])("is not kept when it asks for %s (T-P6-744)", async (_title, first, why) => {
    put(root, "generate.mjs", `${first}${GENERATOR}`)
    expect(await run()).toEqual({ code: 0, kept: why })
    expect(known()).toBe(false)
  })

  it("runs without a record where nothing can be kept", async () => {
    put(root, "in/a", "new\n")
    rmSync(path.join(root, "node_modules"), { recursive: true })
    expect((await run()).kept).not.toBe(true)
    expect(readFileSync(path.join(root, "out/list"), "utf8")).toBe("new\nb\n")
  })
})

describe("what a run wrote, from its log (T-P6-718)", () => {
  const wrote = (...rows: Array<[operation: string, error: number, file: string, end?: string]>) =>
    readLog(Buffer.from(rows.map(([operation, error, file, end = ""]) => `${operation}\0${error}\0${file}\0${end}\0`).join("")), { root: "/r/tree", own: ["/r/own"] }).wrote

  it("is each path in the repository that it made, emptied or moved something to, through a link both, and one that it removed again", () => {
    expect(wrote(["w", 0, "/r/tree/b"], ["w", 0, "/r/tree/link", "/r/tree/a"], ["d", 0, "/r/tree/made"], ["m", 0, "/r/tree/new", "/r/tree/old"], ["w", 0, "/r/tree/gone"], ["u", 0, "/r/tree/gone"])).toEqual(["a", "b", "gone", "link", "made", "new"])
  })

  it("is not what it could not write, a build of Lean, a package, its own folder or a path outside", () => {
    expect(wrote(["w", 13, "/r/tree/b"], ["r", 0, "/r/tree/c"], ["w", 0, "/r/tree/.lake/build/x"], ["w", 0, "/r/tree/node_modules/a/x.js"], ["w", 0, "/r/own/t"], ["w", 0, "/tmp/x"])).toEqual([])
  })
})

describe("in the table of the gate (T-P6-718)", () => {
  it("each maker without a step runs so, with its place of the queue before it", () => {
    const short = MAKERS.filter(({ step }) => step === undefined)
    expect(short.length).toBeGreaterThan(5)
    for (const each of short) {
      const words = recorded(each)
      const at = words.indexOf("scripts/make-recorded.mjs")
      expect([...words.slice(0, at - 1), ...words.slice(at + 2)]).toEqual(each.run)
      expect(JSON.parse(words[at + 1]!)).toEqual(each.writes.map(([pattern]) => pattern))
      expect(recorded(each, true)).toEqual(words.slice(at - 1))
    }
  })
})

describe("a layer that somebody has asked about already (T-P6-718)", { timeout: 240_000 }, () => {
  const [A, B] = ["T-P0-02", "T-P0-03"] as const
  const a: Branch = { task: A, commits: [{ "in/a": "1", "made/list": "a 1\nsum 1\n" }] }
  /** With the real records, queue and `run-generators.mjs`, and what is installed. */
  const real = ({ primary, commit }: World): void => {
    const by = (file: string): string => JSON.stringify(pathToFileURL(path.resolve(file)).href)
    for (const file of ["scripts/lib/made-record.mjs", "scripts/lib/generators.mjs", "scripts/lib/step-record.mjs"]) put(primary, file, `export * from ${by(file)}\n`)
    put(primary, "scripts/heavy.mjs", `import ${by("scripts/heavy.mjs")}\n`)
    // It notes each start of a generator, outside the tracer: a note by the generator itself would be one of its files.
    put(primary, "scripts/make-recorded.mjs", `import { appendFileSync } from "node:fs"\nappendFileSync(process.env.GATE_NOTES + "/made.txt", "1")\nawait import(${by("scripts/make-recorded.mjs")})\n`)
    for (const file of ["scripts/run-generators.mjs", "scripts/lib/handed-over.mjs"]) copyFileSync(path.resolve(file), path.join(primary, file))
    commit(primary, { ".gitignore": ".tmp/\nnode_modules/\n", "packages/.keep": "", "pnpm-lock.yaml": "1\n" })
  }
  const install = (dir: string): void => put(dir, "node_modules/.pnpm/lock.yaml", "1\n")
  const command = (made: Joint, cwd: string, ...args: string[]) => {
    const settings = { GATE_NOTES: made.dir, TSL_SLOT_DIR: path.join(made.dir, "slots"), TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_HEAVY_NO_SCOPE: "1", TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", PATH: `${path.join(made.dir, "bin")}:${process.env.PATH}` }
    const { code, stdout, stderr } = runCommand("node", args, { cwd, env: { ...env, ...settings } })
    return { status: code, out: stdout + stderr }
  }
  const runs = (made: Joint): number => readFileSync(path.join(made.dir, "made.txt"), "utf8").length

  it("run-generators.mjs asked in another worktree: the gate runs no generator, and neither does a second start with other files in main", () => {
    const made = joint([a], real)
    const ahead = path.join(made.dir, "ahead")
    git(made.primary, "worktree", "add", "-q", "--detach", ahead, branchOf(A))
    for (const dir of [ahead, made.joint]) install(dir)
    const first = command(made, ahead, "scripts/run-generators.mjs")
    expect(first.out).toContain("green: node make.mjs (")
    expect(first.status).toBe(0)
    expect(runs(made)).toBe(1)
    const again = command(made, ahead, "scripts/run-generators.mjs")
    expect(again.out).toContain("no generator has to run, so no place in the queue is taken")
    expect(again.status).toBe(0)
    const gate = command(made, made.joint, "scripts/gate-together.mjs", branchOf(A))
    expect(gate.out).toContain("node make.mjs: not run, it moved nothing when all that it reads was the same")
    made.commit(made.primary, { "b/new": "1" })
    const second = command(made, made.joint, "scripts/gate-together.mjs", "--merge", branchOf(A))
    expect(second.out).toContain("node make.mjs: not run, it moved nothing")
    expect(second.out).toContain("MERGED")
    expect(runs(made), "no generator ran again").toBe(1)
  })

  it("the same layer with another lock file: its packages are installed and the generator runs again, and then that answer counts too", () => {
    const made = joint([a], real)
    install(made.joint)
    expect(command(made, made.joint, "scripts/gate-together.mjs", branchOf(A)).out).not.toContain("it moved nothing")
    expect(runs(made)).toBe(1)
    // Another commit of main with the same packages: the answer counts.
    made.commit(made.primary, { "b/new": "1" })
    expect(command(made, made.joint, "scripts/gate-together.mjs", branchOf(A)).out).toContain("node make.mjs: not run, it moved nothing")
    made.commit(made.primary, { "pnpm-lock.yaml": "2\n" })
    const other = command(made, made.joint, "scripts/gate-together.mjs", branchOf(A))
    expect(other.out).toContain("this tree has other packages than those installed")
    expect(other.out).not.toContain("it moved nothing")
    expect(other.status).toBe(0)
    expect(runs(made)).toBe(2)
    made.commit(made.primary, { "b/new": "2" })
    expect(command(made, made.joint, "scripts/gate-together.mjs", branchOf(A)).out).toContain("node make.mjs: not run, it moved nothing")
    expect(runs(made)).toBe(2)
  })

  it("a layer whose files move is asked, and the files land", () => {
    const quiet: Branch = { task: B, commits: [{ "in/quiet": "1" }] }
    const made = joint([a, quiet], real)
    install(made.joint)
    const { status, out } = command(made, made.joint, "scripts/gate-together.mjs", "--merge", branchOf(A), branchOf(B))
    expect(out).toContain("this answer is not kept: files moved")
    expect(status).toBe(0)
    expect(readFileSync(path.join(made.primary, "made/list"), "utf8")).toBe("a 1\nsum 2\n")
  })
})

describe("a record that one run writes while another one drops those of the same file", () => {
  it("ends neither of the two, and is whole or gone, never half", async () => {
    const store = path.join(cache, "store")
    mkdirSync(store)
    const writes = `
      import { writeRecord } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/test-record.mjs")).href)}
      const filler = "x".repeat(200_000)
      for (let run = 1; run <= 300; run++) {
        const at = Date.now()
        writeRecord(${JSON.stringify(store)}, { file: "a.test.ts", looks: ["look " + run], lists: [], counts: { passed: run, failed: 0, skipped: 0 }, startedAt: at, endedAt: at, none: null, key: "a".repeat(64), filler })
      }
    `
    const child = spawn(process.execPath, ["--input-type=module", "-e", writes], { stdio: ["ignore", "ignore", "pipe"] })
    let said = ""
    child.stderr.on("data", (chunk) => (said += String(chunk)))
    const ended = new Promise<number | null>((resolve) => child.on("close", resolve))
    const half: string[] = []
    let seen = 0
    while (child.exitCode === null && child.signalCode === null) {
      const folder = path.join(store, "a.test.ts")
      for (const name of existsSync(folder) ? readdirSync(folder).filter((each) => /^[0-9a-f]/.test(each)) : []) {
        let text: string
        try {
          text = readFileSync(path.join(folder, name), "utf8")
        } catch {
          continue // written again or gone
        }
        seen++
        if (!text.endsWith("}")) half.push(`${name}: ${text.length} characters`)
      }
      for (const { looks, counts } of readRecords(store, "a.test.ts")) expect(looks).toEqual([`look ${counts.passed}`])
      dropRecord(store, "a.test.ts")
      await setTimeout(2) // without a pause no write would ever have the time to end
    }
    expect({ code: await ended, said }).toEqual({ code: 0, said: "" })
    expect(half).toEqual([])
    expect(seen).toBeGreaterThan(0)
    dropRecord(store, "a.test.ts")
    pruneRecords(store) // a folder that got a file while it was removed may be left
    expect(readdirSync(store)).toEqual(["marks"])
  }, 60_000)

  it("what a run that was killed while it dropped them leaves is no record, and is cleared", () => {
    const store = path.join(cache, "store")
    const left = path.join(store, "dropped-1-abcdef01")
    mkdirSync(left, { recursive: true })
    writeFileSync(path.join(left, "x.json"), "{}")
    expect(readRecords(store, "dropped-1-abcdef01")).toEqual([])
    pruneRecords(store)
    expect(readdirSync(store)).toEqual([])
  })

  it("one that is written after they were dropped counts only when its run began after that: a red run ends a green one that is still on its way", () => {
    const store = path.join(cache, "store")
    const key = "a".repeat(64)
    const found = () => lookUp(store, "a.test.ts", { state: () => null } as never, () => key).record?.startedAt
    const write = (startedAt: number) => writeRecord(store, { file: "a.test.ts", looks: ["x"], lists: [], counts: { passed: 1, failed: 0, skipped: 0 }, startedAt, endedAt: Date.now(), none: null, key })
    const before = Date.now() - 1000
    write(before)
    expect(found()).toBe(before)
    dropRecord(store, "a.test.ts")
    expect(found()).toBeUndefined()
    write(before)
    expect(found()).toBeUndefined()
    vi.useFakeTimers({ now: Date.now() + 1000 })
    try {
      const after = Date.now()
      write(after)
      expect(found()).toBe(after)
    } finally {
      vi.useRealTimers()
    }
  })

  it("a record goes also when no mark can be written, and the run says that", () => {
    const store = path.join(cache, "store")
    mkdirSync(path.join(store, "a.test.ts"), { recursive: true })
    writeFileSync(path.join(store, "a.test.ts", "x.json"), "{}")
    writeFileSync(path.join(store, "marks"), "") // a file where the folder of the marks belongs
    expect(() => dropRecord(store, "a.test.ts")).toThrow("EEXIST")
    expect(readdirSync(store)).toEqual(["marks"])
  })

  it("a dropped folder that cannot be removed ends no run, and stays for the next clearing", () => {
    const store = path.join(cache, "store")
    const inside = path.join(store, "a.test.ts", "closed")
    mkdirSync(inside, { recursive: true })
    writeFileSync(path.join(inside, "x"), "1")
    chmodSync(inside, 0o500)
    const dropped = () => readdirSync(store).filter((name) => name.startsWith("dropped-"))
    dropRecord(store, "a.test.ts")
    const [left] = dropped()
    expect(dropped()).toHaveLength(1)
    pruneRecords(store)
    expect(dropped()).toEqual([left])
    chmodSync(path.join(store, left!, "closed"), 0o700)
    pruneRecords(store)
    expect(dropped()).toEqual([])
  })
})
