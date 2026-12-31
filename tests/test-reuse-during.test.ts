import { spawnSync } from "node:child_process"
import { chmodSync, existsSync, globSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { keyMaker, MEASURE, readRecord, sharedPart, worktree } from "../scripts/lib/test-record.mjs"
import { dir, environment, green, LEAF, linux, names, out, put, root, shape, start, store, test, useRepository } from "./support/reuse-repository.ts"

/** The runs that leave no record, or one that says less (T-P6-375): what changes beside a run, and what a run may not lean on. The rest is in tests/test-reuse.test.ts. */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

describe.runIf(linux)("what a run leaves", () => {
  it("a test that passes only the second time is not green: it has no key, and runs each time", async () => {
    const count = path.join(dir, "count")
    test(LEAF, `  fs.appendFileSync(${JSON.stringify(count)}, "x")\n  expect(fs.readFileSync(${JSON.stringify(count)}, "utf8").length % 2).toBe(0)`)
    const select = (file: string) => file === LEAF
    const first = await start({ select })
    expect(shape(first)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    await first.settle(green())
    expect(readRecord(store, LEAF)).toMatchObject({ key: null })
    expect(shape(await start({ select }))).toEqual({ vitest: [LEAF], reused: [], alone: [] })
  })

  it("a check that is stopped half way leaves only whole records, and a record that is cut off is none", async () => {
    const select = (file: string) => file === LEAF
    await start({ select })
    const place = path.join(store, LEAF.replaceAll("/", "__"))
    const [record] = readdirSync(place).filter((name) => name.split(".").length === 3)
    const text = readFileSync(path.join(place, record!), "utf8")
    writeFileSync(path.join(place, record!), text.slice(0, -20))
    expect((await start({ select })).reused.size).toBe(0)
    writeFileSync(path.join(place, record!), text.replace('"passed":1', '"passed":2'))
    expect((await start({ select })).reused.size).toBe(0)
  })

  it("the folder for the temporary files of a check is no input: the next check has another one", async () => {
    // As TypeScript does: it asks for the settings in every folder above.
    test(LEAF, '  for (let at = process.env.TMPDIR!; at !== "/"; at = at.slice(0, at.lastIndexOf("/")) || "/") fs.existsSync(`${at}/tsconfig.json`)')
    const select = (file: string) => file === LEAF
    const check = async (name: string) => {
      const place = path.join(root, ".reports/tmp", name)
      mkdirSync(place, { recursive: true })
      vi.stubEnv("TMPDIR", place)
      try {
        return await start({ select })
      } finally {
        vi.unstubAllEnvs()
        rmSync(place, { recursive: true })
      }
    }
    expect((await check("check-1")).alone.size).toBe(1)
    expect((await check("check-2")).reused.size).toBe(1)
    expect(readdirSync(path.join(root, ".tmp"))).toEqual([])
    put(".tmp/tsconfig.json", "{}")
    expect((await start({ select })).reused.size, "a file in that place is an input").toBe(0)
  })

  /** Starts again until what a killed run left is gone: a look at a moment when a new process of this user cannot be asked leaves it (temporary-room.test.ts). */
  const startUntil = async (done: () => boolean, options: Parameters<typeof start>[0]) => {
    for (let tries = 1; ; tries++) {
      const started = await start(options)
      if (done() || tries === 10) return started
    }
  }

  it("what a killed check left in the worktree is removed, and not what another one uses", async () => {
    const gone = spawnSync("true", [], { timeout: 100_000, killSignal: "SIGKILL" }).pid
    for (const pid of [gone, process.pid]) for (const name of [MEASURE, "tsl-measure-"]) put(`.tmp/${name}${pid}-abcdef/t/x`, "")
    put(".tmp/tsl-measure-notes/x", "")
    await startUntil(() => readdirSync(path.join(root, ".tmp")).length === 3, { select: () => false })
    expect(readdirSync(path.join(root, ".tmp")).sort()).toEqual([`${MEASURE}${process.pid}-abcdef`, `tsl-measure-${process.pid}-abcdef`, "tsl-measure-notes"])
  })

  it("a read-only folder in what a killed check left is removed too, and what cannot be removed is named and never switches the reuse off (T-P6-709)", async () => {
    const gone = spawnSync("true", [], { timeout: 100_000, killSignal: "SIGKILL" }).pid
    const select = (file: string) => file === LEAF
    expect((await start({ select })).alone.size).toBe(1)
    const deep = `.tmp/tsl-measure-${gone}-abcdef/t/of-a-test/entries`
    put(`${deep}/x`, "")
    symlinkSync(root, path.join(root, `${deep}/link`))
    chmodSync(path.join(root, deep), 0o500)
    try {
      expect((await startUntil(() => readdirSync(path.join(root, ".tmp")).length === 0, { select })).reused.size).toBe(1)
      expect(readdirSync(path.join(root, ".tmp"))).toEqual([])
    } finally {
      // Else nothing can remove the folder of this test, and the runner says only that.
      if (existsSync(path.join(root, deep))) chmodSync(path.join(root, deep), 0o700)
    }

    put(`.tmp/tsl-measure-${gone}-ghijkl/t/x`, "")
    chmodSync(path.join(root, ".tmp"), 0o500)
    const lines: string[] = []
    try {
      const said = () => lines.some((line) => line.includes("cannot be removed and stays"))
      expect((await startUntil(said, { select, log: (line: string) => lines.push(line) })).reused.size).toBe(1)
    } finally {
      chmodSync(path.join(root, ".tmp"), 0o700)
    }
    expect(lines.filter((line) => line.includes("cannot be removed and stays"))).toEqual([expect.stringContaining(`.tmp/tsl-measure-${gone}-ghijkl: EACCES`)])
    expect(lines.join("\n")).not.toContain("every test file runs in vitest")
  })

  it("a test that uses a build of Lean older than its sources leaves no key", async () => {
    const PROGRAM = '\n[[lean_exe]]\nname = "say"\nsrcDir = "lean"\nroot = "Say"\n'
    put("lakefile.toml", `${readFileSync(path.join(root, "lakefile.toml"), "utf8")}${PROGRAM}`)
    put("lean/Say.lean", 'def main : IO Unit := IO.println "7"\n')
    test(LEAF, '  expect(execFileSync(".lake/build/bin/say", { encoding: "utf8" })).toBe("7\\n")')
    const select = (file: string) => file === LEAF
    const build = () => {
      const { exit, lines } = processToolchain(resolveLake()).build(root, ["say"])
      expect(exit, lines.join("\n")).toBe(0)
    }
    build()
    await start({ select })
    expect((await start({ select })).reused.size).toBe(1)
    // The old program still says 7; the sources do not.
    put("lean/Say.lean", 'def main : IO Unit := IO.println "8"\n')
    expect((await start({ select })).alone.size).toBe(1)
    expect(out).toContainEqual(expect.stringMatching(/alone, \d+ MiB, no key: read a build of Lean that is not made from the sources \(Say\)$/))
    build()
    const after = await start({ select })
    expect(after.reused.size).toBe(0)
  })

  /** Runs LEAF, which reads `read`, and calls `edit` when it has started and `undo` before it ends. */
  const during = async (body: string, edit: () => void, undo: () => void, first = "") => {
    // The signals are in the folder of the run itself, which is no input.
    const wait = (name: string) => `  while (!fs.existsSync(\`\${process.env.TMPDIR}/${name}\`)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)\n`
    const say = (name: string) => `  fs.writeFileSync(\`\${process.env.TMPDIR}/${name}\`, "")\n`
    test(LEAF, `${first}${say("started")}${wait("edited")}${body}\n${say("read")}${wait("undone")}`)
    let over = false
    const until = async (name: string) => {
      // Where the tracer cannot run (under another one) the file is red at once, and this row must be too.
      while (!over) {
        const [place] = globSync(path.join(root, `.tmp/${MEASURE}*/t`, name))
        if (place !== undefined) return path.dirname(place)
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      throw new Error(`the run ended before it said "${name}": ${out.join("\n")}`)
    }
    const run = start({ select: (file) => file === LEAF }).finally(() => (over = true))
    const place = await until("started")
    edit()
    writeFileSync(path.join(place, "edited"), "")
    await until("read")
    undo()
    writeFileSync(path.join(place, "undone"), "")
    const done = await run
    expect(names(done.alone), out.join("\n")).toEqual([LEAF])
    return out.join("\n")
  }
  const DEEP = '"packages/p/src/deep.ts"'
  const index = () => path.join(root, "node_modules/dep/index.js")
  it.each<readonly [string, string, () => void, () => void, string]>([
    ["a file that is edited and put back", `  fs.readFileSync(${DEEP})`, () => put("packages/p/src/deep.ts", "8"), () => put("packages/p/src/deep.ts", "export const deep = 7\n"), "packages/p/src/deep.ts"],
    ["a file that comes and goes", '  fs.existsSync("packages/p/src/new.ts")', () => put("packages/p/src/new.ts", ""), () => rmSync(path.join(root, "packages/p/src/new.ts")), "packages/p/src/new.ts"],
    ["a folder that is moved away and back", `  fs.existsSync(${DEEP})`, () => renameSync(path.join(root, "packages/p/src"), path.join(dir, "away")), () => renameSync(path.join(dir, "away"), path.join(root, "packages/p/src")), "packages/p/src/deep.ts"],
    ["a link that is turned elsewhere and back", '  fs.readFileSync("packages/p/src/link")', () => rmSync(path.join(root, "packages/p/src/link")) ?? symlinkSync("leaf.ts", path.join(root, "packages/p/src/link")), () => rmSync(path.join(root, "packages/p/src/link")) ?? symlinkSync("deep.ts", path.join(root, "packages/p/src/link")), "packages/p/src/link"],
    ["an installed file that is edited and put back", '  fs.readFileSync("node_modules/dep/index.js")', () => writeFileSync(index(), "8"), () => writeFileSync(index(), "export const seven = 7\n"), "node_modules/dep/index.js"],
  ])("no key for a run beside %s", async (_, body, edit, undo, name) => {
    symlinkSync("deep.ts", path.join(root, "packages/p/src/link"))
    expect(await during(body, edit, undo)).toContain(`${name} changed while it ran`)
    expect(readRecord(store, LEAF)).toMatchObject({ key: null })
  })
  it("no key for a run that found a file, and did not while its folder was away: only the two answers say so", async () => {
    const [here, away] = [path.join(root, "packages/p/src"), path.join(dir, "away")]
    const asks = `  fs.existsSync(${DEEP})\n`
    expect(await during(asks, () => renameSync(here, away), () => renameSync(away, here), asks)).toContain("packages/p/src/deep.ts changed while it ran")
  })
  it("settings that change during the run are not in its key: the run had the old ones", async () => {
    const text = readFileSync(path.join(root, "vitest.config.ts"), "utf8")
    const other = text.replace("testTimeout: 30000", "testTimeout: 1")
    await during("", () => put("vitest.config.ts", other), () => {})
    const record = readRecord(store, LEAF)!
    const keyNow = () => keyMaker(worktree(root), sharedPart(root, environment()))(record)
    expect(record.key).not.toBe(keyNow())
    put("vitest.config.ts", text)
    expect(record.key).toBe(keyNow())
  })

  it.each([
    [`.vite/vitest/${"0a".repeat(20)}/results.json`, true],
    [`.vite/vitest/${"0a".repeat(20)}/other.json`, false],
    ["dep/results.json", false],
  ])("a change of node_modules/%s during the run is no change of the packages: %s", async (name, harmless) => {
    const file = `node_modules/${name}`
    put(file, "1")
    const said = await during(`  fs.readFileSync("${file}")`, () => put(file, "2"), () => put(file, "1"))
    expect(said.includes(`${file} changed while it ran`)).toBe(!harmless)
    expect(readRecord(store, LEAF)?.key === null).toBe(!harmless)
  })

  it("a module of Lean without a source leaves no key: only an old build has it", async () => {
    put(".lake/build/lib/lean/Gone.olean", "old")
    test(LEAF, '  expect(fs.readFileSync(".lake/build/lib/lean/Gone.olean", "utf8")).toBe("old")')
    expect((await start({ select: (file) => file === LEAF })).alone.size).toBe(1)
    expect(out[0]).toContain("no key: read a build of Lean that is not made from the sources (.lake/build/lib/lean/Gone.olean)")
  })

  it("packages that change during the run leave no record", async () => {
    test(LEAF, '  fs.writeFileSync("node_modules/dep/index.js", "export const seven = 9\\n")')
    const select = (file: string) => file === LEAF
    expect((await start({ select })).alone.size).toBe(1)
    expect(out).toContain("test-reuse: the packages changed during the run: no record is kept")
    expect(readRecord(store, LEAF)).toBeNull()
  })

  it("the Node that runs the tests is in the key, not only the one of the path", () => {
    const one = sharedPart(root, environment())
    expect(sharedPart(root, environment())).toBe(one)
    const own = Object.getOwnPropertyDescriptor(process, "versions")!
    try {
      Object.defineProperty(process, "versions", { ...own, value: { ...process.versions, node: "0" } })
      expect(sharedPart(root, environment())).not.toBe(one)
    } finally {
      Object.defineProperty(process, "versions", own)
    }
  })
})
