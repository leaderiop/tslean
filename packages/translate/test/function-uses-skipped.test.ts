import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, expect, it } from "vitest"
import { translate } from "../src/index.ts"
import { usesWalk } from "../src/stmt.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-410: the uses of a local function are read without a walk through the statements that name none of the locals in question. They are what the
 * walk through every statement finds. The Lean text does not show a difference in every program, so the uses are compared. */
const dir = mkdtempSync(join(tmpdir(), "tslean-uses-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
afterEach(() => {
  usesWalk.skips = true
  usesWalk.heard = undefined
})

const THROWS = `(n: number): number => { throw new Error("q") }`
const FUNCTIONS = ["(n: number): number => n + 1", `(n: number): number => { throw new Error("w") }`, `(n: number): number => { if (n > 3) throw new Error("w"); return n }`]
const LISTS = [`[${THROWS}]`, `[${THROWS}, ${THROWS}]`, "[top]", "ps"]
/** What is done with an item `w` of a list and a function `f`: a name of `w` that waits when `w` becomes a name of `f`, by each way to bind one. */
const BODIES: Readonly<Record<string, string>> = {
  joinedLater: "const z = w; w = f; let m = z; if (a > 1) m = f; const o = z; x = x + o(a)",
  storedLater: "const z = w; w = f; let m = z; m = f; x = x + z(a) + m(a)",
  besideACall: "const z = w; w = f; const m = [z, (n: number): number => f(n)]; const c = m[1]!; x = x + z(a) + c(a)",
  besideAClosedCall: "const z = w; const m = [z, (n: number): number => top(f(n))]; const c = m[1]!; x = x + z(a) + c(a)",
  inAList: "const z = [w]; w = f; z.push(f); const c = z[0]!; x = x + c(a)",
  throughTwoNames: "const z = w; const y = z; w = f; const m = [y, (n: number): number => f(n)]; const c = m[0]!; x = x + c(a) + y(a)",
  inALoop: "const z = w; for (let i = 0, v = z; i < 2; i++) { w = f; v = w; x = x + v(a) } x = x + z(a)",
  inAnInnerItem: "const z = [w]; w = f; for (let v of z) { const o = v; v = f; x = x + o(a) }",
  inATry: "const z = w; try { w = f; x = x + w(a) } catch (e) { const o = z; x = x + o(a) }",
  underOneName: "if (a > 1) { const z = w; const y = z; x = x + y(a) } const z = f; const o = z; x = x + o(a)",
  takenApart: "const [z] = [w]; w = f; if (z !== undefined) { const o = z; x = x + o(a) }",
}

it("the uses are those of the walk through every statement", async () => {
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  for (const [name, body] of Object.entries(BODIES)) {
    const functions = FUNCTIONS.flatMap((f, i) => LISTS.map((ws, k) => `export function run${i}${k}(a: number, ps: ((n: number) => number)[]): number {\n  let x = 0\n  const f = ${f}\n  const ws = ${ws}\n  for (let w of ws) { ${body} }\n  return x\n}\n`))
    writeFileSync(join(dir, `${name}.ts`), `function top(n: number): number { return n }\n${functions.join("")}`)
  }
  const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  expect(Object.fromEntries(program.modules.map((m) => [m.path, m.functions.length]))).toEqual(Object.fromEntries(Object.keys(BODIES).sort().map((name) => [`${name}.ts`, 1 + FUNCTIONS.length * LISTS.length])))
  for (const module of program.modules) {
    const usesOf = (skips: boolean): readonly unknown[] => {
      const heard: unknown[] = []
      usesWalk.skips = skips
      usesWalk.heard = (id, uses) => heard.push({ id, ...uses, errorTypes: [...uses.errorTypes].sort() })
      translate([module])
      return heard
    }
    const every = usesOf(false)
    expect(every.length).toBeGreaterThan(FUNCTIONS.length * LISTS.length)
    expect(usesOf(true), module.path).toEqual(every)
  }
}, 60_000)
