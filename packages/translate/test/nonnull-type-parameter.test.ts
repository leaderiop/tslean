import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"

/** T-P6-265: `readonly f?: T` and `NonNullable<T>` refused each instance of a generic function (TSL-E108), as the checker's type of the present value
 * is `T & {}`. It is what `T` is bound to without its nils; and a `null` in the argument is no missing key. */

const DIR = "packages/translate/test/fixtures/nonnull-type-parameter"
const FILES = ["input"] as const
const CASES = [0, 1, 2, 3] as const
const recorded = recordings(import.meta.url)
const programOf = async () => (await recorded(`${DIR}/tsconfig.json`)).program
type Run = { readonly file: string; readonly fn: string; readonly k: number; readonly value: string | number | boolean }

async function runs(modules: readonly TsirModule[]): Promise<readonly Run[]> {
  const all: Run[] = []
  for (const file of FILES) {
    const node = (await import(pathToFileURL(join(REPO, `${DIR}/${file}.ts`)).href)) as Readonly<Record<string, (k: number) => Run["value"]>>
    const names = modules.find((m) => m.path === `${DIR}/${file}.ts`)!.functions.map((f) => f.name).filter((name) => name in node)
    expect([...names].sort(), file).toEqual(Object.keys(node).sort())
    for (const fn of names) for (const k of CASES) all.push({ file, fn, k, value: node[fn]!(k) })
  }
  return all
}

/** The text of the two modules, and a guard for each run: the emitted function gives this value. */
function textOf(modules: readonly TsirModule[], all: readonly Run[]): string {
  const { declarations } = translate(modules)
  const guards = all.map(({ file, fn, k, value }) => {
    const emitted = declarations.get(`v:${DIR}/${file}.ts#${fn}`)!
    if (emitted.status !== "emitted") throw new Error(`${fn} is ${emitted.status}`)
    return `#guard (match (${emitted.lean} (ε := Empty) ${scalarTerm(k)}).run with | some (.ok v) => v == ${scalarTerm(value as string)} | _ => false) -- ${fn} ${k}`
  })
  const kept = FILES.map((file) => modules.find((m) => m.path === `${DIR}/${file}.ts`)!)
  return [HEADER(kept), ...kept.flatMap((m) => moduleText(m)), ...guards].join("\n") + "\n"
}

describe("a type parameter without its nils (T-P6-265)", () => {
  it("is Node's in the real Lean, for an argument without and with nils", { timeout: 900000 }, async () => {
    const { modules } = await programOf()
    const all = await runs(modules)
    expect(all).toHaveLength(39 * CASES.length)
    // Each function tells two of the cases apart, but the one that takes none.
    expect([...new Set(all.map((r) => r.fn))].filter((fn) => new Set(all.filter((r) => r.fn === fn).map((r) => r.value)).size === 1)).toEqual([])
    const outcome = await lean(textOf(modules, all), { name: "NonnullTypeParameter" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects `null` where Node has no key, and the other way round", { timeout: 900000 }, async () => {
    const { modules } = await programOf()
    const all = (await runs(modules)).filter((r) => r.fn.startsWith("kind") && r.value !== 2).map((r) => ({ ...r, value: 1 - Number(r.value) }))
    expect(all.length).toBeGreaterThan(7)
    const outcome = await lean(textOf(modules, all), { name: "NonnullTypeParameterControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(all.length)
  })
})
