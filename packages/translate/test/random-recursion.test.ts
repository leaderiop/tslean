import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { RANDOM_PRELUDE, randomFunctions } from "./support/random-recursion.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { resultGuard, throwGuard } from "./support/value-printer.ts"

/** T-P6-358: what `monotone.ts` accepts is what Lean accepts, on random recursive functions that hold themselves in a variable. In both
 * directions: every function that is emitted is defined by the real Lean compiler and answers as Node does, and Lean rejects every
 * function that is refused, but for those listed. */

/** The translator without the refusals of `monotone.ts`. A fresh module graph, for the files of a worker share theirs. */
async function translatorWithoutRefusals(): Promise<typeof translate> {
  vi.doMock("../src/monotone.ts", async (original) => {
    const { recursiveUses } = await original<typeof import("../src/monotone.ts")>()
    return { recursiveUses: (...args: Parameters<typeof recursiveUses>) => ({ ...recursiveUses(...args), refusals: new Map() }) }
  })
  vi.resetModules()
  return (await import("../src/translation.ts")).translate
}

const recorded = recordings(import.meta.url)
const SEED = 358
const COUNT = 120
const ARGS = [0, 1, 2, 3] as const
const FILE = "gen/input.ts"

/** The functions that are refused, by the use that is no call. */
const REFUSED: Readonly<Record<string, readonly string[]>> = {
  "it is assigned": ["r21", "r33", "r68"],
  "it is one of two values a step chooses from": ["r25", "r36", "r62", "r70"],
}
/** Those of them that Lean would accept. */
const LOST: readonly string[] = []

describe("random recursive functions that hold themselves (T-P6-358)", () => {
  let root = ""
  let module: TsirModule
  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), "random-recursion-"))
    mkdirSync(join(root, "gen"))
    writeFileSync(join(root, FILE), `${RANDOM_PRELUDE}${randomFunctions(SEED, COUNT).map((f) => f.text).join("\n")}\n`)
    const options = JSON.parse(readFileSync(join(REPO, "packages/translate/test/fixtures/recursive-function-given-to-another/tsconfig.json"), "utf8")) as object
    writeFileSync(join(root, "gen/tsconfig.json"), JSON.stringify({ ...options, files: ["input.ts"] }))
    module = (await recorded("gen/tsconfig.json", { root })).program.modules.find((m) => m.path === FILE)!
  }, 120000)
  afterAll(() => {
    vi.doUnmock("../src/monotone.ts")
    vi.resetModules()
    rmSync(root, { recursive: true, force: true })
  })

  const refusals = (): readonly (readonly [string, string])[] =>
    [...translate([module]).declarations].flatMap(([id, d]) => (d.status === "refused" ? [[id.split("#")[1]!, d.code === "TSL-E500" ? /as a value: (.*?)\. Lean/.exec(d.detail)![1]! : d.code] as const] : []))
  const probe = (guards: readonly string[], translated = translate([module])): string => {
    const { files, modules } = translated
    const text = files[modules.get(module.path)!.file]!.split("\n").filter((line) => !line.startsWith("import ")).join("\n")
    return `${HEADER([module])}\n${text}\nopen ${namespacePrefix(module.path, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
  }

  it("every function that is accepted is defined by Lean and answers as Node does", { timeout: 600000 }, async () => {
    const refused = new Set(refusals().map(([name]) => name))
    const node = (await import(pathToFileURL(join(root, FILE)).href)) as Record<string, (n: number) => number>
    const names = Object.keys(node).filter((name) => !refused.has(name))
    expect(names.length).toBeGreaterThan(COUNT / 2)
    const text = Object.values(translate([module]).files).join("\n")
    const rows = names.flatMap((name) =>
      ARGS.map((n) => {
        const call = `${name} ${new RegExp(`\\bdef ${name} \\{ε`).test(text) ? "(ε := Empty) " : ""}${numberTerm(n)}`
        const { result, throws } = module.functions.find((f) => f.name === name)!
        let answer: number
        try {
          answer = node[name]!(n)
        } catch (thrown) {
          return throwGuard(call, thrown, throws, module)
        }
        return resultGuard(call, answer, result, module)
      }),
    )
    const outcome = await lean(probe(rows), { name: "RandomRecursion", runTimeoutMs: 400000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a function that is refused is one Lean rejects", { timeout: 600000 }, async () => {
    const refused = refusals()
    const reasons = [...new Set(refused.map(([, reason]) => reason))].sort()
    expect(Object.fromEntries(reasons.map((reason) => [reason, refused.filter(([, r]) => r === reason).map(([name]) => name)]))).toEqual(REFUSED)
    const all = await translatorWithoutRefusals()
    const { output } = await lean(probe([], all([module])), { name: "RandomRecursionRefused", runTimeoutMs: 400000 })
    const rejected = new Set([...output.matchAll(/Could not prove '[^']*\.(\w+)' to be monotone/g)].map((m) => m[1]!))
    expect(refused.filter(([name, reason]) => !reason.startsWith("TSL-") && !rejected.has(name)).map(([name]) => name)).toEqual(LOST)
  })
})
