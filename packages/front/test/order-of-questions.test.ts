import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { startCheckersWith } from "../src/tsapi.ts"
import { reversedFirst } from "./support/asked-before.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-605: the TSIR of a program does not depend on what the checker was asked before. Each program is extracted twice, the second time
 * from a checker that was already asked for every symbol, type and called signature of it, from the last node to the first. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
afterEach(() => startCheckersWith(undefined))

async function twice(tsconfig: string, repoRoot = root): Promise<readonly [readonly unknown[], readonly unknown[], number]> {
  const extract = async (): Promise<readonly unknown[]> => {
    const { program, outcomes } = await extractProgram(tsconfig, { repoRoot })
    return [program.modules, outcomes]
  }
  const plain = await extract()
  const asked = reversedFirst()
  startCheckersWith(asked.start)
  return [plain, await extract(), asked.questions()]
}

describe("the order of the questions", () => {
  it.each(["missing-answers", "overloaded-functions", "mono-inference", "callback-place", "class-heritage", "types", "expr", "lambda"])("changes nothing in %s", async (fixture) => {
    const [plain, reversed, questions] = await twice(`packages/front/test/fixtures/${fixture}/tsconfig.json`)
    expect(questions).toBeGreaterThan(200)
    expect(reversed).toEqual(plain)
  }, 60_000)

  it("a call whose overload has another parameter there is refused in both, though `z.k` has a symbol only when it is asked from the end", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-order-"))
    try {
      writeFileSync(join(dir, "a.ts"), `type A = { readonly k: "a"; readonly v: number }
type B = { readonly k: "b"; readonly v: string }
function two(f: (x: A) => number): number
function two(f: (x: B, z: A) => string): string
function two(f: (x: never, z: never) => number | string): number | string { return typeof f === "function" ? 1 : "s" }
export const p = two((x, z) => x.v + z.k)
`)
      for (const noImplicitAny of [true, false]) {
        writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noImplicitAny, noUncheckedIndexedAccess: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, files: ["a.ts"] }))
        startCheckersWith(undefined)
        const [plain, reversed] = await twice(join(dir, "tsconfig.json"), dir)
        for (const [, outcomes] of [plain, reversed]) expect(outcomes).toContainEqual(expect.objectContaining({ decl: "v:a.ts#p", status: "refused" }))
      }
    } finally {
      rmSync(dir, { recursive: true })
    }
  }, 60_000)
})
