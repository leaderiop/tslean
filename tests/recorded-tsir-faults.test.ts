import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { REPO, packRecording, programRequest, recordingFile, recordingName } from "../packages/translate/test/support/recorded-program.ts"
import { CONFIG, DIRECTORY, LIST, NAME, TEST, copy, problems, scratch, text, useScratch } from "./support/recorded-tsir-copy.ts"
import { ROW_OF_COMMANDS_MS, runCommand } from "./support/run-command.mjs"

/** T-P6-363 (D-33): a stale recording would make a green test a lie. This plants each kind of fault in a copy and sees it reported with the
 * command that puts it right. That the committed recordings are what the front end gives now is `recorded-tsir-fresh-*.test.ts`. */
useScratch()

/** The dearest command here uses 12 s. Beside two gates it took more than 100 s by the clock (T-P6-869). */
const PROCESSOR_MS = 60_000

describe("the check sees each fault and names the command", { timeout: 120_000 }, () => {
  it("control: a copy with no fault passes, however its bytes were compressed", async () => {
    const dir = copy()
    expect(await problems(dir)).toEqual([])
    writeFileSync(join(dir, recordingFile(NAME)), Buffer.from(packRecording(`${text(dir)}`)))
    expect(await problems(dir)).toEqual([])
  })

  it("a stale recording: the first difference and `--all`", async () => {
    const dir = copy()
    const stale = text(dir).replace(/"name":"after"/, '"name":"afterwards"')
    expect(stale).not.toBe(text(dir))
    writeFileSync(join(dir, recordingFile(NAME)), packRecording(stale))
    const [problem, ...more] = await problems(dir)
    expect(more).toEqual([])
    expect(problem).toMatch(/^stale recording .*of packages\/translate\/test\/fixtures\/constant-line-sites\/tsconfig\.json for packages\/translate\/test\/constant-line-sites\.test\.ts/)
    expect(problem).toMatch(/first at \.result\..*: "afterwards" is now "after"/)
    expect(problem).toContain("node scripts/record-tsir.mjs --all")
  })

  it("a recording whose keys are in another order, or that cannot be read, is stale too", async () => {
    const dir = copy()
    const document = JSON.parse(text(dir)) as { result: Record<string, unknown> }
    const { program, ...rest } = document.result
    writeFileSync(join(dir, recordingFile(NAME)), packRecording(`${JSON.stringify({ ...document, result: { ...rest, program } })}\n`))
    expect(await problems(dir)).toEqual([expect.stringContaining("first at the order of its keys")])
    writeFileSync(join(dir, recordingFile(NAME)), "damaged")
    expect(await problems(dir)).toEqual([expect.stringMatching(/^stale recording [^]*record-tsir\.mjs --all$/)])
  })

  it("a missing recording: its program, its test and the command", async () => {
    const dir = copy()
    rmSync(join(dir, recordingFile(NAME)))
    expect(await problems(dir)).toEqual([`missing recording of ${CONFIG} for ${TEST} (the program is new or was edited). Make it with\n    node scripts/record-tsir.mjs`])
    // a program its test writes itself can only be made by running the test
    writeFileSync(join(dir, LIST), JSON.stringify([{ recording: NAME }]))
    expect(await problems(dir)).toEqual([expect.stringContaining(`node scripts/record-tsir.mjs ${TEST}`)])
    writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: "packages/translate/test/fixtures/gone/tsconfig.json" }]))
    expect(await problems(dir)).toEqual([expect.stringMatching(/asks for .*gone\/tsconfig\.json: .*no such tsconfig[^]*record-tsir\.mjs packages/)])
  })

  it("an unused recording, a foreign file and a list without a test", async () => {
    const dir = copy()
    const other = recordingFile("0".repeat(64))
    copyFileSync(join(dir, recordingFile(NAME)), join(dir, other))
    writeFileSync(join(dir, "notes.txt"), "")
    writeFileSync(join(dir, NAME), "")
    writeFileSync(join(dir, "requests/translate/no-such.json"), "[]")
    const found = await problems(dir)
    expect(found).toHaveLength(4)
    for (const [i, start] of ["unused recording", "unused recording", "unused recording", "unused list"].entries()) expect(found[i]).toMatch(new RegExp(`^${start} [^]*Drop it with\\n    node scripts/record-tsir\\.mjs$`))
    expect(found.join()).toContain(other)
    expect(found.join()).toContain("notes.txt")
  })

  it("the recording of another program under this name", async () => {
    const dir = copy()
    const other = readdirSync(DIRECTORY).find((file) => file.endsWith(".json.gz") && file !== recordingFile(NAME))!
    copyFileSync(join(DIRECTORY, other), join(dir, recordingFile(NAME)))
    expect(await problems(dir)).toEqual([expect.stringContaining("it is the recording of another program")])
  })

  it("a program that cannot be recorded any more", async () => {
    const dir = copy()
    const request = { tsconfig: CONFIG, illTyped: true } as const
    writeFileSync(join(dir, LIST), JSON.stringify([request]))
    writeFileSync(join(dir, recordingFile(recordingName(request))), packRecording(text(dir).replace(`"${CONFIG}"`, `"${CONFIG}","illTyped":true`)))
    rmSync(join(dir, recordingFile(NAME)))
    expect(await problems(dir)).toEqual([expect.stringMatching(/^packages\/translate\/.* cannot be recorded any more: .*TypeScript accepts it/)])
  })

  it("the command: exit 1 with the reason for a program it cannot record, and what it can record is made all the same", { timeout: ROW_OF_COMMANDS_MS }, () => {
    const dir = copy()
    writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: CONFIG, illTyped: true }, { tsconfig: CONFIG }]))
    const good = text(dir)
    rmSync(join(dir, recordingFile(NAME)))
    const run = runCommand(process.execPath, ["scripts/record-tsir.mjs", "--directory", dir, "--jobs", "1"], { cwd: REPO, processorMs: PROCESSOR_MS })
    expect([run.code, run.stdout, run.stderr]).toEqual([1, expect.stringContaining("1 recording(s) written"), expect.stringMatching(/^record-tsir: packages\/translate\/.*TypeScript accepts it/)])
    expect(text(dir)).toBe(good)
  })

  it("the command: exit 1 with the problem, then it is put right, then exit 0; a repair does not touch what is good", { timeout: ROW_OF_COMMANDS_MS }, () => {
    const dir = copy()
    const run = (...args: string[]) => runCommand(process.execPath, ["scripts/record-tsir.mjs", ...args, "--directory", dir, "--jobs", "1"], { cwd: REPO, processorMs: PROCESSOR_MS })
    const good = text(dir)
    writeFileSync(join(dir, recordingFile(NAME)), packRecording(good.replace(/"name":"after"/, '"name":"afterwards"')))
    writeFileSync(join(dir, "notes.txt"), "")
    const red = run("--check")
    expect([red.code, red.stdout]).toEqual([1, expect.stringContaining("2 problem(s)")])
    expect(red.stderr).toContain("stale recording")
    // without `--all` only the missing and the unused are put right
    expect(run().stdout).toContain("0 recording(s) written, 1 dropped")
    expect(run("--check").code).toBe(1)
    expect(run("--all").stdout).toContain("1 recording(s) written, 0 dropped")
    expect(text(dir)).toBe(good)
    expect(run("--all").stdout).toContain("0 recording(s) written, 0 dropped")
    expect(run("--check").code).toBe(0)
    rmSync(join(dir, recordingFile(NAME)))
    expect(run().stdout).toContain("1 recording(s) written")
    expect(text(dir)).toBe(good)
    for (const wrong of [["--al"], ["--all", TEST], ["--jobs", "0"], ["packages/translate/test/funs.test.ts"]]) expect(run(...wrong).code, wrong.join(" ")).toBe(2)
  })
})

