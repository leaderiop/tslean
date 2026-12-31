import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { QUICK_MEMORY } from "../scripts/lib/check-slots.mjs"
import { git, started, until, world, type World } from "./support/gate-world.ts"

/** T-P6-733: a gate stood still for the 42 to 62 s of its quick checks. */
describe("the long checks begin beside the quick ones", { timeout: 200_000 }, () => {
  const has = ({ work }: World, name: string): boolean => existsSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), `tsl-gate/${name}.json`))

  it("a suite begins while a quick check runs, and what judges the records waits for both", () => {
    const { gate, ran, after } = world({ "a/x": "1", "last/x": "1" })
    after("slow-quick", "end a")
    const { status, out } = gate()
    expect(status, out).toBe(0)
    const lines = ran()
    expect(lines.indexOf("start a")).toBeLessThan(lines.indexOf("end slow-quick"))
    expect(lines.indexOf("start judges")).toBeGreaterThan(lines.indexOf("end slow-quick"))
  })

  it("the queue knows of the quick checks while they run, and no longer", async () => {
    const { dir, start } = world({ "a/x": "1" })
    writeFileSync(path.join(dir, "hold-slow-quick"), "")
    writeFileSync(path.join(dir, "hold-a"), "")
    // A note goes away with its folder in two steps: one that has lost its file already is none, as for the queue.
    const read = (name: string): { mayTake: number; groups: number[]; pid: number }[] => {
      try {
        return [JSON.parse(readFileSync(path.join(dir, "slots", name, "owner.json"), "utf8"))]
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
        throw error
      }
    }
    const notes = () => (existsSync(path.join(dir, "slots")) ? readdirSync(path.join(dir, "slots")) : []).filter((name) => name.startsWith("beside-")).flatMap(read)
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => notes()[0]?.groups.length === 1)
    expect(notes()).toEqual([expect.objectContaining({ mayTake: QUICK_MEMORY, pid: child.pid })])
    rmSync(path.join(dir, "hold-slow-quick"))
    await until(() => notes().length === 0) // a suite still runs
    expect(child.exitCode).toBeNull()
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(0)
  })

  it("a gate that cannot write that note says so once and goes on", async () => {
    const { dir, gate } = world({ "a/x": "1" })
    writeFileSync(path.join(dir, "slots"), "a file at the place of the folder")
    const never = gate()
    expect(never.status, never.out).toBe(0)
    expect(never.out.match(/the queue does not know what memory the quick checks may take: /g)).toHaveLength(1)
    // The folder goes away while the checks run.
    const other = world({ "a/x": "1" })
    for (const file of ["hold-slow-quick", "hold-a"]) writeFileSync(path.join(other.dir, file), "")
    const child = other.start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const slots = path.join(other.dir, "slots")
    await until(() => existsSync(slots) && readdirSync(slots).some((name) => name.startsWith("beside-")))
    await until(() => other.ran().includes("start slow-quick"))
    renameSync(slots, `${slots}-gone`) // in one step: the gate writes into it meanwhile
    for (const file of ["hold-slow-quick", "hold-a"]) rmSync(path.join(other.dir, file))
    expect(await ended).toBe(0)
  })

  it("the build of Lean begins beside the quick checks, and no suite before it is green", () => {
    const made = world({ "a/x": "1", "lean/x": "1" })
    const { dir, gate, ran, after } = made
    after("slow-quick", "end lean-build")
    writeFileSync(path.join(dir, "red-lean-build"), "")
    expect(gate().status).toBe(1)
    const red = ran()
    expect(red.indexOf("end lean-build")).toBeLessThan(red.indexOf("end slow-quick"))
    expect(started(red)).not.toContain("a")
    rmSync(path.join(dir, "red-lean-build"))
    expect(gate().status).toBe(0)
    const lines = ran()
    expect(lines.indexOf("start a")).toBeGreaterThan(lines.indexOf("end lean-build"))
  })

  it("a red quick check ends a suite with all that it started, which leaves no record; the other quick checks and what was green stay", () => {
    const made = world({ "a/x": "1", "b/x": "1" })
    const { dir, gate, ran, after } = made
    for (const file of ["red-slow-quick", "slow", "hold-a"]) writeFileSync(path.join(dir, file), "")
    after("slow-quick", "start a", "end b")
    after("plan", "end slow-quick")
    const { status, out } = gate()
    expect(status, out).toBe(1)
    expect(out).toMatch(/^gate: ENDED {2}a {2}\d+ s: a quick check is not green$/m)
    expect(out).not.toMatch(/RED {2}a /)
    expect(["slow-quick", "plan", "b", "a"].filter((name) => has(made, name))).toEqual(["slow-quick", "plan", "b"])
    for (const file of ["red-slow-quick", "hold-a", "slow", "after-slow-quick", "after-plan"]) rmSync(path.join(dir, file))
    const lines = ran()
    expect(lines).toContain("end plan")
    expect(lines).not.toContain("end a")

    const next = gate()
    expect(next.status, next.out).toBe(0)
    const again = ran()
    expect(started(again).sort()).toEqual(["a", "slow-quick"])
    expect([...lines, ...again], "the child of the ended suite lived on").not.toContain("child of a")
  })

  it("no suite begins after a red quick check, also when the build of Lean was running", () => {
    const made = world({ "a/x": "1", "lean/x": "1" })
    const { dir, gate, ran, after } = made
    for (const file of ["red-slow-quick", "hold-lean-build"]) writeFileSync(path.join(dir, file), "")
    after("slow-quick", "start lean-build")
    const { status, out } = gate()
    expect(status, out).toBe(1)
    expect(started(ran()).sort()).toEqual(["lean-build", "plan", "slow-quick"])
    expect([has(made, "lean-build"), has(made, "a")]).toEqual([false, false])
  })
})
