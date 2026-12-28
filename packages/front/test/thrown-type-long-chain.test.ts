import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { BOOM, NUM, span, syntheticProgram, type SyntheticFn } from "../../tsir/test/support/positions.ts"
import { extractProgram } from "../src/extract.ts"
import { LibraryRegistry } from "../src/registry/index.ts"
import { analyzeThrownTypes } from "../src/throws.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-84: the thrown-type fixpoint runs until it is stable. A round carries a thrown type one call up a chain that is
 * declared callers first, so a bound on the rounds lost the types of a longer chain, and the `catch` policy (TSL-E239),
 * which reads the same sets, accepted a `catch` over an unknown thrown type. */

const REPO = resolve(import.meta.dirname, "../../..")
const LENGTH = 130
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** `prefix0` calls `prefix1` … calls `end`, in this order: callers first. */
const chainSource = (prefix: string, end: string): string =>
  Array.from({ length: LENGTH }, (_, i) => `export function ${prefix}${i}(n: number): number {\n  return ${i + 1 < LENGTH ? `${prefix}${i + 1}` : end}(n)\n}\n`).join("")

const SOURCE = `
export function catchKnown(n: number): number {
  try {
    return known0(n)
  } catch {
    return 0
  }
}
export function catchUnknown(n: number): number {
  try {
    return opaque0(n)
  } catch {
    return 0
  }
}
${chainSource("known", "boom")}
${chainSource("opaque", "log")}
export function boom(n: number): number {
  if (n > 0) throw "boom"
  return n
}
export function log(n: number): number {
  console.log(n)
  return n
}
export function even(n: number): number {
  return n === 0 ? boom(n) : odd(n - 1)
}
export function odd(n: number): number {
  return n === 0 ? 0 : even(n - 1)
}
`

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "thrown-chain-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), SOURCE)
  writeFileSync(
    join(dir, "tsconfig.json"),
    programConfig({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022", "dom"] }, files: ["input.ts"] }),
  )
  // Extraction refuses a caller of `console.log` (T-P6-89: nothing fixes its result); the thrown types are settled before that.
  return extractProgram(join(dir, "tsconfig.json"), { repoRoot: REPO, reportOwnershipOnly: true })
})

const BOOM_LITERAL: TsirType = { k: "lit", value: "boom" }
const UNKNOWN: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }

describe(`a chain of ${LENGTH} functions, callers first (T-P6-84)`, () => {
  const functions = async () => (await extraction()).program.modules.flatMap((m) => m.functions)

  it.each([
    ["known", BOOM_LITERAL],
    ["opaque", UNKNOWN],
  ] as const)("%s: every function has the thrown type of the chain's end, and its effect summary agrees", async (prefix, thrown) => {
    const chain = (await functions()).filter((fn) => fn.name.startsWith(prefix))
    expect(chain.map((fn) => fn.name)).toHaveLength(LENGTH)
    expect(chain.filter((fn) => JSON.stringify(fn.throws) !== JSON.stringify(thrown)).map((fn) => fn.name)).toEqual([])
    expect(chain.filter((fn) => !fn.effects.throws).map((fn) => fn.name)).toEqual([])
  })

  it("a catch around the start of a chain that ends in an unknown thrown type is refused TSL-E239; over a known type it is accepted", async () => {
    const names = (await functions()).map((fn) => fn.name)
    const refused = (await extraction()).program.diagnostics.filter((d) => d.code === "TSL-E239")
    expect(refused).toHaveLength(1)
    expect(refused[0]!.message).toContain("catchUnknown")
    expect(names).not.toContain("catchUnknown")
    expect(names).toContain("catchKnown")
  })

  it("a recursive cycle ends, with the type one of its members throws at every member", async () => {
    const cycle = (await functions()).filter((fn) => fn.name === "even" || fn.name === "odd")
    expect(cycle.map((fn) => [fn.name, fn.throws])).toEqual([
      ["even", BOOM_LITERAL],
      ["odd", BOOM_LITERAL],
    ])
  })
})

describe("the fixpoint has no length bound (T-P6-84, synthetic programs)", () => {
  const call = (name: string): TsirExpr => ({ k: "call", callee: `v:input.ts#${name}` as never, args: [], type: NUM, span })
  const calling = (name: string, ...callees: readonly string[]): SyntheticFn => ({ name, body: callees.map((callee) => ({ k: "expr", expr: call(callee) })) })
  const thrower: SyntheticFn = { name: "end", body: [{ k: "throw", value: { k: "var", ref: "l:end_e" as never, type: BOOM, span } }] }
  const thrownOf = (fns: readonly SyntheticFn[]) => [...analyzeThrownTypes(syntheticProgram(fns), new LibraryRegistry([])).thrownByFn.values()]

  it("a chain of 1000 functions keeps the type at every function", () => {
    const fns = [...Array.from({ length: 1000 }, (_, i) => calling(`f${i}`, i + 1 < 1000 ? `f${i + 1}` : "end")), thrower]
    expect(thrownOf(fns).filter((thrown) => JSON.stringify(thrown) !== JSON.stringify([BOOM]))).toEqual([])
  })

  it("a cycle of 130 functions, and a function that calls itself, end with each type once", () => {
    const cycle = Array.from({ length: LENGTH }, (_, i) => calling(`f${i}`, `f${(i + 1) % LENGTH}`))
    cycle[LENGTH - 1] = calling(`f${LENGTH - 1}`, "f0", "end")
    expect(thrownOf([...cycle, calling("self", "self", "end"), thrower])).toEqual(Array.from({ length: LENGTH + 2 }, () => [BOOM]))
    expect(thrownOf([calling("a", "b"), calling("b", "a")])).toEqual([[], []])
  })
})
