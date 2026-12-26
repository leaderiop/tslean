import { spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { check, record } from "../scripts/record-tsir.mjs"
import { RECORDED_DIR, REPO, decodeRecording, packRecording, programRequest, recordingFile, recordingName, unpackRecording } from "../packages/translate/test/support/recorded-program.ts"

/** T-P6-363 (D-33): the translator's tests read recorded TSIR, so this is where a change of the front end is seen by them.
 * Every recording is made again and compared as a whole. A stale one would make a green test a lie: the second part
 * plants each kind of fault and sees it reported with the command that puts it right. */

const DIRECTORY = join(REPO, RECORDED_DIR)
const TEST = "packages/translate/test/constant-line-sites.test.ts"
const LIST = "requests/translate/constant-line-sites.json"
const CONFIG = "packages/translate/test/fixtures/constant-line-sites/tsconfig.json"
const NAME = recordingName(programRequest(CONFIG))

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const scratch = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "recorded-fresh-"))
  dirs.push(dir)
  return dir
}
/** A directory of recordings with the one of {@link TEST}. */
function copy(): string {
  const dir = scratch()
  for (const file of [LIST, recordingFile(NAME)]) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    copyFileSync(join(DIRECTORY, file), join(dir, file))
  }
  return dir
}
const text = (dir: string): string => unpackRecording(readFileSync(join(dir, recordingFile(NAME))))
const problems = async (dir: string): Promise<readonly string[]> => (await check(dir, 1)).problems

describe("the recorded TSIR of the translator's tests", () => {
  it("every recording is what the front end gives now, none is missing and none is unused", { timeout: 600_000 }, async () => {
    const { problems: found, recordings } = await check()
    expect(found, found.join("\n")).toEqual([])
    expect(recordings).toBe(readdirSync(DIRECTORY).filter((file) => file.endsWith(".json.gz")).length)
    expect(recordings).toBeGreaterThanOrEqual(3)
  })
})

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

  it("the command: exit 1 with the problem, then it is put right, then exit 0; a repair does not touch what is good", () => {
    const dir = copy()
    const run = (...args: string[]) => spawnSync(process.execPath, ["scripts/record-tsir.mjs", ...args, "--directory", dir, "--jobs", "1"], { cwd: REPO, encoding: "utf8" })
    const good = text(dir)
    writeFileSync(join(dir, recordingFile(NAME)), packRecording(good.replace(/"name":"after"/, '"name":"afterwards"')))
    writeFileSync(join(dir, "notes.txt"), "")
    const red = run("--check")
    expect([red.status, red.stdout]).toEqual([1, expect.stringContaining("2 problem(s)")])
    expect(red.stderr).toContain("stale recording")
    // without `--all` only the missing and the unused are put right
    expect(run().stdout).toContain("0 recording(s) written, 1 dropped")
    expect(run("--check").status).toBe(1)
    expect(run("--all").stdout).toContain("1 recording(s) written, 0 dropped")
    expect(text(dir)).toBe(good)
    expect(run("--all").stdout).toContain("0 recording(s) written, 0 dropped")
    expect(run("--check").status).toBe(0)
    rmSync(join(dir, recordingFile(NAME)))
    expect(run().stdout).toContain("1 recording(s) written")
    expect(text(dir)).toBe(good)
    for (const wrong of [["--al"], ["--all", TEST], ["--jobs", "0"], ["packages/translate/test/funs.test.ts"]]) expect(run(...wrong).status, wrong.join(" ")).toBe(2)
  })
})

it("a test file run by the script makes its recording and its list, the same as the committed ones", { timeout: 120_000 }, () => {
  const dir = scratch()
  const run = (...args: string[]) => spawnSync(process.execPath, ["scripts/record-tsir.mjs", ...args, "--directory", dir, "--jobs", "1"], { cwd: REPO, encoding: "utf8" })
  const made = run(TEST)
  expect([made.status, made.stdout], made.stderr).toEqual([0, expect.stringContaining(`${TEST} asks for 1 program(s)`)])
  expect(text(dir)).toBe(text(DIRECTORY))
  expect(readFileSync(join(dir, LIST), "utf8")).toBe(readFileSync(join(DIRECTORY, LIST), "utf8"))
  // an entry the test does not ask for leaves the list with the next run
  writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: CONFIG }, { tsconfig: "packages/translate/test/fixtures/loops/tsconfig.json" }]))
  expect(run(TEST).status).toBe(0)
  expect(readFileSync(join(dir, LIST), "utf8")).toBe(readFileSync(join(DIRECTORY, LIST), "utf8"))
})

