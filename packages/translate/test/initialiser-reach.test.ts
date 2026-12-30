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

async function programOf(source: string): Promise<Parameters<typeof translate>[0]> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-reach-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  return (await recorded(join(dir, "tsconfig.json"), { root: dir })).program.modules
}

it.each(Object.entries(PROGRAMS))("%s", async (_, [reached, source]) => {
  const { detail } = translate(await programOf(source)).declarations.get("v:index.ts#C") as { readonly detail?: string }
  const said = /it reaches (`\w+`), declared after it in the module.*a ReferenceError(?:; (reached through `\w+`))?\)/.exec(detail ?? "")
  expect(said === null ? null : said.slice(1).filter((part) => part !== undefined).join("; ")).toBe(reached)
}, 60_000)

/** Each constant calls a function that calls the one before. The run of all of them is as long as the square, and is what the program asks for. */
const calling = (n: number): string => range(n).map((i) => `const k${i}: number = Math.max(${i}, 1)\nfunction r${i}(n: number): number { return ${i === 0 ? "k0" : `r${i - 1}(n) + k${i}`} }\nexport const u${i}: number = r${i}(1)\n`).join("")

it("beside that run, four times as many constants take four times the steps (T-P6-690)", { timeout: 120_000 }, async () => {
  const steps: number[] = []
  reference.enabled = false
  try {
    for (const n of [60, 60, 240]) {
      const modules = await programOf(calling(n))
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

it("the run asks the emission once about each part of a function, however many constants call it (T-P6-708)", { timeout: 120_000 }, async () => {
  const asked: number[] = []
  for (const n of [60, 240]) {
    const modules = await programOf(calling(n))
    asked.push(await callsMade(() => translate(modules), "questionScope"))
  }
  expect(asked[0]).toBeGreaterThan(0)
  expect(asked[1]! / asked[0]!).toBeLessThan(5)
})

/** What is kept is the question, not the judgement: a predicate that says too much is true of the value of one constant and false of the other's. */
const FALSE_CLAIMS: Readonly<Record<string, readonly [source: string, held: string, other: string]>> = {
  "a text": ["function is(x: string | number): x is string { return true }\nfunction f(x: string | number): string { return is(x) ? x : \"\" }", "\"s\"", "1"],
  "a list of texts": ["function is(x: (string | number)[]): x is string[] { return true }\nfunction f(x: (string | number)[]): string[] { return is(x) ? x : [] }", "[\"s\"]", "[1]"],
}
it.each(Object.entries(FALSE_CLAIMS).flatMap(([name, [source, held, other]]) => [
  [name, "last", `${source}\nexport const A = f(${held})\nexport const B = f(${other})`, "B"],
  [name, "first", `${source}\nexport const A = f(${other})\nexport const B = f(${held})`, "A"],
]))("of two constants through one false claim of %s, the %s is refused", async (_, __, source, refused) => {
  const { declarations } = translate(await programOf(source!))
  expect([...declarations].filter(([, { status }]) => status !== "emitted").map(([id]) => String(id).split("#").at(-1))).toEqual([refused])
}, 60_000)
