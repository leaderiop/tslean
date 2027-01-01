import { spawn, spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it, vi } from "vitest"
import { canSpoil, HELD, keysOf, startViews } from "../scripts/lib/declared-inputs.mjs"
import { dropRecord, FIRST_RED, lookUp, MAX_AGE_MS, readRecord, redOutputsOf, SKIPPED, sharedPart, settingsOf, worktree } from "../scripts/lib/test-record.mjs"
import { commit, DATA, environment, GIT, LEAF, linux, type Options, out, pathWithTools, put, REPO, root, shape, start as startAny, store, test, useRepository } from "./support/reuse-repository.ts"

/**
 * The test files that have a key by a declaration (T-P6-409, scripts/lib/declared-inputs.mjs), in the small repository of the reuse. The
 * danger is a declaration that says too little, so each row leaves something out and expects that the file has no key, or takes a declared
 * thing and expects that a change of it makes the file run.
 */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

const GIT_PROGRAM = (process.env.PATH ?? "").split(":").map((each) => path.join(each, "git")).find((each) => existsSync(each))
const FIXTURES = "packages/p/test/fixtures/"
const only = (file: string) => (each: string) => each === file
const at = (file: string, how: object) => ({ select: only(file), declared: { [file]: how } }) as never
/** Node reads the first one for every module. */
const list = (...reads: string[]) => ({ reads: ["package.json", ...reads] })
/** The one output of a red run that is kept. */
const kept = () => readFileSync(path.join(redOutputsOf(store), readdirSync(redOutputsOf(store))[0]!), "utf8")
/** As the full check of main does it: the run that makes a result proves its list too. */
const start = (options: Options = {}) => startAny({ prove: true, ...options })
const GREEN = { green: true, counts: { passed: 1, failed: 0, skipped: 0 } }

describe.runIf(linux)("what the system says about walls is in the key of who read the code of the wall and looked for its program (T-P6-823)", () => {
  const WALLED = "packages/p/src/wall.ts"
  it.each([["no declaration", {}], ["a declaration", { [DATA]: { waives: ["reads how busy the machine is (/proc/loadavg)"] } }]])("%s: a new text there makes it run, and a file that comes", async (_, table) => {
    const [setting, other] = ["setting", "other"].map((name) => path.join(path.dirname(store), `held-${name}`)) as [string, string]
    put(WALLED, "export {}\n")
    writeFileSync(setting, "1")
    const body = (program: string): void => test(DATA, `  fs.readFileSync("${WALLED}")\n  expect(fs.existsSync("/usr/bin/${program}")).toBeTypeOf("boolean")`)
    body("bwrap")
    const how = { select: only(DATA), declared: { ...table, [HELD]: [{ read: [WALLED, "/bwrap"], holds: [setting, other] }] } } as never
    const [ran, reused] = [{ reused: [], alone: [DATA] }, { vitest: [], reused: [DATA], alone: [] }]
    expect(shape(await start(how)).alone).toEqual([DATA])
    expect(shape(await start(how))).toMatchObject(reused)
    writeFileSync(setting, "2")
    expect(shape(await start(how))).toMatchObject(ran)
    writeFileSync(setting, "1")
    expect(shape(await start(how)), "the record of the first text").toMatchObject(reused)
    writeFileSync(other, "1")
    expect(shape(await start(how))).toMatchObject(ran)
    rmSync(other)
    expect(shape(await start(how))).toMatchObject(reused)
    // Who does not look for the program is not concerned.
    body("no-such-program")
    await start(how)
    writeFileSync(setting, "3")
    expect(shape(await start(how))).toMatchObject(reused)
  })
})

