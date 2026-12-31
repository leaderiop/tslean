import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"

await sharedLean("TsLean")

/** T-P6-312, EL-COMP-013 §4: three programs of the coverage study whose answer in Node differs under an assumption that only the full list
 * showed. The row of the function says it now, and the report file has the entry. */

removeScratch()

const FILES = {
  "a.ts": `export async function tick(): Promise<void> {}
export async function apart(f: () => number): Promise<number> { const a = f(); await tick(); return a - f() }
const down = (n: number): number => (n <= 0 ? 0 : 1 + down(n - 1))
export function caught(n: number): number { try { return down(n) } catch { return -5 } }
export const plain = (n: number): number => n + 1
`,
  "early.ts": "export const read = (): number => limit\nexport const before = ((): number => { try { return read() } catch { return 0 } })()\nexport const limit = 2\n",
}
interface Entry { readonly id: string; readonly kind: string; readonly statement: string; readonly decls: readonly string[] }
interface Document { readonly declarations: readonly { readonly id: string; readonly assumptions: readonly string[] }[]; readonly assumptions: readonly Entry[] }
let project = ""
let report: Document
let printed: readonly string[] = []

beforeAll(async () => {
  project = tsProject(FILES)
  const dir = tempDir("tsl-assumptions-shown-")
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out], processToolchain(resolveLake()))
  printed = run.stdout.split("\n")
  report = jsonFrom<Document>(run, out)
}, 600000)

const rowOf = (id: string): string => printed.find((line) => line.startsWith(`  v:${id}: `))!
const entriesOf = (id: string, prefix: string): readonly Entry[] => {
  const own = report.declarations.find((d) => d.id === `v:${id}`)!.assumptions.filter((a) => a.startsWith(prefix))
  return report.assumptions.filter((entry) => own.includes(entry.id))
}

describe("the row of a function names the assumption that its answer hangs on (T-P6-312)", () => {
  it("the report is valid", () => {
    expect(validateReport(report)).toEqual([])
  })

  it("a function that is given answers otherwise the second time", async () => {
    const { apart } = (await import(join(project, "a.ts"))) as { readonly apart: (f: () => number) => Promise<number> }
    let n = 0
    expect(await apart(() => ++n)).toBe(-1)
    expect(rowOf("a.ts#apart")).toContain(" · `f` of apart must answer equal calls equally")
    expect(entriesOf("a.ts#apart", "a:function-input.").map(({ kind }) => kind)).toEqual(["external", "external"])
  })

  it("a catch answers for a stack that is full", async () => {
    const { caught } = (await import(join(project, "a.ts"))) as { readonly caught: (n: number) => number }
    expect([caught(10), caught(1e6)]).toEqual([10, -5])
    expect(rowOf("a.ts#caught")).toContain(" · where the stack is full, Node goes on behind its `try`, and the model never does")
    const [entry, ...more] = entriesOf("a.ts#caught", "a:realm.5.")
    expect(more).toEqual([])
    expect(entry).toMatchObject({ id: "a:realm.5.caught.1", kind: "realm-reliance", decls: ["v:a.ts#caught"] })
    expect(entry!.statement).toContain("`down` can call itself")
    // The count of the declarations that rest on a located reliance has it too.
    expect(printed.find((line) => line.includes("realm reliances: "))).toMatch(/realm reliances: 1\/\d+ \(realm\.5: 1, realm\.6: 0, /)
  })

  it("a function runs before its module has loaded", () => {
    expect(rowOf("early.ts#read")).toContain(" · called before the values that it reads are there, it finds none in Node, and the model has them")
    expect(entriesOf("early.ts#read", "a:held-early.")).toHaveLength(1)
  })

  it("a function with none of the three says nothing of them", () => {
    for (const words of [" must ", "the stack is full", "called before"]) expect(rowOf("a.ts#plain")).not.toContain(words)
    expect(rowOf("a.ts#plain")).toMatch(/ · assumptions [a-z0-9:. -]+$/)
  })
})
