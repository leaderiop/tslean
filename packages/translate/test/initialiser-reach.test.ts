import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { callsMade } from "../../front/test/support/calls-made.ts"
import { translate } from "../src/index.ts"
import { reference } from "../src/model-run.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-OUT-16, T-P6-410: what the initialiser of a constant reaches while the module loads, through what it calls and passes on. */
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)

/** By the program around `export const C`: what the refusal of `C` names, `null` for none of this kind. */
const PROGRAMS: Readonly<Record<string, readonly [reached: string | null, source: string]>> = {
  heldAndNotCalled: [null, "function f(): number { return LATER }\nexport const C: { readonly g: () => number } = { g: f }\nexport const LATER = 1"],
  // A run is needed for `n`, and then what is only held must be there too.
  heldBesideACall: ["`LATER`", "function f(): number { return LATER }\nfunction h(n: number): number { return n + 1 }\nexport const C: { readonly n: number; readonly g: () => number } = { n: h(1), g: f }\nexport const LATER = 1"],
  calledUnderAnotherName: ["`LATER`; reached through `g`", "function g(n: number): number { return n + LATER }\nfunction f(n: number): number { const h = g; return h(n) }\nexport const C = f(1)\nexport const LATER = 1"],
  aRing: ["`LATER`; reached through `b`", "function a(n: number): number { return n > 0 ? b(n - 1) : 0 }\nfunction b(n: number): number { return n > 1 ? a(n) : LATER }\nexport const C = a(3)\nexport const LATER = 1"],
  // The first one in the order of the run, not the first one met.
  deepBeforeWide: ["`ONE`; reached through `g`", "function g(): number { return ONE }\nfunction f(): number { return g() + TWO }\nexport const C = f()\nexport const TWO = 2\nexport const ONE = 1"],
  aLongChain: ["`LATER`; reached through `f4999`", `${range(5000).map((i) => `function f${i}(): number { return ${i === 4999 ? "LATER" : `f${i + 1}()`} }`).join("\n")}\nexport const C = f0()\nexport const LATER = 1`],
}

it.each(Object.entries(PROGRAMS))("%s", async (_, [reached, source]) => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-reach-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const { detail } = translate(program.modules).declarations.get("v:index.ts#C") as { readonly detail?: string }
  const said = /it reaches (`\w+`), declared after it in the module.*a ReferenceError(?:; (reached through `\w+`))?\)/.exec(detail ?? "")
  expect(said === null ? null : said.slice(1).filter((part) => part !== undefined).join("; ")).toBe(reached)
}, 60_000)

/** Each constant calls a function that calls the one before. The run of all of them is as long as the square, and is what the program asks for. */
it("beside that run, four times as many constants take four times the steps (T-P6-690)", { timeout: 120_000 }, async () => {
  const steps: number[] = []
  reference.enabled = false
  try {
    for (const n of [60, 60, 240]) {
      const dir = mkdtempSync(join(tmpdir(), "tslean-reach-"))
      dirs.push(dir)
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
      writeFileSync(join(dir, "index.ts"), range(n).map((i) => `const k${i}: number = Math.max(${i}, 1)\nfunction r${i}(n: number): number { return ${i === 0 ? "k0" : `r${i - 1}(n) + k${i}`} }\nexport const u${i}: number = r${i}(1)\n`).join(""))
      const { modules } = (await recorded(join(dir, "tsconfig.json"), { root: dir })).program
      steps.push(await callsMade(() => {
        const { declarations } = translate(modules)
        expect([...declarations.values()].filter(({ status }) => status === "emitted").length).toBe(3 * n)
      }))
    }
  } finally {
    reference.enabled = true
  }
  // The first run reads what every program needs.
  expect(steps[2]! / steps[1]!).toBeLessThan(5)
})