describe.runIf(linux)("a reason that is waived", () => {
  it("gives a key with the list of the tracer; a change of a file on it makes the file run, also when it is red then", async () => {
    test(LEAF, '  fs.readFileSync("/proc/loadavg")\n  expect(leaf).toBe(7)', 'import { leaf } from "../src/leaf.ts"')
    const how = at(LEAF, { waives: ["reads how busy the machine is (/proc/loadavg)"] })
    expect(shape(await start({ select: only(LEAF) }))).toMatchObject({ alone: [LEAF] })
    expect(readRecord(store, LEAF)).toMatchObject({ key: null })
    // What was found before the reason was waived does not count any more.
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [], alone: [LEAF] })
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [LEAF], alone: [] })
    expect(shape(await start({ select: only(LEAF) })).reused, "a file that is not declared has not the key of one that is").toEqual([])
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    expect(shape(await start(how))).toEqual({ vitest: [LEAF], reused: [], alone: [] })
  })

  it("that a run does not have costs nothing: the file is reused", async () => {
    const how = at(DATA, { waives: ["asks git about this repository"] })
    expect(shape(await start(how)).alone).toEqual([DATA])
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [DATA], alone: [] })
  })

  it("for the folder of the checks hides no other path that came and went", async () => {
    const how = at(DATA, { waives: [".reports/tmp changed while it ran"] })
    const seen = path.join(root, "packages/q/seen.txt")
    const scratch = path.join(root, ".reports/tmp")
    // Somebody else changes the folder, and in the second run also removes what the test has seen.
    const during = async (removes: boolean) => {
      put(".reports/tmp/before", "1")
      put("packages/q/seen.txt", "1")
      test(DATA, `  fs.readdirSync(".reports/tmp")\n  expect(fs.existsSync("packages/q/seen.txt")).toBe(true)\n  fs.writeFileSync(".reports/tmp/started", "1")\n  while (!fs.existsSync(".reports/tmp/other")) {}\n  expect(fs.existsSync("packages/q/seen.txt")).toBe(${!removes})`)
      const other = setInterval(() => {
        if (!existsSync(path.join(scratch, "started"))) return
        if (removes) rmSync(seen, { force: true })
        writeFileSync(path.join(scratch, "other"), "1")
      }, 20)
      try {
        expect(shape(await start(how)).alone).toEqual([DATA])
      } finally {
        clearInterval(other)
        rmSync(scratch, { recursive: true })
      }
      return readRecord(store, DATA)
    }
    expect(await during(false)).toMatchObject({ none: null })
    expect(await during(true)).toMatchObject({ key: null, none: "packages/q/seen.txt changed while it ran" })
  })

  it("beside the date, for a file whose tools compare times: it runs under the right date, and has a key", async () => {
    const year = new Date().getFullYear()
    test(DATA, `  fs.readFileSync("/proc/loadavg")\n  expect(new Date().getFullYear()).toBe(${year})`)
    const waives = ["reads how busy the machine is (/proc/loadavg)"]
    expect(shape(await start(at(DATA, { waives })))).toEqual({ vitest: [DATA], reused: [], alone: [] })
    const how = at(DATA, { waives, clock: true })
    expect(shape(await start(how)).alone).toEqual([DATA])
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [DATA], alone: [] })
  })

  it("a skipped test is never waived: the file runs at every check", async () => {
    test(DATA, '  fs.readFileSync("/proc/loadavg")\n  expect(1).toBe(1)\n})\nit.skipIf(true)("s", () => {')
    const how = at(DATA, { waives: ["reads how busy the machine is (/proc/loadavg)"] })
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [], alone: [DATA] })
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [], alone: [DATA] })
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: expect.stringContaining(SKIPPED) })
  })

  it("waives no other one", async () => {
    test(GIT, '  fs.readFileSync("/proc/loadavg")\n  expect(execFileSync("git", ["log", "--oneline"], { encoding: "utf8" })).not.toBe("")')
    const how = at(GIT, { waives: ["reads how busy the machine is (/proc/loadavg)"] })
    expect(shape(await start(how)).alone).toEqual([GIT])
    expect(readRecord(store, GIT)).toMatchObject({ key: null, none: expect.stringContaining("asks git about this repository") })
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [], alone: [GIT] })
  })
})

