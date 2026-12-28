import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { PROGRAMS } from "./support/function-keys.ts"

/** T-P6-461: what is read under a key that the source does not fix can be Function, and a call of it runs any text. Node runs each program,
 * all in one process: no accepted one changes what `read` gives. */

const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true, types: [] }
const RUN = `console.log = () => {}
const given = []
for (const [file, expected] of JSON.parse(process.argv[1])) {
  const program = await import(file)
  try { program.evil(file, class { static n = 1 }) } catch {}
  // The import of the text that a program runs takes a moment, longer on a busy machine.
  for (let turn = 0; turn < 100 && (turn < 1 || program.read() !== expected); turn++) await new Promise((done) => setTimeout(done, 10))
  given.push(program.read())
}
process.stdout.write(JSON.stringify(given))`

const root = mkdtempSync(join(tmpdir(), "tsl-function-key-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const folder = (at: number): string => join(root, String(at))
let given: readonly unknown[] = []

beforeAll(() => {
  for (const [at, { text, other }] of PROGRAMS.entries()) {
    mkdirSync(folder(at))
    writeFileSync(join(folder(at), "a.ts"), text)
    if (other !== undefined) writeFileSync(join(folder(at), "b.ts"), other)
    writeFileSync(join(folder(at), "tsconfig.json"), JSON.stringify({ compilerOptions: OPTIONS, include: ["*.ts"] }))
  }
  given = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--eval", RUN, JSON.stringify(PROGRAMS.map(({ node }, at) => [pathToFileURL(join(folder(at), "a.ts")).href, node]))], { encoding: "utf8" })) as unknown[]
})

describe("Function out of keys that nobody knows", () => {
  it.each(PROGRAMS.map(({ name, node, status }, at) => [name, at, node, status] as const))("%s", async (_, at, node, status) => {
    expect(given[at]).toBe(node)
    const { outcomes } = await extractTypeValid(join(folder(at), "tsconfig.json"), { repoRoot: folder(at) })
    expect(outcomes.find((o) => o.decl.endsWith("#read"))!.status).toBe(status)
  })
})
