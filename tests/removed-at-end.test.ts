/** T-P6-872: how a test file removes its folders (tests/support/removed-at-end.mjs). */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs"
import { unlink } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { describe, expect, it, vi } from "vitest"
import { MEASURE } from "../scripts/lib/test-record.mjs"
import { goesWithTheRun, removeAtEnd, removed, STILL_MS } from "./support/removed-at-end.mjs"
import { runCommand } from "./support/run-command.mjs"

const REPO = process.cwd()
const made: string[] = []
const locked: string[] = []
removeAtEnd(() => {
  for (const folder of locked.splice(0)) if (existsSync(folder)) chmodSync(folder, 0o700)
  return made.splice(0)
})
const newFolder = (): string => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "tsl-removed-"))
  made.push(folder)
  return folder
}
/** A folder with `count` files, half of them in a folder of their own. */
const filled = (count: number): string => {
  const folder = path.join(newFolder(), "filled")
  mkdirSync(path.join(folder, "in/it"), { recursive: true })
  for (let index = 0; index < count; index++) writeFileSync(path.join(folder, index % 2 === 0 ? "." : "in/it", `f${index}`), "")
  return folder
}

describe("a removal", () => {
  it("takes folders, files and links away, and not what a link names; what is not there is no error", async () => {
    const [folder, other] = [filled(5), filled(1)]
    symlinkSync(other, path.join(folder, "to-a-folder"))
    symlinkSync("nowhere", path.join(folder, "to-nothing"))
    const file = path.join(newFolder(), "file")
    writeFileSync(file, "")
    await removed([folder, path.join(other, "not-there"), file])
    expect([folder, file, path.join(other, "f0")].map((place) => existsSync(place))).toEqual([false, false, true])
  })

  it("a place that is a link itself goes, and what it names stays", async () => {
    const folder = newFolder()
    const named = path.join(folder, "named")
    const link = path.join(folder, "link")
    mkdirSync(named)
    writeFileSync(path.join(named, "kept"), "")
    symlinkSync(named, link)
    await removed([link])
    expect([readdirSync(folder), readdirSync(named)]).toEqual([["named"], ["kept"]])
  })

  it("that is slow and goes on is waited for, also when each step takes the whole time in which one has to come", async () => {
    const folder = filled(20)
    let [beats, ended] = [0, 0]
    let look = (): void => {}
    const watch = (given: () => void): (() => void) => ((look = given), () => void ended++)
    await removed([folder], { beats: watch, disk: { unlink: async (file: string) => (beats++, look(), unlink(file)) } })
    expect({ beats, ended, left: existsSync(folder) }).toEqual({ beats: 20, ended: 1, left: false })
  })

  it("that stands still is reported with its place, and takes nothing more away when it goes on later", async () => {
    const folder = filled(6)
    const asked: string[] = []
    let goOn = (): void => {}
    const stuck = async (file: string): Promise<void> => {
      asked.push(file)
      await new Promise<void>((resolve) => (goOn = resolve))
      await unlink(file)
    }
    let look = (): void => {}
    const all = removed([folder], { beats: (given) => ((look = given), () => {}), disk: { unlink: stuck } })
    await vi.waitFor(() => expect(asked).toHaveLength(1), 100_000)
    look()
    look()
    await expect(all).rejects.toThrow(`the removal of ${folder} stood still for 100 s at ${asked[0]!}, after 2 steps`)
    goOn()
    await vi.waitFor(() => expect(existsSync(asked[0]!)).toBe(false), 100_000)
    await new Promise((resolve) => setImmediate(resolve))
    expect(asked).toHaveLength(1)
  })

  it("is watched by the clock when nobody gives the beats", async () => {
    const folder = filled(1)
    await expect(removed([folder], { stillMs: 50, disk: { unlink: () => new Promise(() => {}) } })).rejects.toThrow(`the removal of ${folder} stood still for 0.05 s at ${folder}`)
    expect(STILL_MS).toBe(100_000)
  })

  it.skipIf(process.getuid?.() === 0)("that fails is reported, and the next folder is removed all the same", async () => {
    const [folder, next] = [filled(2), filled(2)]
    locked.push(path.join(folder, "in/it"))
    chmodSync(path.join(folder, "in/it"), 0o500)
    await expect(removed([folder, next])).rejects.toThrow(/^temporary files of this test file are left:\nEACCES.*in\/it\/f1/)
    expect([folder, next].map((place) => existsSync(place))).toEqual([true, false])
  })
})