describe.runIf(linux && canSpoil())("a list written by hand", () => {
  it("gives a key when the file reads nothing else; each declared file, a new one in a declared folder, and an import of the test count", async () => {
    const how = at(DATA, list(FIXTURES))
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [], alone: [DATA] })
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [DATA], alone: [] })
    put("packages/q/other.txt", "not declared")
    expect(shape(await start(how)).reused).toEqual([DATA])
    put(`${FIXTURES}more.json`, "8\n")
    expect(shape(await start(how))).toEqual({ vitest: [DATA], reused: [], alone: [] })
    put(`${FIXTURES}more.json`, "7\n")
    expect(shape(await start(how)).alone).toEqual([DATA])
    put(`${FIXTURES}in.json`, "8\n")
    expect(shape(await start(how)).vitest).toEqual([DATA])

    const leaf = at(LEAF, list(FIXTURES))
    expect(shape(await start(leaf)).alone).toEqual([LEAF])
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    expect(shape(await start(leaf)).vitest).toEqual([LEAF])
  })

  it("runs before every other test file: a gate leaves it to the check of main (T-P6-668)", async () => {
    await start({ jobs: 1, select: (file: string) => file === DATA || file === LEAF, declared: { [LEAF]: list(FIXTURES) } } as never)
    // In the order of their names it would be the second.
    expect(out.filter((line) => line.startsWith(" \u2713 ")).map((line) => line.split(" ")[3])).toEqual([LEAF, DATA])
  })

  it("has the setup files of the settings, with what they import, and no declaration names them (T-P6-519)", async () => {
    const config = readFileSync(path.join(root, "vitest.config.ts"), "utf8")
    const projects = config.split("exclude: []")
    expect(projects.length, "each project has the same setup").toBeGreaterThan(1)
    put("vitest.config.ts", projects.join('setupFiles: ["packages/q/setup.ts"], exclude: []'))
    put("packages/q/setup.ts", 'import { afterEach } from "vitest"\nimport { hook } from "./hook.ts"\nafterEach(hook)\n')
    put("packages/q/hook.ts", "export const hook = () => {}\n")
    const how = at(DATA, list(FIXTURES))
    expect(shape(await start(how))).toEqual({ vitest: [], reused: [], alone: [DATA] })
    expect(readRecord(store, DATA)?.looks).toEqual(expect.arrayContaining(["packages/q/setup.ts", "packages/q/hook.ts"]))
    expect(shape(await start(how)).reused).toEqual([DATA])
    put("packages/q/hook.ts", 'export const hook = () => { throw new Error("planted") }\n')
    expect(shape(await start(how))).toEqual({ vitest: [DATA], reused: [], alone: [] })
  })

  it("holds the programs started by name: another git, also one that is found before the known one, makes the file run", async () => {
    const first = path.join(path.dirname(root), "first")
    mkdirSync(first)
    const how = { ...at(DATA, list(FIXTURES)) as object, env: environment({ PATH: pathWithTools(first) }) }
    const git = (version: string) => writeFileSync(path.join(first, "git"), `#!/bin/sh\n# ${version}\nexec "${GIT_PROGRAM}" "$@"\n`, { mode: 0o755 })
    expect(shape(await start(how)).alone).toEqual([DATA])
    expect(shape(await start(how)).reused).toEqual([DATA])
    for (const version of ["1", "2"]) {
      git(version)
      expect(shape(await start(how)).alone, version).toEqual([DATA])
      expect(shape(await start(how)).reused, version).toEqual([DATA])
    }
  })

  it("is not enough without a file that Node reads for the test", async () => {
    expect(shape(await start(at(DATA, { reads: [FIXTURES] }))).vitest).toEqual([DATA])
  })

  it("that names a file which is not there gives no key, and the log says which", async () => {
    expect(shape(await start(at(DATA, list("gone.txt")))).vitest).toEqual([DATA])
    expect(out.join("\n")).toContain(`: gone.txt is declared for ${DATA} and is not there`)
  })

  it("that has a file too few gives no key: the log and the record say so, and the file runs each time until its declaration changes", async () => {
    const short = at(DATA, list("packages/p/src/"))
    const reuse = await start(short)
    expect(shape(reuse)).toEqual({ vitest: [DATA], reused: [], alone: [] })
    expect(out.join("\n")).toContain("with every file outside its declared list spoiled")
    expect(kept(), "how it ended (T-P6-693)").toContain("\nend of the run: exit code 1\n")
    expect(await reuse.settle(new Map([[DATA, GREEN]]))).toEqual([])
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: expect.stringContaining("scripts/lib/declared-inputs.mjs") })
    expect(shape(await start(short))).toEqual({ vitest: [DATA], reused: [], alone: [] })
    // Remembered, and for the declared list: no file outside it ends that (T-P6-638).
    const remembered = expect.stringContaining("runs in vitest: green in vitest, red with every file outside its declared list spoiled")
    expect(out).toContainEqual(remembered)
    put("packages/q/other.txt", "not declared")
    await start(short)
    expect(out).toContainEqual(remembered)
    put("packages/p/src/deep.ts", "export const deep = 7 // seven\n")
    expect(shape(await start(short)).vitest).toEqual([DATA])
    expect(out).not.toContainEqual(remembered)
  })

  it("that forgets a file whose text does not matter, only that it is there, gives no key", async () => {
    test(DATA, `  expect(fs.existsSync("${FIXTURES}in.json")).toBe(true)`)
    commit("2")
    expect(shape(await start(at(DATA, list("packages/p/src/")))).vitest).toEqual([DATA])
    expect(kept(), "of the second run, where the file is gone").toContain("\nend of the run: exit code 1\n")
    expect(shape(await start(at(DATA, list(`${FIXTURES}in.json`)))).alone).toEqual([DATA])
  })

  it("is not blamed for a process that the file leaves alive only where the other files are gone: the file is red for that, with no second try", async () => {
    test(DATA, `  if (!fs.existsSync("${FIXTURES}in.json")) spawn("sleep", ["61"], { detached: true, stdio: "ignore" }).unref()`, 'import { spawn } from "node:child_process"')
    commit("2")
    expect(shape(await start(at(DATA, list("packages/p/src/"))))).toEqual({ vitest: [], reused: [], alone: [] })
    const log = out.join("\n")
    expect(log).toMatch(new RegExp(` × \\|unit\\| ${DATA} RED after \\d+ms alone, its output is in [^:]+: ${DATA} LEFT ALIVE 1 process`))
    expect(log).toContain("sleep 61")
    expect(kept(), "its test passed").toContain("\nend of the run: exit code 0\n")
    expect(log).not.toContain("red without the files outside its declared list")
  })

  it("that was refused is not half proved the next time: a run that only spoils is not enough, whatever else has changed", async () => {
    test(DATA, `  expect(fs.existsSync("${FIXTURES}in.json")).toBe(true)`)
    commit("2")
    const short = at(DATA, list("packages/p/src/"))
    expect(await (await start(short)).settle(new Map([[DATA, GREEN]]))).toEqual([])
    expect(shape(await start(short)).vitest, "the reason holds").toEqual([DATA])
    // Every file shares the installed packages: it is tried again.
    put("node_modules/dep/index.js", "export const seven = 7 + 0\n")
    expect(shape(await start(short))).toEqual({ vitest: [DATA], reused: [], alone: [] })
  })

  it("that forgets the names of a folder gives no key", async () => {
    test(DATA, `  expect(fs.readdirSync("${FIXTURES}")).toEqual(["in.json"])`)
    commit("2")
    expect(shape(await start(at(DATA, list(`${FIXTURES}in.json`)))).vitest).toEqual([DATA])
    expect(shape(await start(at(DATA, list(FIXTURES)))).alone).toEqual([DATA])
  })

  it("is proved again by every run that gives a key: code on it that begins to read something else is found, and not called red", async () => {
    const reading = (what: string) => `import fs from "node:fs"\n${what}\nexport const deep = 7\n`
    const how = { ...at(LEAF, list("packages/p/src/")) as object, loadNow: () => 0 }
    put(".lake/build/note", "7")
    // Each is happy without the file, and with the right one.
    for (const what of [
      `if (fs.existsSync("${FIXTURES}in.json") && fs.readFileSync("${FIXTURES}in.json", "utf8") !== "7\\n") throw new Error("other text")`,
      `if (fs.existsSync("${FIXTURES}") && fs.readdirSync("${FIXTURES}").length !== 1) throw new Error("other names")`,
      'if (!fs.existsSync(".lake/build/note")) throw new Error("not built")',
      'if (fs.statSync(".git").isFile()) throw new Error("other git")',
    ]) {
      put("packages/p/src/deep.ts", "export const deep = 7\n")
      const good = shape(await start(how))
      expect([...good.alone!, ...good.reused!], what).toEqual([LEAF])
      put("packages/p/src/deep.ts", reading(what))
      expect(shape(await start(how)), what).toEqual({ vitest: [LEAF], reused: [], alone: [] })
      expect(out.join("\n"), what).not.toContain(" RED after")
    }
  })

  it("is proved by a second run too: code on it that begins to ask only whether a file is there, or reads what git ignores", async () => {
    const how = { ...at(LEAF, list("packages/p/src/")) as object, loadNow: () => 0 }
    put(".gitignore", "dist/\n.lake/\nnode_modules/\n")
    commit("ignore")
    put("packages/q/dist/a.txt", "built")
    for (const what of [
      `if (!fs.existsSync("${FIXTURES}in.json")) throw new Error("not there")`,
      'if (fs.readFileSync("packages/q/dist/a.txt", "utf8") !== "built") throw new Error("not built")',
    ]) {
      put("packages/p/src/deep.ts", "export const deep = 7\n")
      const good = shape(await start(how))
      expect([...good.alone!, ...good.reused!], what).toEqual([LEAF])
      put("packages/p/src/deep.ts", `import fs from "node:fs"\n${what}\nexport const deep = 7\n`)
      expect(shape(await start(how)), what).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    }
  })

  it("leaves no record when the kernel ended a process for its memory in one of its runs, however green it is (T-P6-444)", async () => {
    const how = at(DATA, list(FIXTURES)) as object
    // Asked for the whole check, then before the first run in a view and after the last one.
    let asked = 0
    const kills = () => ({ group: "here", count: ++asked >= 3 ? 1 : 0 })
    expect(shape(await start({ ...how, kills })).alone).toEqual([DATA])
    expect(asked).toBeGreaterThanOrEqual(3)
    expect(out).toContainEqual(expect.stringMatching(/alone, and [1-9]\d*ms a second time with nothing but its declared list, [1-9]\d+ MiB, no record: the kernel ended a process for its memory while it ran$/))
    expect(readRecord(store, DATA)).toBeNull()
    expect(shape(await start(how)).alone).toEqual([DATA])
    expect(out).toContainEqual(expect.stringMatching(/^test-reuse: 1 of the files ran a second time to prove their declared lists, in \d+ s of the places together$/))
    out.length = 0
    expect(shape(await start(how)).reused).toEqual([DATA])
    expect(out.join("\n")).not.toContain("second time")
  })

  it("holds a file git does not know yet", async () => {
    put("packages/p/test/new/seven.txt", "7")
    test(DATA, '  expect(fs.readFileSync("packages/p/test/new/seven.txt", "utf8")).toBe("7")')
    expect(shape(await start(at(DATA, list("packages/p/test/new/")))).alone).toEqual([DATA])
  })

  it("cannot forget git or what Lean has built: both are other ones in the view", async () => {
    expect(shape(await start(at(GIT, list("packages/q/")))).alone, "a commit is there in every repository").toEqual([GIT])
    test(GIT, '  expect(execFileSync("git", ["ls-files"], { encoding: "utf8" })).toContain("package.json")')
    expect(shape(await start(at(GIT, list("packages/q/")))).vitest).toEqual([GIT])
    put(".lake/build/note", "7")
    test(LEAF, '  expect(fs.readFileSync(".lake/build/note", "utf8")).toBe("7")')
    expect(shape(await start(at(LEAF, list("packages/p/src/")))).vitest).toEqual([LEAF])
  })

  it("a test that is skipped in the view, or a declared file that changes while it runs, leaves no key", async () => {
    test(DATA, "  expect(1).toBe(1)", 'it.skip("not here", () => {})')
    const how = at(DATA, list(FIXTURES))
    expect(shape(await start(how)).alone).toEqual([DATA])
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: "a test is skipped where the other files are spoiled" })
    // Outside the view, as somebody who edits beside the check.
    test(DATA, "  expect(1).toBe(1)")
    const outside = path.join(path.dirname(root), "outside")
    symlinkSync(root, outside)
    const reuse = start(how)
    const edit = setInterval(() => writeFileSync(path.join(outside, FIXTURES, "in.json"), "7\n"), 50)
    try {
      expect(shape(await reuse).alone).toEqual([DATA])
    } finally {
      clearInterval(edit)
    }
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: expect.stringContaining("changed while it ran") })
  })

  it("a test that is green only at a later try leaves no key", async () => {
    test(DATA, "  expect(1).toBe(1)", 'let tries = 0\nit("again", { retry: 1 }, () => { expect(++tries).toBe(2) })')
    expect(shape(await start(at(DATA, list(FIXTURES)))).alone).toEqual([DATA])
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: "a test was green only at a later try" })
  })

  it("a test that is red under another date has no key, but where the declaration says that this is no reason", async () => {
    test(DATA, `  expect(new Date().getFullYear()).toBe(${new Date().getFullYear()})`)
    expect(shape(await start(at(DATA, list(FIXTURES)))).alone).toEqual([DATA])
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: FIRST_RED })
    expect([kept().includes("\nhow it ran: with the date moved ahead; "), readdirSync(redOutputsOf(store)).length]).toEqual([true, 1])
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ > \\|unit\\| ${DATA} was red after \\d+ms with the date moved ahead, its output is in .*; a second try follows$`)))
    test(DATA, `  expect(new Date().getFullYear()).toBe(${new Date().getFullYear()}) // changed`)
    expect(shape(await start(at(DATA, { ...list(FIXTURES), clock: true }))).alone).toEqual([DATA])
    expect(readRecord(store, DATA)).toMatchObject({ none: null })
  })

  it("a file that comes into the root while it runs leaves no key", async () => {
    // Not by its path in the view, which is laid over the root.
    const outside = path.join(path.dirname(root), "outside")
    symlinkSync(root, outside)
    const begun = path.join(path.dirname(root), "begun")
    test(DATA, `  fs.writeFileSync(${JSON.stringify(begun)}, "")`)
    const come = setInterval(() => {
      if (existsSync(begun)) writeFileSync(path.join(outside, "come.txt"), "")
    }, 20)
    try {
      expect(shape(await start(at(DATA, list(FIXTURES)))).alone).toEqual([DATA])
    } finally {
      clearInterval(come)
    }
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: "the names in the root changed while it ran" })
  })

  /** Green with the text of a file that its list leaves out, and green without that file: only the spoiled text tells. */
  const FORGIVING = '  expect(["export const deep = 7\\n", null]).toContain(fs.existsSync("packages/p/src/deep.ts") ? fs.readFileSync("packages/p/src/deep.ts", "utf8") : null)'
  const taken = (view: string) => rmSync(view, { recursive: true, force: true })
  /** The same files with the same texts and times, made again. */
  const exchanged = (view: string) => {
    cpSync(view, `${view}-copy`, { recursive: true, preserveTimestamps: true })
    taken(view)
    renameSync(`${view}-copy`, view)
  }
  it.each([
    ["the spoiled files go in the first run", FORGIVING, 1, "spoiled", taken],
    ["the files of the list go in the second run", '  expect(["7\\n", null]).toContain(fs.existsSync("packages/p/test/fixtures/in.json") ? "7\\n" : null)', 2, "2/real/packages", taken],
    ["others with the same texts take the place of the spoiled files", "  expect(1).toBe(1)", 1, "spoiled", exchanged],
  ] as const)("a file whose view does not stay as it was made has no key: %s (T-P6-758)", async (_, body, run, part, change) => {
    const [begun, go] = ["begun-", "go-"].map((name) => path.join(path.dirname(root), name))
    test(DATA, `  const n = fs.existsSync(${JSON.stringify(`${begun}1`)}) ? 2 : 1
  fs.writeFileSync(${JSON.stringify(begun)} + n, "")
  while (!fs.existsSync(${JSON.stringify(go)} + n)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
${body}`)
    const met = new Set<number>()
    const watch = setInterval(() => {
      for (const n of [1, 2]) if (!met.has(n) && existsSync(`${begun}${n}`)) {
        met.add(n)
        if (n === run) change(path.join(store, readdirSync(store).find((name) => name.startsWith("prove-"))!, part))
        writeFileSync(`${go}${n}`, "")
      }
    }, 20)
    try {
      expect(shape(await start(at(DATA, list(FIXTURES)))).alone).toEqual([DATA])
    } finally {
      clearInterval(watch)
    }
    expect([...met]).toEqual([1, 2])
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: "its view was changed while it ran" })
  })

  it("leaves nothing behind: no view among the records, also not that of a killed run, and the worktree as it was", async () => {
    put("../cache/tslean/test-record/prove-999999999/1/x", "")
    await start(at(DATA, list(FIXTURES)))
    expect(readdirSync(store).filter((name) => name.startsWith("prove-"))).toEqual([])
    expect(readFileSync(path.join(root, "packages/p/src/deep.ts"), "utf8")).toBe("export const deep = 7\n")
  })

  /** Views in the folder of records of this test, as each run makes them. Their maker clears what ended runs have left. */
  const clear = () => startViews(root, store).remove()
  const LEFT = "prove-999999999"

  it("a left view that gets a folder without rights while it is cleared ends no run, and the next one clears it (T-P6-756)", () => {
    put(`../cache/tslean/test-record/${LEFT}/1/work/x`, "")
    const [bin, work] = [path.join(path.dirname(root), "bin-chmod"), path.join(store, LEFT, "1/work/work")]
    mkdirSync(bin)
    // As the kernel does for a view that starts at that moment. (With a file in it, since Node 22 removes an empty folder without rights.)
    writeFileSync(path.join(bin, "chmod"), `#!/bin/sh\nPATH=\${PATH#*:}\nchmod "$@"\ncase "$3" in */${LEFT}) mkdir "${work}" && : > "${work}/x" && chmod 0 "${work}";; esac\n`, { mode: 0o755 })
    vi.stubEnv("PATH", `${bin}:${process.env.PATH}`)
    try {
      clear()
    } finally {
      vi.unstubAllEnvs()
    }
    expect(readdirSync(store).filter((name) => name.startsWith("prove-"))).toEqual([LEFT])
    clear()
    expect(readdirSync(store).filter((name) => name.startsWith("prove-"))).toEqual([])
  })

  it("a left view of an earlier process with the number of this one is not in the way, and stays for another run (T-P6-758)", () => {
    const own = `prove-${process.pid}`
    put(`../cache/tslean/test-record/${own}/1/x`, "")
    clear()
    expect(readdirSync(store).filter((name) => name.startsWith("prove-"))).toEqual([own])
  })

  it("the view of a test file that still runs stays, though its maker was killed, and goes when that has ended (T-P6-756)", async () => {
    const program = `
      import { spawn } from "node:child_process"
      import { startViews } from ${JSON.stringify(pathToFileURL(path.join(REPO, "scripts/lib/declared-inputs.mjs")).href)}
      const { wrap } = startViews(${JSON.stringify(root)}, ${JSON.stringify(store)}).view(${JSON.stringify(DATA)}, { looks: [], lists: [] })
      const run = spawn(wrap[0], [...wrap.slice(1), "sh", "-c", "echo up; exec sleep 60"], { stdio: ["ignore", "pipe", "ignore"], detached: true })
      run.stdout.once("data", () => {
        process.stdout.write(String(run.pid), () => process.kill(process.pid, "SIGKILL"))
      })`
    const maker = spawnSync(process.execPath, ["--input-type=module", "-e", program], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })
    const [run, view] = [Number(maker.stdout), path.join(store, readdirSync(store).find((name) => name.startsWith(`prove-${maker.pid}`)) ?? "none")]
    expect([maker.signal, Number.isInteger(run) && run > 1], maker.stderr).toEqual(["SIGKILL", true])
    try {
      clear()
      expect([existsSync(path.join(view, "1/upper")), existsSync(`/proc/${run}`)], "the view, and the run in it").toEqual([true, true])
    } finally {
      process.kill(-run, "SIGKILL") // Its group: bwrap, and the run in it.
    }
    await vi.waitFor(() => {
      clear()
      expect(existsSync(view)).toBe(false)
    }, { timeout: 20_000, interval: 100 })
  })
})

