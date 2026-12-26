import { spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { TEMP_ROOTS, check, emptyPlace, record } from "../scripts/record-tsir.mjs"
import { RECORDED_DIR, REPO, asked, decodeRecording, packRecording, programRequest, recordingFile, recordingName, unpackRecording } from "../packages/translate/test/support/recorded-program.ts"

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

  it("the command: exit 1 with the reason for a program it cannot record, and what it can record is made all the same", () => {
    const dir = copy()
    writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: CONFIG, illTyped: true }, { tsconfig: CONFIG }]))
    const good = text(dir)
    rmSync(join(dir, recordingFile(NAME)))
    const run = spawnSync(process.execPath, ["scripts/record-tsir.mjs", "--directory", dir, "--jobs", "1"], { cwd: REPO, encoding: "utf8" })
    expect([run.status, run.stdout, run.stderr]).toEqual([1, expect.stringContaining("1 recording(s) written"), expect.stringMatching(/^record-tsir: packages\/translate\/.*TypeScript accepts it/)])
    expect(text(dir)).toBe(good)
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

it("after a red run the list keeps what it had, and a recording that cannot be read is made again", { timeout: 120_000 }, () => {
  const dir = copy()
  const foreign = "requests/translate/unnamed-union-across-modules.json"
  const foreignFile = join(dir, recordingFile(recordingName((JSON.parse(readFileSync(join(DIRECTORY, foreign), "utf8")) as ReturnType<typeof programRequest>[])[0]!)))
  copyFileSync(join(DIRECTORY, foreign), join(dir, foreign))
  writeFileSync(foreignFile, "damaged too")
  const run = () => spawnSync(process.execPath, ["scripts/record-tsir.mjs", TEST, "--directory", dir, "--jobs", "1"], { cwd: REPO, encoding: "utf8" })
  const good = text(dir)
  const other = { tsconfig: "packages/translate/test/fixtures/loops/tsconfig.json" }
  writeFileSync(join(dir, LIST), JSON.stringify([other]))
  // the document of this program with another answer: it can be read, and the test is red with it
  writeFileSync(join(dir, recordingFile(NAME)), packRecording(good.replaceAll('"status":"extracted"', '"status":"refused"')))
  const red = run()
  expect([red.status, red.stderr]).toEqual([1, expect.stringContaining("the tests are red")])
  expect(JSON.parse(readFileSync(join(dir, LIST), "utf8"))).toEqual([{ tsconfig: CONFIG }, other])
  writeFileSync(join(dir, recordingFile(NAME)), "damaged")
  expect(run().status).toBe(0)
  expect(text(dir)).toBe(good)
  expect(readFileSync(foreignFile, "utf8"), "the recording of another test is not this run's").toBe("damaged too")
  expect(JSON.parse(readFileSync(join(dir, LIST), "utf8"))).toEqual([{ tsconfig: CONFIG }])
})

