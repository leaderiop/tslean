import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { BUILT_FIRST, PROGRAMS } from "./support/function-keys.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { BUILT_INS } from "./support/members-given.ts"
import { programConfig } from "./support/program-config.ts"
import { askedRows } from "../../../tests/support/asked-rows.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

shareChecker()

/** T-P6-461: what is read under a key that the source does not fix can be Function, and a call of it runs any text. Node runs each program,
 * all in one process: no accepted one changes what `read` gives. */

const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }
const RUN = `console.log = () => {}
const given = []
// The functions of the objects that BUILT_INS answers for, before a program can add one.
const functions = Object.fromEntries(Object.entries({ Object, Reflect, JSON, Proxy }).map(([owner, object]) => [owner, Object.getOwnPropertyNames(object).filter((name) => typeof object[name] === "function")]))
// A program can change a built-in object, which all share.
const shared = [Object.prototype, Function.prototype, Function, Object, Proxy, Reflect].map((object) => [object, Object.getOwnPropertyDescriptors(object)])
const restore = () => {
  for (const [object, members] of shared) {
    for (const name of Reflect.ownKeys(object)) if (!Object.hasOwn(members, name)) delete object[name]
    Object.defineProperties(object, members)
  }
}
for (const [file, expected] of JSON.parse(process.argv[1])) {
  const program = await import(file)
  try { program.evil(file, class { static n = 1 }, Function.prototype) } catch {}
  // The import of the text that a program runs takes a moment, longer on a busy machine.
  for (let turn = 0; turn < 100 && (turn < 1 || program.read() !== expected); turn++) await new Promise((done) => setTimeout(done, 10))
  given.push(program.read())
  restore()
}
process.stdout.write(JSON.stringify({ given, functions }))`

const REPO = fileURLToPath(new URL("../../..", import.meta.url))
const root = mkdtempSync(join(tmpdir(), "tsl-function-key-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const folder = (at: number): string => join(root, String(at))
interface Ran {
  readonly given: readonly unknown[]
  readonly functions: Readonly<Record<string, readonly string[]>>
}
/** What Node gives for the programs of these numbers, all in one process. */
function inNode(ats: readonly number[]): Ran {
  const { code, stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", RUN, JSON.stringify(ats.map((at) => [pathToFileURL(join(folder(at), "a.ts")).href, PROGRAMS[at]!.node]))])
  expect(code, stderr).toBe(0)
  return JSON.parse(stdout) as Ran
}

beforeAll(() => {
  for (const [at, { text, other }] of PROGRAMS.entries()) {
    mkdirSync(folder(at))
    writeFileSync(join(folder(at), "a.ts"), text)
    if (other !== undefined) writeFileSync(join(folder(at), "b.ts"), other)
    writeFileSync(join(folder(at), "tsconfig.json"), programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }))
  }
})

describe("Function out of keys that nobody knows", () => {
  const given = new Map<number, unknown>()
  beforeAll(({}, suite) => {
    const ats = askedRows([...PROGRAMS.keys()], (at) => PROGRAMS[at]!.name, suite)
    for (const [i, value] of inNode(ats).given.entries()) given.set(ats[i]!, value)
  })

  it.each(PROGRAMS.map(({ name, node, status }, at) => [name, at, node, status] as const))("%s", async (_, at, node, status) => {
    expect(given.get(at)).toBe(node)
    const { outcomes, program } = await extractTypeValid(join(folder(at), "tsconfig.json"), { repoRoot: folder(at) })
    expect(outcomes.find((o) => o.decl.endsWith("#read"))!.status).toBe(status === "conditional" ? "extracted" : status)
    // The entry stands at the claim that needs it, and names the line of the read.
    const line = PROGRAMS[at]!.text.split("\n").findIndex((l) => l.startsWith("export const evil")) + 1
    const entries = program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id === "a:keyed-reads.read.1").map(({ note }) => new RegExp(`(?:: |read at )a\\.ts:${line}\\b`).test(note))
    expect(entries).toEqual(status === "conditional" ? [true] : [])
  })
})

