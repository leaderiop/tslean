import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { RECORDED_DIR, REPO, asked, decodeRecording, packRecording, programInputs, programRequest, recordingFile, recordingName, recordingText, requestsFile, testOfRequests, unpackRecording } from "./support/recorded-program.ts"
import { ProjectErrors, checkAsked, reader, wholeAndGreen } from "./support/recorded-tsir.ts"

/** T-P6-363: the reader of the recordings. A recording answers for exactly the program it was made from, and a program
 * without one is an error that names the command, never a run of the front end. What the recordings hold is judged
 * against the front end by `tests/recorded-tsir-fresh.test.ts`. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
function tree(files: Readonly<Record<string, string>>): string {
  const dir = mkdtempSync(join(tmpdir(), "recorded-tsir-"))
  dirs.push(dir)
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  return dir
}
const inputs = (files: Readonly<Record<string, string>>, tsconfig = "app/tsconfig.json") => {
  const found = programInputs(tsconfig, tree(files))
  return { files: [...found.files.keys()].sort(), packages: found.packages }
}
const CONFIG = `{ "compilerOptions": { "strict": true }, "files": ["input.ts"] }`

describe("the files a program can read are found without TypeScript", () => {
  type Case = [what: string, files: Readonly<Record<string, string>>, found: readonly string[], packages: readonly string[]]
  const cases: Case[] = ([
    ["`files` alone, and nothing beside it", { "app/tsconfig.json": CONFIG, "app/input.ts": "", "app/other.ts": "" }, ["app/input.ts", "app/tsconfig.json"]],
    ["neither `files` nor `include`: everything below the config", { "app/tsconfig.json": "{}", "app/a/b.ts": "", "app/c.tsx": "", "app/notes.md": "", "app/node_modules/x/index.ts": "", "d.ts": "" }, ["app/a/b.ts", "app/c.tsx", "app/tsconfig.json"]],
    ["`include` with wildcards, a directory and a file", { "app/tsconfig.json": `{ "include": ["src/**/*.ts", "lib", "one.ts", "../shared/*.ts"] }`, "app/src/x/a.ts": "", "app/lib/b.ts": "", "app/one.ts": "", "app/two.ts": "", "shared/s.ts": "" }, ["app/lib/b.ts", "app/one.ts", "app/src/x/a.ts", "app/tsconfig.json", "shared/s.ts"]],
    ["comments, a comment inside a string and trailing commas in the config", { "app/tsconfig.json": `{ // one\n "files": ["input.ts", /* two */ "a//b.ts",], }`, "app/input.ts": "", "app/a/b.ts": "" }, ["app/a/b.ts", "app/input.ts", "app/tsconfig.json"]],
    ["`extends`, whose base selects the files", { "app/tsconfig.json": `{ "extends": "../base" }`, "base.json": `{ "files": ["app/input.ts"] }`, "app/input.ts": "", "app/other.ts": "" }, ["app/input.ts", "app/tsconfig.json", "base.json"]],
    ["`extends` as a list", { "app/tsconfig.json": `{ "extends": ["./a.json", "./b.json"], "files": ["input.ts"] }`, "app/a.json": "{}", "app/b.json": "{}", "app/input.ts": "" }, ["app/a.json", "app/b.json", "app/input.ts", "app/tsconfig.json"]],
    ["every form of a relative import, in a chain", {
      "app/tsconfig.json": CONFIG,
      "app/input.ts": `import { a } from "./a.ts"\nexport * from './b.js'\nimport "./c"\nconst d = await import("./d.ts")\nimport e = require("./e.json")\ntype F = import("./f").F\n/// <reference path="g.d.ts" />\ndeclare module "./h.ts" {}`,
      "app/a.ts": `import "../deep/z.ts"`, "app/b.ts": "", "app/c/index.ts": "", "app/d.ts": "", "app/e.json": "{}", "app/f.d.ts": "", "app/g.d.ts": "", "app/h.ts": "", "deep/z.ts": `import ".."`, "index.ts": "", "app/unread.ts": "",
    }, ["app/a.ts", "app/b.ts", "app/c/index.ts", "app/d.ts", "app/e.json", "app/f.d.ts", "app/g.d.ts", "app/h.ts", "app/input.ts", "app/tsconfig.json", "deep/z.ts", "index.ts"]],
    ["every file a path can mean, for one that would come first", { "app/tsconfig.json": CONFIG, "app/input.ts": `import "./a"`, "app/a.ts": "", "app/a.d.ts": "", "app/a/index.ts": "" }, ["app/a.d.ts", "app/a.ts", "app/a/index.ts", "app/input.ts", "app/tsconfig.json"]],
    ["`paths`, exact and with a star", { "app/tsconfig.json": `{ "compilerOptions": { "paths": { "@s/*": ["../shared/*"], "one": ["./uno.ts"], "x/*.ts": ["./x-*.ts"], "@other/*": ["./no.ts"], "two": ["./no.ts"], "@s/*.css": ["./no.ts"] } }, "files": ["input.ts"] }`, "app/input.ts": `import "@s/m"\nimport "one"\nimport "x/q.ts"`, "shared/m.ts": "", "app/uno.ts": "", "app/x-q.ts": "", "app/no.ts": "" }, ["app/input.ts", "app/tsconfig.json", "app/uno.ts", "app/x-q.ts", "shared/m.ts"], ["@s/m@absent", "one@absent", "x@absent"]],
    ["packages by name and version, their types, and `types`", {
      "app/tsconfig.json": `{ "compilerOptions": { "types": ["node"] }, "files": ["input.ts"] }`,
      "app/input.ts": `import { x } from "lib/sub"\nimport type { Y } from "@scope/y/z"\nimport fs from "node:fs"\nimport "gone"\n/// <reference types="typed" />`,
      "node_modules/lib/package.json": `{ "version": "1.2.3" }`, "app/node_modules/@scope/y/package.json": `{ "version": "4.0.0" }`, "node_modules/@types/node/package.json": `{ "version": "26.0.0" }`, "node_modules/@types/typed/package.json": `{ "version": "7.0.0" }`,
    }, ["app/input.ts", "app/tsconfig.json"], ["@scope/y@4.0.0", "gone@absent", "lib@1.2.3", "node@26.0.0", "typed@7.0.0"]],
  ] as [Case[0], Case[1], Case[2], Case[3]?][]).map(([what, files, found, packages = []]) => [what, files, found, packages])
  it.each(cases)("%s", (_what, files, found, packages) => {
    expect(inputs(files)).toEqual({ files: found, packages })
  })

  it("leaves a file outside the root to the front end, which refuses the program", () => {
    const outer = tree({ "root/tsconfig.json": CONFIG, "root/input.ts": `import "../outside.ts"`, "outside.ts": "" })
    expect([...programInputs("tsconfig.json", join(outer, "root")).files.keys()]).toEqual(["tsconfig.json", "input.ts"])
  })

  it("refuses a config it cannot follow", () => {
    expect(() => inputs({ "app/tsconfig.json": `{ "extends": "@tsconfig/strict" }` })).toThrow(/app\/tsconfig\.json: extends @tsconfig\/strict, which is no file beside it/)
    expect(() => inputs({ "app/tsconfig.json": `{ "extends": "./gone.json" }` })).toThrow(/extends \.\/gone\.json, which does not exist/)
    expect(() => inputs({ "app/tsconfig.json": "{ nonsense" })).toThrow(/app\/tsconfig\.json: not a tsconfig/)
    expect(() => inputs({})).toThrow(/no such tsconfig/)
  })
})

