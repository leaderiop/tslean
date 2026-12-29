import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { endRunning, greenFiles, judgeByTests, runApart, STEP_LANES } from "../scripts/lib/step-lanes.mjs"

const REPO = path.resolve(import.meta.dirname, "..")
let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "tsl-lanes-"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const module = (name: string, body: string) => {
  const file = path.join(dir, name)
  writeFileSync(file, `import { spawnSync } from "node:child_process"\nimport { existsSync, writeFileSync } from "node:fs"\nexport const title = "x"\nexport ${body}\n`)
  return file
}
const wait = `const wait = (file) => { for (const end = Date.now() + 20000; !existsSync(file);) { if (Date.now() > end) throw new Error("alone"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10) } }`

describe("a step in a process of its own", () => {
  it.each<[string, string, number | undefined, number]>([
    ["returns 0", "const run = () => 0", 0, 0],
    ["returns 0 later", "const run = async () => 0", 0, 0],
    ["returns another number", "const run = () => 3", 3, 3],
    ["returns nothing: green, and no record", "const run = () => {}", undefined, 0],
    ["returns what is no number", "const run = () => true", undefined, 0],
    ["throws", 'const run = () => { throw new Error("it broke") }', undefined, 1],
    ["sets an exit code and returns 0", "const run = () => { process.exitCode = 4; return 0 }", 0, 4],
    ["ends the process", "const run = () => process.exit(5)", undefined, 5],
    ["is ended by a signal", 'const run = () => process.kill(process.pid, "SIGKILL")', undefined, 128],
  ])("%s", async (_, body, returned, status) => {
    expect(await runApart(module("s.mjs", body))).toMatchObject({ returned, status })
  })

  it("its output is whole, also what its commands write, and a failure says why", async () => {
    const { output } = await runApart(module("s.mjs", `const run = () => { console.log("x".repeat(3e5)); spawnSync("sh", ["-c", "echo told; echo wrong >&2"], { stdio: "inherit" }); throw new Error("it broke") }`))
    expect(output.slice(0, 3e5)).toBe("x".repeat(3e5))
    expect(output.slice(3e5)).toMatch(/^\ntold\nwrong\n[^]*Error: it broke/)
  })

  it("two that block their process run at the same time: each waits for the other", async () => {
    const [a, b] = ["a", "b"].map((name) => path.join(dir, name))
    const step = (name: string, mine: string, other: string) => runApart(module(name, `const run = () => { writeFileSync(${JSON.stringify(mine)}, ""); wait(${JSON.stringify(other)}); return 0 }\n${wait}`))
    expect(await Promise.all([step("1.mjs", a!, b!), step("2.mjs", b!, a!)])).toMatchObject([{ status: 0 }, { status: 0 }])
  })

  it("when the check ends, what the step started ends too", async () => {
    const pid = path.join(dir, "pid")
    const running = runApart(module("s.mjs", `const run = () => { spawnSync("sh", ["-c", 'echo $$ > "$0.new"; mv "$0.new" "$0"; exec sleep 60', ${JSON.stringify(pid)}]); return 0 }`))
    while (!existsSync(pid)) await new Promise((resolve) => setTimeout(resolve, 10))
    endRunning()
    expect(await running).toMatchObject({ status: 128, returned: undefined })
    const state = () => { try { return readFileSync(`/proc/${readFileSync(pid, "utf8").trim()}/stat`, "utf8").replace(/^.*\) (.).*$/s, "$1") } catch { return "gone" } }
    await expect.poll(state).toMatch(/^(?:gone|Z)$/)
    endRunning() // It has ended: nothing happens.
  })
})

