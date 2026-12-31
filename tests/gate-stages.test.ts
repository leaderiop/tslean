import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { QUICK_MEMORY } from "../scripts/lib/check-slots.mjs"
import { DONE, git, started, until, world, type World } from "./support/gate-world.ts"
import { runCommand } from "./support/run-command.mjs"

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

describe("the check that leads (T-P6-794)", { timeout: 200_000 }, () => {
  const files = { "leads/x": "1", "a/x": "1" }

  it("nobody has prepared it: it goes first, the other long checks wait for it, and the short ones do not; when it is red they do not begin", () => {
    const { dir, gate, ran, after } = world(files)
    after("leads", "end a")
    writeFileSync(path.join(dir, "red-leads"), "")
    const red = gate()
    expect(red.status, red.out).toBe(1)
    expect(started(ran())).not.toContain("long")
    rmSync(path.join(dir, "red-leads"))
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(out).toContain("leads first, since nobody has prepared it for this tree (node scripts/gate.mjs --prepare): long wait for it")
    const lines = ran()
    expect(lines.indexOf("start long")).toBeGreaterThan(lines.indexOf("end leads"))
  })

  it.each([["compile Lean", "compiles"], ["make files", "makes"]])("two that %s, a short one and one that waits for the lead, still go one after the other", async (_, what) => {
    const { dir, start, ran } = world({ [`leads/${what}/x`]: "1" })
    writeFileSync(path.join(dir, `hold-${what}-for-60`), "")
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const lines: string[] = []
    const seen = (): string[] => (lines.push(...ran()), lines) // `ran` gives each line once
    await until(() => seen().includes("end long")) // the lead is green, so what waited for it may go
    expect(lines).toContain(`start ${what}-for-60`)
    expect(lines).not.toContain(`start ${what}-for-130`)
    rmSync(path.join(dir, `hold-${what}-for-60`))
    expect(await ended).toBe(0)
    expect(seen().indexOf(`start ${what}-for-130`)).toBeGreaterThan(lines.indexOf(`end ${what}-for-60`))
  })

  it("`--prepare` runs it alone, and the gate of another worktree takes the result, also when the plan has changed since, and lands with it", () => {
    const made = world({ ...files, ...DONE })
    const { dir, primary, work, gate, ran, commit } = made
    const other = path.join(dir, "other")
    git(primary, "worktree", "add", "-q", "--detach", other, git(work, "rev-parse", "HEAD"))
    const prepare = () => runCommand("node", ["scripts/gate.mjs", "--prepare"], { cwd: other, env: { ...process.env, GATE_NOTES: dir, TSL_SLOT_DIR: path.join(dir, "slots") } })
    const first = prepare()
    expect(first.code, first.stdout + first.stderr).toBe(0)
    expect(started(ran())).toEqual(["lean-build", "leads"])
    expect(prepare().stdout).toContain("kept   leads (green), prepared before")
    expect(ran()).toEqual([])
    commit(work, { ".plan/note.md": "1" })
    const judged = gate()
    expect(judged.status, judged.out).toBe(0)
    expect(judged.out).toMatch(/TAKEN {2}leads \(green\), prepared at [0-9a-f]{9} in .*\/other/)
    expect(judged.out).toContain("kept   leads (green)")
    expect(judged.out).not.toContain("wait for it")
    expect(started(ran())).not.toContain("leads")
    const landed = gate("--merge")
    expect(landed.status, landed.out).toBe(0)
  })

  it("a result of another tree, of other packages or a red one is not taken", () => {
    const { dir, work, gate, ran, commit } = world(files)
    const lock = path.join(work, "node_modules/.pnpm/lock.yaml")
    writeFileSync(path.join(dir, "red-leads"), "")
    expect(gate("--prepare").status).toBe(1)
    rmSync(path.join(dir, "red-leads"))
    expect(gate("--prepare").status).toBe(0)
    // This worktree has the result as its own too: only what every worktree has is asked here.
    const forget = () => rmSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate"), { recursive: true, force: true })
    forget()
    ran()
    expect(gate("--list").out).toContain("the gate takes leads as prepared, green")
    mkdirSync(path.dirname(lock), { recursive: true })
    writeFileSync(lock, "other packages")
    expect(gate("--list").out, "other packages").not.toContain("as prepared")
    rmSync(lock)
    commit(work, { "shared/other": "1" })
    expect(gate("--list").out, "another tree").not.toContain("as prepared")
    expect(gate().status).toBe(0)
    expect(started(ran())).toContain("leads")
  })
})

it("an early red of what judges the records ends no other check: they keep their results, the gate stays red, and after the repair only what the repair touches runs again (T-P6-794)", () => {
  const { dir, work, gate, ran, after, commit } = world({ "a/x": "1", "b/x": "1", "last/x": "1", ...DONE })
  for (const file of ["quick-a", "red-early"]) writeFileSync(path.join(dir, file), "")
  after("b", "end early")
  const { status, out } = gate()
  expect(status, out).toBe(1)
  expect(out).toContain("RED  judges, asked early: the gate is red at its end, and the other checks go on and keep their results")
  const lines = ran()
  expect(lines).toContain("end b")
  // It names every record that is wrong; it is green here, and the gate is red all the same.
  expect(lines.indexOf("start judges")).toBeGreaterThan(lines.indexOf("end b"))
  expect(gate("--list").out).toMatch(/^red +judges/m)
  expect(gate("--merge").out).toContain("red judges")
  rmSync(path.join(dir, "red-early"))
  ran()
  commit(work, { "last/x": "the row" })
  const next = gate()
  expect(next.status, next.out).toBe(0)
  expect(started(ran()).filter((name) => !name.startsWith("early"))).toEqual(expect.not.arrayContaining(["a", "b"]))
}, 200_000)