it("a test file run by the script makes its recording and its list, the same as the committed ones", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const dir = scratch()
  const run = (...args: string[]) => runCommand(process.execPath, ["scripts/record-tsir.mjs", ...args, "--directory", dir, "--jobs", "1"], { cwd: REPO, processorMs: PROCESSOR_MS })
  const made = run(TEST)
  expect([made.code, made.stdout], made.stderr).toEqual([0, expect.stringContaining(`${TEST} asks for 1 program(s)`)])
  expect(text(dir)).toBe(text(DIRECTORY))
  expect(readFileSync(join(dir, LIST), "utf8")).toBe(readFileSync(join(DIRECTORY, LIST), "utf8"))
  // an entry the test does not ask for leaves the list with the next run
  writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: CONFIG }, { tsconfig: "packages/translate/test/fixtures/loops/tsconfig.json" }]))
  expect(run(TEST).code).toBe(0)
  expect(readFileSync(join(dir, LIST), "utf8")).toBe(readFileSync(join(DIRECTORY, LIST), "utf8"))
})

it("after a red run the list keeps what it had, and a recording that cannot be read is made again", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const dir = copy()
  const foreign = "requests/translate/unnamed-union-across-modules.json"
  const foreignFile = join(dir, recordingFile(recordingName((JSON.parse(readFileSync(join(DIRECTORY, foreign), "utf8")) as ReturnType<typeof programRequest>[])[0]!)))
  copyFileSync(join(DIRECTORY, foreign), join(dir, foreign))
  writeFileSync(foreignFile, "damaged too")
  const run = () => runCommand(process.execPath, ["scripts/record-tsir.mjs", TEST, "--directory", dir, "--jobs", "1"], { cwd: REPO, processorMs: PROCESSOR_MS })
  const good = text(dir)
  const other = { tsconfig: "packages/translate/test/fixtures/loops/tsconfig.json" }
  writeFileSync(join(dir, LIST), JSON.stringify([other]))
  // the document of this program with another answer: it can be read, and the test is red with it
  writeFileSync(join(dir, recordingFile(NAME)), packRecording(good.replaceAll('"status":"extracted"', '"status":"refused"')))
  const red = run()
  expect([red.code, red.stderr]).toEqual([1, expect.stringContaining("the tests are red")])
  expect(JSON.parse(readFileSync(join(dir, LIST), "utf8"))).toEqual([{ tsconfig: CONFIG }, other])
  writeFileSync(join(dir, recordingFile(NAME)), "damaged")
  expect(run().code).toBe(0)
  expect(text(dir)).toBe(good)
  expect(readFileSync(foreignFile, "utf8"), "the recording of another test is not this run's").toBe("damaged too")
  expect(JSON.parse(readFileSync(join(dir, LIST), "utf8"))).toEqual([{ tsconfig: CONFIG }])
})

