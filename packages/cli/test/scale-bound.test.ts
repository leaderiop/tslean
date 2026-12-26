import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { extractTypeValid as extractFront, ProjectErrors } from "@ts-lean/front"
import { translate } from "@ts-lean/translate"
import { runExtract } from "../src/commands/extract.ts"
import { extractTypeValid } from "../src/pipeline/extract.ts"

/** T-CHK-16 (C09.14), the CLI half of `packages/front/test/scale-sweep.test.ts`: a source nested past the bound the front
 * reads is the project-refused exit (2) with one located `TSL-E006`, never `RangeError` and a stack trace; an ill-typed
 * library argument is refused by the type-valid pipeline (T-PIPE-04) before any pass runs; and the deepest source below
 * the bound goes through the translator as well as the front. */

/** The bound spec 008 states for `TSL-E006` (the front test pins `MAX_SYNTAX_DEPTH` to it). */
const MAX_SYNTAX_DEPTH = 256

const dirs: string[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function project(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-cli-scale-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  return dir
}

function captureConsole(): { readonly out: string[]; readonly err: string[] } {
  const out: string[] = []
  const err: string[] = []
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => void out.push(args.join(" ")))
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void err.push(args.join(" ")))
  return { out, err }
}

const parens = (n: number): string => `export const f = (n: number): number => ${"(".repeat(n)}n${")".repeat(n)}`

describe("a source nested past the bound is the project-refused exit, located (T-CHK-16)", () => {
  it("extractTypeValid refuses with the TSL-E006 diagnostic at the first node past the bound", async () => {
    const dir = project(parens(2_000))
    await expect(extractTypeValid("tsconfig.json", dir)).rejects.toMatchObject({
      name: "ProjectRefused",
      what: "project refused",
      diagnostics: [{ code: "TSL-E006", span: { file: "index.ts", line: 1 } }],
    })
  })

  it("ts-lean extract exits 2 with the located diagnostic, no stack trace, and writes nothing", async () => {
    const dir = project(parens(2_000))
    const { out, err } = captureConsole()

    const code = await runExtract(["--project", join(dir, "tsconfig.json")])

    expect(code).toBe(2)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatch(new RegExp(`^index\\.ts:1:\\d+: TSL-E006 Source nested deeper than ${MAX_SYNTAX_DEPTH} levels at index\\.ts:1:\\d+$`))
    expect(err).toEqual(["extract: project refused: 1 error diagnostic(s); nothing written"])
    for (const line of [...out, ...err]) {
      expect(line).not.toContain("internal error")
      expect(line).not.toContain("Maximum call stack")
      expect(line).not.toMatch(/\n\s+at /)
    }
    expect(readdirSync(dir).sort()).toEqual(["index.ts", "tsconfig.json"])
  })
})

describe("an ill-typed library argument is refused before the flow walk (T-CHK-16, C09.14)", () => {
  for (const source of [
    `export const f = (): number => Number.parseFloat([["a", 1]])`,
    `export const f = (): number => Math.abs([1])`,
  ]) {
    it(source, async () => {
      const dir = project(source)
      await expect(extractTypeValid("tsconfig.json", dir)).rejects.toMatchObject({
        name: "ProjectRefused",
        diagnostics: [{ code: "TSL-E001", span: { file: "index.ts", line: 1 } }],
      })
      const { out, err } = captureConsole()
      expect(await runExtract(["--project", join(dir, "tsconfig.json")])).toBe(2)
      expect(out.join("\n")).toContain("TSL-E001")
      for (const line of [...out, ...err]) expect(line).not.toContain("internal error")
    })
  }
})

describe("the deepest source below the bound goes through the translator (T-CHK-16)", () => {
  const sum = (n: number): string => `export const f = (n: number): number => ${Array.from({ length: n }, () => "n").join(" + ")}`
  const concat = (n: number): string => `export const f = (s: string): string => ${Array.from({ length: n }, () => "s").join(" + ")}`
  const ladder = (n: number): string => `export const f = (n: number): number => { ${Array.from({ length: n }, (_, i) => `if (n === ${i}) { return ${i} } else `).join("")}{ return 0 } }`
  const chain = (n: number): string => `export const f = (n: number): number => n${".valueOf()".repeat(n)}`
  const conditional = (n: number): string => `export const f = (n: number): number => ${Array.from({ length: n }, (_, i) => `n === ${i} ? ${i} : `).join("")}0`

  /** The codes the type-valid front refuses the project with (none when it extracts): the bound's `TSL-E006` is a loader refusal. */
  async function boundCodes(dir: string): Promise<readonly string[]> {
    try {
      await extractFront(join(dir, "tsconfig.json"), { repoRoot: dir })
      return []
    } catch (error) {
      if (error instanceof ProjectErrors) return error.errors.map((e) => e.code)
      throw error
    }
  }

  /** The deepest `n` the loader accepts for a generator, found by search (the depth per level differs per shape). */
  async function deepest(source: (n: number) => string): Promise<number> {
    let low = 1
    let high = MAX_SYNTAX_DEPTH
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if ((await boundCodes(project(source(mid)))).includes("TSL-E006")) high = mid - 1
      else low = mid
    }
    return low
  }

  /** What the translator makes of the deepest accepted source: `emitted`, or `too deep` (T-OUT-21: the function's `do` block
   * is past the depth Lean elaborates, refused TSL-E500 at the function; real Lean rejects the unchecked emission of the
   * sum with `maximum recursion depth has been reached`, measured by T-OUT-21). The `else if` ladder is emitted flat since
   * T-OUT-23 (a `match` on the index `List.findSomeM?` finds), and its 248 rungs elaborate in real Lean (measured by
   * T-OUT-23). A chain of conditionals is emitted flat since T-P6-234: its 250 conditions elaborate in real Lean and give
   * Node's value at both ends, in the middle and past the last one (measured 2026-12-26). Either way the source went through the translator: no crash, no project refusal. */
  const shapes = [
    ["parentheses", parens, "emitted"],
    ["a left-nested sum", sum, "too deep"],
    ["a string concatenation", concat, "emitted"],
    ["an else-if ladder", ladder, "emitted"],
    ["a call chain", chain, "emitted"],
    ["nested conditionals", conditional, "emitted"],
  ] as const
  for (const [name, source, translated] of shapes) {
    it(`${name}: the deepest accepted source is extracted and translated, the next one is refused`, async () => {
      const n = await deepest(source)
      expect(n).toBeGreaterThan(30)
      const dir = project(source(n))
      const { program, outcomes } = await extractFront(join(dir, "tsconfig.json"), { repoRoot: dir })
      expect(outcomes.map((o) => o.status)).toEqual(["extracted"])
      const translation = translate(program.modules)
      expect(translation.projectRefusals).toEqual([])
      const declarations = [...translation.declarations.values()]
      if (translated === "emitted") expect(declarations.map((d) => d.status)).toEqual(["emitted"])
      else {
        expect(declarations.map((d) => [d.status, d.status === "refused" ? d.code : null])).toEqual([["refused", "TSL-E500"]])
        expect(declarations[0]!.status === "refused" && declarations[0]!.detail).toMatch(/^has a body too deep for Lean to elaborate/)
      }
      const past = project(source(n + 1))
      expect(await boundCodes(past)).toEqual(["TSL-E006"])
    }, 120_000)
  }
})