describe("a step that the tests judge", () => {
  const FILE = "packages/translate/test/unsound-programs.test.ts"
  const counts = (passed: number, failed = 0, skipped = 0) => ({ passed, failed, skipped })
  const judge = (given: Partial<Parameters<typeof greenFiles>[0]>, known: { id: string }[] = []) => judgeByTests(FILE, greenFiles({ reused: new Map(), alone: new Map(), results: new Map(), ...given }), known)

  it("is green when the file was reused, or green alone or in vitest", () => {
    expect(judge({ reused: new Map([[FILE, counts(2)]]) })).toBeNull()
    expect(judge({ alone: new Map([[FILE, counts(2)]]) })).toBeNull()
    expect(judge({ results: new Map([[FILE, { green: true, counts: counts(2) }]]) })).toBeNull()
  })
  it("is red when no test of the file ran, whatever found it green", () => {
    const none = new Map([[FILE, counts(0, 0, 9)]])
    for (const given of [{ reused: none }, { alone: none }, { flakes: true, results: new Map([[FILE, { green: false, counts: counts(0, 0, 9) }]]) }]) expect(judge(given)).toContain("did not find")
  })
  it("is red when the file was red, was not there, or had no test that ran", () => {
    for (const results of [new Map(), new Map([[FILE, { green: false, counts: counts(9, 1) }]]), new Map([[FILE, { green: true, counts: counts(0, 0, 9) }]]), new Map([["tests/other.test.ts", { green: true, counts: counts(2) }]])]) {
      expect(judge({ results })).toBe(`the tests of this check did not find ${FILE} green`)
    }
  })
  it("a red file is green when it was green again alone", () => {
    expect(judge({ flakes: true, results: new Map([[FILE, { green: false, counts: counts(9, 1) }]]) })).toBeNull()
  })
  it("a known failure is no green one: the tests pass with it", () => {
    const reused = new Map([[FILE, counts(2)]])
    expect(judge({ reused }, [{ id: `${FILE} > a program` }])).toBe(`${FILE} is in the list of known failures`)
    expect(judge({ reused }, [{ id: "tests/other.test.ts > a program" }])).toBeNull()
  })
})

describe("the modules of scripts/check-steps", () => {
  const folder = path.join(REPO, "scripts/check-steps")
  const files = readdirSync(folder).filter((name) => name.endsWith(".mjs"))

  it("those that build with Lake have no lane, so that they run one after the other before the tests", async () => {
    const lanes = new Map(await Promise.all(files.map(async (name) => [name, ((await import(pathToFileURL(path.join(folder, name)).href)) as { lane?: string }).lane] as const)))
    const building = files.filter((name) => /\bresolveLake\b/.test(readFileSync(path.join(folder, name), "utf8")))
    expect(building.length).toBeGreaterThanOrEqual(6)
    for (const name of building) expect(lanes.get(name), name).toBeUndefined()
    for (const [name, lane] of lanes) expect([undefined, ...STEP_LANES], name).toContain(lane)
  })

  it.each(["73-construct-coverage", "89-unsound-programs"])("%s is judged by the file that it runs under `--step`", async (name) => {
    const step = (await import(pathToFileURL(path.join(folder, `${name}.mjs`)).href)) as { judgedBy: string; VITEST_ARGV: readonly string[] }
    expect(step.VITEST_ARGV.slice(1)).toEqual(["run", step.judgedBy])
    expect(existsSync(path.join(REPO, step.judgedBy))).toBe(true)
  })

  it.each([
    ['export const lane = "beside-tets"', "11-x.mjs: no lane is called beside-tets, only beside-builds and beside-tests"],
    ['export const judgedBy = "tests/no-such.test.ts"', "11-x.mjs: there is no test file tests/no-such.test.ts"],
  ])("a module with %s is refused", (line, said) => {
    const steps = path.join(dir, "steps")
    mkdirSync(steps)
    writeFileSync(path.join(steps, "11-x.mjs"), `${line}\nexport const title = "x"\nexport const run = () => 0\n`)
    const { status, stderr } = spawnSync(process.execPath, ["scripts/run-check.mjs", "--step", "11-x"], { cwd: REPO, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: { ...process.env, TSL_CHECK_STEPS_DIR: steps, TSL_SLOT_DIR: path.join(dir, "slots") } })
    expect(status).toBe(1)
    expect(stderr).toContain(said)
  })
})