describe("the name of a recording is the content of its program", () => {
  const FILES = { "app/tsconfig.json": CONFIG, "app/input.ts": `import { a } from "./a.ts"\nimport "lib"`, "app/a.ts": "export const a = 1", "app/unread.ts": "", "node_modules/lib/package.json": `{ "version": "1.0.0" }` }
  const nameOf = (changes: Readonly<Record<string, string>>, options = {}) => recordingName(programRequest("app/tsconfig.json", options), tree({ ...FILES, ...changes }))
  const base = nameOf({})

  it("is the same for the same program in another place, and when a file it does not read changes", () => {
    expect(nameOf({})).toBe(base)
    expect(nameOf({ "app/unread.ts": "changed", "app/notes.md": "new" })).toBe(base)
  })

  it.each([
    ["the config", { "app/tsconfig.json": `${CONFIG} ` }],
    ["the entry", { "app/input.ts": `import { a } from "./a.ts"\nimport "lib"\n` }],
    ["an imported file", { "app/a.ts": "export const a = 2" }],
    ["a file that now comes before an imported one", { "app/a.ts.ts": "" }],
    ["the version of a package", { "node_modules/lib/package.json": `{ "version": "1.0.1" }` }],
  ] as const)("changes with %s", (_what, changes) => {
    expect(nameOf(changes)).not.toBe(base)
  })

  it("changes with each option, and with the path of the config", () => {
    const names = [base, nameOf({}, { onlyModule: "app/a.ts" }), nameOf({}, { onlyModule: "app/input.ts" }), nameOf({}, { keepReceiverMutation: true })]
    expect(new Set(names).size).toBe(names.length)
    const moved = tree({ ...Object.fromEntries(Object.entries(FILES).map(([file, text]) => [file.replace("app/", "other/"), text])) })
    expect(recordingName(programRequest("other/tsconfig.json"), moved)).not.toBe(base)
  })

  it("is that of all files below the root for a program outside the repository, installed packages included", () => {
    const program = { "tsconfig.json": CONFIG, "input.ts": "", "node_modules/p/index.d.ts": "export {}" }
    const [one, two] = [tree(program), tree(program)]
    const request = programRequest(join(one, "tsconfig.json"), { root: one })
    expect(request).toEqual({ tsconfig: "tsconfig.json", files: program })
    const name = recordingName(request)
    expect(recordingName(programRequest("tsconfig.json", { root: `${two}/` }))).toBe(name)
    writeFileSync(join(two, "node_modules/p/index.d.ts"), "export const x: 1")
    expect(recordingName(programRequest("tsconfig.json", { root: two }))).not.toBe(name)
    expect(() => programRequest(join(one, "tsconfig.json"), { root: two })).toThrow(/is outside/)
  })
})

