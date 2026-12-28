import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/* T-P6-565: the DRT gate runs the cases of a module one after the other in one thread, unless a function of it says that it
 * writes what outlives a call (`mutatesCaptures`). So each such write is refused, or the function says so: a silent one would
 * let a case change what a later one sees. */

const OTHER = `export const SHARED: { n: number } = { n: 0 }
let count = 0
export function bump(): number { count = count + 1; return count }
`
const HEAD = `import { SHARED, bump } from "./other.ts"
let total = 0
const cache: { n: number } = { n: 0 }
const list: number[] = [0]
`
/** Name, and the body of a function of `x: number` that gives a number. */
const LEAKS = {
  aVariable: "total = total + x; return total",
  aVariableCompound: "total += x; return x",
  aVariableStep: "total++; return x",
  aConstant: "cache.n = x; return x",
  anAlias: "const c = cache; c.n = x; return c.n",
  aLetAlias: "let c = cache; c.n = x; return c.n",
  aReboundAlias: "let c = { n: 1 }; c = cache; c.n = x; return c.n",
  anElement: "const l = list; l[0] = x; return x",
  aPush: "list.push(x); return list.length",
  aLoopName: "for (const c of [cache]) { c.n = x } return x",
  anotherModule: "SHARED.n = x; return x",
  anotherModuleAlias: "const s = SHARED; s.n = x; return s.n",
  aCall: "return bump() + x",
  ownAndShared: "let k = 0; k = k + x; total = total + k; return k",
} as const

/** Writes that end with the call. */
const OWN = {
  aLocal: "let k = 0; k = k + x; return k",
  aLoop: "let k = 0; for (let i = 0; i < 3; i = i + 1) { k = k + x } return k",
  nothing: "return x",
} as const

describe("a write that outlives a call is refused or said (T-P6-565)", () => {
  let dir = ""
  let functions: ReadonlyMap<string, TsirFunction>
  let status: ReadonlyMap<string, string>
  beforeAll(async () => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-outlives-")))
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "es2022", module: "nodenext", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["*.ts"] }))
    writeFileSync(join(dir, "package.json"), '{ "type": "module" }')
    writeFileSync(join(dir, "other.ts"), OTHER)
    writeFileSync(join(dir, "input.ts"), HEAD + Object.entries({ ...LEAKS, ...OWN }).map(([name, body]) => `export function ${name}(x: number): number { ${body} }\n`).join("") +
      "export const aClosure = ((): ((x: number) => number) => { let hidden = 0; return (x: number): number => { hidden = hidden + x; return hidden } })()\n")
    const { program, outcomes } = await extractProgram("tsconfig.json", { repoRoot: dir })
    functions = new Map(program.modules.flatMap((m) => m.functions).map((f) => [f.name, f]))
    status = new Map(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status]))
  }, 60_000)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it.each([...Object.keys(LEAKS), "aClosure"])("%s", (name) => {
    expect(status.get(name)).toBeDefined()
    expect(functions.get(name)?.effects.mutatesCaptures ?? "refused").not.toBe(false)
  })
  it.each(Object.keys(OWN))("ends with the call: %s", (name) => {
    expect(status.get(name)).toBe("extracted")
    expect(functions.get(name)!.effects.mutatesCaptures).toBe(false)
  })
})