it("a test file fails at its end when it did not ask for all of its list", { timeout: 120_000 }, () => {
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
    return spawnSync(process.execPath, [join(REPO, "node_modules/vitest/vitest.mjs"), "run", "--root", dir], { cwd: dir, encoding: "utf8" })
  }
  const green = run([])
  expect(green.status, `${green.stdout}${green.stderr}`).toBe(0)
  const red = run([{ tsconfig: CONFIG }])
  expect(red.status).toBe(1)
  expect(`${red.stdout}${red.stderr}`).toContain(`${test} no longer asks for`)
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
    // all of its files are in its name, so it may read one in a way no scan finds
    const own = { ...files, "package.json": `{ "type": "module", "imports": { "#b": "./b.ts" } }`, "b.ts": "export const b = 1\n", "input.ts": `import { b } from "#b"\nexport const a = b\n` }
    expect(await record(program(own)())).toContain('"v:input.ts#a"')
  })

  /** The recording of the same program of a repository at two places, one with a longer path. */
  const inTwoPlaces = async (files: Readonly<Record<string, string>>) => {
    const texts: string[] = []
    for (const place of ["a", "a/much-longer/place"]) {
      const root = join(scratch(), place)
      for (const [file, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, file)), { recursive: true })
        writeFileSync(join(root, file), content)
      }
      texts.push(await record({ tsconfig: "tsconfig.json" }, root))
    }
    expect(texts[1]).toBe(texts[0])
    return texts[0]!
  }

  it("one text from two checkouts: a program with `paths`, and refusals that name a file", async () => {
    const paths = await inTwoPlaces({ "tsconfig.json": CONFIG_TEXT.replace(`"types": []`, `"types": [], "paths": { "@b": ["./b.ts"] }`), "b.ts": "export const b = 1\n", "input.ts": `import { b } from "@b"\nexport const a = b\n` })
    expect(paths).toContain('"pathsBasePath":"<root>"')
    expect(paths).toContain('"v:input.ts#a"')
    expect(await inTwoPlaces({ "tsconfig.json": CONFIG_TEXT.replace(`["input.ts"]`, `["input.ts", "gone.ts"]`), "input.ts": "" })).toMatch(/TS6053: File '<root>\/gone\.ts' not found/)
    const b = { "package.json": `{ "type": "module" }`, "tsconfig.json": CONFIG_TEXT, "b.ts": "export const b = 1\n" }
    expect(await inTwoPlaces({ ...b, "input.ts": `import * as b from "./b.js"\nexport const a: number = b\n` })).toContain(`typeof import(\\"<root>/b\\")`)
    await expect(record(program({ ...b, "input.ts": `import * as b from "./b.js"\nexport const a: number = [b, b, b, b, b, b] as const\n` })())).rejects.toThrow("TypeScript cut a message")
  })

  it("a program of its own files is recorded with nothing around it, wherever TMPDIR is", async () => {
    const effect = { "tsconfig.json": CONFIG_TEXT, "package.json": `{ "type": "module" }`, "input.ts": `import { Option } from "effect"\nexport const a = Option.none<number>()\n` }
    const meta = { "tsconfig.json": CONFIG_TEXT, "input.ts": "export const u: string = import.meta.url\n" }
    const surrounded = scratch()
    symlinkSync(join(REPO, "node_modules"), join(surrounded, "node_modules"))
    writeFileSync(join(surrounded, "package.json"), `{ "type": "module" }`)
    const outer = process.env["TMPDIR"]
    const empty = emptyPlace(tmpdir(), ...TEMP_ROOTS)
    try {
      for (const [files, code] of [[effect, "TS2307"], [meta, "TS1470"]] as const) {
        const texts: string[] = []
        for (const place of [empty, surrounded]) {
          process.env["TMPDIR"] = place
          texts.push(await record(programRequest("tsconfig.json", { root: (() => { program(files); return dirs.at(-1)! })() })))
        }
        expect(texts[1]).toBe(texts[0])
        expect(texts[0]).toContain(code)
      }
      expect(emptyPlace("/no/such/directory", surrounded, empty)).toBe(empty)
      for (const name of ["node_modules", "package.json"]) {
        const dir = mkdtempSync(join(empty, "recorded-fresh-"))
        dirs.push(dir)
        mkdirSync(join(dir, "below"))
        expect(emptyPlace(join(dir, "below"))).toBe(join(dir, "below"))
        mkdirSync(join(dir, name))
        expect(() => emptyPlace(join(dir, "below")), name).toThrow(/has a node_modules or a package\.json in it or above it/)
      }
    } finally {
      if (outer === undefined) delete process.env["TMPDIR"]
      else process.env["TMPDIR"] = outer
    }
  })

  it("a program that links to the installed packages is recorded with them, and not with other versions", async () => {
    const linked = program({ "tsconfig.json": CONFIG_TEXT.replace(`"noEmit"`, `"skipLibCheck": true, "noEmit"`), "package.json": `{ "type": "module" }`, "input.ts": `import { Option } from "effect"\nexport const a = (o: Option.Option<number>): boolean => Option.isSome(o)\n` })
    symlinkSync(join(REPO, "node_modules"), join(dirs.at(-1)!, "node_modules"))
    const request = linked()
    expect(await recorded(request)).toMatchObject({ result: { program: { modules: [{ path: "input.ts" }] } } })
    // its root is not in the repository: a message that names an installed file has the neutral form of the repository
    const wrong = { ...request, files: { ...request.files, "input.ts": `import * as o from "effect/Option"\nexport const a: number = o\n` } }
    expect(await record(wrong)).toMatch(/typeof import\(\\"<repository>\/node_modules\/[^"]*effect/)
    const other = { ...request, installed: { ...request.installed!, packages: request.installed!.packages.map((name) => name.replace(/^effect@.*/, "effect@0.0.1")) } }
    await expect(record(other)).rejects.toThrow(/was recorded with other installed packages: effect@[^,]*, effect@0\.0\.1$/)
    // so the check of an old recording names the test that has to run again
    const dir = copy()
    const name = recordingName(other)
    writeFileSync(join(dir, LIST), JSON.stringify([{ tsconfig: CONFIG }, asked(other, name)]))
    writeFileSync(join(dir, recordingFile(name)), packRecording(`${JSON.stringify({ format: "recorded-tsir/1", request: other, refused: [] })}\n`))
    expect(await problems(dir)).toEqual([expect.stringMatching(new RegExp(`cannot be recorded any more: [^]*other installed packages[^]*record-tsir\\.mjs ${TEST}$`))])
    writeFileSync(join(dir, recordingFile(name)), "damaged")
    expect(await problems(dir)).toEqual([expect.stringMatching(new RegExp(`^stale recording [^]*record-tsir\\.mjs ${TEST}$`))])
    const all = spawnSync(process.execPath, ["scripts/record-tsir.mjs", "--all", "--directory", dir, "--jobs", "1"], { cwd: REPO, encoding: "utf8" })
    expect([all.status, all.stderr]).toEqual([1, expect.stringContaining(`node scripts/record-tsir.mjs ${TEST}`)])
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
    // a comment between the keyword and the name hides the package from the scan, alone or beside one that is named
    await expect(inRepository({ ...installed, "input.ts": `import { p } from /* the */ "p"\nexport const a = 1\n` })).rejects.toThrow(/TypeScript read .*index\.d\.ts of p@1\.0\.0, which programInputs/)
    const second = { ...installed, "node_modules/q/package.json": `{ "name": "q", "version": "2.0.0", "types": "index.d.ts" }`, "node_modules/q/index.d.ts": "export declare const q: number\n" }
    await expect(inRepository({ ...second, "input.ts": `import { p } from "p"\nimport { q } from /* c */ "q"\nexport const a = 1\n` })).rejects.toThrow(/TypeScript read [^,]*index\.d\.ts of q@2\.0\.0, which programInputs/)
    // what a named package depends on is named, what it only happens to find is not
    const uses = { ...second, "node_modules/p/index.d.ts": `export { q as p } from "q"\n`, "input.ts": `import { p } from "p"\nexport const a = 1\n` }
    await expect(inRepository(uses)).rejects.toThrow(/of q@2\.0\.0, which programInputs/)
    await expect(inRepository({ ...uses, "node_modules/p/package.json": `{ "name": "p", "version": "1.0.0", "types": "index.d.ts", "dependencies": { "q": "*" } }` })).resolves.toContain('"v:input.ts#a"')
    // a package without a package.json has no version, and one above the root is not of the program
    await expect(inRepository({ "node_modules/r/index.d.ts": "export declare const r: number\n", "tsconfig.json": CONFIG_TEXT.replaceAll("nodenext", "esnext").replace(`"moduleResolution": "esnext"`, `"moduleResolution": "bundler"`), "input.ts": `import { r } from "r"\nexport const a = 1\n` })).rejects.toThrow(/of r@unknown, which/)
    // a source too deep to be read is known before anything else of the program is
    await expect(inRepository({ "b.ts": `export const b = ${"-(".repeat(400)}1${")".repeat(400)}\n`, "input.ts": `import { b } from "#b"\nexport const a = b\n` })).rejects.toThrow(/TypeScript read .*b\.ts, which programInputs/)
  })
})
