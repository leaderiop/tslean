import { cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { compare, ending, isFresh, judge, justInstalled } from "../scripts/same-installation.mjs"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-729: main's check had old packages for a day, and no record of another worktree counted there. */
describe("the installed packages against those of a fresh installation", () => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "same-installation-")))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  let count = 0

  /** A worktree with the packages `names`. `over`: they were installed over older ones, an hour after the first time. */
  const tree = ({ names = ["a"], over = false, lock = "lock 1\n", bin = "" } = {}): string => {
    const root = path.join(dir, `tree-${++count}`)
    for (const name of names) {
      mkdirSync(path.join(root, "node_modules/.pnpm", name), { recursive: true })
      writeFileSync(path.join(root, "node_modules/.pnpm", name, "index.js"), name)
    }
    mkdirSync(path.join(root, "packages/x"), { recursive: true })
    writeFileSync(path.join(root, "packages/tsconfig.json"), "{}")
    writeFileSync(path.join(root, "packages/x/package.json"), JSON.stringify({ bin }))
    writeFileSync(path.join(root, "pnpm-lock.yaml"), lock)
    writeFileSync(path.join(root, "node_modules/.pnpm/lock.yaml"), lock)
    if (over) installedLater(root)
    return root
  }
  const installedLater = (root: string): void => {
    const later = statSync(path.join(root, "node_modules/.pnpm")).birthtimeMs / 1000 + 3600
    utimesSync(path.join(root, "node_modules/.pnpm/lock.yaml"), later, later)
  }
  /** The time is that of the files: a run that measures this test moves the calendar of its processes. */
  const asked = (root: string, place: string, later = 0): ReturnType<typeof judge> => judge(root, place, statSync(root).mtimeMs + later)
  const notes = (): string => path.join(dir, `notes-${++count}`)

  it("fresh is what was installed from nothing for this lock file; one installed over another and a copy are not", () => {
    expect(isFresh(tree())).toBe(true)
    expect(isFresh(tree({ over: true }))).toBe(false)
    const other = tree()
    writeFileSync(path.join(other, "pnpm-lock.yaml"), "lock 2\n")
    expect(isFresh(other)).toBe(false)
    const [from, copy] = [tree(), path.join(dir, "copy")]
    const before = statSync(path.join(from, "node_modules/.pnpm")).birthtimeMs / 1000 - 60
    utimesSync(path.join(from, "node_modules/.pnpm/lock.yaml"), before, before)
    cpSync(from, copy, { recursive: true, preserveTimestamps: true })
    expect(isFresh(copy)).toBe(false)
  })

  it("names a worktree with leftovers of an older installation, also when more worktrees have the same ones than have fresh packages", () => {
    const place = notes()
    const olds = [1, 2, 3].map(() => tree({ names: ["a", "old"], over: true }))
    for (const old of olds) expect(asked(old, place)).toBeNull() // nobody knows better yet
    const fresh = tree()
    expect(asked(fresh, place)).toMatchObject({ old: false, why: expect.stringMatching(/which of them are right is not known/) })
    const found = asked(olds[0]!, place)
    expect(found).toMatchObject({ old: true })
    expect(found?.why).toContain(`of ${olds[0]} are not those of a fresh installation (${fresh})`)
    expect(found?.why).toContain("Remove node_modules and packages/*/node_modules, then run pnpm install --frozen-lockfile")
    expect(asked(fresh, place)).not.toMatchObject({ old: true })
  })

  it("says nothing of an installation over another that gives the same, and nothing after the repair", () => {
    const place = notes()
    expect(asked(tree(), place)).toBeNull()
    expect(asked(tree({ over: true }), place)).toBeNull()
    const root = tree({ names: ["a", "old"], over: true })
    expect(asked(root, place)).toMatchObject({ old: true })
    rmSync(path.join(root, "node_modules/.pnpm/old"), { recursive: true })
    expect(asked(root, place)).toBeNull()
  })

  it("compares only worktrees with the same lock file and the same package.json files", () => {
    const place = notes()
    asked(tree(), place)
    expect(asked(tree({ names: ["b"], over: true, lock: "lock 2\n" }), place)).toBeNull()
    expect(asked(tree({ names: ["b"], over: true, bin: "x" }), place)).toBeNull()
    expect(asked(tree({ names: ["b"], over: true }), place)).toMatchObject({ old: true })
  })

  it("the notes of a lock file that nobody has used for a month go, and never those of this one", () => {
    const place = notes()
    const long = 40 * 24 * 3_600_000
    asked(tree(), place)
    asked(tree({ lock: "lock 2\n" }), place, long)
    expect(readdirSync(place)).toHaveLength(1)
    expect(asked(tree({ names: ["b"], over: true, lock: "lock 2\n" }), place, long)).toMatchObject({ old: true })
  })

  it("a fresh installation is never old: two that differ are said, and an old one like either of them is right", () => {
    const [one, two] = [{ root: "/1", packages: "p", fresh: true }, { root: "/2", packages: "q", fresh: true }]
    expect(compare(one, [two])).toMatchObject({ old: false, why: expect.stringMatching(/both were installed from nothing: tell the owner/) })
    expect(compare({ root: "/3", packages: "q", fresh: false }, [one, two])).toBeNull()
    expect(compare({ root: "/3", packages: "r", fresh: false }, [one, two])).toMatchObject({ old: true })
  })

  it("only a gate and main's check stop, and only for old packages; every other run is told and goes on", () => {
    const [old, unsure] = [{ old: true, why: "w" }, { old: false, why: "w" }]
    expect(ending(old, true)).toEqual({ code: 3, out: "w\n", err: "" })
    for (const [found, stops] of [[old, false], [unsure, true], [unsure, false]] as const) expect(ending(found, stops)).toEqual({ code: 0, out: "", err: "same-installation: LOOK: w\n" })
    expect(ending(null, true)).toEqual({ code: 0, out: "", err: "" })
  })

  it("whoever has just installed stops for every doubt, and old packages elsewhere are none (T-P6-738)", () => {
    const place = notes()
    asked(tree({ names: ["a", "old"], over: true }), place)
    expect(justInstalled(tree(), place)).toBeNull()
    expect(justInstalled(tree({ over: true }), place)).toMatch(/not those of pnpm-lock.yaml/)
    expect(justInstalled(tree({ names: ["a", "b"] }), place)).toMatch(/both were installed from nothing/)
    const none = tree()
    rmSync(path.join(none, "node_modules"), { recursive: true })
    expect(justInstalled(none, place)).toMatch(/no packages are installed/)
    expect(run(tree(), {}, "--just-installed")).toMatchObject({ code: 0, stdout: "" })
    expect(run(none, {}, "--just-installed")).toMatchObject({ code: 3, stdout: "same-installation: no packages are installed\n" })
  })

  const command = path.resolve("scripts/same-installation.mjs")
  const env = { PATH: process.env.PATH, XDG_CACHE_HOME: path.join(dir, "cache"), TSL_CHECK_PROFILE: "ci" }

  const run = (cwd: string, more: Record<string, string>, ...args: string[]) => runCommand(process.execPath, [command, ...args], { cwd, env: { ...env, ...more } })

  it.each(["scripts/gate.mjs", "scripts/gate-together.mjs", "tslean-sentinel/sentinel.sh"])("below %s the command stops with the reason", (name) => {
    const file = path.join(dir, name)
    mkdirSync(path.dirname(file), { recursive: true })
    // Only the command line of the process above says what it is.
    const shell = name.endsWith(".sh")
    writeFileSync(file, shell ? `"$1" "$2"\nexit $?\n` : `import { spawnSync } from "node:child_process"\nprocess.exitCode = spawnSync(process.argv[2], [process.argv[3]], { stdio: "inherit" }).status\n`)
    const run = (cwd: string, more = {}) => runCommand(shell ? "/bin/bash" : process.execPath, [file, process.execPath, command], { cwd, env: { ...env, ...more } })
    const [fresh, old] = [tree(), tree({ names: ["a", "old"], over: true })]
    expect(run(fresh)).toMatchObject({ code: 0, stdout: "", stderr: "" })
    expect(run(old)).toMatchObject({ code: 3, stdout: expect.stringMatching(/are not those of a fresh installation/), stderr: "" })
    expect(run(old, { TSL_CHECK_PROFILE: "local" }), "it keeps no records").toMatchObject({ code: 0, stdout: "", stderr: "" })
    // The packages of a linked folder are those of another worktree.
    const linked = tree()
    rmSync(path.join(linked, "node_modules"), { recursive: true })
    symlinkSync(path.join(old, "node_modules"), path.join(linked, "node_modules"))
    expect(run(linked)).toMatchObject({ code: 0, stdout: "", stderr: "" })
  })
})