describe("what is recorded", { timeout: 120_000 }, () => {
  const program = (files: Readonly<Record<string, string>>) => {
    const root = scratch()
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), content)
    }
    return (options = {}) => programRequest("tsconfig.json", { root, ...options })
  }
  const CONFIG_TEXT = `{ "compilerOptions": { "strict": true, "target": "es2022", "module": "nodenext", "moduleResolution": "nodenext", "noEmit": true, "types": [] }, "files": ["input.ts"] }`
  const recorded = async (request: ReturnType<typeof programRequest>) => decodeRecording(await record(request)).recording

  it("a program of its own files, the same text from any place", async () => {
    const files = { "tsconfig.json": CONFIG_TEXT, "package.json": `{ "type": "module" }`, "input.ts": "export const f = (n: number): number => n + 1\n" }
    const first = await record(program(files)())
    expect(await record(program(files)())).toBe(first)
    expect(decodeRecording(first).recording).toMatchObject({ result: { outcomes: [{ decl: "v:input.ts#f", status: "extracted" }] } })
    expect(first).not.toContain(tmpdir())
  })

  it("a project the front end refuses, and the untyped answer only where TypeScript rejects the program", async () => {
    const bad = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": `export const n: number = "s"\nexport const ok = 1\n` })
    expect(await recorded(bad())).toMatchObject({ refused: [{ code: "TSL-E001", span: { file: "input.ts", line: 1 } }] })
    expect(await recorded(bad({ illTyped: true }))).toMatchObject({ result: { program: { modules: [{ path: "input.ts" }] } } })
    const good = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": "export const ok = 1\n" })
    await expect(record(good({ illTyped: true }))).rejects.toThrow("TypeScript accepts it")
  })

  it("the options reach the front end", async () => {
    const two = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": `import { b } from "./b.js"\nexport const a = (n: number): number => b(n)\n`, "b.ts": "export const b = (n: number): number => n\n", "package.json": `{ "type": "module" }` })
    const paths = async (options = {}) => {
      const answer = await recorded(two(options))
      return "result" in answer ? answer.result.program.modules.map((m) => m.path) : answer
    }
    expect(await paths()).toEqual(["b.ts", "input.ts"])
    expect(await paths({ onlyModule: "b.ts" })).toEqual(["b.ts"])
    const writes = program({ "tsconfig.json": CONFIG_TEXT, "input.ts": "export const back = (xs: readonly number[]): number[] => { const out = [...xs]; out.reverse(); return out }\n" })
    const functions = async (options = {}) => {
      const answer = await recorded(writes(options))
      return "result" in answer ? answer.result.program.modules[0]!.functions.map((f) => f.name) : answer
    }
    expect(await functions()).toEqual([])
    expect(await functions({ keepReceiverMutation: true })).toEqual(["back"])
  })

  it("refuses a program that read a file or a package its name does not hold, whether TypeScript accepts it or not", async () => {
    const files = { "tsconfig.json": CONFIG_TEXT, "package.json": `{ "type": "module", "imports": { "#b": "./b.ts" } }`, "b.ts": "export const b = 1\n" }
    const inRepository = (own: Readonly<Record<string, string>>) => {
      program({ ...files, ...own })
      return record({ tsconfig: "tsconfig.json" }, dirs.at(-1)!)
    }
    await expect(inRepository({ "input.ts": `import { b } from "#b"\nexport const a = b\n` })).rejects.toThrow(/TypeScript read .*b\.ts, which programInputs/)
    await expect(inRepository({ "input.ts": `import { b } from "#b"\nexport const a: string = b\n` })).rejects.toThrow(/TypeScript read .*b\.ts, which programInputs/)
    await expect(inRepository({ "input.ts": `import { b } from "./b.js"\nexport const a = b\n` })).resolves.toContain('"v:input.ts#a"')
    const installed = { "node_modules/p/package.json": `{ "name": "p", "version": "1.0.0", "types": "index.d.ts" }`, "node_modules/p/index.d.ts": "export declare const p: number\n" }
    await expect(inRepository({ ...installed, "input.ts": `import { p } from "p"\nexport const a = 1\n` })).resolves.toContain('"v:input.ts#a"')
    // a comment between the keyword and the name hides the package from the scan
    await expect(inRepository({ ...installed, "input.ts": `import { p } from /* the */ "p"\nexport const a = 1\n` })).rejects.toThrow(/an installed package that programInputs/)
  })
})
