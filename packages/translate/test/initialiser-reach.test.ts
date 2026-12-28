import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { translate } from "../src/index.ts"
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