it("only the folder of a run of one test file goes with the run", () => {
  const folder = mkdtempSync(path.join(newFolder(), `${MEASURE}${process.pid}-`))
  expect(goesWithTheRun(path.join(folder, "t"))).toBe(true)
  // A run of many files, a check, a folder in which several files run one after the other, and that of the user.
  for (const other of [`tr${process.pid}-AbCdEf/t`, `check-${process.pid}`, `${MEASURE}${process.pid}-modules-AbCdEf/t`, "tmp"]) expect(goesWithTheRun(path.join("/a", other)), other).toBe(false)
})

/** A run of vitest in which every hook has 1 ms. Each test file is green but for its end. */
describe("in a run of vitest", () => {
  const run = (end: string, temporary: string): { readonly code: number; readonly out: string; readonly left: readonly string[]; readonly asked: boolean } => {
    const dir = newFolder()
    symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules"))
    writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n')
    writeFileSync(path.join(dir, "vitest.config.ts"), 'export default { test: { hookTimeout: 1, include: ["*.test.ts"] } }\n')
    writeFileSync(path.join(dir, "a.test.ts"), `import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { removeAtEnd } from ${JSON.stringify(path.join(REPO, "tests/support/removed-at-end.mjs"))}
const folder = mkdtempSync(join(tmpdir(), "made-"))
mkdirSync(join(folder, "locked"))
for (let index = 0; index < 500; index++) writeFileSync(join(folder, "locked", "f" + index), "")
${end}
it("is green", () => expect(folder).toContain("made-"))
`)
    const at = path.join(dir, temporary)
    mkdirSync(at, { recursive: true })
    const { code, stdout, stderr } = runCommand(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, env: { ...process.env, TMPDIR: at } })
    const left = readdirSync(at).filter((name) => name.startsWith("made-"))
    for (const name of left) locked.push(path.join(at, name, "locked"))
    return { code, out: stripVTControlCharacters(stdout + stderr), left, asked: left.some((name) => existsSync(path.join(at, name, "asked"))) }
  }

  it("a removal under the clock of the hook turns the file red, and this one does not", () => {
    const before = run("afterAll(() => rmSync(folder, { recursive: true, force: true }))", "tmp")
    expect(before).toMatchObject({ code: 1, out: expect.stringContaining("Hook timed out in 1ms"), left: [] })
    const now = run("removeAtEnd(() => [folder])", "tmp")
    expect(now).toMatchObject({ code: 0, out: expect.stringContaining("Tests  1 passed"), left: [] })
  })

  it.skipIf(process.getuid?.() === 0)("one that fails turns it red, with the place", () => {
    const { code, out, left } = run('chmodSync(join(folder, "locked"), 0o500)\nremoveAtEnd(() => [folder])', "tmp")
    expect({ code, left: left.length }).toEqual({ code: 1, left: 1 })
    expect(out).toContain("temporary files of this test file are left:")
    expect(out).toContain("Tests  1 passed")
  })

  it("where the run of one file removes all, the file removes nothing, but is asked all the same: it may have to unlock a folder", () => {
    expect(run('removeAtEnd(() => (writeFileSync(join(folder, "asked"), ""), [folder]))', `${MEASURE}1-AbCdEf/t`)).toMatchObject({ code: 0, left: [expect.stringMatching(/^made-/)], asked: true })
  })
})