it.each(BUILT_FIRST)("sees %s, which Node runs once it is built", async (name, text) => {
  const at = join(root, name)
  mkdirSync(at)
  writeFileSync(join(at, "a.ts"), text)
  writeFileSync(join(at, "package.json"), '{ "type": "module" }')
  writeFileSync(join(at, "tsconfig.json"), programConfig({ compilerOptions: { ...OPTIONS, noEmit: false, allowImportingTsExtensions: false, experimentalDecorators: true, outDir: "out" }, include: ["*.ts"] }))
  const built = runCommand(process.execPath, [join(REPO, "node_modules/typescript/bin/tsc"), "-p", at])
  expect(built.code, built.stdout).toBe(0)
  const { stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", RUN, JSON.stringify([[pathToFileURL(join(at, "out/a.js")).href, 2]])])
  expect((JSON.parse(stdout) as Ran).given, stderr).toEqual([2])
  const { outcomes } = await extractTypeValid(join(at, "tsconfig.json"), { repoRoot: at })
  expect(outcomes.find((o) => o.decl.endsWith("#read"))!.status).toBe("refused")
})

describe("the table of what gives members back (T-P6-497)", () => {
  let withoutPrograms: Ran | undefined
  it.each(["Object", "Reflect", "JSON", "Proxy"])("answers for every function of %s that Node has", (owner) => {
    const functions = (withoutPrograms ??= inNode([])).functions[owner]!
    expect(functions.length).toBeGreaterThan(0)
    expect(functions.filter((name) => !(name in BUILT_INS[owner as keyof typeof BUILT_INS]))).toEqual([])
  })

  it.each([["Reflect.get(box.d, c)", "Three changes end this. Test the value"], ["Object.getOwnPropertyDescriptor(box.p, c)", "Two changes end this. Read the value itself"], ["Object.getOwnPropertyDescriptors(box.p)", "Two changes end this. Read the value itself"]])("a refusal names %s and a way out", async (read, way) => {
    const at = PROGRAMS.findIndex(({ text, status }) => status === "refused" && text.includes(read))
    const { program } = await extractTypeValid(join(folder(at), "tsconfig.json"), { repoRoot: folder(at) })
    const message = program.diagnostics.find((d) => d.code === "TSL-E244" && d.message.includes("S holds"))!.message
    expect(message).toContain(`it hands on \`${read}`)
    expect(message).toContain(way)
  })

  it.each([["Object.values(new Proxy(box.d", "Proxy", "write the object without `Proxy`, with an accessor"], ["Object.defineProperty(box.p, c, {", "defineProperty", "write the `value` or the `get` of the member in the call"], ["Object.defineProperties(box.p", "defineProperties", "call `Object.defineProperty` once for each member"]])("names the way out for %s", async (read, name, way) => {
    const at = PROGRAMS.findIndex(({ text }) => text.includes(read))
    const { program } = await extractTypeValid(join(folder(at), "tsconfig.json"), { repoRoot: folder(at) })
    const message = program.diagnostics.find((d) => d.code === "TSL-E244" && d.message.includes("S holds"))!.message
    expect(message).toContain(`: it uses \`${name}\` (`)
    expect(message).toContain(way)
  })

  it("states for every module that no foreign value is a Proxy", async () => {
    const at = PROGRAMS.findIndex(({ status }) => status === "extracted")
    const { program } = await extractTypeValid(join(folder(at), "tsconfig.json"), { repoRoot: folder(at) })
    expect(program.modules.every((module) => module.assumptions.some(({ note }) => note.includes("no Proxies")))).toBe(true)
  })

  it("shows each yes", () => {
    const shown = Object.values(BUILT_INS).flatMap((members) => Object.values(members)).filter((giver) => giver.function === "yes")
    expect(shown.every(({ programs }) => Object.keys(programs ?? {}).length > 0)).toBe(true)
  })
})
