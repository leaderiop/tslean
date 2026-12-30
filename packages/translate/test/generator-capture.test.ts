import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { numberTerm as num } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-742: a generator that reads a local around it, where the model reads the value JavaScript reads. Each function is run in Node and
 * in the real Lean compiler. The forms where the two differ never reach Lean (`packages/front/test/closure-capture.test.ts`). */
const DIR = "packages/translate/test/fixtures/generator-capture"
const REL = `${DIR}/input.ts`

const guard = (name: string, v: number, result: number): string =>
  `#guard (match (${name} (ε := Empty) ${num(v)}).run with | some (.ok e) => (match (e ()).run with | some (.ok r) => decide (r = ${num(result)}) | _ => false) | _ => false)`

describe("a generator that reads a local around it (T-P6-742)", () => {
  it("gives what Node gives, in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (v: number) => Effect.Effect<number>>
    const guards = Object.keys(node).flatMap((name) => [1, 2].map((v) => guard(name, v, Effect.runSync(node[name]!(v)))))
    expect(guards).toHaveLength(16)
    const head = [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const result = await lean([...head, ...guards].join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // Control: the value that the local has after its later assignment is not the one that the generator read.
    expectRejected(await lean([...head, guard("inPlace", 1, 100)].join("\n")), FALSE_GUARD)
  })
})
