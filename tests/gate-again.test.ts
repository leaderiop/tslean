import { existsSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DONE, git, world, type World } from "./support/gate-world.ts"

/** T-P6-730: a gate wrote its logs over those of the gate before, so nobody could say why 83,500 s of green checks ran again. */
describe("why a check runs again", { timeout: 120_000 }, () => {
  const again = (out: string): string[] => out.split("\n").filter((line) => line.startsWith("gate: AGAIN")).map((line) => line.replaceAll(/\b[0-9a-f]{9}\b/g, "<commit>").replaceAll(/\d+ s/g, "<n> s"))
  const folder = ({ work }: World): string => path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate/before")
  const reuse = "test-reuse: no record counts for 9 files: 8 × the packages changed; 1 × the scripts changed"

  it("says of each how it ended, which files changed and why no record counts; and nothing of what stays, or runs for the first time", () => {
    const made = world({ "a/x": "1", "b/x": "1" })
    const { dir, work, gate, commit } = made
    writeFileSync(path.join(dir, "red-b"), "")
    const first = gate()
    expect(first).toMatchObject({ status: 1 })
    expect(again(first.out)).toEqual([])

    rmSync(path.join(dir, "red-b"))
    writeFileSync(path.join(dir, "uses-a"), `${reuse}\ntest-reuse: 9 test files: 0 reused`)
    commit(work, { "a/x": "2", ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`a/y${n}`, ""])) })
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(again(out).filter((line) => /AGAIN {2}[ab]:/.test(line)).sort()).toEqual([
      `gate: AGAIN  a: it was green in <n> s at <commit>; 6 file(s) that it reads changed: a/x, a/y1, a/y2, a/y3, a/y4, …; ${reuse.slice("test-reuse: ".length)}`,
      "gate: AGAIN  b: it was RED in <n> s at <commit>; no file that it reads changed",
    ])
    expect(again(gate().out)).toEqual([]) // everything is kept
  })

  it("the log of the run before stays under the time it ended, for 7 days", () => {
    const made = world({ "a/x": "1" })
    const { work, gate, commit } = made
    writeFileSync(path.join(made.dir, "uses-a"), "the first run")
    gate()
    expect(existsSync(folder(made))).toBe(false)
    writeFileSync(path.join(made.dir, "uses-a"), "the second run")
    commit(work, { "a/x": "2" })
    gate()
    const ofA = (): string[] => readdirSync(folder(made)).filter((name) => /^a\.\d{4}-\d\d-\d\dT[\d.-]+Z\.log$/.test(name))
    expect(ofA()).toHaveLength(1)
    const kept = path.join(folder(made), ofA()[0]!)
    expect(readFileSync(kept, "utf8")).toContain("the first run")
    expect(readFileSync(path.join(folder(made), "../a.log"), "utf8")).toContain("the second run")
    const long = readdirSync(folder(made)).length
    utimesSync(kept, 0, 0)
    commit(work, { "a/x": "3" })
    gate()
    expect(existsSync(kept)).toBe(false)
    expect(readdirSync(folder(made)).length).toBeGreaterThanOrEqual(long)
    expect(readFileSync(path.join(folder(made), ofA()[0]!), "utf8")).toContain("the second run")
  })

  it("a log that cannot be kept is said, and the check goes on", () => {
    const made = world({ "a/x": "1" })
    made.gate()
    writeFileSync(folder(made), "a file where the folder should be")
    made.commit(made.work, { "a/x": "2" })
    const { status, out } = made.gate()
    expect(status, out).toBe(0)
    expect(out).toMatch(/^gate: the log of a before this run: EEXIST/m)
    expect(out).toContain("green  a ")
  })

  it("nothing is said once the change has landed, also when main moved below it; the next change of the worktree is a new one", () => {
    const { primary, work, gate, commit } = world({ "a/x": "1", ...DONE })
    gate()
    commit(primary, { ".plan/other": "1" }) // so what lands is a rebased commit
    const merged = gate("--merge")
    expect(merged.out).toContain("MERGED T-P0-01")
    git(work, "merge", "-q", "--ff-only", "main")
    commit(work, { "a/x": "2" })
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(out).toContain("green  a ")
    expect(again(out)).toEqual([])
  })
})