describe("a test reads its recording or fails with the command", () => {
  const TEST = "packages/translate/test/some.test.ts"
  /** The recording of a test that is in the repository, as the program of a temporary one. */
  const [real] = readdirSync(join(REPO, RECORDED_DIR)).filter((file) => file.endsWith(".json.gz"))
  const result = (() => {
    const { recording } = decodeRecording(unpackRecording(readFileSync(join(REPO, RECORDED_DIR, real!))))
    return "result" in recording ? recording : undefined
  })()!
  const root = tree({ "tsconfig.json": CONFIG, "input.ts": "export const x = 1" })
  const request = programRequest("tsconfig.json", { root })
  const name = recordingName(request)
  const place = (recordings: Readonly<Record<string, string>>, list: readonly unknown[] = [asked(request, name)]) => {
    const directory = tree({ [requestsFile(TEST)]: JSON.stringify(list) })
    for (const [file, text] of Object.entries(recordings)) writeFileSync(join(directory, file), packRecording(text) as never)
    return { directory, collect: undefined }
  }
  const good = { [recordingFile(name)]: recordingText(request, result) }
  const COMMAND = `node scripts/record-tsir.mjs ${TEST}`

  it("gives what was recorded, a fresh value each time", async () => {
    const { recorded, unasked } = reader(TEST, place(good))
    expect(unasked()).toHaveLength(1)
    const [one, two] = [await recorded("tsconfig.json", { root }), await recorded("tsconfig.json", { root })]
    expect(one).toEqual(result.result)
    expect(two).toEqual(one)
    expect(two.program.modules[0]).not.toBe(one.program.modules[0])
    expect(unasked()).toEqual([])
  })

  it("fails for a program that has no recording, and names the test's own command", async () => {
    await expect(reader(TEST, place({})).recorded("tsconfig.json", { root })).rejects.toThrow(COMMAND)
    // an edit of the program leaves its old recording behind
    const edited = tree({ "tsconfig.json": CONFIG, "input.ts": "export const x = 2" })
    await expect(reader(TEST, place(good)).recorded("tsconfig.json", { root: edited })).rejects.toThrow(`no recorded TSIR for tsconfig.json as ${TEST}`)
  })

  it("fails for a program that is not on the list of the test, or without a list", async () => {
    await expect(reader(TEST, place(good, [])).recorded("tsconfig.json", { root })).rejects.toThrow(/not on its list[^]*record-tsir\.mjs packages\/translate\/test\/some\.test\.ts/)
    await expect(reader("packages/translate/test/other.test.ts", place(good)).recorded("tsconfig.json", { root })).rejects.toThrow("not on its list")
  })

  it("reports what is on the list and was not asked for", () => {
    expect(reader(TEST, place(good, [asked(request, name), { tsconfig: "gone/tsconfig.json" }])).unasked()).toHaveLength(2)
  })

  it("rejects as the front end does for a refused project", async () => {
    const refused = [{ code: "TSL-E001", message: "Ill-typed file: TS2322", span: { file: "input.ts", start: 1, end: 2, line: 3, column: 4 } }]
    const error = await reader(TEST, place({ [recordingFile(name)]: recordingText(request, { refused }) })).recorded("tsconfig.json", { root }).then(() => undefined, (e: unknown) => e)
    expect(error).toBeInstanceOf(ProjectErrors)
    expect(error).toMatchObject({ name: "ProjectErrors", errors: refused, message: "project refused: input.ts:3:4: TSL-E001 Ill-typed file: TS2322" })
  })

  it("does not read a document of another format, or one the TSIR decoder refuses", async () => {
    const text = good[recordingFile(name)]!
    for (const [bad, message] of [
      [text.replace('"recorded-tsir/1"', '"recorded-tsir/0"'), /format recorded-tsir\/0/],
      [text.replace('"schemaVersion":"tsir/', '"schemaVersion":"tsir/9'), /tsir\/9/],
      [JSON.stringify({ format: "recorded-tsir/1", request }), /neither a result nor a refusal/],
    ] as const) await expect(reader(TEST, place({ [recordingFile(name)]: bad })).recorded("tsconfig.json", { root })).rejects.toThrow(message)
  })

  it("is not written when it would lose a part of the front end's answer", () => {
    const [outcome] = result.result.outcomes
    const lossy = { result: { ...result.result, outcomes: [{ ...outcome!, span: undefined }] } } as unknown as typeof result
    expect(() => recordingText(request, lossy)).toThrow("does not read back")
  })

  it("collects for the script what a run asks for, and still does not run the front end", async () => {
    const collect = tree({})
    const { recorded } = reader(TEST, { ...place({}, []), collect })
    await expect(recorded("tsconfig.json", { root })).rejects.toThrow(COMMAND)
    expect(JSON.parse(readFileSync(join(collect, `${name}.request.json`), "utf8"))).toEqual(request)
    expect(JSON.parse(readFileSync(join(collect, "asked.jsonl"), "utf8"))).toEqual({ test: TEST, entry: { recording: name } })
    // with its recording made, the next run of the script reads it although the list is written last
    await expect(reader(TEST, { ...place(good, []), collect }).recorded("tsconfig.json", { root })).resolves.toEqual(result.result)
  })
})