it("a test file fails at its end when it did not ask for all of its list", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const dir = scratch()
  symlinkSync(join(REPO, "node_modules"), join(dir, "node_modules"))
  const test = "packages/translate/test/no-such.test.ts"
  const run = (list: readonly unknown[]) => {
    mkdirSync(join(dir, "requests/translate"), { recursive: true })
    writeFileSync(join(dir, "requests/translate/no-such.json"), JSON.stringify(list))
    writeFileSync(join(dir, "a.test.ts"), `import { it } from "vitest"
import { recordings } from ${JSON.stringify(join(REPO, "packages/translate/test/support/recorded-tsir.ts"))}
recordings(${JSON.stringify(new URL(`../${test}`, import.meta.url).href)}, { directory: ${JSON.stringify(dir)}, collect: undefined })
it("asks for nothing", () => {})
`)
    return runCommand(process.execPath, [join(REPO, "node_modules/vitest/vitest.mjs"), "run", "--cache=false", "--root", dir], { cwd: dir, processorMs: PROCESSOR_MS })
  }
  const green = run([])
  expect(green.code, `${green.stdout}${green.stderr}`).toBe(0)
  const red = run([{ tsconfig: CONFIG }])
  expect(red.code).toBe(1)
  expect(`${red.stdout}${red.stderr}`).toContain(`${test} no longer asks for`)
})
