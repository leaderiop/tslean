import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { translate } from "../src/index.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-410: whether a local function needs its type is judged from the statements that name it. What the others say of the locals a
 * store of it goes into is read when it is asked: `f` is stored where its type comes from elsewhere, or waits too (T-P6-270). */
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const OPEN = "(x: number): number => x + 2"
/** The statements after `const f` (in a loop where the function would keep no store without one), by whether `f` is written with its type. */
const PROGRAMS: Readonly<Record<string, readonly [typed: boolean, ...statements: string[]]>> = {
  stored: [true, `let g = ${OPEN}`, "g = f"],
  storedInOneWithAType: [false, "for (const q of ps) { let g = q; g = f }"],
  storedThroughAName: [true, `const g = ${OPEN}`, "let h = g", "h = f"],
  storedAfterALaterValue: [false, `for (const q of ps) { let g = q; let h = g; g = ${OPEN}; h = f }`],
  pushed: [true, `const g = [${OPEN}]`, "g.push(f)"],
  pushedOnOneWithAType: [false, "const g = [p]", "g.push(f)"],
  storedInAnItem: [true, `const g = [${OPEN}]`, "for (let h of g) { h = f }"],
  storedInAnItemWithAType: [false, "for (let h of ps) { h = f }"],
  storedInABlock: [true, `if (k > 1) { let g = ${OPEN}; g = f }`],
  storedInABlockWithAType: [false, "for (const q of ps) { if (k > 1) { let g = q; g = f } }"],
  usedUnderANameThatHasAType: [false, "const g = ps[0] ?? f", "const h = [g(k)]", "const l = [f]"],
  // One name in two places is one local of the document.
  storedInALocalNamedAsAnItem: [true, `const g = [${OPEN}]`, "let n = 0", "for (const h of g) { n = n + h(k) }", "for (const q of ps) { let h = q; h = f }", "k = n"],
  storedInALocalNamedAsOneOfABlock: [true, "let n = 0", `if (k > 1) { let h = ${OPEN}; n = h(k) }`, "for (const q of ps) { let h = q; h = f }", "k = n"],
  storedInAnItemOfABlock: [true, `const g = [${OPEN}]`, "if (k > 1) { for (let h of g) { if (k > 2) { h = f } } }"],
}

it("a local function has its type written where nothing that names it gives one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-open-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  for (const [name, [, ...statements]] of Object.entries(PROGRAMS)) {
    writeFileSync(join(dir, `${name}.ts`), `export function run(k: number, p: (x: number) => number, ps: ((x: number) => number)[]): number {\n  const f = (x: number): number => x + 1\n  ${statements.join("\n  ")}\n  return k\n}\n`)
  }
  // Only the result of its call, under another name, gives this one a type.
  writeFileSync(join(dir, "answered.ts"), `export function run(k: number): number {\n  const f = (x: number): number => { throw new Error("f") }\n  const r = f(1)\n  return r + k\n}\n`)
  const { program, outcomes } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  const typed: Record<string, boolean> = {}
  for (const [file, text] of Object.entries(translate(program.modules).files)) {
    const line = text.split("\n").find((each) => each.startsWith("    let f "))
    if (line !== undefined) typed[/(\w+)\.lean$/.exec(file)![1]!.toLowerCase()] = line.startsWith("    let f :")  && !line.startsWith("    let f :=")
  }
  expect(typed).toEqual({ ...Object.fromEntries(Object.entries(PROGRAMS).map(([name, [open]]) => [name.toLowerCase(), open])), answered: false })
}, 60_000)