describe.runIf(linux && canSpoil())("a list written by hand that is not proved yet (T-P6-849)", () => {
  const branch = (options: object) => startAny({ prove: false, ...options } as Options)
  const filesOf = (ending: RegExp) => readdirSync(path.join(store, DATA.replaceAll("/", "__"))).filter((name) => ending.test(name))
  const PROVED = /^[0-9a-f]{64}\.[0-9a-f]{64}\.json$/
  const WAITS = /\.unproved\.json$/
  /** The test notes each of its runs beside the repository, where no view lies over it. */
  const noting = (body: string, imports = "") => {
    const notes = path.join(path.dirname(root), "runs")
    test(DATA, `  fs.appendFileSync(${JSON.stringify(notes)}, "1")\n${body}`, imports)
    return () => (existsSync(notes) ? readFileSync(notes, "utf8").length : 0)
  }
  const how = at(DATA, list(FIXTURES)) as object
  const short = at(DATA, list("packages/p/src/")) as object

  it("runs once; who wants its result makes the two runs of the proof, and then everybody reuses it", async () => {
    const runs = noting("  expect(1).toBe(1)")
    expect(shape(await branch(how)).alone).toEqual([DATA])
    expect([runs(), filesOf(PROVED).length, filesOf(WAITS).length]).toEqual([1, 0, 1])
    put("packages/q/other.txt", "not declared")
    expect(shape(await branch(how)).alone).toEqual([DATA])
    expect(out).toContainEqual(expect.stringMatching(/ \d+ms alone, and \d+ms a second time with nothing but its declared list/))
    expect([runs(), filesOf(PROVED).length, filesOf(WAITS).length]).toEqual([3, 1, 0])
    expect(shape(await branch(how))).toEqual({ vitest: [], reused: [DATA], alone: [] })
    expect(runs()).toBe(3)
  })

  it("is not green for the reader of the worktrees on older commits, which share the store", async () => {
    await branch(how)
    // `lookUp` of test-record.mjs is that reader: the change did not touch it.
    const tree = worktree(root)
    const keyOf = keysOf(tree, sharedPart(root, environment()), settingsOf(tree), { [DATA]: list(FIXTURES) } as never)
    const waiting = JSON.parse(readFileSync(path.join(store, DATA.replaceAll("/", "__"), filesOf(WAITS)[0]!), "utf8"))
    expect(keyOf(waiting), "it asks for the same key").toBe(waiting.key)
    expect(lookUp(store, DATA, tree, keyOf).record).toBeUndefined()
    expect(readRecord(store, DATA)).toMatchObject({ key: null, none: expect.stringContaining("not proved yet") })
  })

  it("belongs to its key: with another text in a file of the list nothing is half proved", async () => {
    const runs = noting("  expect(1).toBe(1)")
    await branch(how)
    put(`${FIXTURES}in.json`, "9\n")
    await branch(how)
    expect([runs(), filesOf(PROVED).length, filesOf(WAITS).length]).toEqual([2, 0, 2])
  })

  it("two that want the proof at once each run the test, and one whole record is left; a torn result is none", async () => {
    const runs = noting("  expect(1).toBe(1)")
    await branch(how)
    // Two processes, as two worktrees have them.
    const program = `
      import { startReuse } from ${JSON.stringify(pathToFileURL(path.join(REPO, "scripts/lib/test-reuse.mjs")).href)}
      const { alone } = await startReuse({ root: ${JSON.stringify(root)}, directory: ${JSON.stringify(store)}, jobs: 1, select: (file) => file === ${JSON.stringify(DATA)}, declared: { ${JSON.stringify(DATA)}: ${JSON.stringify(list(FIXTURES))} } })
      console.log("ALONE", ...alone.keys())`
    const one = () => new Promise<string>((resolve) => {
      const child = spawn(process.execPath, ["--input-type=module", "-e", program], { cwd: root, env: environment(), stdio: ["ignore", "pipe", "inherit"] })
      let text = ""
      child.stdout.on("data", (chunk) => (text += chunk))
      child.on("close", () => resolve(text))
    })
    for (const text of await Promise.all([one(), one()])) expect(text).toMatch(new RegExp(` and \\d+ms a second time with nothing but its declared list[^]*\\nALONE ${DATA}\\n$`))
    expect([runs(), filesOf(PROVED).length, filesOf(WAITS).length]).toEqual([5, 1, 0])
    expect(shape(await branch(how)).reused).toEqual([DATA])

    put(`${FIXTURES}more.json`, "9\n")
    await branch(how)
    const place = path.join(store, DATA.replaceAll("/", "__"), filesOf(WAITS)[0]!)
    const text = readFileSync(place, "utf8")
    writeFileSync(place, text.slice(0, text.length / 2))
    await branch(how)
    expect([runs(), filesOf(PROVED).length], "the first run again").toEqual([7, 1])
    writeFileSync(place, readFileSync(place, "utf8").replace('"passed":1', '"passed":2'))
    await branch(how)
    expect([runs(), filesOf(PROVED).length], "and after another number in it").toEqual([8, 1])
  })

  it("whose proof is red: no key for anybody, the log names the run that was green, and vitest judges the file", async () => {
    test(DATA, `  expect(fs.existsSync("${FIXTURES}")).toBe(true)`)
    commit("2")
    expect(shape(await branch(short)).alone, "the spoiled file is there").toEqual([DATA])
    const { commit: made } = JSON.parse(readFileSync(path.join(store, DATA.replaceAll("/", "__"), filesOf(WAITS)[0]!), "utf8"))
    put("packages/q/other.txt", "not declared")
    commit("3")
    const reuse = await branch(short)
    expect(shape(reuse)).toEqual({ vitest: [DATA], reused: [], alone: [] })
    expect([filesOf(PROVED), filesOf(WAITS)]).toEqual([[], []])
    expect(await reuse.settle(new Map([[DATA, GREEN]]))).toEqual([])
    expect(out).toContainEqual(`test-reuse: A LIST BY HAND IS WRONG: ${DATA} is green in vitest, and red where nothing but its declared list is as it is: its output names no file that the list does not have. Nobody reuses a result of it with these inputs; who asked had the one of ${made} in ${root}`)
    expect(shape(await branch(short)).vitest, "and not half proved the next time").toEqual([DATA])
  })

  it("has as many tests in the proof as in the run of the worktree: one that only a file outside the list brings is missed", async () => {
    const second = `if (fs.existsSync("${FIXTURES}in.json") && fs.readFileSync("${FIXTURES}in.json", "utf8").startsWith("7")) it("second", () => {})`
    test(DATA, "  expect(1).toBe(1)", second)
    put(`${FIXTURES}in.json`, "7\n")
    commit("2")
    expect(shape(await branch(short)).alone).toEqual([DATA])
    const reuse = await branch(short)
    expect(shape(reuse), "both views are green with one test").toEqual({ vitest: [DATA], reused: [], alone: [] })
    expect([filesOf(PROVED), filesOf(WAITS)]).toEqual([[], []])
    await reuse.settle(new Map([[DATA, { green: true, counts: { passed: 2, failed: 0, skipped: 0 } }]]))
    expect(out.join("\n")).toContain(`A LIST BY HAND IS WRONG: ${DATA} is green in vitest`)
  })

  it("does not make a red test green: what a spoiled file hides is seen in the worktree (the review of T-P6-849)", async () => {
    test(DATA, `  expect(fs.readFileSync("${FIXTURES}in.json", "utf8")).not.toMatch(/^[0-9]/)`)
    commit("red, and the list does not have the file")
    const reuse = await branch(short)
    expect(shape(reuse)).toEqual({ vitest: [DATA], reused: [], alone: [] })
    expect(existsSync(path.join(store, DATA.replaceAll("/", "__"))), "no result of any kind").toBe(false)
    expect(await reuse.settle(new Map([[DATA, { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }]]))).toEqual([])
    expect(out.join("\n"), "a red test says nothing about the list").not.toContain("A LIST BY HAND IS WRONG")
  })

  it("is proved in the full check of main, which is red when the proof is red twice", async () => {
    // The message names the file that the list lacks, when the test does.
    const runs = noting(`  if (!fs.existsSync("${FIXTURES}in.json")) throw new Error("no " + path.resolve("${FIXTURES}in.json"))`, 'import path from "node:path"')
    commit("2")
    const main = (options: object) => startAny({ ofMain: true, ...options } as Options)
    const reuse = await main(short)
    expect(shape(reuse).vitest).toEqual([DATA])
    expect(runs(), "the first run, and the second one twice").toBe(3)
    expect(await reuse.settle(new Map([[DATA, GREEN]]))).toEqual([`${DATA} is green in vitest, and red where nothing but its declared list is as it is: its output names ${FIXTURES}in.json, not on the list. The list is in scripts/lib/declared-inputs.mjs`])
    const again = await main(short)
    expect(shape(again).vitest, "what was remembered is no answer for main").toEqual([DATA])
    expect(await again.settle(new Map([[DATA, GREEN]]))).toHaveLength(1)
    expect(shape(await main(at(DATA, list(FIXTURES, "packages/p/src/")) as object)).alone).toEqual([DATA])
    expect(filesOf(PROVED).length).toBe(1)
  })

  it("ends with the records of its file, and with its age", async () => {
    const runs = noting("  expect(1).toBe(1)")
    await branch(how)
    await branch({ ...how, now: Date.now() + MAX_AGE_MS + 60_000 })
    expect(runs(), "too old: a first run").toBe(2)
    dropRecord(store, DATA)
    await branch(how)
    expect([runs(), filesOf(PROVED).length]).toEqual([3, 0])
  })
})