it("the unused entries of a list are judged after a whole green run only", () => {
  const ran = (state: string) => ({ mode: "run", result: { state } })
  expect(wholeAndGreen({ tasks: [ran("pass"), { tasks: [ran("pass")] }] })).toBe(true)
  expect(wholeAndGreen({ tasks: [ran("pass"), { tasks: [ran("fail")] }] })).toBe(false)
  expect(wholeAndGreen({ tasks: [ran("pass"), { mode: "skip" }] })).toBe(false)
  const test = "packages/translate/test/a.test.ts"
  expect(() => checkAsked(test, { tasks: [ran("pass")] }, ["x"])).toThrow(`node scripts/record-tsir.mjs ${test}`)
  checkAsked(test, { tasks: [ran("fail")] }, ["x"])
  checkAsked(test, { tasks: [ran("pass")] }, [])
})

it("a list has one place per test file of any package", () => {
  for (const test of ["packages/translate/test/a.test.ts", "packages/cli/test/sub/b-c.test.ts"]) expect(testOfRequests(requestsFile(test))).toBe(test)
  expect(requestsFile("packages/cli/test/sub/b-c.test.ts")).toBe("requests/cli/sub/b-c.json")
  expect(() => requestsFile("tests/a.test.ts")).toThrow("is no test file of a package")
})
